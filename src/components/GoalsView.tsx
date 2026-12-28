import { useState } from 'react';
import { CheckCircle2, Plus, Target, Trash2 } from 'lucide-react';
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

const QUICK_DEPOSIT_AMOUNTS = [500, 1000, 5000];

export function GoalsView({
  settings,
  goals,
  privacyMode = false,
  onCreateGoal,
  onContribute,
  onDeleteGoal,
}: GoalsViewProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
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
  const [busyGoalId, setBusyGoalId] = useState<string | null>(null);

  const totalTarget = goals.reduce((s, g) => s + g.targetAmount, 0);
  const totalSaved = goals.reduce((s, g) => s + g.savedAmount, 0);
  const totalRemaining = Math.max(0, totalTarget - totalSaved);
  const overallPct = totalTarget > 0 ? Math.min(100, (totalSaved / totalTarget) * 100) : 0;
  const completedCount = goals.filter((g) => g.savedAmount >= g.targetAmount).length;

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

  const handleQuickDeposit = async (goalId: string, val: number) => {
    if (!Number.isFinite(val) || val <= 0 || busyGoalId) return;
    setBusyGoalId(goalId);
    try {
      await onContribute(goalId, val);
    } finally {
      setBusyGoalId(null);
    }
  };

  const handleDeposit = async (goalId: string) => {
    const val = Number(deposits[goalId]);
    if (!Number.isFinite(val) || val <= 0 || busyGoalId) return;
    setBusyGoalId(goalId);
    try {
      await onContribute(goalId, val);
      setDeposits((prev) => ({ ...prev, [goalId]: '' }));
    } finally {
      setBusyGoalId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">{t.goalsSubtitle}</p>
        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[40px] px-4 py-2 text-sm font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          {t.addGoal}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb]/80 p-5 space-y-4 animate-panel-in"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldTitle}
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={bn ? 'যেমন: জরুরি তহবিল, ল্যাপটপ' : 'e.g. Emergency Fund'}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldCategory}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              >
                {['Savings', 'Safety', 'Tech', 'Travel', 'Education', 'Family'].map((c) => (
                  <option key={c} value={c} className="bg-white dark:bg-[#001e2b]">
                    {translateCategory(c, settings.language)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.goalTarget} ({symbol})
              </label>
              <NumericInput
                language={settings.language}
                required
                value={targetAmount}
                onValueChange={setTargetAmount}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.goalSaved} ({symbol})
              </label>
              <NumericInput
                language={settings.language}
                value={savedAmount}
                onValueChange={setSavedAmount}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.goalDeadline}
              </label>
              <DateInput
                value={deadline}
                required
                ariaLabel={t.goalDeadline}
                onChange={setDeadline}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldNote}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-xl cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              className="px-5 py-2 text-sm font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl cursor-pointer"
            >
              {t.save}
            </button>
          </div>
        </form>
      )}

      {/* Total Savings Goals Health Hero */}
      {goals.length > 0 && (
        <div className="rounded-2xl surface-card amanah-card-emerald border p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
            <div className="space-y-1">
              <p className="text-xs font-medium text-emerald-900/80 dark:text-emerald-200/80 classic:text-[#9e3000]">
                {bn ? 'মোট সঞ্চয় অগ্রগতি' : 'Total savings progress'} ·{' '}
                <span className="font-mono tabular-nums">
                  {completedCount}/{goals.length}
                </span>{' '}
                {bn ? 'লক্ষ্য পূরণ' : 'reached'}
              </p>
              <p className="font-mono text-[30px] sm:text-4xl font-semibold tabular-nums tracking-[-0.03em] text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00]">
                {money(totalSaved, { decimals: 0 })}
              </p>
            </div>
            <div className="flex items-center gap-5 sm:gap-7 text-left sm:text-right">
              <div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t.goalTarget}
                </p>
                <p className="font-mono tabular-nums text-[15px] sm:text-[17px] font-semibold text-slate-900 dark:text-white">
                  {money(totalTarget, { decimals: 0 })}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {bn ? 'বাকি' : 'Remaining'}
                </p>
                <p className="font-mono tabular-nums text-[15px] sm:text-[17px] font-semibold text-slate-900 dark:text-white">
                  {money(totalRemaining, { decimals: 0 })}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {t.percent}
                </p>
                <p className="font-mono tabular-nums text-[15px] sm:text-[17px] font-semibold text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]">
                  {overallPct.toFixed(1)}%
                </p>
              </div>
            </div>
          </div>

          <div className="h-2.5 rounded-full bg-white/75 dark:bg-[#001118]/70 overflow-hidden">
            <div
              className="h-full rounded-full bg-emerald-600 dark:bg-[#00ed64] classic:bg-[#f85606] transition-all duration-300"
              style={{ width: `${overallPct}%` }}
            />
          </div>
        </div>
      )}

      {goals.length === 0 ? (
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb]/80 px-6 py-16 text-center space-y-2">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 classic:bg-orange-50 text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606] flex items-center justify-center mx-auto">
            <Target className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.noGoals}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.noGoalsSub}</p>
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
            const radius = 25;
            const circumference = 2 * Math.PI * radius;
            const dashOffset = circumference - (pct / 100) * circumference;
            const isBusy = busyGoalId === goal.id;

            return (
              <div
                key={goal.id}
                className={`rounded-2xl surface-card surface-interactive border p-5 flex flex-col gap-4 ${
                  complete
                    ? 'amanah-card-emerald'
                    : 'bg-white dark:bg-[#001e2b] border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb]/80'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="relative w-16 h-16 shrink-0" aria-hidden="true">
                      <svg className="w-16 h-16 -rotate-90" viewBox="0 0 60 60">
                        <circle
                          cx="30"
                          cy="30"
                          r={radius}
                          fill="none"
                          strokeWidth="5"
                          className="stroke-slate-100 dark:stroke-[#082b39] classic:stroke-orange-100"
                        />
                        <circle
                          cx="30"
                          cy="30"
                          r={radius}
                          fill="none"
                          strokeWidth="5"
                          strokeLinecap="round"
                          strokeDasharray={circumference}
                          strokeDashoffset={dashOffset}
                          className={
                            complete
                              ? 'stroke-emerald-600 dark:stroke-[#00ed64]'
                              : 'stroke-emerald-500 dark:stroke-[#2dd4bf] classic:stroke-[#f85606]'
                          }
                        />
                      </svg>
                      <span className="absolute inset-0 flex items-center justify-center text-xs font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                        {complete ? (
                          <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-[#00ed64]" />
                        ) : (
                          `${Math.round(pctRaw)}%`
                        )}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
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
                    className="p-2 rounded-xl text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                    aria-label={t.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {goal.note && (
                  <p className="text-xs text-slate-600 dark:text-slate-400">{goal.note}</p>
                )}

                <div className="grid grid-cols-3 gap-3 pt-1">
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.goalSaved}</p>
                    <p className="mt-0.5 text-sm font-mono tabular-nums font-bold text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00]">
                      {money(goal.savedAmount, { decimals: 0 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.goalTarget}</p>
                    <p className="mt-0.5 text-sm font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                      {money(goal.targetAmount, { decimals: 0 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {complete ? (bn ? 'অবস্থা' : 'Status') : bn ? 'বাকি' : 'Left'}
                    </p>
                    <p
                      className={`mt-0.5 text-sm font-semibold ${
                        complete
                          ? 'text-emerald-700 dark:text-[#00ed64]'
                          : 'font-mono tabular-nums text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {complete ? t.goalComplete : money(remaining, { decimals: 0 })}
                    </p>
                  </div>
                </div>

                {!complete && monthlyNeeded > 0 && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {bn ? (
                      <>
                        লক্ষ্য পূরণে মাসে প্রয়োজন ≈{' '}
                        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                          {money(monthlyNeeded, { decimals: 0 })}
                        </span>
                      </>
                    ) : (
                      <>
                        Needed pace ≈{' '}
                        <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                          {money(monthlyNeeded, { decimals: 0 })}
                        </span>{' '}
                        / month
                      </>
                    )}
                  </p>
                )}

                {!complete && (
                  <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-[#163948]">
                    {/* One-tap quick deposit buttons */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      {QUICK_DEPOSIT_AMOUNTS.map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickDeposit(goal.id, amt)}
                          className="px-2.5 py-1 text-[11px] font-mono tabular-nums font-semibold rounded-lg border border-emerald-200/80 dark:border-[#1c4657] classic:border-[#e5e7eb] bg-emerald-50/70 dark:bg-[#082b39] classic:bg-orange-50/80 text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00] hover:bg-emerald-100 dark:hover:bg-[#163948] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          +{symbol}
                          {amt.toLocaleString()}
                        </button>
                      ))}
                      {remaining > 0 && !QUICK_DEPOSIT_AMOUNTS.includes(Math.round(remaining)) && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleQuickDeposit(goal.id, remaining)}
                          className="px-2.5 py-1 text-[11px] font-semibold rounded-lg border border-slate-200 dark:border-[#1c4657] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors cursor-pointer disabled:opacity-50"
                        >
                          {bn ? 'লক্ষ্য পূর্ণ করুন' : 'Complete'}
                        </button>
                      )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <NumericInput
                        language={settings.language}
                        value={deposits[goal.id] ?? ''}
                        onValueChange={(next) =>
                          setDeposits((prev) => ({ ...prev, [goal.id]: next }))
                        }
                        placeholder={`${t.contributionAmount} (${symbol})`}
                        className="flex-1 min-w-0 min-h-[42px] sm:min-h-[38px] px-3 py-2 text-xs font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !(Number(deposits[goal.id]) > 0)}
                        onClick={() => void handleDeposit(goal.id)}
                        className="min-h-[42px] sm:min-h-[38px] px-4 py-2 text-xs font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#71f6a8] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {t.addContribution}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
