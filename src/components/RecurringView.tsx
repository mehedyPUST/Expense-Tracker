'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Pencil,
  Plus,
  Repeat,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  AppSettings,
  RecurringFrequency,
  RecurringRule,
  Transaction,
  WalletBalance,
} from '../types';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { buildBalanceMap, formatAccountOptionLabel } from '../lib/wallets';
import { findDuplicateRecurringRules } from '../lib/duplicates';
import {
  getMonthlyNormalizedTotal,
  getRecurringPriceChange,
  getRecurringRuleStatus,
  sortRecurringByUrgency,
  type RecurringRuleStatus,
} from '../lib/recurring';
import { DateInput } from './DateInput';
import { NumericInput } from './NumericInput';
import { DuplicateAlertModal } from './DuplicateAlertModal';
import {
  RecurringRecordModal,
  type RecurringRecordOverrides,
} from './RecurringRecordModal';
import { formatMoney, formatShortDate, getCurrencySymbol, getTodayDate } from '../lib/format';
import { CategoryIcon } from './CategoryIcon';

interface RecurringViewProps {
  settings: AppSettings;
  items: RecurringRule[];
  walletBalances?: WalletBalance[];
  allTransactions?: Transaction[];
  privacyMode?: boolean;
  onCreate: (data: Omit<RecurringRule, 'id' | 'lastRecordedAt'>) => Promise<void>;
  onUpdate?: (id: string, patch: Partial<Omit<RecurringRule, 'id'>>) => Promise<void>;
  onRecord: (id: string, overrides?: RecurringRecordOverrides) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function RecurringView({
  settings,
  items,
  walletBalances = [],
  allTransactions = [],
  privacyMode = false,
  onCreate,
  onUpdate,
  onRecord,
  onDelete,
}: RecurringViewProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const symbol = getCurrencySymbol(settings.currency);
  const numCls = 'font-mono tabular-nums';
  const balanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);
  const money = (amount: number, signed = false) =>
    privacyMode ? '•••••' : formatMoney(amount, settings.currency, { signed, decimals: 0 });

