import { useEffect, useMemo, useState } from 'react';
import { Copy, Trash2, X } from 'lucide-react';
import type { AppSettings, Transaction, TransactionType, WalletBalance } from '../types';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { DateInput } from './DateInput';
import { formatDigitsForLanguage, normalizeMathExpression } from '../lib/digits';
import { formatMoney, getCurrencySymbol, getTodayDate } from '../lib/format';
import {
  BALANCE_ADJUSTMENT_CATEGORY,
  buildBalanceMap,
  formatAccountOptionLabel,
  OPENING_BALANCE_CATEGORY,
  TRANSFER_CHARGE_CATEGORY,
} from '../lib/wallets';
import {
  findDuplicateTransactions,
  type DuplicateTxCandidate,
  type DuplicateTxResult,
} from '../lib/duplicates';
import { DuplicateAlertModal } from './DuplicateAlertModal';
import { loadCategoryRules, matchCategoryRule } from '../lib/categoryRules';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';

interface TransactionModalProps {
  open: boolean;
  editing: Transaction | null;
  initialType?: TransactionType;
  prefill?: Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>> | null;
  settings: AppSettings;
  walletBalances?: WalletBalance[];
  privacyMode?: boolean;
  recentTransactions?: Transaction[];
  allTransactions?: Transaction[];
  onClose: () => void;
  onSaved: () => Promise<void>;
  onCreate: (data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onUpdate: (
    id: string,
    data: Partial<Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>>
  ) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

function getRelativeDate(offsetDays: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() + offsetDays);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

const QUICK_AMOUNTS = [100, 500, 1000, 5000];

const QUICK_TEMPLATES: Array<{
  titleBn: string;
  titleEn: string;
  category: string;
  amount: number;
  type: 'expense' | 'income';
}> = [
  { titleBn: 'দুপুরের খাবার', titleEn: 'Lunch', category: 'Food', amount: 180, type: 'expense' },
  { titleBn: 'রিকশা / মেট্রো', titleEn: 'Commute', category: 'Transport', amount: 60, type: 'expense' },
  { titleBn: 'চা ও নাস্তা', titleEn: 'Tea & Snacks', category: 'Food', amount: 50, type: 'expense' },
  { titleBn: 'কাঁচাবাজার', titleEn: 'Daily Groceries', category: 'Groceries', amount: 500, type: 'expense' },
  { titleBn: 'মোবাইল রিচার্জ', titleEn: 'Mobile Recharge', category: 'Utilities', amount: 200, type: 'expense' },
];

// Safe arithmetic expression evaluator (supports +, -, *, / without eval)
function evaluateMathExpression(raw: string): number | null {
  const cleaned = normalizeMathExpression(raw).replace(/\s+/g, '');
  if (!cleaned) return null;
  if (!/^[0-9+\-*/.]+$/.test(cleaned)) return null;

  // Tokenize numbers and operators
  const tokens = cleaned.match(/\d+(?:\.\d+)?|[+\-*/]/g);
  if (!tokens || tokens.length === 0) return null;

  // Simple precedence pass: handle * and / first
  const values: number[] = [];
  const ops: string[] = [];
  let i = 0;

  const first = Number(tokens[i++]);
  if (!Number.isFinite(first)) return null;
  values.push(first);

  while (i < tokens.length) {
    const op = tokens[i++];
    const nextStr = tokens[i++];
    if (!op || !nextStr) return null;
    const nextVal = Number(nextStr);
    if (!Number.isFinite(nextVal)) return null;

    if (op === '*') {
      values[values.length - 1] *= nextVal;
    } else if (op === '/') {
      if (nextVal === 0) return null;
      values[values.length - 1] /= nextVal;
    } else if (op === '+' || op === '-') {
      ops.push(op);
      values.push(nextVal);
    } else {
      return null;
    }
  }

  let total = values[0];
  for (let j = 0; j < ops.length; j += 1) {
    total = ops[j] === '+' ? total + values[j + 1] : total - values[j + 1];
  }
  return Number.isFinite(total) ? Math.round(total * 100) / 100 : null;
}

export function TransactionModal({
  open,
  editing,
  initialType = 'expense',
  prefill = null,
  settings,
  walletBalances = [],
  privacyMode = false,
  recentTransactions = [],
  allTransactions,
  onClose,
  onSaved,
  onCreate,
  onUpdate,
  onDelete,
}: TransactionModalProps) {
  const t = COPY[settings.language];
  const symbol = getCurrencySymbol(settings.currency);
  const balanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);
  const optionLabel = (acc: string) =>
    formatAccountOptionLabel(acc, balanceMap, settings, privacyMode);
  const dupSource = allTransactions ?? recentTransactions;

  const [type, setType] = useState<TransactionType>('expense');
  const [amountExpr, setAmountExpr] = useState('');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState(settings.expenseCategories[0] ?? 'Food');
  const [account, setAccount] = useState(settings.accounts[0] ?? 'Cash');
  const [toAccount, setToAccount] = useState(settings.accounts[1] ?? settings.accounts[0] ?? 'bKash');
  const [date, setDate] = useState(getTodayDate());
  const [note, setNote] = useState('');
  const [chargeExpr, setChargeExpr] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [categoryTouched, setCategoryTouched] = useState(false);
  const [dupState, setDupState] = useState<{
    candidate: DuplicateTxCandidate;
    result: DuplicateTxResult;
    addAnother: boolean;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setError('');
    setDupState(null);
    setChargeExpr('');
    setCategoryTouched(Boolean(editing || prefill?.category));
    if (editing) {
      setType(editing.type);
      setAmountExpr(String(editing.amount));
      setTitle(editing.title);
      setCategory(editing.category);
      setAccount(editing.account);
      setToAccount(
        editing.toAccount ??
          settings.accounts.find((a) => a !== editing.account) ??
          settings.accounts[0] ??
          'bKash'
      );
      setDate(editing.date);
      setNote(editing.note ?? '');
    } else if (prefill) {
      const nextType = prefill.type ?? initialType;
      setType(nextType);
      setAmountExpr(prefill.amount ? String(prefill.amount) : '');
      setTitle(prefill.title ?? '');
      setCategory(
        prefill.category ??
          (nextType === 'income'
            ? settings.incomeCategories[0] ?? 'Salary'
            : settings.expenseCategories[0] ?? 'Food')
      );
      const nextAcc =
        prefill.account && settings.accounts.includes(prefill.account)
          ? prefill.account
          : settings.accounts[0] ?? 'Cash';
      setAccount(nextAcc);
      setToAccount(
        prefill.toAccount && settings.accounts.includes(prefill.toAccount)
          ? prefill.toAccount
          : settings.accounts.find((a) => a !== nextAcc) ?? settings.accounts[0] ?? 'bKash'
      );
      setDate(prefill.date ?? getTodayDate());
      setNote(prefill.note ?? '');
    } else {
      setType(initialType);
      setAmountExpr('');
      setTitle(
        initialType === 'transfer'
          ? settings.language === 'bn'
            ? 'ওয়ালেট ট্রান্সফার'
            : 'Account Transfer'
          : ''
      );
      setCategory(
        initialType === 'income'
          ? settings.incomeCategories[0] ?? 'Salary'
          : settings.expenseCategories[0] ?? 'Food'
      );
      setAccount(settings.accounts[0] ?? 'Cash');
      setToAccount(settings.accounts[1] ?? settings.accounts[0] ?? 'bKash');
      setDate(getTodayDate());
      setNote('');
    }
  }, [open, editing, prefill, initialType, settings.accounts, settings.expenseCategories, settings.incomeCategories, settings.language]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  const parsedAmount = useMemo(() => evaluateMathExpression(amountExpr), [amountExpr]);
  const hasOperator = /[+\-*/]/.test(amountExpr);

  const chargeRawTrimmed = chargeExpr.trim();
  const parsedChargeInput = useMemo(
    () => (chargeRawTrimmed ? evaluateMathExpression(chargeRawTrimmed) : 0),
    [chargeRawTrimmed]
  );
  const computedCharge = useMemo(() => {
    if (editing || type !== 'transfer' || !chargeRawTrimmed) return 0;
    if (parsedChargeInput === null || parsedChargeInput <= 0) return 0;
    return Math.round(parsedChargeInput * 100) / 100;
  }, [editing, type, chargeRawTrimmed, parsedChargeInput]);

  const smartTitleSuggestions = useMemo(() => {
    if (editing || type === 'transfer' || recentTransactions.length === 0) return [];
    const needle = title.trim().toLowerCase();
    const seen = new Set<string>();
    const results: Array<{ title: string; category: string; account: string; amount: number }> = [];
    for (const tx of recentTransactions) {
      if (tx.type !== type) continue;
      const key = tx.title.trim().toLowerCase();
      if (!key || seen.has(key)) continue;
      if (needle && !key.includes(needle)) continue;
      if (needle && key === needle) continue;
      seen.add(key);
      results.push({
        title: tx.title,
        category: tx.category,
        account: tx.account,
        amount: tx.amount,
      });
      if (results.length >= 4) break;
    }
    return results;
  }, [editing, type, title, recentTransactions]);

  const baseCategoryList =
    type === 'expense' ? settings.expenseCategories : settings.incomeCategories;
  const categoryList = useMemo(() => {
    const filtered = baseCategoryList.filter(
      (c) => c !== OPENING_BALANCE_CATEGORY && c !== BALANCE_ADJUSTMENT_CATEGORY
    );
    if (
      editing &&
      editing.type === type &&
      (editing.category === OPENING_BALANCE_CATEGORY ||
        editing.category === BALANCE_ADJUSTMENT_CATEGORY ||
        editing.category === TRANSFER_CHARGE_CATEGORY) &&
      !filtered.includes(editing.category)
    ) {
      return [editing.category, ...filtered];
    }
    return filtered;
  }, [baseCategoryList, editing, type]);

  const accountOptions = useMemo(() => {
    if (editing && !settings.accounts.includes(editing.account)) {
      return [...settings.accounts, editing.account];
    }
    return settings.accounts;
  }, [settings.accounts, editing]);

  const toAccountOptions = useMemo(() => {
    if (editing?.toAccount && !settings.accounts.includes(editing.toAccount)) {
      return [...settings.accounts, editing.toAccount];
    }
    return settings.accounts;
  }, [settings.accounts, editing]);

  const currentAccountBal = balanceMap.has(account) ? (balanceMap.get(account) ?? 0) : null;
  const currentToBal = balanceMap.has(toAccount) ? (balanceMap.get(toAccount) ?? 0) : null;
  const transferFromDelta = useMemo(() => {
    if (!parsedAmount || parsedAmount <= 0) return 0;
    return -(parsedAmount + computedCharge);
  }, [parsedAmount, computedCharge]);
  const transferToDelta = useMemo(() => {
    if (!parsedAmount || parsedAmount <= 0) return 0;
    return parsedAmount;
  }, [parsedAmount]);
  const effectiveEditDelta = useMemo(() => {
    if (currentAccountBal === null || !parsedAmount || parsedAmount <= 0) return null;
    if (editing) return null;
    const next =
      type === 'income'
        ? currentAccountBal + parsedAmount
        : type === 'transfer'
          ? currentAccountBal + transferFromDelta
          : currentAccountBal - parsedAmount;
    return Math.round(next * 100) / 100;
  }, [currentAccountBal, parsedAmount, editing, type, transferFromDelta]);
  const projectedToBal = useMemo(() => {
    if (currentToBal === null || editing || type !== 'transfer' || !parsedAmount || parsedAmount <= 0) {
      return null;
    }
    return Math.round((currentToBal + transferToDelta) * 100) / 100;
  }, [currentToBal, editing, type, parsedAmount, transferToDelta]);
  const formatPreviewMoney = (val: number) =>
    formatMoney(val, settings.currency, { decimals: Math.abs(val) % 1 === 0 ? 0 : 2 });

  const [savedAnotherNotice, setSavedAnotherNotice] = useState(false);

  const { backdropRef, sheetRef, handleProps, sheetProps } = useSwipeToDismiss({
    isOpen: open,
    onClose,
    disabled: submitting || Boolean(dupState),
  });

  if (!open) return null;

  const handleTypeSwitch = (next: TransactionType) => {
    setType(next);
    if (next === 'transfer') {
      if (toAccount === account) {
        const alt = settings.accounts.find((a) => a !== account);
        if (alt) setToAccount(alt);
      }
      if (!title.trim()) {
        setTitle(
          settings.language === 'bn' ? 'ওয়ালেট ট্রান্সফার' : 'Account Transfer'
        );
      }
      return;
    }
    const list = next === 'expense' ? settings.expenseCategories : settings.incomeCategories;
    if (!list.includes(category)) {
      setCategory(list[0] ?? (next === 'expense' ? 'Food' : 'Salary'));
    }
  };

  const handleQuickAdd = (delta: number) => {
    const current = parsedAmount ?? 0;
    setAmountExpr(String(current > 0 ? current + delta : delta));
  };

  const applyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setType(tpl.type);
    setTitle(settings.language === 'bn' ? tpl.titleBn : tpl.titleEn);
    setCategory(tpl.category);
    setAmountExpr(String(tpl.amount));
  };

