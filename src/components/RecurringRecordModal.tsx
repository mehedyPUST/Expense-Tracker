'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, CalendarArrowUp, Check, X } from 'lucide-react';
import type {
  AppSettings,
  RecurringRule,
  Transaction,
  WalletBalance,
} from '../types';
import { COPY, translateCategory } from '../lib/i18n';
import { formatMoney, formatShortDate, getCurrencySymbol } from '../lib/format';
import { advanceDueDate } from '../lib/analytics';
import { buildBalanceMap, formatAccountOptionLabel } from '../lib/wallets';
import {
  findDuplicateTransactions,
  type DuplicateTxCandidate,
  type DuplicateTxResult,
} from '../lib/duplicates';
import { DateInput } from './DateInput';
import { NumericInput } from './NumericInput';
import { DuplicateAlertModal } from './DuplicateAlertModal';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';

export interface RecurringRecordOverrides {
  account: string;
  amount: number;
  date: string;
  title: string;
  note: string;
}

interface RecurringRecordModalProps {
  rule: RecurringRule | null;
  settings: AppSettings;
  walletBalances?: WalletBalance[];
  allTransactions?: Transaction[];
  privacyMode?: boolean;
  onClose: () => void;
  onConfirm: (id: string, overrides: RecurringRecordOverrides) => Promise<void>;
}