  const [showForm, setShowForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<'expense' | 'income'>('expense');
  const [category, setCategory] = useState(settings.expenseCategories[0] ?? 'Rent');
  const [account, setAccount] = useState(settings.accounts[0] ?? 'Bank');
  const [frequency, setFrequency] = useState<RecurringFrequency>('monthly');
  const [nextDueDate, setNextDueDate] = useState(getTodayDate());
  const [recordingRule, setRecordingRule] = useState<RecurringRule | null>(null);
  const [savingRule, setSavingRule] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [formError, setFormError] = useState('');
  const [listError, setListError] = useState('');
  const [dupRuleState, setDupRuleState] = useState<{
    candidate: Omit<RecurringRule, 'id' | 'lastRecordedAt'>;
    matches: RecurringRule[];
    editingId?: string | null;
  } | null>(null);

  useEffect(() => {
    if (!settings.accounts.includes(account) && settings.accounts.length > 0) {
      setAccount(settings.accounts[0]);
    }
  }, [settings.accounts, account]);

  const baseCategoryList =
    type === 'expense' ? settings.expenseCategories : settings.incomeCategories;
  const categoryList = useMemo(() => {
    if (category && !baseCategoryList.includes(category)) {
      return [...baseCategoryList, category];
    }
    return baseCategoryList;
  }, [baseCategoryList, category]);

  const today = getTodayDate();
  const statuses = useMemo(
    () =>
      sortRecurringByUrgency(
        items.map((rule) => getRecurringRuleStatus(rule, allTransactions, today))
      ),
    [items, allTransactions, today]
  );

  const summary = useMemo(() => {
    const expenseRules = items.filter((r) => r.type === 'expense');
    const incomeRules = items.filter((r) => r.type === 'income');
    const monthlyExpense = getMonthlyNormalizedTotal(expenseRules);
    const monthlyIncome = getMonthlyNormalizedTotal(incomeRules);

    const pendingStatuses = statuses.filter(
      (s) => s.rule.type === 'expense' && s.state !== 'paid'
    );
    const overdueCount = statuses.filter(
      (s) => s.rule.type === 'expense' && s.state === 'overdue'
    ).length;
    const paidCount = statuses.filter((s) => s.state === 'paid').length;
    const pendingTotal = pendingStatuses.reduce((sum, s) => sum + s.rule.amount, 0);

    return {
      monthlyExpense,
      monthlyIncome,
      pendingTotal,
      pendingCount: pendingStatuses.length,
      overdueCount,
      paidCount,
    };
  }, [items, statuses]);

  // Live duplicate check while user types inside form
  const liveRuleMatches = useMemo(() => {
    if (!showForm) return [];
    const safeTitle = title.trim();
    const num = Number(amount);
    if (!safeTitle && (!Number.isFinite(num) || num <= 0)) return [];
    const pool = editingId ? items.filter((r) => r.id !== editingId) : items;
    return findDuplicateRecurringRules(
      {
        title: safeTitle,
        amount: Number.isFinite(num) && num > 0 ? num : 0,
        type,
        category,
        frequency,
      },
      pool
    );
  }, [showForm, title, amount, type, category, frequency, items, editingId]);

  const freqLabel = (f: RecurringFrequency) =>
    f === 'weekly' ? t.freqWeekly : f === 'yearly' ? t.freqYearly : t.freqMonthly;

  const statusMeta = (s: RecurringRuleStatus) => {
    if (s.state === 'paid') {
      return {
        label: s.paidViaTx
          ? bn
            ? 'এই চক্রে পরিশোধিত'
            : 'Paid this cycle'
          : bn
            ? 'যুক্ত হয়েছে'
            : 'Recorded',
        badgeCls:
          'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70',
        icon: CheckCircle2,
      };
    }
    if (s.state === 'overdue') {
      const days = Math.abs(s.daysDiff);
      return {
        label: bn ? `${days} দিন মেয়াদোত্তীর্ণ` : `${days}d overdue`,
        badgeCls:
          'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/70',
        icon: AlertCircle,
      };
    }
    if (s.state === 'due_today') {
      return {
        label: bn ? 'আজকেই দেয়ার দিন' : 'Due today',
        badgeCls:
          'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200/80 dark:border-amber-800/70',
        icon: Clock,
      };
    }
    return {
      label: bn ? `${s.daysDiff} দিন পর` : `In ${s.daysDiff}d`,
      badgeCls:
        'bg-slate-100/90 dark:bg-[#082b39] text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-[#163948]',
      icon: Clock,
    };
  };

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAmount('');
    setType('expense');
    setCategory(settings.expenseCategories[0] ?? 'Rent');
    setAccount(settings.accounts[0] ?? 'Bank');
    setFrequency('monthly');
    setNextDueDate(getTodayDate());
    setFormError('');
  };

  const openNewForm = () => {
    if (showForm && !editingId) {
      setShowForm(false);
      return;
    }
    resetForm();
    setShowForm(true);
  };

  const openEditForm = (rule: RecurringRule) => {
    setEditingId(rule.id);
    setTitle(rule.title);
    setAmount(String(rule.amount));
    setType(rule.type);
    setCategory(rule.category);
    setAccount(rule.account);
    setFrequency(rule.frequency);
    setNextDueDate(rule.nextDueDate);
    setFormError('');
    setShowForm(true);
  };