  const persistEntry = async (addAnother: boolean, force = false) => {
    setError('');
    setSavedAnotherNotice(false);
    if (!title.trim()) {
      setError(settings.language === 'bn' ? 'শিরোনাম লিখুন।' : 'Please enter a title.');
      return;
    }
    if (!parsedAmount || parsedAmount <= 0) {
      setError(
        settings.language === 'bn'
          ? 'সঠিক পরিমাণ (0-এর বেশি) লিখুন।'
          : 'Please enter a valid amount greater than zero.'
      );
      return;
    }
    if (type === 'transfer' && account === toAccount) {
      setError(
        settings.language === 'bn'
          ? 'উৎস এবং গন্তব্য ওয়ালেট ভিন্ন হতে হবে।'
          : 'Source and destination accounts must be different.'
      );
      return;
    }
    if (!editing && type === 'transfer' && chargeRawTrimmed) {
      if (parsedChargeInput === null || parsedChargeInput < 0) {
        setError(
          settings.language === 'bn'
            ? 'সঠিক চার্জের পরিমাণ লিখুন (0 বা তার বেশি)।'
            : 'Please enter a valid charge amount (0 or greater).'
        );
        return;
      }
    }

    const bn = settings.language === 'bn';
    const userNote = note.trim();
    const hasTransferCharge = !editing && type === 'transfer' && computedCharge > 0;
    const formattedCharge = hasTransferCharge
      ? formatPreviewMoney(computedCharge)
      : '';
    const transferFeeTag = hasTransferCharge
      ? bn
        ? `চার্জ: ${formattedCharge}`
        : `Charge: ${formattedCharge}`
      : '';
    const finalNote = transferFeeTag
      ? (userNote ? `${userNote} | ${transferFeeTag}` : transferFeeTag).slice(0, 500)
      : userNote;

    const payload: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'> = {
      title: title.trim(),
      amount: parsedAmount,
      type,
      category: type === 'transfer' ? 'Transfer' : category,
      account,
      ...(type === 'transfer' ? { toAccount } : {}),
      date,
      note: finalNote,
    };

