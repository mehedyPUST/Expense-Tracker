import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AppSettings, SavingsGoal } from '../types';
import { COPY, translateCategory } from '../lib/i18n';
import { DateInput } from './DateInput';
import { NumericInput } from './NumericInput';
import { formatMoney, formatShortDate, getCurrencySymbol } from '../lib/format';

interface GoalsViewProps {
  settings: AppSettings;
  goals: SavingsGoal[];
  privacyMode?: boolean;
  onCreateGoal: (data: Omit<SavingsGoal, 'id' | 'createdAt'>) => Promise<void>;
  onContribute: (id: string, amount: number) => Promise<void>;
  onDeleteGoal: (id: string) => Promise<void>;
}

export function GoalsView({
  settings,
  goals,
  privacyMode = false,
  onCreateGoal,
  onContribute,
  onDeleteGoal,
}: GoalsViewProps) {
  const t = COPY[settings.language];
  const symbol = getCurrencySymbol(settings.currency);
  const money = (amount: number, opts?: { decimals?: number }) =>
    privacyMode ? '•••••' : formatMoney(amount, settings.currency, opts);

  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState('');
  const [targetAmount, setTargetAmount] = useState('');
  const [savedAmount, setSavedAmount] = useState('0');
  const [deadline, setDeadline] = useState(() => {
    const dt = new Date();
    dt.setMonth(dt.getMonth() + 6);
    return dt.toISOString().slice(0, 10);
  });
  const [category, setCategory] = useState('Savings');
  const [note, setNote] = useState('');
  const [deposits, setDeposits] = useState<Record<string, string>>({});

  const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);
  const totalSaved = goals.reduce((s, g) => s + g.savedAmount, 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const target = Number(targetAmount);
    const saved = Number(savedAmount || 0);
    if (!title.trim() || !Number.isFinite(target) || target <= 0) return;
    await onCreateGoal({
      title: title.trim(),
      targetAmount: target,
      savedAmount: Math.max(0, saved),
      deadline,
      category,
      note: note.trim(),
    });
    setTitle('');
    setTargetAmount('');
    setSavedAmount('0');
    setNote('');
    setShowForm(false);
  };

  const handleDeposit = async (goalId: string) => {
    const val = Number(deposits[goalId]);
    if (!Number.isFinite(val) || val <= 0) return;
    await onContribute(goalId, val);
    setDeposits((prev) => ({ ...prev, [goalId]: '' }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.goalsSubtitle}</p>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t.addGoal}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-5 space-y-4 animate-panel-in"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldTitle}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Emergency Fund"
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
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
                {['Savings', 'Safety', 'Tech', 'Travel', 'Education', 'Family'].map((c) => (
                  <option key={c} value={c}>
                    {translateCategory(c, settings.language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.goalTarget} ({symbol})
              </label>
              <NumericInput
                language={settings.language}
                required
                value={targetAmount}
                onValueChange={setTargetAmount}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.goalSaved} ({symbol})
              </label>
              <NumericInput
                language={settings.language}
                value={savedAmount}
                onValueChange={setSavedAmount}
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.goalDeadline}
              </label>
              <DateInput
                value={deadline}
                required
                ariaLabel={t.goalDeadline}
                onChange={setDeadline}
                className="w-full min-h-[40px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldNote}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg cursor-pointer"
            >
              {t.save}
            </button>
          </div>
        </form>
      )}

      {goals.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.goalSaved}</p>
            <p className="mt-1 text-xl font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
              {money(totalSaved, { decimals: 0 })}
            </p>
          </div>
          <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.goalTarget}</p>
            <p className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {money(totalTarget, { decimals: 0 })}
            </p>
          </div>
          <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.percent}</p>
            <p className="mt-1 text-xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {totalTarget > 0 ? ((totalSaved / totalTarget) * 100).toFixed(1) : '0.0'}%
            </p>
          </div>
        </div>
      )}

      {goals.length === 0 ? (
        <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 px-6 py-16 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t.noGoals}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.noGoalsSub}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {goals.map((goal) => {
            const pctRaw = goal.targetAmount > 0 ? (goal.savedAmount / goal.targetAmount) * 100 : 0;
            const pct = Math.min(100, pctRaw);
            const complete = goal.savedAmount >= goal.targetAmount;
            const remaining = Math.max(0, goal.targetAmount - goal.savedAmount);
            const monthsLeft = Math.max(
              1,
              Math.ceil(
                (new Date(goal.deadline).getTime() - Date.now()) / (1000 * 60 * 60 * 24 * 30.44)
              )
            );
            const monthlyNeeded = !complete && remaining > 0 ? remaining / monthsLeft : 0;
            const radius = 23;
            const circumference = 2 * Math.PI * radius;
            const dashOffset = circumference - (pct / 100) * circumference;

            return (
              <div
                key={goal.id}
                className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-5 flex flex-col gap-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative w-14 h-14 shrink-0" aria-hidden="true">
                      <svg className="w-14 h-14 -rotate-90" viewBox="0 0 56 56">
                        <circle
                          cx="28"
                          cy="28"
                          r={radius}
                          fill="none"
                          strokeWidth="4.5"
                          className="stroke-slate-100 dark:stroke-slate-800"
                        />
                        <circle
                          cx="28"
                          cy="28"
                          r={radius}
                          fill="none"
                          strokeWidth="4.5"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          className={
                            complete
                              ? 'stroke-emerald-600'
                              : 'stroke-teal-600 dark:stroke-teal-400'
                          }
                        />
                      </svg>
                      <span className="absolute inset-0 flex items-center justify-center text-[11px] font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                        {Math.round(pctRaw)}%
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {goal.title}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {translateCategory(goal.category, settings.language)} ·{' '}
                        {formatShortDate(goal.deadline, settings.language)}
                        {complete ? ` · ${t.goalComplete}` : ''}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteGoal(goal.id)}
                    className="p-1.5 rounded-md text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                    aria-label={t.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {goal.note && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">{goal.note}</p>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 pt-1">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.goalSaved}</p>
                    <p className="mt-0.5 text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                      {money(goal.savedAmount, { decimals: 0 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.goalTarget}</p>
                    <p className="mt-0.5 text-sm font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                      {money(goal.targetAmount, { decimals: 0 })}
                    </p>
                  </div>
                  <div className="col-span-2 sm:col-span-1">
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {complete
                        ? settings.language === 'bn'
                          ? 'অবস্থা'
                          : 'Status'
                        : settings.language === 'bn'
                          ? 'বাকি আছে'
                          : 'Remaining'}
                    </p>
                    <p
                      className={`mt-0.5 text-sm font-medium ${
                        complete
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'font-mono tabular-nums text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {complete ? t.goalComplete : money(remaining, { decimals: 0 })}
                    </p>
                  </div>
                </div>

                {!complete && monthlyNeeded > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {settings.language === 'bn' ? (
                      <>
                        লক্ষ্য পূরণে মাসে প্রয়োজন ≈{' '}
                        <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                          {money(monthlyNeeded, { decimals: 0 })}
                        </span>
                      </>
                    ) : (
                      <>
                        Target pace ≈{' '}
                        <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                          {money(monthlyNeeded, { decimals: 0 })}
                        </span>{' '}
                        / month
                      </>
                    )}
                  </p>
                )}

                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800/80">
                  <NumericInput
                    language={settings.language}
                    value={deposits[goal.id] ?? ''}
                    onValueChange={(next) =>
                      setDeposits((prev) => ({ ...prev, [goal.id]: next }))
                    }
                    placeholder={`${t.contributionAmount} (${symbol})`}
                    className="flex-1 min-w-0 min-h-[42px] sm:min-h-0 px-3 py-2 text-xs font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleDeposit(goal.id)}
                    className="min-h-[42px] sm:min-h-0 px-3.5 py-2 text-xs font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 hover:bg-teal-100 dark:hover:bg-teal-900/60 border border-teal-200 dark:border-teal-800 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.addContribution}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