  const commitSave = async (
    payload: Omit<RecurringRule, 'id' | 'lastRecordedAt'>,
    targetEditId: string | null = null
  ) => {
    setSavingRule(true);
    setFormError('');
    try {
      if (targetEditId && onUpdate) {
        await onUpdate(targetEditId, payload);
      } else {
        await onCreate(payload);
      }
      resetForm();
      setDupRuleState(null);
      setShowForm(false);
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : bn
            ? 'নিয়মিত বিল সংরক্ষণ করা যায়নি।'
            : 'Could not save recurring rule.'
      );
      setDupRuleState(null);
    } finally {
      setSavingRule(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const safeTitle = title.trim();
    const num = Number(amount);
    if (!safeTitle) {
      setFormError(bn ? 'শিরোনাম লিখুন।' : 'Please enter a title.');
      return;
    }
    if (!Number.isFinite(num) || num <= 0) {
      setFormError(
        bn
          ? 'সঠিক পরিমাণ (0-এর বেশি) লিখুন।'
          : 'Please enter a valid amount greater than zero.'
      );
      return;
    }
    if (!nextDueDate) {
      setFormError(bn ? 'পরবর্তী তারিখ নির্বাচন করুন।' : 'Please select a due date.');
      return;
    }

    const existingRule = editingId ? items.find((r) => r.id === editingId) : undefined;
    const payload: Omit<RecurringRule, 'id' | 'lastRecordedAt'> = {
      title: safeTitle,
      amount: Math.round(num * 100) / 100,
      type,
      category,
      account,
      frequency,
      nextDueDate,
      active: existingRule ? existingRule.active : true,
    };

    const pool = editingId ? items.filter((r) => r.id !== editingId) : items;
    const matches = findDuplicateRecurringRules(
      {
        title: payload.title,
        amount: payload.amount,
        type: payload.type,
        category: payload.category,
        frequency: payload.frequency,
      },
      pool
    );
    if (matches.length > 0) {
      setDupRuleState({ candidate: payload, matches, editingId });
      return;
    }
    await commitSave(payload, editingId);
  };

  const handleDeleteRule = async (id: string) => {
    setDeletingId(id);
    setListError('');
    try {
      await onDelete(id);
      setConfirmDeleteId(null);
    } catch (err) {
      setListError(
        err instanceof Error
          ? err.message
          : bn
            ? 'মুছে ফেলা যায়নি। আবার চেষ্টা করুন।'
            : 'Could not delete rule. Please try again.'
      );
    } finally {
      setDeletingId(null);
    }
  };

  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'paid'>('all');
  const visibleStatuses = useMemo(() => {
    if (statusFilter === 'pending') return statuses.filter((s) => s.state !== 'paid');
    if (statusFilter === 'paid') return statuses.filter((s) => s.state === 'paid');
    return statuses;
  }, [statuses, statusFilter]);

  const paidPct = items.length > 0 ? Math.min(100, (summary.paidCount / items.length) * 100) : 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">{t.recurringSubtitle}</p>
        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[40px] px-4 py-2 text-sm font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t.addRecurring}
        </button>
      </div>

