'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  MapPin,
  Plus,
  Repeat,
  ShieldCheck,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CurrencyCode,
  Language,
  RecurringFrequency,
  RecurringRule,
  WalletBalance,
} from '../types';
import { translateAccount, translateCategory } from '../lib/i18n';
import { formatMoney, getCurrencySymbol } from '../lib/format';
import { formatDigitsForLanguage } from '../lib/digits';
import {
  buildBalanceMap,
  getWalletMeta,
  MAX_ACCOUNTS,
  WALLET_PRESET_GROUPS,
} from '../lib/wallets';
import {
  BASIC_ADDRESS_SUGGESTIONS,
  computeMonthlyEquivalent,
  getDefaultNextMonthFirstDate,
  INCOME_SOURCE_PRESETS,
  RECURRING_EXPENSE_PRESETS,
} from '../lib/onboarding';
import { NumericInput } from './NumericInput';
import { DateInput } from './DateInput';
import type { WalletAdjustment } from './WalletManagerModal';

export interface OnboardingRecurringDraft {
  tempId: string;
  presetKey?: string;
  title: string;
  amount: string;
  category: string;
  account: string;
  frequency: RecurringFrequency;
  nextDueDate: string;
}

export interface OnboardingCompletePayload {
  settingsPatch: Partial<AppSettings>;
  walletAdjustments: WalletAdjustment[];
  newRecurring: Array<Omit<RecurringRule, 'id' | 'lastRecordedAt'>>;
  skippedAll: boolean;
}

interface OnboardingWizardProps {
  open: boolean;
  mode?: 'first-run' | 'edit';
  settings: AppSettings;
  walletBalances: WalletBalance[];
  existingRecurring: RecurringRule[];
  onChangeLanguage?: (lang: Language) => void;
  onComplete: (payload: OnboardingCompletePayload) => Promise<void>;
  onSkipAll: () => Promise<void>;
  onClose?: () => void;
}

const CURRENCIES: Array<{ code: CurrencyCode; label: string }> = [
  { code: 'BDT', label: 'BDT (৳)' },
  { code: 'USD', label: 'USD ($)' },
  { code: 'EUR', label: 'EUR (€)' },
  { code: 'GBP', label: 'GBP (£)' },
  { code: 'INR', label: 'INR (₹)' },
];

const TOTAL_STEPS = 4;