    const chargePayload: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'> | null =
      hasTransferCharge
        ? {
            title: (bn
              ? `${translateAccount(account, 'bn')} → ${translateAccount(toAccount, 'bn')} চার্জ`
              : `${translateAccount(account, 'en')} → ${translateAccount(toAccount, 'en')} Charge`
            ).slice(0, 140),
            amount: computedCharge,
            type: 'expense',
            category: TRANSFER_CHARGE_CATEGORY,
            account,
            date,
            note: (bn
              ? `${formatPreviewMoney(parsedAmount)} ট্রান্সফারের চার্জ${userNote ? ` · ${userNote}` : ''}`
              : `Transfer charge on ${formatPreviewMoney(parsedAmount)}${userNote ? ` · ${userNote}` : ''}`
            ).slice(0, 500),
          }
        : null;

    if (!editing && !force) {
      const dup = findDuplicateTransactions(
        {
          title: payload.title,
          amount: payload.amount,
          type: payload.type,
          category: payload.category,
          account: payload.account,
          toAccount: payload.toAccount,
          date: payload.date,
        },
        dupSource
      );
      if (dup) {
        setDupState({
          candidate: {
            title: payload.title,
            amount: payload.amount,
            type: payload.type,
            category: payload.category,
            account: payload.account,
            toAccount: payload.toAccount,
            date: payload.date,
          },
          result: dup,
          addAnother,
        });
        return;
      }
    }