      {/* Vibrant Monthly Commitments Hero */}
      {items.length > 0 && (
        <div
          className={`rounded-2xl surface-card border p-5 sm:p-6 space-y-4 ${
            summary.overdueCount > 0 ? 'amanah-card-rose' : 'amanah-card-emerald'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <p
                className={`text-xs font-medium ${
                  summary.overdueCount > 0
                    ? 'text-rose-900/80 dark:text-rose-200/80'
                    : 'text-emerald-900/80 dark:text-emerald-200/80 classic:text-[#9e3000]'
                }`}
              >
                {bn ? 'এই চক্রে বাকি বিল' : 'Due this cycle'} ·{' '}
                <span className="font-mono tabular-nums">
                  {summary.paidCount}/{items.length}
                </span>{' '}
                {bn ? 'পরিশোধিত' : 'paid'}
                {summary.overdueCount > 0 && (
                  <>
                    {' · '}
                    <span className="font-semibold text-rose-700 dark:text-rose-300">
                      <span className="font-mono tabular-nums">{summary.overdueCount}</span>{' '}
                      {bn ? 'মেয়াদোত্তীর্ণ' : 'overdue'}
                    </span>
                  </>
                )}
              </p>
              <p
                className={`font-mono text-[30px] sm:text-4xl font-semibold tabular-nums tracking-[-0.03em] ${
                  summary.overdueCount > 0
                    ? 'text-rose-700 dark:text-rose-400'
                    : 'text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00]'
                }`}
              >
                {money(summary.pendingTotal)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-5 sm:gap-7">
              <div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {bn ? 'মাসিক মোট বিল' : 'Monthly bills'}
                </p>
                <p className={`text-[15px] sm:text-[17px] font-semibold text-slate-900 dark:text-white ${numCls}`}>
                  {money(summary.monthlyExpense)}
                </p>
              </div>
              {summary.monthlyIncome > 0 && (
                <div>
                  <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                    {bn ? 'নিয়মিত আয়' : 'Monthly income'}
                  </p>
                  <p className={`text-[15px] sm:text-[17px] font-semibold text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00] ${numCls}`}>
                    {money(summary.monthlyIncome)}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {bn ? 'অগ্রগতি' : 'Cycle done'}
                </p>
                <p className={`text-[15px] sm:text-[17px] font-semibold text-slate-900 dark:text-white ${numCls}`}>
                  {Math.round(paidPct)}%
                </p>
              </div>
            </div>
          </div>

          <div className="h-2.5 rounded-full bg-white/75 dark:bg-[#001118]/70 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                summary.overdueCount > 0
                  ? 'bg-gradient-to-r from-emerald-500 to-amber-500'
                  : 'bg-emerald-600 dark:bg-[#00ed64] classic:bg-[#f85606]'
              }`}
              style={{ width: `${paidPct}%` }}
            />
          </div>
        </div>
      )}

      {/* Status Filter Tabs */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { key: 'all', label: bn ? `সব (${items.length})` : `All (${items.length})` },
              {
                key: 'pending',
                label: bn
                  ? `বাকি (${items.length - summary.paidCount})`
                  : `Due (${items.length - summary.paidCount})`,
              },
              { key: 'paid', label: bn ? `পরিশোধিত (${summary.paidCount})` : `Paid (${summary.paidCount})` },
            ] as const
          ).map((opt) => (
            <button
              key={opt.key}
              type="button"
              onClick={() => setStatusFilter(opt.key)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                statusFilter === opt.key
                  ? 'bg-emerald-600 border-emerald-600 text-white dark:bg-[#00ed64] dark:border-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] classic:border-[#f85606] classic:text-white'
                  : 'bg-white/80 dark:bg-[#001e2b] border-slate-200 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#082b39]'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldTitle}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={bn ? 'যেমন: বাসা ভাড়া, ইন্টারনেট বিল' : 'e.g. Internet Bill'}
                className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldType}
              </label>
              <select
                value={type}
                onChange={(e) => {
                  const next = e.target.value as 'expense' | 'income';
                  setType(next);
                  const list = next === 'expense' ? settings.expenseCategories : settings.incomeCategories;
                  setCategory(list[0] ?? 'Rent');
                }}
                className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              >
                <option value="expense">{t.expense}</option>
                <option value="income">{t.income}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldAmount} ({symbol})
              </label>
              <NumericInput
                language={settings.language}
                required
                value={amount}
                onValueChange={setAmount}
                className={`w-full min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none ${numCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldCategory}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              >
                {categoryList.map((c) => (
                  <option key={c} value={c}>
                    {translateCategory(c, settings.language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldAccount}
              </label>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              >
                {settings.accounts.map((a) => (
                  <option key={a} value={a}>
                    {formatAccountOptionLabel(a, balanceMap, settings, privacyMode)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.nextDue}
              </label>
              <DateInput
                value={nextDueDate}
                required
                ariaLabel={t.nextDue}
                onChange={setNextDueDate}
                className={`w-full min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 ${numCls}`}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {bn ? 'পুনরাবৃত্তি' : 'Frequency'}
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              >
                <option value="weekly">{t.freqWeekly}</option>
                <option value="monthly">{t.freqMonthly}</option>
                <option value="yearly">{t.freqYearly}</option>
              </select>
            </div>
          </div>

          {/* Live Inline Duplicate Warning */}
          {liveRuleMatches.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-xl px-3.5 py-2.5 text-xs bg-amber-50 dark:bg-amber-950/40 border border-amber-200/90 dark:border-amber-800/60 text-amber-900 dark:text-amber-200">
              <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <span>
                {bn
                  ? `একই ধরনের একটি নিয়ম আগে থেকেই আছে: "${liveRuleMatches[0].title}" (${money(liveRuleMatches[0].amount)} · ${freqLabel(liveRuleMatches[0].frequency)})।`
                  : `A similar rule already exists: "${liveRuleMatches[0].title}" (${money(liveRuleMatches[0].amount)} · ${freqLabel(liveRuleMatches[0].frequency)}).`}
              </span>
            </div>
          )}

          {formError && (
            <div className="rounded-xl px-3.5 py-2.5 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {editingId
                ? bn
                  ? 'নিয়মিত বিল সম্পাদনা করছেন'
                  : 'Editing recurring rule'
                : ''}
            </span>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  resetForm();
                  setShowForm(false);
                }}
                className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-xl cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={savingRule}
                className="min-h-[40px] px-5 py-2 text-sm font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl cursor-pointer disabled:opacity-60"
              >
                {editingId
                  ? bn
                    ? 'আপডেট করুন'
                    : 'Update'
                  : t.save}
              </button>
            </div>
          </div>
        </form>
      )}

      {listError && (
        <div className="rounded-xl px-4 py-2.5 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300 flex items-center justify-between gap-3">
          <span>{listError}</span>
          <button
            type="button"
            onClick={() => setListError('')}
            className="underline cursor-pointer shrink-0"
          >
            {t.close}
          </button>
        </div>
      )}

      <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] overflow-hidden">
        {items.length === 0 ? (
          <div className="px-6 py-16 text-center space-y-2">
            <div className="w-11 h-11 rounded-2xl bg-slate-100 dark:bg-[#082b39] text-slate-400 flex items-center justify-center mx-auto">
              <Repeat className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.noRecurring}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-xs mx-auto">
              {t.noRecurringSub}
            </p>
          </div>
        ) : visibleStatuses.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {statusFilter === 'pending'
                ? bn
                  ? 'এই চক্রে সব বিল পরিশোধিত!'
                  : 'All bills paid for this cycle!'
                : bn
                  ? 'এই চক্রে এখনো কোনো পরিশোধিত বিল নেই।'
                  : 'No paid bills in this cycle yet.'}
            </p>
            <button
              type="button"
              onClick={() => setStatusFilter('all')}
              className="text-xs font-semibold text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606] hover:underline cursor-pointer"
            >
              {bn ? 'সব নিয়ম দেখুন' : 'Show all rules'}
            </button>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#163948]/80">
            {visibleStatuses.map((status) => {
              const { rule } = status;
              const meta = statusMeta(status);
              const StatusIcon = meta.icon;
              const isPaid = status.state === 'paid';
              const isConfirmingDelete = confirmDeleteId === rule.id;
              const priceChange = getRecurringPriceChange(rule, allTransactions);

              return (
                <div
                  key={rule.id}
                  className={`px-4 sm:px-6 py-4 transition-colors ${
                    isPaid
                      ? 'bg-slate-50/45 dark:bg-[#001822]/40'
                      : 'hover:bg-slate-50/70 dark:hover:bg-[#082b39]/35'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                    {/* Main info: icon + title/amount/meta */}
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className={`shrink-0 pt-0.5 ${isPaid ? 'opacity-70' : ''}`}>
                        <CategoryIcon category={rule.category} size="md" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        {/* Title + mobile right-aligned amount */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 min-w-0">
                            <p
                              className={`text-sm font-semibold truncate ${
                                isPaid
                                  ? 'text-slate-600 dark:text-slate-300'
                                  : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {rule.title}
                            </p>
                            <span
                              className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-medium rounded-lg border whitespace-nowrap ${meta.badgeCls}`}
                            >
                              <StatusIcon className="w-3 h-3 shrink-0" />
                              <span>{meta.label}</span>
                            </span>
                            {priceChange && rule.type === 'expense' && (
                              <span
                                title={
                                  bn
                                    ? `আগের চক্র: ${money(priceChange.previousAmount)} → সর্বশেষ: ${money(priceChange.latestAmount)}`
                                    : `Previous cycle: ${money(priceChange.previousAmount)} → Latest: ${money(priceChange.latestAmount)}`
                                }
                                className={`inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold rounded-lg border whitespace-nowrap ${
                                  priceChange.deltaPct > 0
                                    ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-800/70'
                                    : 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-800/70'
                                }`}
                              >
                                {priceChange.deltaPct > 0 ? (
                                  <TrendingUp className="w-3 h-3 shrink-0" />
                                ) : (
                                  <TrendingDown className="w-3 h-3 shrink-0" />
                                )}
                                <span className={numCls}>
                                  {priceChange.deltaPct > 0 ? '+' : ''}
                                  {priceChange.deltaPct.toFixed(1)}%
                                </span>
                                <span>
                                  {priceChange.deltaPct > 0
                                    ? bn
                                      ? 'বেড়েছে'
                                      : 'higher'
                                    : bn
                                      ? 'কমেছে'
                                      : 'lower'}
                                </span>
                              </span>
                            )}
                          </div>

                          {/* Amount shown top-right on mobile for clean vertical alignment */}
                          <span
                            className={`sm:hidden text-[15px] font-bold whitespace-nowrap shrink-0 leading-snug ${numCls} ${
                              rule.type === 'income'
                                ? 'text-emerald-700 dark:text-[#00ed64]'
                                : isPaid
                                  ? 'text-slate-500 dark:text-slate-400'
                                  : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {money(rule.type === 'income' ? rule.amount : -rule.amount, true)}
                          </span>
                        </div>

                        {/* Metadata line without dangling dots */}
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                          <span className="inline-flex flex-wrap items-center gap-x-1.5">
                            <span>{translateCategory(rule.category, settings.language)}</span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                            <span>{translateAccount(rule.account, settings.language)}</span>
                            <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                            <span>{freqLabel(rule.frequency)}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 whitespace-nowrap">
                            <Calendar className="w-3 h-3 text-slate-400 dark:text-slate-500 shrink-0" />
                            <span>
                              {t.nextDue}:{' '}
                              <span className={numCls}>
                                {formatShortDate(rule.nextDueDate, settings.language)}
                              </span>
                            </span>
                          </span>
                          {status.paidViaTx && status.cycleMatches[0] && (
                            <span className="text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                              {bn ? 'ম্যাচড:' : 'Matched:'}{' '}
                              <span className={numCls}>
                                {formatShortDate(status.cycleMatches[0].date, settings.language)}
                              </span>
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Desktop amount + aligned action group */}
                    <div className="flex items-center justify-between sm:justify-end gap-2 sm:gap-3 pt-2.5 sm:pt-0 border-t border-slate-100 dark:border-[#163948]/60 sm:border-t-0 shrink-0">
                      <span
                        className={`hidden sm:inline-block min-w-[92px] text-right text-sm font-bold whitespace-nowrap ${numCls} ${
                          rule.type === 'income'
                            ? 'text-emerald-700 dark:text-[#00ed64]'
                            : isPaid
                              ? 'text-slate-500 dark:text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {money(rule.type === 'income' ? rule.amount : -rule.amount, true)}
                      </span>

                      {isConfirmingDelete ? (
                        <div className="inline-flex items-center gap-1.5 w-full sm:w-auto justify-end">
                          <button
                            type="button"
                            disabled={deletingId === rule.id}
                            onClick={() => void handleDeleteRule(rule.id)}
                            className="min-h-[36px] px-3 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
                          >
                            {deletingId === rule.id
                              ? bn
                                ? 'মুছছে...'
                                : '...'
                              : bn
                                ? 'মুছুন'
                                : 'Confirm'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="min-h-[36px] px-2.5 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#082b39] cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                        </div>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => setRecordingRule(rule)}
                            className={`flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 min-h-[38px] sm:min-h-[34px] sm:min-w-[116px] px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                              isPaid
                                ? 'text-slate-600 dark:text-slate-300 bg-white dark:bg-[#001e2b] border-slate-200 dark:border-[#163948] hover:bg-slate-100 dark:hover:bg-[#082b39]'
                                : status.state === 'overdue'
                                  ? 'text-rose-700 dark:text-rose-200 bg-rose-50 dark:bg-rose-950/60 border-rose-200 dark:border-rose-800 hover:bg-rose-100 dark:hover:bg-rose-900/60'
                                  : 'text-emerald-800 dark:text-[#71f6a8] bg-emerald-50 dark:bg-emerald-950/60 border-emerald-200 dark:border-emerald-800 hover:bg-emerald-100 dark:hover:bg-emerald-900/60'
                            }`}
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>
                              {isPaid
                                ? bn
                                  ? 'পরবর্তী চক্র'
                                  : 'Record Next'
                                : t.recordNow}
                            </span>
                          </button>

                          <div className="inline-flex items-center gap-1 shrink-0">
                            {onUpdate && (
                              <button
                                type="button"
                                onClick={() => openEditForm(rule)}
                                className="min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-[#163948] sm:border-transparent text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-[#00ed64] hover:bg-emerald-50 dark:hover:bg-[#082b39] transition-colors cursor-pointer"
                                aria-label={t.edit}
                                title={t.edit}
                              >
                                <Pencil className="w-4 h-4" />
                              </button>
                            )}

                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(rule.id)}
                              className="min-h-[38px] min-w-[38px] sm:min-h-[34px] sm:min-w-[34px] flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-[#163948] sm:border-transparent text-slate-500 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
                              aria-label={t.delete}
                              title={t.delete}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <RecurringRecordModal
        rule={recordingRule}
        settings={settings}
        walletBalances={walletBalances}
        allTransactions={allTransactions}
        privacyMode={privacyMode}
        onClose={() => setRecordingRule(null)}
        onConfirm={async (id, overrides) => {
          await onRecord(id, overrides);
        }}
      />

      <DuplicateAlertModal
        open={Boolean(dupRuleState)}
        settings={settings}
        privacyMode={privacyMode}
        recurringCandidate={dupRuleState?.candidate}
        recurringMatches={dupRuleState?.matches}
        submitting={savingRule}
        onCancel={() => {
          setDupRuleState(null);
          resetForm();
          setShowForm(false);
        }}
        onModify={() => {
          setDupRuleState(null);
        }}
        onForceAdd={() => {
          if (dupRuleState) {
            void commitSave(dupRuleState.candidate, dupRuleState.editingId ?? null);
          }
        }}
      />
    </div>
  );
}