function formatPlainValue(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

let tempCounter = 0;
function nextTempId(): string {
  tempCounter += 1;
  return `onb_rec_${tempCounter}`;
}

export function OnboardingWizard({
  open,
  mode = 'first-run',
  settings,
  walletBalances,
  existingRecurring,
  onChangeLanguage,
  onComplete,
  onSkipAll,
  onClose,
}: OnboardingWizardProps) {
  const [mounted, setMounted] = useState(false);
  const [step, setStep] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Step 1: Basic profile & non-confidential address
  const [profileName, setProfileName] = useState('');
  const [basicAddress, setBasicAddress] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('BDT');
  const [language, setLanguage] = useState<Language>('bn');

  // Step 2: Sources of Income
  const [selectedIncomeSources, setSelectedIncomeSources] = useState<string[]>([]);
  const [customIncomeInput, setCustomIncomeInput] = useState('');
  const [monthlyIncomeGoal, setMonthlyIncomeGoal] = useState('');

  // Step 3: Sources of Money & Current Balances
  const [draftAccounts, setDraftAccounts] = useState<string[]>([]);
  const [draftBalances, setDraftBalances] = useState<Record<string, string>>({});
  const [newWalletName, setNewWalletName] = useState('');
  const [newWalletBalance, setNewWalletBalance] = useState('');

  // Step 4: Recurring Expenses
  const [recurringDrafts, setRecurringDrafts] = useState<OnboardingRecurringDraft[]>([]);

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentBalanceMap = useMemo(
    () => buildBalanceMap(walletBalances),
    [walletBalances]
  );

  useEffect(() => {
    if (!open) return;
    setStep(0);
    setError('');
    setProfileName(settings.profileName || '');
    setBasicAddress(settings.basicAddress || '');
    setCurrency(settings.currency);
    setLanguage(settings.language);
    setSelectedIncomeSources(
      settings.incomeCategories.length > 0 ? [...settings.incomeCategories] : ['Salary', 'Other']
    );
    setCustomIncomeInput('');
    setMonthlyIncomeGoal(
      settings.monthlyIncomeGoal > 0 ? formatPlainValue(settings.monthlyIncomeGoal) : ''
    );
    const accList =
      settings.accounts.length > 0 ? [...settings.accounts] : ['Hand Wallet', 'Cash', 'bKash', 'Bank'];
    const balMap: Record<string, string> = {};
    for (const acc of accList) {
      balMap[acc] = formatPlainValue(currentBalanceMap.get(acc) ?? 0);
    }
    setDraftAccounts(accList);
    setDraftBalances(balMap);
    setNewWalletName('');
    setNewWalletBalance('');
    setRecurringDrafts([]);
  }, [open, settings, currentBalanceMap]);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [open]);

  const totalLiquidPreview = useMemo(() => {
    let sum = 0;
    for (const acc of draftAccounts) {
      const raw = draftBalances[acc];
      const num = raw === '' || raw === '-' ? 0 : Number(raw);
      if (Number.isFinite(num)) sum += num;
    }
    return Math.round(sum * 100) / 100;
  }, [draftAccounts, draftBalances]);

  const totalMonthlyRecurringPreview = useMemo(() => {
    let sum = 0;
    for (const row of recurringDrafts) {
      const num = Number(row.amount);
      if (Number.isFinite(num) && num > 0) {
        sum += computeMonthlyEquivalent(num, row.frequency);
      }
    }
    return Math.round(sum * 100) / 100;
  }, [recurringDrafts]);

  const existingRecurringExpenseCount = useMemo(
    () => existingRecurring.filter((r) => r.type === 'expense').length,
    [existingRecurring]
  );

  if (!mounted || !open) return null;

  const bn = language === 'bn';
  const symbol = getCurrencySymbol(currency);

  const stepsMeta = [
    {
      id: 0,
      icon: MapPin,
      shortBn: 'ঠিকানা',
      shortEn: 'Address',
      titleBn: 'স্বাগতম! আপনার সাধারণ পরিচিতি',
      titleEn: 'Welcome! Your basic details',
      subtitleBn:
        'আপনার শহর বা এলাকা ও পছন্দের মুদ্রা সেট করুন। চাইলে যে কোনো ধাপ এড়িয়ে যেতে পারবেন।',
      subtitleEn:
        'Set your general area and preferred currency. Every step is optional and editable later.',
    },
    {
      id: 1,
      icon: Briefcase,
      shortBn: 'আয়ের উৎস',
      shortEn: 'Income',
      titleBn: 'আপনার আয়ের উৎসগুলো কী কী?',
      titleEn: 'What are your sources of income?',
      subtitleBn:
        'শুধু আয়ের সাধারণ ধরন বেছে নিন — প্রতিষ্ঠানের নাম বা কোনো গোপন তথ্য লাগবে না।',
      subtitleEn:
        'Pick general income categories only — no employer ID, tax number, or sensitive records needed.',
    },
    {
      id: 2,
      icon: Wallet,
      shortBn: 'ব্যালেন্স',
      shortEn: 'Balances',
      titleBn: 'কোথায় এখন কত টাকা আছে?',
      titleEn: 'Where is your money right now?',
      subtitleBn:
        'মানিব্যাগ, ব্যাংক বা মোবাইল ওয়ালেটের বর্তমান ব্যালেন্স লিখুন — সব ড্রপডাউনে লাইভ দেখাবে।',
      subtitleEn:
        'Add your cash, banks, or mobile wallets and their current balances for live tracking.',
    },
    {
      id: 3,
      icon: Repeat,
      shortBn: 'নিয়মিত খরচ',
      shortEn: 'Recurring',
      titleBn: 'মাসিক নিয়মিত খরচসমূহ',
      titleEn: 'Your recurring expenses',
      subtitleBn:
        'ভাড়া, বিল বা টিউশন ফি যোগ করে রাখুন — পরে প্রতি মাসে এক ক্লিকেই হিসাব যুক্ত করতে পারবেন।',
      subtitleEn:
        'Add regular bills like rent or utilities so you can record them in one tap each month.',
    },
  ];

  const activeMeta = stepsMeta[step];

  const handleLanguageSwitch = (nextLang: Language) => {
    setLanguage(nextLang);
    onChangeLanguage?.(nextLang);
  };

  // Step 2 helpers
  const toggleIncomeSource = (key: string) => {
    setError('');
    setSelectedIncomeSources((prev) => {
      if (prev.includes(key)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== key);
      }
      if (prev.length >= 40) return prev;
      return [...prev, key];
    });
  };

  const addCustomIncomeSource = () => {
    const trimmed = customIncomeInput.trim().slice(0, 64);
    if (!trimmed) return;
    if (selectedIncomeSources.some((i) => i.toLowerCase() === trimmed.toLowerCase())) {
      setCustomIncomeInput('');
      return;
    }
    if (selectedIncomeSources.length >= 40) return;
    setSelectedIncomeSources((prev) => [...prev, trimmed]);
    setCustomIncomeInput('');
  };

  // Step 3 helpers
  const addWalletSource = (rawName: string, initBal?: string) => {
    setError('');
    const trimmed = rawName.trim().slice(0, 64);
    if (!trimmed) return;
    if (draftAccounts.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setError(
        bn
          ? 'এই সোর্সটি ইতিমধ্যে আপনার তালিকায় আছে।'
          : 'This money source is already added.'
      );
      return;
    }
    if (draftAccounts.length >= MAX_ACCOUNTS) {
      setError(
        bn
          ? `সর্বোচ্চ ${formatDigitsForLanguage(MAX_ACCOUNTS, 'bn')}টি সোর্স যোগ করা যাবে।`
          : `You can add up to ${MAX_ACCOUNTS} sources.`
      );
      return;
    }
    const existingBal = currentBalanceMap.get(trimmed) ?? 0;
    const valStr =
      initBal && initBal.trim() !== '' && initBal.trim() !== '-'
        ? initBal.trim()
        : formatPlainValue(existingBal);
    setDraftAccounts((prev) => [...prev, trimmed]);
    setDraftBalances((prev) => ({ ...prev, [trimmed]: valStr }));
    setNewWalletName('');
    setNewWalletBalance('');
  };

  const removeWalletSource = (name: string) => {
    if (draftAccounts.length <= 1) return;
    setDraftAccounts((prev) => {
      const next = prev.filter((a) => a !== name);
      setRecurringDrafts((rows) =>
        rows.map((r) => (r.account === name ? { ...r, account: next[0] ?? 'Cash' } : r))
      );
      return next;
    });
    setDraftBalances((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  // Step 4 helpers
  const addRecurringPreset = (presetKey: string) => {
    const preset = RECURRING_EXPENSE_PRESETS.find((p) => p.key === presetKey);
    if (!preset) return;
    const defaultTitle = bn ? preset.titleBn : preset.titleEn;
    setRecurringDrafts((prev) => [
      ...prev,
      {
        tempId: nextTempId(),
        presetKey: preset.key,
        title: defaultTitle,
        amount: '',
        category: settings.expenseCategories.includes(preset.category)
          ? preset.category
          : settings.expenseCategories[0] ?? 'Utilities',
        account: draftAccounts[0] ?? 'Cash',
        frequency: preset.frequency,
        nextDueDate: getDefaultNextMonthFirstDate(),
      },
    ]);
  };

  const addBlankRecurring = () => {
    setRecurringDrafts((prev) => [
      ...prev,
      {
        tempId: nextTempId(),
        title: '',
        amount: '',
        category: settings.expenseCategories[0] ?? 'Utilities',
        account: draftAccounts[0] ?? 'Cash',
        frequency: 'monthly',
        nextDueDate: getDefaultNextMonthFirstDate(),
      },
    ]);
  };

  const updateRecurringDraft = (
    tempId: string,
    patch: Partial<OnboardingRecurringDraft>
  ) => {
    setRecurringDrafts((prev) =>
      prev.map((row) => (row.tempId === tempId ? { ...row, ...patch } : row))
    );
  };

  const removeRecurringDraft = (tempId: string) => {
    setRecurringDrafts((prev) => prev.filter((row) => row.tempId !== tempId));
  };

  const handleSkipAllClick = async () => {
    setError('');
    setSaving(true);
    try {
      await onSkipAll();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
            ? 'এড়িয়ে যাওয়া সম্ভব হয়নি। আবার চেষ্টা করুন।'
            : 'Could not skip setup. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleFinish = async () => {
    setError('');
    const cleanName = profileName.trim().slice(0, 120) || settings.profileName || 'Wafir User';
    const cleanAddress = basicAddress.trim().slice(0, 160);
    const parsedIncomeGoal = Number(monthlyIncomeGoal);
    const cleanGoal =
      Number.isFinite(parsedIncomeGoal) && parsedIncomeGoal >= 0
        ? Math.round(parsedIncomeGoal * 100) / 100
        : 0;
    const cleanIncomeCategories =
      selectedIncomeSources.length > 0
        ? selectedIncomeSources
        : [...settings.incomeCategories];
    const cleanAccounts =
      draftAccounts.length > 0 ? draftAccounts : [...settings.accounts];

    // Compute balance deltas so Opening Balance entries never distort income/expense KPIs
    const walletAdjustments: WalletAdjustment[] = [];
    for (const acc of cleanAccounts) {
      const raw = draftBalances[acc];
      if (raw === undefined || raw === '' || raw === '-') continue;
      const target = Number(raw);
      if (!Number.isFinite(target)) continue;
      const roundedTarget = Math.round(target * 100) / 100;
      const current = Math.round((currentBalanceMap.get(acc) ?? 0) * 100) / 100;
      const delta = Math.round((roundedTarget - current) * 100) / 100;
      if (Math.abs(delta) >= 0.01) {
        walletAdjustments.push({
          account: acc,
          currentBalance: current,
          targetBalance: roundedTarget,
          delta,
        });
      }
    }

    // Collect valid new recurring expense rows (skip completely empty rows politely)
    const newRecurring: Array<Omit<RecurringRule, 'id' | 'lastRecordedAt'>> = [];
    for (const row of recurringDrafts) {
      const title = row.title.trim().slice(0, 140);
      const amountNum = Number(row.amount);
      if (!title && (!row.amount || amountNum <= 0)) continue;
      if (!title || !Number.isFinite(amountNum) || amountNum <= 0) {
        setError(
          bn
            ? 'নিয়মিত খরচের প্রতিটি সারিতে নাম ও 0-এর বেশি পরিমাণ দিন, অথবা অপ্রয়োজনীয় সারি মুছে ফেলুন।'
            : 'Please enter both a title and amount above 0 for each recurring expense, or remove the incomplete row.'
        );
        return;
      }
      newRecurring.push({
        title,
        amount: Math.round(amountNum * 100) / 100,
        type: 'expense',
        category: row.category || 'Utilities',
        account: cleanAccounts.includes(row.account) ? row.account : cleanAccounts[0] ?? 'Cash',
        frequency: row.frequency,
        nextDueDate: row.nextDueDate || getDefaultNextMonthFirstDate(),
        active: true,
      });
    }

    setSaving(true);
    try {
      await onComplete({
        settingsPatch: {
          language,
          currency,
          profileName: cleanName,
          basicAddress: cleanAddress,
          monthlyIncomeGoal: cleanGoal,
          incomeCategories: cleanIncomeCategories,
          accounts: cleanAccounts,
          onboardingCompleted: true,
        },
        walletAdjustments,
        newRecurring,
        skippedAll: false,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
            ? 'তথ্য সংরক্ষণ করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।'
            : 'Could not save your setup. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleNext = () => {
    setError('');
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
    } else {
      void handleFinish();
    }
  };

  const handleSkipStep = () => {
    setError('');
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
    } else {
      void handleFinish();
    }
  };

  const handleBack = () => {
    setError('');
    if (step > 0) setStep((s) => s - 1);
  };

  const customIncomeItems = selectedIncomeSources.filter(
    (s) => !INCOME_SOURCE_PRESETS.some((p) => p.key === s)
  );

  return createPortal(
    <div
      className="fixed inset-0 z-[80] flex items-end sm:items-center justify-center bg-[#001822]/75 backdrop-blur-[2px] p-0 sm:p-5 animate-backdrop-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-title"
    >
      <div className="w-full max-w-3xl h-[100dvh] sm:h-auto sm:max-h-[90dvh] flex flex-col rounded-none sm:rounded-2xl bg-white dark:bg-[#001e2b] classic:bg-white border-0 sm:border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] surface-elevated overflow-hidden animate-sheet-up sm:animate-modal-in">
        {/* Top Bar: Brand, Language toggle, Skip / Close */}
        <div className="flex items-center justify-between gap-3 px-5 sm:px-7 py-4 border-b border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-emerald-700 dark:bg-[#00ed64] classic:bg-[#f85606] text-white dark:text-[#001118] classic:text-white flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="text-sm sm:text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap truncate">
              {bn ? 'ওয়াফির সেটআপ' : 'Wafir Setup'}
            </span>
            <span className="hidden sm:inline text-xs text-slate-400 dark:text-slate-500 font-mono tabular-nums whitespace-nowrap">
              · {formatDigitsForLanguage(step + 1, language)}/{formatDigitsForLanguage(TOTAL_STEPS, language)}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="flex items-center rounded-lg bg-slate-100 dark:bg-[#082b39] p-0.5">
              {(['bn', 'en'] as Language[]).map((langOption) => (
                <button
                  key={langOption}
                  type="button"
                  onClick={() => handleLanguageSwitch(langOption)}
                  className={`min-h-[30px] px-2.5 text-xs font-semibold rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                    language === langOption
                      ? 'bg-white dark:bg-[#001e2b] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {langOption === 'bn' ? 'বাংলা' : 'EN'}
                </button>
              ))}
            </div>

            {mode === 'edit' && onClose ? (
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors cursor-pointer"
                aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            ) : (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSkipAllClick()}
                className="min-h-[36px] px-3 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-lg transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {bn ? 'সব এড়িয়ে যান' : 'Skip all'}
              </button>
            )}
          </div>
        </div>

        {/* Clean 4-Step Progress Bar */}
        <div className="px-5 sm:px-7 py-3 bg-slate-50/75 dark:bg-[#001118]/55 classic:bg-[#fafafa] border-b border-slate-200/70 dark:border-[#163948] classic:border-[#e5e7eb] shrink-0">
          <ol className="grid grid-cols-4 gap-2 sm:gap-3" aria-label={bn ? 'সেটআপ ধাপ' : 'Setup steps'}>
            {stepsMeta.map((item, idx) => {
              const isCurrent = idx === step;
              const isDone = idx < step;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => {
                      setError('');
                      setStep(idx);
                    }}
                    className={`w-full flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2 text-left rounded-xl px-2 py-1.5 transition-colors cursor-pointer ${
                      isCurrent
                        ? 'text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00]'
                        : isDone
                          ? 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39]'
                          : 'text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-slate-300'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-mono tabular-nums font-bold shrink-0 border transition-colors ${
                        isCurrent
                          ? 'border-emerald-700 bg-emerald-700 text-white dark:border-[#00ed64] dark:bg-[#00ed64] dark:text-[#001118] classic:border-[#f85606] classic:bg-[#f85606] classic:text-white'
                          : isDone
                            ? 'border-emerald-600/40 bg-emerald-50 text-emerald-700 dark:border-emerald-500/40 dark:bg-emerald-950/50 dark:text-emerald-400 classic:border-[#f85606]/40 classic:bg-[#fff5ef] classic:text-[#f85606]'
                            : 'border-slate-300 dark:border-[#1c4657] text-slate-400 dark:text-slate-500'
                      }`}
                    >
                      {isDone ? <Check className="w-3.5 h-3.5" /> : formatDigitsForLanguage(idx + 1, language)}
                    </span>
                    <span className="text-[11px] sm:text-xs font-semibold truncate">
                      {bn ? item.shortBn : item.shortEn}
                    </span>
                  </button>
                  <div className="h-0.5 mt-1 rounded-full bg-slate-200/80 dark:bg-[#163948] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-opacity duration-200 ${
                        isCurrent || isDone
                          ? 'bg-emerald-600 dark:bg-[#00ed64] classic:bg-[#f85606] opacity-100'
                          : 'opacity-0'
                      }`}
                    />
                  </div>
                </li>
              );
            })}
          </ol>
        </div>

        {/* Scrollable Step Body */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-5 sm:px-7 py-6 space-y-6">
          {/* Step Heading */}
          <div className="space-y-1.5">
            <h2
              id="onboarding-title"
              className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-slate-50 [text-wrap:balance]"
            >
              {bn ? activeMeta.titleBn : activeMeta.titleEn}
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl">
              {bn ? activeMeta.subtitleBn : activeMeta.subtitleEn}
            </p>
          </div>

          {/* STEP 1: Basic Profile & Non-Confidential Address */}
          {step === 0 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="onb-name"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {bn ? 'আপনার নাম (ঐচ্ছিক)' : 'Your Name (Optional)'}
                  </label>
                  <input
                    id="onb-name"
                    type="text"
                    maxLength={120}
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    placeholder={bn ? 'যেমন: মেহেদী হাসান' : 'e.g. Mehedy Hasan'}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="onb-currency"
                    className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                  >
                    {bn ? 'পছন্দের মুদ্রা' : 'Preferred Currency'}
                  </label>
                  <select
                    id="onb-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                  >
                    {CURRENCIES.map((c) => (
                      <option key={c.code} value={c.code} className="bg-white dark:bg-[#001e2b]">
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="space-y-2">
                <label
                  htmlFor="onb-address"
                  className="block text-xs font-semibold text-slate-700 dark:text-slate-300"
                >
                  {bn
                    ? 'সাধারণ ঠিকানা — শুধু এলাকা, শহর বা দেশ (ঐচ্ছিক)'
                    : 'Basic Address — General Area, City, or Country (Optional)'}
                </label>
                <input
                  id="onb-address"
                  type="text"
                  maxLength={160}
                  value={basicAddress}
                  onChange={(e) => setBasicAddress(e.target.value)}
                  placeholder={
                    bn
                      ? 'যেমন: মিরপুর, ঢাকা বা চট্টগ্রাম'
                      : 'e.g. Mirpur, Dhaka or Chattogram'
                  }
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <span className="text-xs text-slate-400 dark:text-slate-500 mr-1">
                    {bn ? 'দ্রুত বাছাই:' : 'Quick pick:'}
                  </span>
                  {BASIC_ADDRESS_SUGGESTIONS[language].map((city) => {
                    const active = basicAddress.trim().toLowerCase() === city.toLowerCase();
                    return (
                      <button
                        key={city}
                        type="button"
                        onClick={() => setBasicAddress(city)}
                        className={`min-h-[32px] px-3 py-1 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-800 dark:border-[#00ed64] dark:bg-emerald-950/60 dark:text-[#00ed64] classic:border-[#f85606] classic:bg-[#fff5ef] classic:text-[#c43c00]'
                            : 'border-slate-200 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:border-emerald-400 dark:hover:border-emerald-500/60'
                        }`}
                      >
                        {city}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex items-start gap-3 pt-4 border-t border-slate-200/70 dark:border-[#163948] text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                <ShieldCheck className="w-4 h-4 text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606] shrink-0 mt-0.5" />
                <p>
                  {bn
                    ? 'আপনার গোপনীয়তা আমাদের অগ্রাধিকার। এখানে কখনোই বাসার পূর্ণ ঠিকানা, NID, পাসপোর্ট, ব্যাংক অ্যাকাউন্ট নম্বর বা কোনো গোপন তথ্য চাওয়া হবে না। পরে যে কোনো সময় সেটিংস থেকে পরিবর্তন করতে পারবেন।'
                    : 'Your privacy comes first. We never ask for your full home street address, national ID, bank account numbers, or any confidential information. You can edit or clear this anytime in Settings.'}
                </p>
              </div>
            </div>
          )}

          {/* STEP 2: Sources of Income */}
          {step === 1 && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {INCOME_SOURCE_PRESETS.map((preset) => {
                  const selected = selectedIncomeSources.includes(preset.key);
                  return (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => toggleIncomeSource(preset.key)}
                      aria-pressed={selected}
                      className={`min-h-[60px] flex items-start justify-between gap-2.5 p-3.5 rounded-xl border text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-emerald-600 bg-emerald-50/75 dark:border-[#00ed64]/70 dark:bg-emerald-950/40 classic:border-[#f85606] classic:bg-[#fff5ef]'
                          : 'border-slate-200 dark:border-[#163948] bg-white dark:bg-[#001118]/45 hover:border-slate-300 dark:hover:border-[#2b586b]'
                      }`}
                    >
                      <div className="min-w-0">
                        <p
                          className={`text-sm font-semibold truncate ${
                            selected
                              ? 'text-emerald-900 dark:text-[#00ed64] classic:text-[#c43c00]'
                              : 'text-slate-800 dark:text-slate-100'
                          }`}
                        >
                          {bn ? preset.labelBn : preset.labelEn}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                          {bn ? preset.hintBn : preset.hintEn}
                        </p>
                      </div>
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          selected
                            ? 'border-emerald-700 bg-emerald-700 text-white dark:border-[#00ed64] dark:bg-[#00ed64] dark:text-[#001118] classic:border-[#f85606] classic:bg-[#f85606] classic:text-white'
                            : 'border-slate-300 dark:border-[#1c4657]'
                        }`}
                      >
                        {selected && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                  );
                })}
              </div>

              {customIncomeItems.length > 0 && (
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    {bn ? 'আপনার কাস্টম উৎস:' : 'Custom sources:'}
                  </span>
                  {customIncomeItems.map((item) => (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleIncomeSource(item)}
                      className="inline-flex items-center gap-1.5 min-h-[32px] px-3 text-xs font-medium rounded-lg border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 cursor-pointer"
                    >
                      <span>{translateCategory(item, language)}</span>
                      <X className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-slate-200/70 dark:border-[#163948]">
                <div className="flex-1 flex gap-2">
                  <input
                    type="text"
                    maxLength={64}
                    value={customIncomeInput}
                    onChange={(e) => setCustomIncomeInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addCustomIncomeSource();
                      }
                    }}
                    placeholder={
                      bn ? 'অন্য কোনো আয়ের উৎস লিখুন...' : 'Add a custom income source...'
                    }
                    className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={addCustomIncomeSource}
                    disabled={!customIncomeInput.trim()}
                    className="inline-flex items-center gap-1.5 min-h-[42px] px-4 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-4 h-4" />
                    {bn ? 'যোগ' : 'Add'}
                  </button>
                </div>

                <div className="sm:w-56 relative">
                  <label htmlFor="onb-income-goal" className="sr-only">
                    {bn ? 'আনুমানিক মাসিক আয়ের লক্ষ্য' : 'Optional monthly income goal'}
                  </label>
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                    {symbol}
                  </span>
                  <NumericInput
                    id="onb-income-goal"
                    language={language}
                    value={monthlyIncomeGoal}
                    onValueChange={setMonthlyIncomeGoal}
                    placeholder={bn ? 'মাসিক লক্ষ্য (ঐচ্ছিক)' : 'Monthly goal (optional)'}
                    className="w-full min-h-[42px] pl-7 pr-3 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                  />
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {bn
                  ? `নির্বাচিত: ${formatDigitsForLanguage(selectedIncomeSources.length, 'bn')}টি আয়ের উৎস · পরে সেটিংস থেকে যে কোনো সময় যোগ বা বাদ দিতে পারবেন।`
                  : `Selected: ${selectedIncomeSources.length} income source${selectedIncomeSources.length === 1 ? '' : 's'} · Editable anytime under Settings.`}
              </p>
            </div>
          )}

          {/* STEP 3: Sources of Money & Current Balances */}
          {step === 2 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-[#163948]">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {bn ? 'মোট বর্তমান ব্যালেন্স (হাতে ও অ্যাকাউন্টে)' : 'Total current balance across sources'}
                </span>
                <span
                  className={`text-xl font-mono tabular-nums font-bold ${
                    totalLiquidPreview < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]'
                  }`}
                >
                  {formatMoney(totalLiquidPreview, currency, {
                    decimals: Math.abs(totalLiquidPreview) % 1 === 0 ? 0 : 2,
                  })}
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-[#163948] rounded-xl border border-slate-200/80 dark:border-[#163948] bg-white dark:bg-[#001118]/40 overflow-hidden">
                {draftAccounts.map((acc) => {
                  const meta = getWalletMeta(acc);
                  const Icon = meta.icon;
                  return (
                    <div
                      key={acc}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 px-4 py-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Icon className={`w-4 h-4 shrink-0 ${meta.accent}`} />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {translateAccount(acc, language)}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">
                            {bn ? meta.labelBn : meta.labelEn}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0 sm:w-52">
                        <div className="relative flex-1 min-w-0">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                            {symbol}
                          </span>
                          <NumericInput
                            language={language}
                            allowNegative
                            value={draftBalances[acc] ?? '0'}
                            onValueChange={(next) =>
                              setDraftBalances((prev) => ({ ...prev, [acc]: next }))
                            }
                            ariaLabel={`${translateAccount(acc, language)} ${bn ? 'ব্যালেন্স' : 'balance'}`}
                            placeholder="0"
                            className="w-full min-h-[40px] pl-7 pr-3 py-1.5 text-sm font-mono tabular-nums font-semibold text-right rounded-xl bg-slate-50 dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                          />
                        </div>
                        {draftAccounts.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removeWalletSource(acc)}
                            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                            aria-label={bn ? 'মুছে ফেলুন' : 'Remove'}
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Add custom money source */}
              <div className="space-y-3 pt-1">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    type="text"
                    maxLength={64}
                    value={newWalletName}
                    onChange={(e) => setNewWalletName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        addWalletSource(newWalletName, newWalletBalance);
                      }
                    }}
                    placeholder={
                      bn
                        ? 'নতুন সোর্স: যেমন হাতের মানিব্যাগ, ব্র্যাক ব্যাংক'
                        : 'New source: e.g. Hand Wallet, BRAC Bank'
                    }
                    className="sm:col-span-6 min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                  />
                  <div className="relative sm:col-span-4">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                      {symbol}
                    </span>
                    <NumericInput
                      language={language}
                      allowNegative
                      value={newWalletBalance}
                      onValueChange={setNewWalletBalance}
                      placeholder={bn ? 'বর্তমান টাকা' : 'Balance'}
                      className="w-full min-h-[42px] pl-7 pr-3 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                    />
                  </div>
                  <button
                    type="button"
                    disabled={!newWalletName.trim() || draftAccounts.length >= MAX_ACCOUNTS}
                    onClick={() => addWalletSource(newWalletName, newWalletBalance)}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 min-h-[42px] px-3 py-2 text-xs font-semibold rounded-xl border border-emerald-600/40 dark:border-emerald-400/40 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-800 dark:text-[#00ed64] classic:border-[#f85606]/40 classic:bg-[#fff5ef] classic:text-[#c43c00] hover:bg-emerald-100 dark:hover:bg-emerald-950/80 disabled:opacity-40 cursor-pointer whitespace-nowrap"
                  >
                    <Plus className="w-4 h-4" />
                    {bn ? 'যোগ' : 'Add'}
                  </button>
                </div>

                <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-[#163948]">
                  {WALLET_PRESET_GROUPS.map((group) => {
                    const available = group.items.filter(
                      (item) =>
                        !draftAccounts.some((a) => a.toLowerCase() === item.toLowerCase())
                    );
                    if (available.length === 0) return null;
                    return (
                      <div key={group.kind} className="space-y-1.5">
                        <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {bn ? group.labelBn : group.labelEn}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {available.map((preset) => (
                            <button
                              key={preset}
                              type="button"
                              disabled={draftAccounts.length >= MAX_ACCOUNTS}
                              onClick={() => addWalletSource(preset)}
                              className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 dark:hover:border-[#00ed64]/60 classic:hover:border-[#f85606]/60 cursor-pointer disabled:opacity-40"
                            >
                              <Plus className="w-3 h-3 shrink-0" />
                              <span>{translateAccount(preset, language)}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs text-slate-500 dark:text-slate-400">
                {bn
                  ? 'প্রাথমিক ব্যালেন্সগুলো "Opening Balance" হিসেবে সংরক্ষিত হয় — তাই মাসিক আয়-ব্যয়ের গ্রাফ ও রিপোর্ট সঠিক থাকে।'
                  : 'Starting balances are saved as Opening Balance entries so they never distort your monthly income/expense charts.'}
              </p>
            </div>
          )}

          {/* STEP 4: Recurring Expenses */}
          {step === 3 && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-slate-200/70 dark:border-[#163948]">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {bn
                    ? 'আনুমানিক মাসিক নিয়মিত খরচ (নতুন যোগ করা)'
                    : 'Estimated monthly recurring commitment (newly added)'}
                </span>
                <span className="text-xl font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                  {formatMoney(totalMonthlyRecurringPreview, currency, {
                    decimals: Math.abs(totalMonthlyRecurringPreview) % 1 === 0 ? 0 : 2,
                  })}
                </span>
              </div>

              {mode === 'edit' && existingRecurringExpenseCount > 0 && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {bn
                    ? `আপনার আগে থেকেই ${formatDigitsForLanguage(existingRecurringExpenseCount, 'bn')}টি নিয়মিত খরচ সেভ করা আছে। সেগুলো পরিবর্তন করতে বামদিকের "নিয়মিত বিল" পেজ ব্যবহার করুন।`
                    : `You already have ${existingRecurringExpenseCount} recurring expense rule${existingRecurringExpenseCount === 1 ? '' : 's'} saved. You can edit or remove existing rules anytime on the Recurring page.`}
                </p>
              )}

              {/* Quick preset buttons */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                  {bn ? 'সাধারণ মাসিক খরচ যোগ করতে ট্যাপ করুন:' : 'Tap common bills to add:'}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {RECURRING_EXPENSE_PRESETS.map((preset) => (
                    <button
                      key={preset.key}
                      type="button"
                      onClick={() => addRecurringPreset(preset.key)}
                      className="inline-flex items-center gap-1 min-h-[34px] px-3 py-1 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#163948] bg-slate-50/80 dark:bg-[#001118]/60 text-slate-700 dark:text-slate-200 hover:border-emerald-500/70 dark:hover:border-[#00ed64]/60 classic:hover:border-[#f85606]/60 cursor-pointer transition-colors"
                    >
                      <Plus className="w-3 h-3 shrink-0" />
                      <span>{bn ? preset.titleBn : preset.titleEn}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Added recurring expense rows */}
              {recurringDrafts.length > 0 ? (
                <div className="divide-y divide-slate-200/80 dark:divide-[#163948] rounded-xl border border-slate-200/80 dark:border-[#163948] bg-white dark:bg-[#001118]/40 overflow-hidden">
                  {recurringDrafts.map((row) => (
                    <div key={row.tempId} className="p-4 space-y-3">
                      <div className="flex items-start gap-2.5">
                        <input
                          type="text"
                          maxLength={140}
                          value={row.title}
                          onChange={(e) =>
                            updateRecurringDraft(row.tempId, { title: e.target.value })
                          }
                          placeholder={bn ? 'খরচের নাম (যেমন: বাসা ভাড়া)' : 'Title (e.g. House Rent)'}
                          className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 text-sm font-medium rounded-lg bg-slate-50 dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] focus:outline-none"
                        />
                        <div className="relative w-32 sm:w-36 shrink-0">
                          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                            {symbol}
                          </span>
                          <NumericInput
                            language={language}
                            value={row.amount}
                            onValueChange={(next) =>
                              updateRecurringDraft(row.tempId, { amount: next })
                            }
                            placeholder={bn ? 'পরিমাণ' : 'Amount'}
                            className="w-full min-h-[40px] pl-7 pr-2.5 py-1.5 text-sm font-mono tabular-nums font-semibold text-right rounded-lg bg-slate-50 dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] focus:outline-none"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => removeRecurringDraft(row.tempId)}
                          className="min-h-[40px] min-w-[38px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                          aria-label={bn ? 'মুছে ফেলুন' : 'Remove'}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <select
                          aria-label={bn ? 'টাকার সোর্স' : 'Source of Money'}
                          value={row.account}
                          onChange={(e) =>
                            updateRecurringDraft(row.tempId, { account: e.target.value })
                          }
                          className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-200 focus:border-emerald-600 focus:outline-none"
                        >
                          {draftAccounts.map((acc) => (
                            <option key={acc} value={acc} className="bg-white dark:bg-[#001e2b]">
                              {translateAccount(acc, language)}
                            </option>
                          ))}
                        </select>

                        <select
                          aria-label={bn ? 'পুনরাবৃত্তি' : 'Frequency'}
                          value={row.frequency}
                          onChange={(e) =>
                            updateRecurringDraft(row.tempId, {
                              frequency: e.target.value as RecurringFrequency,
                            })
                          }
                          className="min-h-[38px] px-3 py-1.5 text-xs rounded-lg bg-slate-50 dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-200 focus:border-emerald-600 focus:outline-none"
                        >
                          <option value="weekly">{bn ? 'সাপ্তাহিক' : 'Weekly'}</option>
                          <option value="monthly">{bn ? 'মাসিক' : 'Monthly'}</option>
                          <option value="yearly">{bn ? 'বার্ষিক' : 'Yearly'}</option>
                        </select>

                        <DateInput
                          value={row.nextDueDate}
                          ariaLabel={bn ? 'পরবর্তী তারিখ' : 'Next due date'}
                          onChange={(nextDate) =>
                            updateRecurringDraft(row.tempId, { nextDueDate: nextDate })
                          }
                          className="w-full min-h-[38px] px-3 py-1.5 text-xs font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-200"
                        />
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 dark:border-[#1c4657] py-8 px-4 text-center space-y-2">
                  <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
                    {bn ? 'এখনো কোনো নিয়মিত খরচ যোগ করেননি' : 'No recurring expenses added yet'}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {bn
                      ? 'উপরের তালিকা থেকে বেছে নিন, কাস্টম যোগ করুন অথবা সরাসরি সম্পন্ন করুন।'
                      : 'Pick from the options above, add a custom bill, or finish and add them later.'}
                  </p>
                </div>
              )}

              <button
                type="button"
                onClick={addBlankRecurring}
                className="inline-flex items-center gap-1.5 min-h-[40px] px-4 py-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {bn ? 'কাস্টম নিয়মিত খরচ যোগ করুন' : 'Add Custom Recurring Expense'}
              </button>
            </div>
          )}

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300"
            >
              {error}
            </div>
          )}
        </div>

        {/* Footer Controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 py-4 border-t border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] bg-white dark:bg-[#001e2b] classic:bg-white pb-safe shrink-0">
          <div className="flex items-center gap-2">
            {step > 0 && (
              <button
                type="button"
                disabled={saving}
                onClick={handleBack}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-sm font-medium rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                <ArrowLeft className="w-4 h-4" />
                {bn ? 'পেছনে' : 'Back'}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 ml-auto">
            {step < TOTAL_STEPS - 1 && (
              <button
                type="button"
                disabled={saving}
                onClick={handleSkipStep}
                className="min-h-[42px] px-3.5 py-2 text-sm font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-xl transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
              >
                {bn ? 'এড়িয়ে যান' : 'Skip step'}
              </button>
            )}
            <button
              type="button"
              disabled={saving}
              onClick={handleNext}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 text-sm font-bold text-white dark:text-[#001118] classic:text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors cursor-pointer whitespace-nowrap disabled:opacity-55"
            >
              {saving ? (
                <span>{bn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...'}</span>
              ) : step < TOTAL_STEPS - 1 ? (
                <>
                  <span>{bn ? 'পরবর্তী' : 'Next'}</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              ) : (
                <>
                  <Check className="w-4 h-4" />
                  <span>{bn ? 'সম্পন্ন করুন' : 'Finish Setup'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