export function RecurringRecordModal({
  rule,
  settings,
  walletBalances = [],
  allTransactions = [],
  privacyMode = false,
  onClose,
  onConfirm,
}: RecurringRecordModalProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const symbol = getCurrencySymbol(settings.currency);
  const numCls = 'font-mono tabular-nums';

  const [mounted, setMounted] = useState(false);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [account, setAccount] = useState('');
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const [dupState, setDupState] = useState<{
    candidate: DuplicateTxCandidate;
    result: DuplicateTxResult;
    payload: RecurringRecordOverrides;
  } | null>(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!rule) return;
    setTitle(rule.title);
    setAmount(String(rule.amount));
    setAccount(
      settings.accounts.includes(rule.account)
        ? rule.account
        : settings.accounts[0] ?? rule.account
    );
    setDate(rule.nextDueDate);
    setNote(`Recurring (${rule.frequency})`);
    setError('');
    setDupState(null);
  }, [rule, settings.accounts]);

  useEffect(() => {
    if (!rule || dupState) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [rule, dupState, submitting, onClose]);

  const balanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);
  const accountOptions = useMemo(() => {
    if (rule && !settings.accounts.includes(rule.account)) {
      return [...settings.accounts, rule.account];
    }
    return settings.accounts;
  }, [settings.accounts, rule]);

  const parsedAmount = Number(amount);
  const currentBal = balanceMap.has(account) ? (balanceMap.get(account) ?? 0) : null;
  const projectedBal =
    rule && currentBal !== null && Number.isFinite(parsedAmount) && parsedAmount > 0
      ? Math.round(
          (rule.type === 'income'
            ? currentBal + parsedAmount
            : currentBal - parsedAmount) * 100
        ) / 100
      : null;

  const liveDup = useMemo(() => {
    if (!rule || !date) return null;
    const safeTitle = title.trim();
    const safeAmount = Number(amount);
    if (!safeTitle || !Number.isFinite(safeAmount) || safeAmount <= 0) return null;
    return findDuplicateTransactions(
      {
        title: safeTitle,
        amount: Math.round(safeAmount * 100) / 100,
        type: rule.type,
        category: rule.category,
        account,
        date,
      },
      allTransactions,
      {
        periodMode: rule.frequency,
        matchLooseTitle: true,
      }
    );
  }, [rule, title, amount, account, date, allTransactions]);

  const nextScheduleDate = useMemo(
    () => (rule ? advanceDueDate(rule.nextDueDate, rule.frequency) : ''),
    [rule]
  );

  const { backdropRef, sheetRef, handleProps, sheetProps } = useSwipeToDismiss({
    isOpen: Boolean(rule),
    onClose,
    disabled: submitting || Boolean(dupState),
  });

  if (!mounted || !rule) return null;

  const commitRecord = async (payload: RecurringRecordOverrides) => {
    setSubmitting(true);
    setError('');
    try {
      await onConfirm(rule.id, payload);
      setDupState(null);
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
            ? 'লেনদেন যুক্ত করা যায়নি।'
            : 'Failed to record transaction.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const safeTitle = title.trim();
    const safeAmount = Number(amount);
    if (!safeTitle) {
      setError(bn ? 'শিরোনাম লিখুন।' : 'Please enter a title.');
      return;
    }
    if (!Number.isFinite(safeAmount) || safeAmount <= 0) {
      setError(
        bn
          ? 'সঠিক পরিমাণ (0-এর বেশি) লিখুন।'
          : 'Please enter a valid amount greater than zero.'
      );
      return;
    }
    if (!date) {
      setError(bn ? 'তারিখ নির্বাচন করুন।' : 'Please select a date.');
      return;
    }

    const payload: RecurringRecordOverrides = {
      title: safeTitle,
      amount: Math.round(safeAmount * 100) / 100,
      account,
      date,
      note: note.trim(),
    };

    const candidate: DuplicateTxCandidate = {
      title: payload.title,
      amount: payload.amount,
      type: rule.type,
      category: rule.category,
      account: payload.account,
      date: payload.date,
    };

    const dup = findDuplicateTransactions(candidate, allTransactions, {
      periodMode: rule.frequency,
      matchLooseTitle: true,
    });

    if (dup) {
      setDupState({ candidate, result: dup, payload });
      return;
    }

    await commitRecord(payload);
  };

  return (
    <>
      {createPortal(
        <div
          ref={backdropRef}
          className="fixed inset-0 z-[75] flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 animate-backdrop-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !submitting) onClose();
          }}
          role="dialog"
          aria-modal="true"
          aria-labelledby="rec-record-title"
        >
          <div
            ref={sheetRef}
            {...sheetProps}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/90 dark:border-[#163948] surface-elevated overflow-hidden pb-safe animate-sheet-up sm:animate-modal-in overscroll-contain"
          >
            <div {...handleProps} className="touch-none shrink-0">
              <div
                className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden"
                aria-hidden="true"
              />
              <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-100 dark:border-[#163948]">
                <div className="min-w-0">
                  <h2
                    id="rec-record-title"
                    className="text-base font-bold text-slate-900 dark:text-slate-100 truncate"
                  >
                    {bn ? 'নিয়মিত বিল / আয় যুক্ত করুন' : 'Confirm & Record Schedule'}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                    {translateCategory(rule.category, settings.language)} ·{' '}
                    {rule.type === 'income' ? t.income : t.expense}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#082b39] cursor-pointer shrink-0"
                  aria-label={t.close}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <form onSubmit={handleSubmit} className="p-5 space-y-4">
              {liveDup && (
                <div className="flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-800/60 text-amber-900 dark:text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0 leading-relaxed">
                    <p className="font-semibold">
                      {bn ? 'সতর্কতা: একই চক্রে মিল থাকা লেনদেন আছে' : 'Heads up: matching entry already exists'}
                    </p>
                    <p className="text-[11px] opacity-90 mt-0.5 truncate">
                      {liveDup.matches[0].title} ·{' '}
                      <span className={numCls}>
                        {privacyMode
                          ? '••••'
                          : formatMoney(liveDup.matches[0].amount, settings.currency, { decimals: 0 })}
                      </span>{' '}
                      · <span className={numCls}>{formatShortDate(liveDup.matches[0].date, settings.language)}</span>
                    </p>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {t.fieldTitle}
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.fieldAmount} ({symbol})
                  </label>
                  <NumericInput
                    language={settings.language}
                    required
                    value={amount}
                    onValueChange={setAmount}
                    className={`w-full min-h-[42px] px-3.5 py-2 text-sm font-semibold rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none ${numCls}`}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.fieldDate}
                  </label>
                  <DateInput
                    value={date}
                    required
                    onChange={setDate}
                    className={`w-full min-h-[42px] px-3 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 ${numCls}`}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {bn ? 'টাকার সোর্স (পরিবর্তন করতে পারেন)' : 'Source of Money (Wallet / Bank / MFS)'}
                </label>
                <select
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                >
                  {accountOptions.map((acc) => (
                    <option key={acc} value={acc} className="bg-white dark:bg-[#001e2b]">
                      {formatAccountOptionLabel(acc, balanceMap, settings, privacyMode)}
                    </option>
                  ))}
                </select>
                {currentBal !== null && (
                  <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                    {bn ? 'বর্তমান ব্যালেন্স:' : 'Available:'}{' '}
                    <span
                      className={`${numCls} ${
                        currentBal < 0
                          ? 'text-rose-600 dark:text-rose-400'
                          : 'text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {privacyMode
                        ? '••••'
                        : formatMoney(currentBal, settings.currency, { decimals: 0 })}
                    </span>
                    {projectedBal !== null && (
                      <span
                        className={`${numCls} ${
                          projectedBal < 0
                            ? 'text-rose-600 dark:text-rose-400 font-semibold'
                            : 'text-emerald-700 dark:text-emerald-400 font-semibold'
                        }`}
                      >
                        {' → '}
                        {privacyMode
                          ? '••••'
                          : formatMoney(projectedBal, settings.currency, { decimals: 0 })}
                      </span>
                    )}
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  {t.fieldNote}
                </label>
                <input
                  type="text"
                  maxLength={500}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                />
              </div>

              {nextScheduleDate && (
                <div className="flex items-center gap-2 text-[11.5px] text-slate-500 dark:text-slate-400">
                  <CalendarArrowUp className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span>
                    {bn ? 'যুক্ত হলে পরবর্তী নির্ধারিত তারিখ হবে:' : 'Next due date will advance to:'}{' '}
                    <span className={`font-semibold text-slate-700 dark:text-slate-200 ${numCls}`}>
                      {formatShortDate(nextScheduleDate, settings.language)}
                    </span>
                  </span>
                </div>
              )}

              {error && (
                <p className="text-xs text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl px-3.5 py-2">
                  {error}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-[#163948]">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-xl cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 text-sm font-bold text-white dark:text-[#001118] classic:text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl cursor-pointer disabled:opacity-50"
                >
                  <Check className="w-4 h-4" />
                  {submitting
                    ? bn
                      ? 'যুক্ত হচ্ছে...'
                      : 'Recording...'
                    : bn
                      ? 'যুক্ত করুন'
                      : 'Record Now'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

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
        }}
        onForceAdd={() => {
          if (dupState) void commitRecord(dupState.payload);
        }}
      />
    </>
  );
}
