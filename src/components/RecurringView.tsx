import { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, Trash2 } from 'lucide-react';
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
  const symbol = getCurrencySymbol(settings.currency);
  const balanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);
  const money = (amount: number, signed = false) =>
    privacyMode ? '•••••' : formatMoney(amount, settings.currency, { signed });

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

  const categoryList = type === 'expense' ? settings.expenseCategories : settings.incomeCategories;

  const freqLabel = (f: RecurringFrequency) =>
    f === 'weekly' ? t.freqWeekly : f === 'yearly' ? t.freqYearly : t.freqMonthly;

  const resetForm = () => {
    setEditingId(null);
    setTitle('');
    setAmount('');
    setType('expense');
    setCategory(settings.expenseCategories[0] ?? 'Rent');
    setAccount(settings.accounts[0] ?? 'Bank');
    setFrequency('monthly');
    setNextDueDate(getTodayDate());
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
    setShowForm(true);
  };

  const commitSave = async (
    payload: Omit<RecurringRule, 'id' | 'lastRecordedAt'>,
    targetEditId: string | null = null
  ) => {
    setSavingRule(true);
    try {
      if (targetEditId && onUpdate) {
        await onUpdate(targetEditId, payload);
      } else {
        await onCreate(payload);
      }
      resetForm();
      setDupRuleState(null);
      setShowForm(false);
    } finally {
      setSavingRule(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!title.trim() || !Number.isFinite(num) || num <= 0) return;
    const payload: Omit<RecurringRule, 'id' | 'lastRecordedAt'> = {
      title: title.trim(),
      amount: num,
      type,
      category,
      account,
      frequency,
      nextDueDate,
      active: true,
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.recurringSubtitle}</p>
        <button
          type="button"
          onClick={openNewForm}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t.addRecurring}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-5 space-y-4"
        >
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldTitle}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Internet Bill"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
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
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              >
                <option value="expense">{t.expense}</option>
                <option value="income">{t.income}</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldAmount} ({symbol})
              </label>
              <NumericInput
                language={settings.language}
                required
                value={amount}
                onValueChange={setAmount}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldCategory}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              >
                {categoryList.map((c) => (
                  <option key={c} value={c}>
                    {translateCategory(c, settings.language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldAccount}
              </label>
              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              >
                {settings.accounts.map((a) => (
                  <option key={a} value={a}>
                    {formatAccountOptionLabel(a, balanceMap, settings, privacyMode)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.nextDue}
              </label>
              <DateInput
                value={nextDueDate}
                required
                ariaLabel={t.nextDue}
                onChange={setNextDueDate}
                className="w-full min-h-[40px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {settings.language === 'bn' ? 'পুনরাবৃত্তি' : 'Frequency'}
              </label>
              <select
                value={frequency}
                onChange={(e) => setFrequency(e.target.value as RecurringFrequency)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              >
                <option value="weekly">{t.freqWeekly}</option>
                <option value="monthly">{t.freqMonthly}</option>
                <option value="yearly">{t.freqYearly}</option>
              </select>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-1">
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {editingId
                ? settings.language === 'bn'
                  ? 'নিয়মিত লেনদেন সম্পাদনা করছেন'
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
                className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="submit"
                disabled={savingRule}
                className="min-h-[40px] px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer disabled:opacity-60"
              >
                {editingId
                  ? settings.language === 'bn'
                    ? 'আপডেট করুন'
                    : 'Update'
                  : t.save}
              </button>
            </div>
          </div>
        </form>
      )}

      <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 overflow-hidden">
        {items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t.noRecurring}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.noRecurringSub}</p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((rule) => (
              <div
                key={rule.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 px-5 sm:px-6 py-4 hover:bg-slate-50/70 dark:hover:bg-slate-800/30 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <CategoryIcon category={rule.category} size="md" />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {rule.title}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span>{translateCategory(rule.category, settings.language)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{translateAccount(rule.account, settings.language)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{freqLabel(rule.frequency)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {t.nextDue}: {formatShortDate(rule.nextDueDate, settings.language)}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0">
                  <span
                    className={`text-sm font-mono tabular-nums font-semibold ${
                      rule.type === 'income'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {money(rule.type === 'income' ? rule.amount : -rule.amount, true)}
                  </span>

                  <button
                    type="button"
                    onClick={() => setRecordingRule(rule)}
                    className="inline-flex items-center gap-1.5 min-h-[40px] sm:min-h-0 px-3.5 py-2 sm:py-1.5 text-xs font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    {t.recordNow}
                  </button>

                  {onUpdate && (
                    <button
                      type="button"
                      onClick={() => openEditForm(rule)}
                      className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                      aria-label={t.edit}
                      title={t.edit}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => onDelete(rule.id)}
                    className="min-h-[40px] min-w-[40px] sm:min-h-0 sm:min-w-0 flex items-center justify-center p-1.5 rounded-md text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    aria-label={t.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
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
