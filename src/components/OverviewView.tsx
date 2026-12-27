import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowLeftRight,
  ArrowRight,
  Building2,
  CalendarClock,
  CheckCircle2,
  CornerDownLeft,
  CreditCard,
  Pencil,
  Plus,
  Smartphone,
  Trash2,
  Wallet,
  Zap,
} from 'lucide-react';
import type {
  AnalyticsResponse,
  AppSettings,
  Budget,
  RecurringRule,
  Transaction,
} from '../types';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { formatMoney, formatShortDate, getCategoryColor } from '../lib/format';
import { parseQuickEntry } from '../lib/quickParse';
import { CategoryIcon } from './CategoryIcon';

interface OverviewViewProps {
  settings: AppSettings;
  analytics: AnalyticsResponse | null;
  budgets: Budget[];
  recurring?: RecurringRule[];
  recentTransactions: Transaction[];
  loading: boolean;
  privacyMode?: boolean;
  onAddEntry: () => void;
  onOpenTransfer?: () => void;
  onRecordRecurring?: (id: string) => Promise<void>;
  onQuickCreate?: (data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onEditEntry: (tx: Transaction) => void;
  onDeleteEntry: (id: string) => Promise<void>;
  onNavigate: (tab: 'transactions' | 'budgets' | 'analytics' | 'recurring') => void;
  onDrillDown?: (filter: { category?: string; account?: string }) => void;
}

function WalletIcon({ account }: { account: string }) {
  const lower = account.toLowerCase();
  if (lower.includes('bank')) return <Building2 className="w-3.5 h-3.5" />;
  if (lower.includes('card')) return <CreditCard className="w-3.5 h-3.5" />;
  if (lower.includes('bkash') || lower.includes('nagad') || lower.includes('rocket')) {
    return <Smartphone className="w-3.5 h-3.5" />;
  }
  return <Wallet className="w-3.5 h-3.5" />;
}

export function OverviewView({
  settings,
  analytics,
  budgets,
  recurring = [],
  recentTransactions,
  loading,
  privacyMode = false,
  onAddEntry,
  onOpenTransfer,
  onRecordRecurring,
  onQuickCreate,
  onEditEntry,
  onDeleteEntry,
  onNavigate,
  onDrillDown,
}: OverviewViewProps) {
  const t = COPY[settings.language];
  const isDark = settings.theme === 'dark';
  const [quickText, setQuickText] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  const money = (
    amount: number,
    options?: { signed?: boolean; compact?: boolean; decimals?: number }
  ) => (privacyMode ? '•••••' : formatMoney(amount, settings.currency, options));

  const parsedQuick = useMemo(
    () => parseQuickEntry(quickText, settings),
    [quickText, settings]
  );

  const currentMonthPrefix = new Date().toISOString().slice(0, 7);
  const upcomingBills = useMemo(() => {
    return recurring.filter((r) => {
      if (r.type !== 'expense' || r.frequency !== 'monthly') return false;
      return !(r.lastRecordedAt && r.lastRecordedAt.startsWith(currentMonthPrefix));
    });
  }, [recurring, currentMonthPrefix]);

  const upcomingBillsTotal = useMemo(
    () => upcomingBills.reduce((sum, r) => sum + r.amount, 0),
    [upcomingBills]
  );

  const summary = analytics?.summary ?? {
    totalIncome: 0,
    totalExpense: 0,
    netBalance: 0,
    savingsRate: 0,
    prevIncome: 0,
    prevExpense: 0,
    incomeDeltaPct: 0,
    expenseDeltaPct: 0,
    transactionCount: 0,
    avgDailyExpense: 0,
  };

  const chartGridColor = isDark ? '#1E293B' : '#F1F5F9';
  const chartTextColor = isDark ? '#94A3B8' : '#64748B';

  const topCategories = (analytics?.categoryBreakdown ?? []).slice(0, 6);
  const topBudgets = budgets.slice(0, 4);

  const renderDelta = (pct: number, invert = false) => {
    if (!Number.isFinite(pct) || pct === 0) {
      return <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">0%</span>;
    }
    const isPositive = pct > 0;
    const good = invert ? !isPositive : isPositive;
    return (
      <span
        className={`text-[11px] font-mono tabular-nums font-medium ${
          good ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'
        }`}
      >
        {isPositive ? '↑' : '↓'}
        {Math.abs(pct).toFixed(1)}%
      </span>
    );
  };

  if (loading && !analytics) {
    return (
      <div className="space-y-5">
        <div className="h-52 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-20 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 animate-pulse" />
          <div className="lg:col-span-4 h-80 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 animate-pulse" />
        </div>
      </div>
    );
  }

  const daysElapsed = Math.max(1, analytics?.insights.daysElapsed ?? new Date().getDate());
  const daysInMonth = Math.max(daysElapsed, analytics?.insights.daysInMonth ?? 30);
  const daysRemaining = Math.max(1, daysInMonth - daysElapsed + 1);
  const monthPacePct = Math.min(100, Math.round((daysElapsed / daysInMonth) * 100));

  const safeToSpend = summary.totalIncome - summary.totalExpense - upcomingBillsTotal;
  const dailySafeAllowance = Math.max(0, safeToSpend / daysRemaining);

  const allocBase = Math.max(summary.totalIncome, summary.totalExpense + upcomingBillsTotal, 1);
  const spentPct = Math.min(100, (summary.totalExpense / allocBase) * 100);
  const billsPct = Math.min(Math.max(0, 100 - spentPct), (upcomingBillsTotal / allocBase) * 100);
  const remainPct = Math.max(0, 100 - spentPct - billsPct);

  const totalLiquid = analytics?.insights.totalLiquidBalance ?? 0;

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedQuick || !onQuickCreate) return;
    setQuickSaving(true);
    try {
      await onQuickCreate(parsedQuick);
      setQuickText('');
    } finally {
      setQuickSaving(false);
    }
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Unified Executive Financial Hero (Mercury + PocketGuard + Copilot) */}
      <section className="rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 sm:p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          {/* Primary focal figure */}
          <div className="min-w-0 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              <span>{t.safeToSpendLabel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {daysElapsed}/{daysInMonth} {settings.language === 'bn' ? 'দিন' : 'days'}
              </span>
            </div>
            <p
              className={`text-3xl sm:text-4xl lg:text-[42px] leading-none font-mono tabular-nums font-bold tracking-tight truncate ${
                safeToSpend < 0
                  ? 'text-rose-700 dark:text-rose-400'
                  : 'text-slate-900 dark:text-slate-50'
              }`}
            >
              {money(safeToSpend, { signed: safeToSpend < 0, decimals: 0 })}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              {t.safePerDayLabel}:{' '}
              <strong className="text-teal-700 dark:text-teal-400">
                {money(dailySafeAllowance, { decimals: 0 })}
              </strong>
              {analytics?.insights && summary.totalExpense > 0 && (
                <>
                  <span aria-hidden="true"> · </span>
                  {t.projectedSpendLabel}:{' '}
                  <span className="text-slate-700 dark:text-slate-300">
                    {money(analytics.insights.projectedMonthExpense, { decimals: 0 })}
                  </span>
                </>
              )}
            </p>
          </div>

          {/* 3 Clean Integrated Secondary Metrics */}
          <div className="grid grid-cols-3 gap-4 sm:gap-8 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l lg:pl-8 border-slate-100 dark:border-slate-800 shrink-0">
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t.kpiTotalIncome}
                </p>
                {renderDelta(summary.incomeDeltaPct)}
              </div>
              <p className="mt-1 text-base sm:text-xl font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                {money(summary.totalIncome, { decimals: 0 })}
              </p>
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {t.kpiTotalExpense}
                </p>
                {renderDelta(summary.expenseDeltaPct, true)}
              </div>
              <p className="mt-1 text-base sm:text-xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                {money(summary.totalExpense, { decimals: 0 })}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {t.kpiSavingsRate}
              </p>
              <p className="mt-1 text-base sm:text-xl font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
                {privacyMode ? '••%' : `${summary.savingsRate.toFixed(1)}%`}
              </p>
            </div>
          </div>
        </div>

        {/* Proportional Monthly Allocation Bar */}
        <div className="space-y-2">
          <div className="relative h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            <div
              className="h-full bg-teal-600 dark:bg-teal-500 transition-all duration-500"
              style={{ width: `${spentPct}%` }}
            />
            <div
              className="h-full bg-amber-400 dark:bg-amber-500/90 transition-all duration-500"
              style={{ width: `${billsPct}%` }}
            />
            <div
              className="h-full bg-emerald-200/70 dark:bg-emerald-900/50 transition-all duration-500"
              style={{ width: `${remainPct}%` }}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[11px] text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-1 rounded-xs bg-teal-600 dark:bg-teal-500" />
              {t.spent} <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{money(summary.totalExpense, { decimals: 0 })}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-1 rounded-xs bg-amber-400 dark:bg-amber-500" />
              {t.safeUpcomingLabel} <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{money(upcomingBillsTotal, { decimals: 0 })}</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-1 rounded-xs bg-emerald-300 dark:bg-emerald-700" />
              {t.remaining} <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">{money(Math.max(0, safeToSpend), { decimals: 0 })}</span>
            </span>
          </div>
        </div>

        {/* Instant Natural-Language Quick-Log Bar */}
        {onQuickCreate && (
          <form onSubmit={handleQuickSubmit} className="space-y-2 pt-1">
            <div className="flex items-center gap-2 rounded-xl bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700/80 focus-within:border-teal-600 dark:focus-within:border-teal-500 focus-within:ring-2 focus-within:ring-teal-600/15 px-3.5 py-1.5 transition-all">
              <Zap className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <input
                type="text"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder={t.quickLogPlaceholder}
                className="flex-1 min-w-0 bg-transparent py-1.5 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:shadow-none"
              />
              <button
                type="submit"
                disabled={!parsedQuick || quickSaving}
                className="inline-flex items-center gap-1 min-h-[34px] px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-35"
              >
                <CornerDownLeft className="w-3.5 h-3.5" />
                {t.quickLogBtn}
              </button>
            </div>
            {parsedQuick && (
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 px-1 text-xs text-slate-600 dark:text-slate-300">
                <span className="font-semibold text-slate-900 dark:text-slate-100">
                  {parsedQuick.title}
                </span>
                <span aria-hidden="true">·</span>
                <span>
                  {parsedQuick.type === 'transfer' && parsedQuick.toAccount
                    ? `${translateAccount(parsedQuick.account, settings.language)} → ${translateAccount(parsedQuick.toAccount, settings.language)}`
                    : `${translateCategory(parsedQuick.category, settings.language)} · ${translateAccount(parsedQuick.account, settings.language)}`}
                </span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono tabular-nums font-semibold ${
                    parsedQuick.type === 'income'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : parsedQuick.type === 'transfer'
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {formatMoney(parsedQuick.amount, settings.currency, { decimals: 0 })}
                </span>
              </div>
            )}
          </form>
        )}
      </section>

      {/* Sleek Wallet Cards Strip */}
      {(analytics?.walletBalances ?? []).length > 0 && (
        <section className="space-y-2.5">
          <div className="flex items-center justify-between gap-3 px-0.5">
            <div className="flex items-baseline gap-2.5 min-w-0">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t.walletBalancesTitle}
              </h2>
              <span className="hidden sm:inline text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {money(totalLiquid, { decimals: 0 })}
              </span>
            </div>
            {onOpenTransfer && (
              <button
                type="button"
                onClick={onOpenTransfer}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 hover:border-teal-300 dark:hover:border-teal-700 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ArrowLeftRight className="w-3.5 h-3.5" />
                {t.quickTransferBtn}
              </button>
            )}
          </div>
          <div className="flex lg:grid lg:grid-cols-5 gap-3 overflow-x-auto pb-1">
            {analytics!.walletBalances.map((w) => {
              const sharePct =
                totalLiquid > 0 && w.balance > 0
                  ? Math.min(100, (w.balance / totalLiquid) * 100)
                  : 0;
              return (
                <button
                  key={w.account}
                  type="button"
                  onClick={() => onDrillDown?.({ account: w.account })}
                  className="group min-w-[162px] lg:min-w-0 rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 hover:border-teal-400 dark:hover:border-teal-600 hover:-translate-y-[1px] active:translate-y-0 p-4 shrink-0 text-left transition-all duration-150 cursor-pointer"
                >
                  <div className="flex items-center justify-between gap-2 text-slate-500 dark:text-slate-400">
                    <span className="text-xs font-medium truncate">
                      {translateAccount(w.account, settings.language)}
                    </span>
                    <span className="text-slate-400 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors shrink-0">
                      <WalletIcon account={w.account} />
                    </span>
                  </div>
                  <p
                    className={`mt-2 text-lg font-mono tabular-nums font-semibold tracking-tight truncate ${
                      w.balance < 0
                        ? 'text-rose-700 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {money(w.balance, { decimals: 0 })}
                  </p>
                  <div className="mt-2.5 h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-teal-600/80 dark:bg-teal-500/80"
                      style={{ width: `${sharePct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Charts row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex items-center justify-between gap-4 mb-4 sm:mb-5">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
                {t.cashFlowTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {t.cashFlowSub}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer min-h-[36px]"
            >
              {t.navAnalytics}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-[230px]">
            <ResponsiveContainer width="100%" height={240}>
              <AreaChart
                data={analytics?.monthlySeries ?? []}
                margin={{ top: 8, right: 4, left: -8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#0F766E" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="#0F766E" stopOpacity={0.01} />
                  </linearGradient>
                  <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#DC2626" stopOpacity={0.14} />
                    <stop offset="100%" stopColor="#DC2626" stopOpacity={0.01} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={chartTextColor}
                  tick={{ fill: chartTextColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  stroke={chartTextColor}
                  tick={{ fill: chartTextColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    privacyMode ? '••' : formatMoney(v, settings.currency, { compact: true })
                  }
                  width={60}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                    borderColor: isDark ? '#334155' : '#E2E8F0',
                    borderRadius: '12px',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.08)',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                  formatter={(value: unknown, name: unknown) => [
                    money(Number(value ?? 0)),
                    name === 'income' ? t.income : t.expense,
                  ]}
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  stroke="#0F766E"
                  strokeWidth={2.2}
                  fill="url(#incomeGrad)"
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  stroke="#DC2626"
                  strokeWidth={2}
                  fill="url(#expenseGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-6 mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-0.5 bg-teal-700 dark:bg-teal-500 rounded-full" />
              {t.income}
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="w-3 h-0.5 bg-rose-600 rounded-full" />
              {t.expense}
            </span>
          </div>
        </div>

        {/* Category Donut */}
        <div className="lg:col-span-4 rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 sm:p-6 flex flex-col">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.categorySplitTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {t.categorySplitSub}
            </p>
          </div>

          {topCategories.length === 0 ? (
            <div className="flex-1 flex items-center justify-center text-sm text-slate-500 dark:text-slate-400 py-10">
              {t.noTransactions}
            </div>
          ) : (
            <div className="flex-1 flex flex-col justify-between gap-3">
              <div className="h-[180px]">
                <ResponsiveContainer width="100%" height={180}>
                  <PieChart>
                    <Pie
                      data={topCategories}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={54}
                      outerRadius={78}
                      paddingAngle={2.5}
                      stroke="none"
                    >
                      {topCategories.map((item, idx) => (
                        <Cell key={item.category} fill={getCategoryColor(idx)} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
                        borderColor: isDark ? '#334155' : '#E2E8F0',
                        borderRadius: '12px',
                        fontSize: '12px',
                        color: isDark ? '#F1F5F9' : '#0F172A',
                      }}
                      formatter={(val: unknown, name: unknown) => [
                        money(Number(val ?? 0)),
                        translateCategory(String(name ?? ''), settings.language),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="space-y-1">
                {topCategories.map((item, idx) => (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() => onDrillDown?.({ category: item.category })}
                    className="w-full flex items-center justify-between gap-3 text-xs py-1.5 px-2 -mx-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer text-left"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: getCategoryColor(idx) }}
                      />
                      <span className="text-slate-700 dark:text-slate-300 font-medium truncate">
                        {translateCategory(item.category, settings.language)}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                      {item.percent.toFixed(0)}% · {money(item.amount, { decimals: 0 })}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom split: Recent Activity + Budget Pace & Upcoming Bills */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-slate-800">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.recentTransactions}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.viewAll}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t.noTransactions}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t.noTransactionsSub}
              </p>
              <button
                type="button"
                onClick={onAddEntry}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.addFirstEntry}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {recentTransactions.slice(0, 7).map((tx) => (
                <div
                  key={tx.id}
                  onClick={() => onEditEntry(tx)}
                  className="group flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 hover:bg-slate-50/90 dark:hover:bg-slate-800/40 active:bg-slate-100 dark:active:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <CategoryIcon category={tx.category} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {tx.title}
                      </p>
                      <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        <span>{translateCategory(tx.category, settings.language)}</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {tx.type === 'transfer' && tx.toAccount
                            ? `${translateAccount(tx.account, settings.language)} → ${translateAccount(tx.toAccount, settings.language)}`
                            : translateAccount(tx.account, settings.language)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatShortDate(tx.date, settings.language)}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                    <span
                      className={`text-sm font-mono tabular-nums font-semibold ${
                        tx.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : tx.type === 'transfer'
                            ? 'text-teal-700 dark:text-teal-400'
                            : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {privacyMode
                        ? '•••••'
                        : tx.type === 'transfer'
                          ? formatMoney(tx.amount, settings.currency)
                          : formatMoney(tx.type === 'income' ? tx.amount : -tx.amount, settings.currency, {
                              signed: true,
                            })}
                    </span>
                    <div className="hidden sm:flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onEditEntry(tx);
                        }}
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                        aria-label={t.edit}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          void onDeleteEntry(tx.id);
                        }}
                        className="p-1.5 rounded-md text-slate-500 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        aria-label={t.delete}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right Stack */}
        <div className="lg:col-span-4 space-y-5">
          <div className="rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                  {t.budgetHealthTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {t.budgetHealthSub}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('budgets')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.edit}
              </button>
            </div>

            {topBudgets.length === 0 ? (
              <div className="py-5 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">{t.noBudgets}</p>
                <button
                  type="button"
                  onClick={() => onNavigate('budgets')}
                  className="mt-2 text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {t.addBudget}
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {topBudgets.map((b) => {
                  const pct = Math.min(100, b.percent ?? 0);
                  const over = (b.percent ?? 0) > 100;
                  const warn = !over && (b.percent ?? 0) >= 80;
                  const barClass = over
                    ? 'bg-rose-600'
                    : warn
                      ? 'bg-amber-500'
                      : 'bg-teal-600 dark:bg-teal-500';
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onDrillDown?.({ category: b.category })}
                      className="w-full text-left group cursor-pointer"
                    >
                      <div className="flex items-baseline justify-between gap-2 text-xs mb-1.5">
                        <span className="font-medium text-slate-800 dark:text-slate-200 group-hover:text-teal-700 dark:group-hover:text-teal-400 transition-colors truncate">
                          {translateCategory(b.category, settings.language)}
                        </span>
                        <span
                          className={`text-[11px] font-mono tabular-nums shrink-0 ${
                            over
                              ? 'text-rose-700 dark:text-rose-400 font-semibold'
                              : warn
                                ? 'text-amber-700 dark:text-amber-400 font-medium'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {money(b.spent ?? 0, { decimals: 0 })} / {money(b.limit, { decimals: 0 })}
                        </span>
                      </div>
                      <div className="relative h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-visible">
                        <div
                          className={`h-full rounded-full ${barClass}`}
                          style={{ width: `${pct}%` }}
                        />
                        <span
                          className="absolute -top-0.5 -bottom-0.5 w-0.5 bg-slate-900/50 dark:bg-white/60 rounded-full"
                          style={{ left: `${monthPacePct}%` }}
                          title={`${t.paceTodayLabel}: ${monthPacePct}%`}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarClock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {t.upcomingBillsTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('recurring')}
                className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.viewAll}
              </button>
            </div>
            {upcomingBills.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-emerald-700 dark:text-emerald-400 py-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{t.allBillsPaid}</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {upcomingBills.slice(0, 4).map((bill) => (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {bill.title}
                      </p>
                      <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                        {money(bill.amount, { decimals: 0 })} · {translateAccount(bill.account, settings.language)}
                      </p>
                    </div>
                    {onRecordRecurring && (
                      <button
                        type="button"
                        onClick={() => void onRecordRecurring(bill.id)}
                        className="px-2.5 py-1 text-[11px] font-medium rounded-lg text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {t.recordNow}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
