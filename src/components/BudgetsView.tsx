import { useMemo, useState } from 'react';
import { Check, Copy, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { AppSettings, Budget } from '../types';
import { COPY, translateCategory } from '../lib/i18n';
import { NumericInput } from './NumericInput';
import { formatMoney, getCurrencySymbol } from '../lib/format';

interface BudgetsViewProps {
  settings: AppSettings;
  month: string;
  budgets: Budget[];
  daysRemaining: number;
  privacyMode?: boolean;
  onSaveBudget: (data: { category: string; limit: number; month: string }) => Promise<void>;
  onDeleteBudget: (id: string) => Promise<void>;
  onCopyPreviousMonth?: () => Promise<number>;
}

export function BudgetsView({
  settings,
  month,
  budgets,
  daysRemaining,
  privacyMode = false,
  onSaveBudget,
  onDeleteBudget,
  onCopyPreviousMonth,
}: BudgetsViewProps) {
  const t = COPY[settings.language];
  const symbol = getCurrencySymbol(settings.currency);
  const [category, setCategory] = useState(settings.expenseCategories[0] ?? 'Food');
  const [limit, setLimit] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copying, setCopying] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editLimit, setEditLimit] = useState('');

  const unbudgetedCategories = useMemo(() => {
    const used = new Set(budgets.map((b) => b.category));
    return settings.expenseCategories.filter((c) => !used.has(c));
  }, [budgets, settings.expenseCategories]);

  const money = (amount: number) =>
    privacyMode ? '•••••' : formatMoney(amount, settings.currency, { decimals: 0 });

  const totalLimit = budgets.reduce((s, b) => s + b.limit, 0);
  const totalSpent = budgets.reduce((s, b) => s + (b.spent ?? 0), 0);
  const totalRemaining = totalLimit - totalSpent;

  const [mY, mM] = month.split('-').map(Number);
  const now = new Date();
  const isCurrentMonth =
    mY === now.getFullYear() && mM === now.getMonth() + 1;
  const daysInMonth = mY && mM ? new Date(mY, mM, 0).getDate() : 30;
  const monthPacePct = isCurrentMonth
    ? Math.min(100, Math.round((now.getDate() / daysInMonth) * 100))
    : 100;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(limit);
    if (!Number.isFinite(num) || num <= 0) return;
    setSubmitting(true);
    try {
      await onSaveBudget({ category, limit: num, month });
      setLimit('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveInline = async (b: Budget) => {
    const num = Number(editLimit);
    if (!Number.isFinite(num) || num <= 0) return;
    setSubmitting(true);
    try {
      await onSaveBudget({ category: b.category, limit: num, month });
      setEditingId(null);
      setEditLimit('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyPrev = async () => {
    if (!onCopyPreviousMonth) return;
    setCopying(true);
    try {
      await onCopyPreviousMonth();
    } finally {
      setCopying(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Add/update budget bar */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-5 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-end gap-4">
          <div className="flex-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {t.fieldCategory}
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            >
              {settings.expenseCategories.map((c) => (
                <option key={c} value={c}>
                  {translateCategory(c, settings.language)}
                </option>
              ))}
            </select>
          </div>

          <div className="w-full md:w-52">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {t.budgetLimit} ({symbol})
            </label>
            <NumericInput
              id="budget-limit-input"
              language={settings.language}
              value={limit}
              onValueChange={setLimit}
              placeholder="5000"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onCopyPreviousMonth && (
              <button
                type="button"
                disabled={copying}
                onClick={() => void handleCopyPrev()}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                title={
                  settings.language === 'bn'
                    ? 'গত মাসের বাজেট কপি করুন'
                    : 'Copy previous month budgets'
                }
              >
                <Copy className="w-3.5 h-3.5" />
                <span>{settings.language === 'bn' ? 'গত মাস কপি' : 'Copy last month'}</span>
              </button>
            )}
            <button
              type="submit"
              disabled={submitting || !limit}
              className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              <Plus className="w-4 h-4" />
              {t.addBudget}
            </button>
          </div>
        </div>

        {unbudgetedCategories.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-3 border-t border-slate-100 dark:border-[#163948] text-xs">
            <span className="text-slate-400 dark:text-slate-500 mr-1">
              {settings.language === 'bn' ? 'বাজেটহীন:' : 'Unbudgeted:'}
            </span>
            {unbudgetedCategories.slice(0, 6).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setCategory(cat);
                  const input = document.getElementById('budget-limit-input');
                  if (input) input.focus();
                }}
                className={`px-2.5 py-1 rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                  category === cat
                    ? 'bg-teal-50 dark:bg-teal-950/60 border-teal-300 dark:border-teal-700 text-teal-800 dark:text-teal-200 font-medium'
                    : 'border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                + {translateCategory(cat, settings.language)}
              </button>
            ))}
          </div>
        )}
      </form>

      {/* Total Budget Health Hero */}
      {budgets.length > 0 && (() => {
        const overallPctRaw = totalLimit > 0 ? (totalSpent / totalLimit) * 100 : 0;
        const overallPct = Math.min(100, overallPctRaw);
        const overTotal = totalRemaining < 0;
        const safeDailyTotal = daysRemaining > 0 && totalRemaining > 0 ? totalRemaining / daysRemaining : 0;
        const barColor = overTotal
          ? 'bg-rose-500'
          : overallPctRaw >= 80
            ? 'bg-amber-500'
            : 'bg-emerald-500 dark:bg-[#00ed64] classic:bg-[#f85606]';
        return (
          <section
            className={`rounded-2xl surface-card surface-hero border p-5 sm:p-6 space-y-4 ${
              overTotal ? 'amanah-card-rose' : 'amanah-card-emerald'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1">
                <p className="text-xs font-medium text-slate-600 dark:text-slate-300">
                  {totalRemaining >= 0 ? t.remaining : t.exceededBy} · {daysRemaining} {t.daysLeft}
                </p>
                <p
                  className={`text-[30px] sm:text-4xl font-mono tabular-nums font-semibold tracking-[-0.03em] ${
                    overTotal
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-slate-900 dark:text-slate-50'
                  }`}
                >
                  {money(Math.abs(totalRemaining))}
                </p>
                {safeDailyTotal > 0 && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {t.dailyAllowance}:{' '}
                    <strong className="font-mono tabular-nums font-bold text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00]">
                      {money(safeDailyTotal)}
                    </strong>
                  </p>
                )}
              </div>
              <div className="grid grid-cols-2 gap-6 text-left sm:text-right shrink-0">
                <div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t.spent}</p>
                  <p className="text-lg font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                    {money(totalSpent)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{t.budgetLimit}</p>
                  <p className="text-lg font-mono tabular-nums font-bold text-slate-900 dark:text-slate-50">
                    {money(totalLimit)}
                  </p>
                </div>
              </div>
            </div>
            <div className="space-y-1.5">
              <div className="relative h-2.5 w-full rounded-full bg-white/75 dark:bg-[#082b39] overflow-visible">
                <div className="w-full h-full rounded-full overflow-hidden">
                  <div className={`h-full rounded-full ${barColor}`} style={{ width: `${overallPct}%` }} />
                </div>
                {isCurrentMonth && (
                  <span
                    className="absolute -top-1 -bottom-1 w-[2px] bg-slate-900/60 dark:bg-white/75 rounded-full pointer-events-none"
                    style={{ left: `${monthPacePct}%` }}
                    title={`${t.paceTodayLabel}: ${monthPacePct}%`}
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums font-semibold">
                  {overallPctRaw.toFixed(0)}% {t.spent}
                </span>
                {isCurrentMonth && (
                  <span className="font-mono tabular-nums">
                    {t.paceTodayLabel} {monthPacePct}%
                  </span>
                )}
              </div>
            </div>
          </section>
        );
      })()}

      {/* Budget Cards */}
      {budgets.length === 0 ? (
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] px-6 py-16 text-center">
          <p className="text-sm font-medium text-slate-900 dark:text-slate-100">{t.noBudgets}</p>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.noBudgetsSub}</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {budgets.map((b) => {
            const pctRaw = b.percent ?? 0;
            const pct = Math.min(100, pctRaw);
            const over = pctRaw > 100;
            const warn = !over && pctRaw >= 80;
            const barClass = over
              ? 'bg-rose-500'
              : warn
                ? 'bg-amber-500'
                : 'bg-emerald-500 dark:bg-[#00ed64] classic:bg-[#f85606]';
            const statusText = over
              ? t.statusOver
              : warn
                ? t.statusWarning
                : t.statusOnTrack;

            return (
              <div
                key={b.id}
                className={`rounded-2xl surface-card surface-interactive border p-5 space-y-3 ${
                  over
                    ? 'amanah-card-rose'
                    : warn
                      ? 'amanah-card-amber'
                      : 'amanah-card-slate bg-white dark:bg-[#001e2b]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {translateCategory(b.category, settings.language)}
                    </h3>
                    <p
                      className={`text-xs mt-0.5 ${
                        over
                          ? 'text-rose-700 dark:text-rose-400 font-medium'
                          : warn
                            ? 'text-amber-700 dark:text-amber-400 font-medium'
                            : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {statusText} · {pctRaw.toFixed(0)}%
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {editingId === b.id ? (
                      <>
                        <button
                          type="button"
                          disabled={submitting}
                          onClick={() => void handleSaveInline(b)}
                          className="p-1.5 rounded-md text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                          aria-label={t.save}
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(null);
                            setEditLimit('');
                          }}
                          className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          aria-label={t.cancel}
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingId(b.id);
                            setEditLimit(String(b.limit));
                          }}
                          className="p-1.5 rounded-md text-slate-400 hover:text-teal-700 dark:hover:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 cursor-pointer"
                          aria-label={t.edit}
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteBudget(b.id)}
                          className="p-1.5 rounded-md text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                          aria-label={t.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {editingId === b.id && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      void handleSaveInline(b);
                    }}
                    className="flex items-center gap-2"
                  >
                    <span className="text-xs text-slate-500 dark:text-slate-400 shrink-0">
                      {t.budgetLimit} ({symbol}):
                    </span>
                    <NumericInput
                      language={settings.language}
                      autoFocus
                      value={editLimit}
                      onValueChange={setEditLimit}
                      className="flex-1 min-w-0 px-2.5 py-1.5 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-teal-500 text-slate-900 dark:text-slate-100 focus:outline-none"
                    />
                  </form>
                )}

                <div className="relative h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-visible">
                  <div
                    className={`h-full rounded-full ${barClass}`}
                    style={{ width: `${pct}%` }}
                  />
                  {isCurrentMonth && (
                    <span
                      className="absolute -top-1 -bottom-1 w-0.5 bg-slate-900/55 dark:bg-white/65 rounded-full"
                      style={{ left: `${monthPacePct}%` }}
                      title={`${t.paceTodayLabel}: ${monthPacePct}%`}
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                  <span>
                    {t.spent}:{' '}
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {money(b.spent ?? 0)}
                    </span>
                  </span>
                  <span>
                    {t.budgetLimit}:{' '}
                    <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                      {money(b.limit)}
                    </span>
                  </span>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-[#163948] flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span>
                    {(b.remaining ?? 0) >= 0 ? t.remaining : t.exceededBy}:{' '}
                    <strong
                      className={`font-mono tabular-nums ${
                        over ? 'text-rose-700 dark:text-rose-400' : 'text-slate-800 dark:text-slate-200'
                      }`}
                    >
                      {money(Math.abs(b.remaining ?? 0))}
                    </strong>
                  </span>
                  {(b.dailyAllowance ?? 0) > 0 && (
                    <span>
                      {t.dailyAllowance}:{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                        {money(b.dailyAllowance ?? 0)}
                      </span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