    setSubmitting(true);
    let transferSaved = false;
    try {
      if (editing) {
        await onUpdate(editing.id, payload);
      } else {
        await onCreate(payload);
        transferSaved = true;
        if (chargePayload) {
          await onCreate(chargePayload);
        }
      }
      await onSaved();
      setDupState(null);
      if (addAnother && !editing) {
        setAmountExpr('');
        setChargeExpr('');
        setTitle(
          type === 'transfer'
            ? settings.language === 'bn'
              ? 'ওয়ালেট ট্রান্সফার'
              : 'Account Transfer'
            : ''
        );
        setNote('');
        setSavedAnotherNotice(true);
        const amountEl = document.getElementById('tx-amount');
        if (amountEl) amountEl.focus();
      } else {
        onClose();
      }
    } catch (err) {
      if (transferSaved && chargePayload) {
        await onSaved().catch(() => undefined);
        setError(
          bn
            ? 'ট্রান্সফার সেভ হয়েছে, কিন্তু চার্জ এন্ট্রি সেভ করা যায়নি। অনুগ্রহ করে চার্জটি আলাদা খরচ হিসেবে যোগ করুন।'
            : 'Transfer saved, but the charge entry failed to save. Please log the charge separately as an expense.'
        );
      } else {
        setError(err instanceof Error ? err.message : 'Failed to save entry');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await persistEntry(false);
  };

  const handleDelete = async () => {
    if (!editing) return;
    setSubmitting(true);
    try {
      await onDelete(editing.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete entry');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDuplicate = async () => {
    if (!editing) return;
    if (!title.trim() || !parsedAmount || parsedAmount <= 0) return;
    if (type === 'transfer' && account === toAccount) return;
    setSubmitting(true);
    try {
      await onCreate({
        title: title.trim(),
        amount: parsedAmount,
        type,
        category: type === 'transfer' ? 'Transfer' : category,
        account,
        ...(type === 'transfer' ? { toAccount } : {}),
        date: getTodayDate(),
        note: note.trim(),
      });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to duplicate entry');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      ref={backdropRef}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/55 p-0 sm:p-4 animate-backdrop-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-modal-title"
    >
      <div
        ref={sheetRef}
        {...sheetProps}
        className="w-full max-w-lg max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/90 dark:border-[#163948] surface-elevated overflow-hidden pb-safe animate-sheet-up sm:animate-modal-in"
      >
        <div {...handleProps} className="touch-none shrink-0">
          <div
            className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden"
            aria-hidden="true"
          />
          <div className="flex items-center justify-between px-5 sm:px-6 py-3.5 sm:py-4 border-b border-slate-200/80 dark:border-[#163948]">
            <h2
              id="tx-modal-title"
              className="text-base font-semibold text-slate-900 dark:text-slate-100"
            >
              {editing ? t.editEntry : t.addEntry}
            </h2>
            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          className="p-5 sm:p-6 space-y-4 flex-1 min-h-0 overflow-y-auto overscroll-contain"
        >
          {/* 3-way Type segmented toggle */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            <button
              type="button"
              onClick={() => handleTypeSwitch('expense')}
              className={`min-h-[40px] py-2 px-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                type === 'expense'
                  ? 'bg-white dark:bg-slate-900 text-rose-700 dark:text-rose-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.expense}
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('income')}
              className={`min-h-[40px] py-2 px-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                type === 'income'
                  ? 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.income}
            </button>
            <button
              type="button"
              onClick={() => handleTypeSwitch('transfer')}
              className={`min-h-[40px] py-2 px-2 rounded-md text-xs sm:text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                type === 'transfer'
                  ? 'bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              {t.transfer}
            </button>
          </div>

          {/* Quick 1-tap Templates (only when adding new expense) */}
          {!editing && type === 'expense' && (
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5">
                {t.quickTemplatesLabel}
              </p>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.titleEn}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 hover:border-teal-300 dark:hover:border-teal-700 active:scale-[0.97] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {settings.language === 'bn' ? tpl.titleBn : tpl.titleEn} ·{' '}
                    <span className="font-mono tabular-nums">
                      {symbol}
                      {tpl.amount}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Amount input with safe inline calculator */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="tx-amount"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                {t.fieldAmount}
              </label>
              {hasOperator && parsedAmount !== null ? (
                <span className="text-xs font-mono tabular-nums font-medium text-teal-700 dark:text-teal-400">
                  {t.calcResultLabel} = {formatMoney(parsedAmount, settings.currency)}
                </span>
              ) : (
                <span className="text-[11px] font-sans font-normal text-slate-400 dark:text-slate-500">
                  {settings.language === 'bn'
                    ? 'হিসাব লিখতে পারেন: 120+80'
                    : 'Math works: 120+80'}
                </span>
              )}
            </div>
            <div className="relative">
              <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-xl font-medium text-slate-400 dark:text-slate-500 font-mono">
                {symbol}
              </span>
              <input
                id="tx-amount"
                type="text"
                inputMode="text"
                autoFocus
                value={formatDigitsForLanguage(amountExpr, settings.language)}
                onChange={(e) => setAmountExpr(normalizeMathExpression(e.target.value))}
                placeholder="0"
                className={`w-full pl-10 ${amountExpr ? 'pr-11' : 'pr-4'} py-3 text-2xl font-mono tabular-nums font-semibold rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:font-mono placeholder:font-normal placeholder:tracking-normal placeholder:text-slate-400/65 dark:placeholder:text-slate-500/80 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-500/25 focus-visible:shadow-none transition-colors`}
              />
              {amountExpr && (
                <button
                  type="button"
                  onClick={() => setAmountExpr('')}
                  aria-label={settings.language === 'bn' ? 'মুছুন' : 'Clear amount'}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {QUICK_AMOUNTS.map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => handleQuickAdd(val)}
                  className="min-h-[34px] px-2.5 py-1 text-xs font-mono tabular-nums rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 active:scale-[0.97] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  +{symbol}
                  {formatDigitsForLanguage(val.toLocaleString(), settings.language)}
                </button>
              ))}
            </div>
          </div>

          {/* Title */}
          <div>
            <label
              htmlFor="tx-title"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              {t.fieldTitle}
            </label>
            <input
              id="tx-title"
              type="text"
              maxLength={140}
              value={title}
              onChange={(e) => {
                const nextTitle = e.target.value;
                setTitle(nextTitle);
                if (!editing && !categoryTouched && type !== 'transfer' && nextTitle.trim().length >= 3) {
                  const matched = matchCategoryRule(
                    nextTitle,
                    type,
                    loadCategoryRules(),
                    categoryList
                  );
                  if (matched) setCategory(matched.category);
                }
              }}
              placeholder={t.fieldTitlePlaceholder}
              className="w-full min-h-[42px] px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 dark:focus:border-teal-500 focus:outline-none transition-colors"
            />
            {smartTitleSuggestions.length > 0 && (
              <div className="flex items-center gap-1.5 mt-2 overflow-x-auto pb-0.5 no-scrollbar">
                <span className="text-[11px] text-slate-400 dark:text-slate-500 shrink-0">
                  {settings.language === 'bn' ? 'সাম্প্রতিক:' : 'Recent:'}
                </span>
                {smartTitleSuggestions.map((s) => (
                  <button
                    key={`${s.title}-${s.category}`}
                    type="button"
                    onClick={() => {
                      setTitle(s.title);
                      if (categoryList.includes(s.category)) {
                        setCategory(s.category);
                        setCategoryTouched(true);
                      }
                      if (settings.accounts.includes(s.account)) setAccount(s.account);
                      if (!amountExpr.trim()) setAmountExpr(String(s.amount));
                    }}
                    className="px-2 py-1 text-[11px] rounded-md border border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 hover:border-teal-300 dark:hover:border-teal-700 whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    {s.title}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Account / Category or From / To Transfer */}
          {type === 'transfer' ? (
            <div className="space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="tx-from"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    {t.fromAccount}
                  </label>
                  <select
                    id="tx-from"
                    value={account}
                    onChange={(e) => setAccount(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                  >
                    {accountOptions.map((acc) => (
                      <option key={acc} value={acc}>
                        {optionLabel(acc)}
                      </option>
                    ))}
                  </select>
                  {currentAccountBal !== null && (
                    <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {settings.language === 'bn' ? 'আছে:' : 'Avail:'}{' '}
                      <span className={currentAccountBal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300'}>
                        {privacyMode ? '••••' : formatPreviewMoney(currentAccountBal)}
                      </span>
                      {effectiveEditDelta !== null && (
                        <span className={effectiveEditDelta < 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                          {' → '}{privacyMode ? '••••' : formatPreviewMoney(effectiveEditDelta)}
                        </span>
                      )}
                    </p>
                  )}
                </div>
                <div>
                  <label
                    htmlFor="tx-to"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    {t.toAccount}
                  </label>
                  <select
                    id="tx-to"
                    value={toAccount}
                    onChange={(e) => setToAccount(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                  >
                    {toAccountOptions.map((acc) => (
                      <option key={acc} value={acc}>
                        {optionLabel(acc)}
                      </option>
                    ))}
                  </select>
                  {currentToBal !== null && (
                    <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {settings.language === 'bn' ? 'আছে:' : 'Avail:'}{' '}
                      <span className="text-slate-700 dark:text-slate-300">
                        {privacyMode ? '••••' : formatPreviewMoney(currentToBal)}
                      </span>
                      {projectedToBal !== null && account !== toAccount && (
                        <span className="text-emerald-700 dark:text-emerald-400 font-semibold">
                          {' → '}{privacyMode ? '••••' : formatPreviewMoney(projectedToBal)}
                        </span>
                      )}
                    </p>
                  )}
                </div>
              </div>

              {/* Simple manual transfer charge input (new transfers only) */}
              {!editing && (
                <div className="pt-1">
                  <label
                    htmlFor="tx-charge"
                    className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    {settings.language === 'bn'
                      ? 'ট্রান্সফার চার্জ (ঐচ্ছিক)'
                      : 'Transfer Charge (Optional)'}
                  </label>
                  <div className="relative">
                    <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm font-medium font-mono text-slate-400 dark:text-slate-500">
                      {symbol}
                    </span>
                    <input
                      id="tx-charge"
                      type="text"
                      inputMode="decimal"
                      value={formatDigitsForLanguage(chargeExpr, settings.language)}
                      onChange={(e) => setChargeExpr(normalizeMathExpression(e.target.value))}
                      placeholder="0"
                      className={`w-full min-h-[42px] pl-8 ${chargeExpr ? 'pr-10' : 'pr-3.5'} py-2.5 text-sm font-mono tabular-nums rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none`}
                    />
                    {chargeExpr && (
                      <button
                        type="button"
                        onClick={() => setChargeExpr('')}
                        aria-label={settings.language === 'bn' ? 'চার্জ মুছুন' : 'Clear charge'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                  {computedCharge > 0 && parsedAmount && parsedAmount > 0 && (
                    <p className="mt-1.5 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {settings.language === 'bn'
                        ? `${translateAccount(account, 'bn')} থেকে কাটা হবে ${privacyMode ? '••••' : formatPreviewMoney(parsedAmount + computedCharge)} (চার্জ ${privacyMode ? '••••' : formatPreviewMoney(computedCharge)} আলাদা খরচ হিসেবে যুক্ত হবে)`
                        : `Debits ${privacyMode ? '••••' : formatPreviewMoney(parsedAmount + computedCharge)} from ${translateAccount(account, 'en')} (${privacyMode ? '••••' : formatPreviewMoney(computedCharge)} logged as expense)`}
                    </p>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label
                  htmlFor="tx-category"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  {t.fieldCategory}
                </label>
                <select
                  id="tx-category"
                  value={category}
                  onChange={(e) => {
                    setCategory(e.target.value);
                    setCategoryTouched(true);
                  }}
                  className="w-full min-h-[42px] px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                >
                  {categoryList.map((cat) => (
                    <option key={cat} value={cat}>
                      {translateCategory(cat, settings.language)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label
                  htmlFor="tx-account"
                  className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
                >
                  {t.fieldAccount}
                </label>
                <select
                  id="tx-account"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                >
                  {accountOptions.map((acc) => (
                    <option key={acc} value={acc}>
                      {optionLabel(acc)}
                    </option>
                  ))}
                </select>
                {currentAccountBal !== null && (
                  <p className="mt-1 text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    {settings.language === 'bn' ? 'বর্তমান ব্যালেন্স:' : 'Available:'}{' '}
                    <span className={currentAccountBal < 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-700 dark:text-slate-300'}>
                      {privacyMode ? '••••' : formatMoney(currentAccountBal, settings.currency, { decimals: 0 })}
                    </span>
                    {effectiveEditDelta !== null && (
                      <span className={effectiveEditDelta < 0 ? 'text-rose-600 dark:text-rose-400 font-semibold' : 'text-emerald-700 dark:text-emerald-400 font-semibold'}>
                        {' → '}{privacyMode ? '••••' : formatMoney(effectiveEditDelta, settings.currency, { decimals: 0 })}
                      </span>
                    )}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Date */}
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="tx-date"
                className="block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                {t.fieldDate}
              </label>
              <div className="flex items-center gap-1">
                {(
                  [
                    { offset: 0, label: settings.language === 'bn' ? 'আজ' : 'Today' },
                    { offset: -1, label: settings.language === 'bn' ? 'গতকাল' : 'Yesterday' },
                    { offset: -2, label: settings.language === 'bn' ? '2 দিন আগে' : '2d ago' },
                  ] as const
                ).map((dOpt) => {
                  const target = getRelativeDate(dOpt.offset);
                  const active = date === target;
                  return (
                    <button
                      key={dOpt.offset}
                      type="button"
                      onClick={() => setDate(target)}
                      className={`px-2 py-0.5 text-[11px] rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                        active
                          ? 'bg-teal-50 dark:bg-teal-950/70 text-teal-800 dark:text-teal-300 border border-teal-200 dark:border-teal-800'
                          : 'text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 border border-transparent'
                      }`}
                    >
                      {dOpt.label}
                    </button>
                  );
                })}
              </div>
            </div>
            <DateInput
              id="tx-date"
              value={date}
              onChange={setDate}
              className="w-full min-h-[42px] px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
            />
          </div>

          {/* Note */}
          <div>
            <label
              htmlFor="tx-note"
              className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5"
            >
              {t.fieldNote}
            </label>
            <textarea
              id="tx-note"
              rows={2}
              maxLength={500}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t.fieldNotePlaceholder}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none resize-none"
            />
          </div>

          {savedAnotherNotice && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-lg px-3.5 py-2">
              {settings.language === 'bn'
                ? 'সংরক্ষিত হয়েছে — পরবর্তী এন্ট্রি লিখুন।'
                : 'Saved — ready for your next entry.'}
            </p>
          )}

          {error && (
            <p className="text-sm text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-lg px-3.5 py-2">
              {error}
            </p>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-[#163948]">
            {editing ? (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDelete}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 text-sm font-medium text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.delete}</span>
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDuplicate}
                  title={t.duplicateEntry}
                  className="inline-flex items-center gap-1.5 min-h-[42px] px-3 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                >
                  <Copy className="w-4 h-4" />
                  <span className="hidden sm:inline">{t.duplicateEntry}</span>
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={submitting}
                onClick={() => void persistEntry(true)}
                className="min-h-[42px] px-3.5 py-2 text-xs sm:text-sm font-medium text-teal-800 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/50 border border-teal-200/80 dark:border-teal-800/80 hover:bg-teal-100 dark:hover:bg-teal-900/50 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              >
                {settings.language === 'bn' ? 'সংরক্ষণ ও আরও' : 'Save & Add Another'}
              </button>
            )}
            <div className="flex items-center gap-2 ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[42px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl shadow-xs active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
              >
                {t.save}
              </button>
            </div>
          </div>
        </form>
      </div>

      <DuplicateAlertModal
        open={Boolean(dupState)}
        settings={settings}
        privacyMode={privacyMode}
        candidate={dupState?.candidate}
        result={dupState?.result}
        submitting={submitting}
        onCancel={() => {
          setDupState(null);
          onClose();
        }}
        onModify={() => {
          setDupState(null);
          const amountEl = document.getElementById('tx-amount');
          if (amountEl) amountEl.focus();
        }}
        onForceAdd={() => {
          if (dupState) void persistEntry(dupState.addAnother, true);
        }}
      />
    </div>
  );
}
