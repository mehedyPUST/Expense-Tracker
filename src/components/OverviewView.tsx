import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowRight,
  ArrowUpRight,
  CalendarClock,
  CheckCircle2,
  CornerDownLeft,
  Flame,
  Pencil,
  Plus,
  SlidersHorizontal,
  Target,
  Trash2,
  TrendingUp,
  Zap,
} from 'lucide-react';
import type {
  AnalyticsResponse,
  AppSettings,
  Budget,
  RecurringRule,
  Transaction,
} from '../types';
import type { AppThemeMode } from '../lib/routes';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { formatMoney, formatShortDate, getCategoryColor, getTodayDate } from '../lib/format';
import { parseQuickEntry } from '../lib/quickParse';
import { computeNetWorthBreakdown, getWalletMeta } from '../lib/wallets';
import {
  findDuplicateTransactions,
  type DuplicateTxCandidate,
  type DuplicateTxResult,
} from '../lib/duplicates';
import { getRecurringRuleStatus, sortRecurringByUrgency } from '../lib/recurring';
import { CategoryIcon } from './CategoryIcon';
import { DuplicateAlertModal } from './DuplicateAlertModal';

interface OverviewViewProps {
  settings: AppSettings;
  analytics: AnalyticsResponse | null;
  budgets: Budget[];
  recurring?: RecurringRule[];
  recentTransactions: Transaction[];
  allTransactions?: Transaction[];
  debtTotals?: { totalLent: number; totalBorrowed: number; net: number };
  loading: boolean;
  privacyMode?: boolean;
  themeMode?: AppThemeMode;
  onAddEntry: () => void;
  onOpenIncome?: () => void;
  onOpenTransfer?: () => void;
  onManageWallets?: () => void;
  onRecordRecurring?: (id: string) => Promise<void>;
  onOpenRecordRecurring?: (rule: RecurringRule) => void;
  onQuickCreate?: (data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onModifyQuickEntry?: (draft: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => void;
  onEditEntry: (tx: Transaction) => void;
  onDeleteEntry: (id: string) => Promise<void>;
  onNavigate: (tab: 'transactions' | 'budgets' | 'analytics' | 'recurring') => void;
  onDrillDown?: (filter: { category?: string; account?: string }) => void;
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  dataKey?: string;
  color?: string;
}

interface CustomTooltipProps {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
  label?: string;
  formatValue: (v: number) => string;
  incomeLabel: string;
  expenseLabel: string;
}

function CashFlowTooltip({
  active,
  payload,
  label,
  formatValue,
  incomeLabel,
  expenseLabel,
}: CustomTooltipProps) {
  if (!active || !payload || payload.length === 0) return null;
  const income = payload.find((p) => p.dataKey === 'income')?.value ?? 0;
  const expense = payload.find((p) => p.dataKey === 'expense')?.value ?? 0;
  const net = income - expense;
  return (
    <div className="rounded-xl bg-white dark:bg-[#001e2b] border border-slate-200/90 dark:border-[#163948] surface-elevated px-3.5 py-2.5 text-xs space-y-1.5 min-w-[168px]">
      <p className="font-semibold text-slate-900 dark:text-slate-100 pb-1 border-b border-slate-100 dark:border-[#163948]">
        {label}
      </p>
      <div className="flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2 h-2 rounded-full bg-teal-600 dark:bg-teal-400" />
          {incomeLabel}
        </span>
        <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-emerald-400">
          {formatValue(income)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
          <span className="w-2 h-2 rounded-full bg-rose-500" />
          {expenseLabel}
        </span>
        <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
          {formatValue(expense)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 pt-1 border-t border-slate-100 dark:border-[#163948]">
        <span className="text-slate-500 dark:text-slate-400">Net</span>
        <span
          className={`font-mono tabular-nums font-semibold ${
            net >= 0 ? 'text-teal-700 dark:text-teal-400' : 'text-rose-600 dark:text-rose-400'
          }`}
        >
          {formatValue(net)}
        </span>
      </div>
    </div>
  );
}

export function OverviewView({
  settings,
  analytics,
  budgets,
  recurring = [],
  recentTransactions,
  allTransactions,
  debtTotals = { totalLent: 0, totalBorrowed: 0, net: 0 },
  loading,
  privacyMode = false,
  themeMode = 'light',
  onAddEntry,
  onOpenIncome,
  onOpenTransfer,
  onManageWallets,
  onRecordRecurring,
  onOpenRecordRecurring,
  onQuickCreate,
  onModifyQuickEntry,
  onEditEntry,
  onDeleteEntry,
  onNavigate,
  onDrillDown,
}: OverviewViewProps) {
  const t = COPY[settings.language];
  const isClassic = themeMode === 'classic';
  const isDark = !isClassic && (themeMode === 'dark' || settings.theme === 'dark');
  const accentHex = isDark ? '#00ed64' : isClassic ? '#f85606' : '#059669';
  const accentSoftHex = isDark ? '#2dd4bf' : isClassic ? '#ff702e' : '#0D9488';
  const expenseHex = isDark ? '#E11D48' : '#E11D48';
  const [quickText, setQuickText] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const [quickDupState, setQuickDupState] = useState<{
    draft: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>;
    candidate: DuplicateTxCandidate;
    result: DuplicateTxResult;
  } | null>(null);

  const money = (
    amount: number,
    options?: { signed?: boolean; compact?: boolean; decimals?: number }
  ) => (privacyMode ? '•••••' : formatMoney(amount, settings.currency, options));

  const parsedQuick = useMemo(
    () => parseQuickEntry(quickText, settings),
    [quickText, settings]
  );

  const todayStr = getTodayDate();
  const upcomingBills = useMemo(() => {
    const monthlyExpenseStatuses = recurring
      .filter((r) => r.active && r.type === 'expense' && r.frequency === 'monthly')
      .map((r) => getRecurringRuleStatus(r, allTransactions, todayStr))
      .filter((s) => s.state !== 'paid');
    return sortRecurringByUrgency(monthlyExpenseStatuses).map((s) => s.rule);
  }, [recurring, allTransactions, todayStr]);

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

  const chartGridColor = isDark ? '#163948' : isClassic ? '#e5e7eb' : '#E5ECEA';
  const chartTextColor = isDark ? '#afc2ce' : isClassic ? '#757575' : '#5C6B73';

  const topCategories = (analytics?.categoryBreakdown ?? []).slice(0, 6);
  const totalCategorySpend = topCategories.reduce((sum, c) => sum + c.amount, 0);
  const topBudgets = budgets.slice(0, 4);

  // Live 14-day daily spending velocity computed from actual ledger transactions
  const velocityData = useMemo(() => {
    const source = allTransactions ?? recentTransactions;
    const byDate = new Map<string, { total: number; count: number }>();
    for (const tx of source) {
      if (tx.type !== 'expense') continue;
      const cur = byDate.get(tx.date) ?? { total: 0, count: 0 };
      cur.total += tx.amount;
      cur.count += 1;
      byDate.set(tx.date, cur);
    }
    const today = new Date();
    const days: Array<{
      date: string;
      label: string;
      amount: number;
      count: number;
      isToday: boolean;
    }> = [];
    for (let offset = 13; offset >= 0; offset -= 1) {
      const dt = new Date(today);
      dt.setDate(today.getDate() - offset);
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
        dt.getDate()
      ).padStart(2, '0')}`;
      const hit = byDate.get(iso) ?? { total: 0, count: 0 };
      days.push({
        date: iso,
        label: String(dt.getDate()),
        amount: Math.round(hit.total),
        count: hit.count,
        isToday: offset === 0,
      });
    }
    const total14 = days.reduce((s, d) => s + d.amount, 0);
    const avg14 = total14 / 14;
    const peak = days.reduce((max, d) => (d.amount > max.amount ? d : max), days[0]);
    return { days, total14, avg14, peak };
  }, [allTransactions, recentTransactions]);

  const renderDelta = (pct: number, invert = false) => {
    if (!Number.isFinite(pct) || pct === 0) {
      return <span className="text-[11px] text-slate-400 dark:text-slate-500 font-mono">0%</span>;
    }
    const isPositive = pct > 0;
    const good = invert ? !isPositive : isPositive;
    return (
      <span
        className={`text-[11px] font-mono tabular-nums font-medium ${
          good ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'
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
        <div className="h-56 rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/70 dark:border-[#163948] animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <div
              key={i}
              className="h-24 rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/70 dark:border-[#163948] animate-pulse"
            />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-8 h-80 rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/70 dark:border-[#163948] animate-pulse" />
          <div className="lg:col-span-4 h-80 rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/70 dark:border-[#163948] animate-pulse" />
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

  const netWorthInfo = computeNetWorthBreakdown(
    analytics?.walletBalances ?? [],
    debtTotals
  );
  const totalLiquid = netWorthInfo.totalLiquid;
  const positiveLiquidTotal = netWorthInfo.liquidAssets;

  const commitQuickCreate = async (
    draft: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>
  ) => {
    if (!onQuickCreate) return;
    setQuickSaving(true);
    try {
      await onQuickCreate(draft);
      setQuickText('');
      setQuickDupState(null);
    } finally {
      setQuickSaving(false);
    }
  };

  const handleQuickSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!parsedQuick || !onQuickCreate) return;
    const candidate: DuplicateTxCandidate = {
      title: parsedQuick.title,
      amount: parsedQuick.amount,
      type: parsedQuick.type,
      category: parsedQuick.category,
      account: parsedQuick.account,
      toAccount: parsedQuick.toAccount,
      date: parsedQuick.date,
    };
    const dup = findDuplicateTransactions(
      candidate,
      allTransactions ?? recentTransactions
    );
    if (dup) {
      setQuickDupState({ draft: parsedQuick, candidate, result: dup });
      return;
    }
    await commitQuickCreate(parsedQuick);
  };

  return (
    <div className="space-y-5 sm:space-y-6">
      {/* Flagship Executive Command Hero */}
      <section className="rounded-2xl surface-card surface-hero amanah-card-emerald bg-white dark:bg-[#001e2b] border p-5 sm:p-7 space-y-5 sm:space-y-6">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 lg:gap-8">
          {/* Primary focal KPI */}
          <div className="min-w-0 space-y-2.5">
            <div className="flex items-center justify-between gap-3 text-[13px] font-medium text-slate-600 dark:text-slate-400">
              <span className="truncate leading-snug">{t.safeToSpendLabel}</span>
              <span className="shrink-0 whitespace-nowrap text-[12.5px] font-normal text-slate-500 dark:text-slate-400">
                <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                  {daysElapsed}/{daysInMonth}
                </span>{' '}
                {settings.language === 'bn' ? 'দিন' : 'days'}
              </span>
            </div>

            <div className="space-y-2">
              <p
                className={`text-[32px] sm:text-[40px] lg:text-[44px] leading-[1.08] font-mono tabular-nums font-semibold tracking-[-0.03em] ${
                  safeToSpend < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-slate-50'
                }`}
              >
                {money(safeToSpend, { signed: safeToSpend < 0, decimals: 0 })}
              </p>

              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[12.5px] text-slate-600 dark:text-slate-300 leading-snug">
                <span className="whitespace-nowrap">
                  {t.safePerDayLabel}{' '}
                  <strong className="font-mono tabular-nums font-semibold text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00]">
                    {money(dailySafeAllowance, { decimals: 0 })}
                  </strong>
                </span>
                {summary.totalExpense > 0 && analytics?.insights && (
                  <>
                    <span aria-hidden="true" className="text-slate-400 dark:text-slate-500">
                      ·
                    </span>
                    <span className="whitespace-nowrap">
                      {settings.language === 'bn' ? 'আনুমানিক ব্যয়' : 'Projected'}{' '}
                      <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
                        {money(analytics.insights.projectedMonthExpense, { decimals: 0 })}
                      </span>
                    </span>
                  </>
                )}
              </div>

              {/* Instant Quick-Action Dock — symmetric 4-up on mobile, single inline row on desktop */}
              <div className="grid grid-cols-4 gap-2 sm:flex sm:flex-wrap sm:items-center sm:gap-2 pt-2">
                <button
                  type="button"
                  onClick={onAddEntry}
                  className="inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[54px] sm:min-h-[36px] px-1.5 sm:px-3.5 py-2 sm:py-0 text-[11.5px] sm:text-[13px] font-semibold leading-none rounded-xl bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400 text-white shadow-xs active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer min-w-0"
                >
                  <ArrowUpRight className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                  <span className="truncate max-w-full">{t.expense}</span>
                </button>
                {onOpenIncome && (
                  <button
                    type="button"
                    onClick={onOpenIncome}
                    className="inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[54px] sm:min-h-[36px] px-1.5 sm:px-3.5 py-2 sm:py-0 text-[11.5px] sm:text-[13px] font-semibold leading-none rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#71f6a8] classic:bg-[#f85606] classic:hover:bg-[#e04800] text-white dark:text-[#001118] classic:text-white shadow-xs active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer min-w-0"
                  >
                    <ArrowDownLeft className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0" />
                    <span className="truncate max-w-full">{t.income}</span>
                  </button>
                )}
                {onOpenTransfer && (
                  <button
                    type="button"
                    onClick={onOpenTransfer}
                    className="inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[54px] sm:min-h-[36px] px-1.5 sm:px-3.5 py-2 sm:py-0 text-[11.5px] sm:text-[13px] font-medium leading-none rounded-xl bg-white/90 dark:bg-[#082b39] border border-slate-200/90 dark:border-[#1c4657] text-slate-700 dark:text-slate-200 hover:border-emerald-400 dark:hover:border-[#00ed64]/50 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer min-w-0"
                  >
                    <ArrowLeftRight className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0 text-teal-600 dark:text-[#2dd4bf] classic:text-[#ff702e]" />
                    <span className="truncate max-w-full">{t.transfer}</span>
                  </button>
                )}
                {onManageWallets && (
                  <button
                    type="button"
                    onClick={onManageWallets}
                    className="inline-flex flex-col sm:flex-row items-center justify-center gap-1 sm:gap-1.5 min-h-[54px] sm:min-h-[36px] px-1.5 sm:px-3.5 py-2 sm:py-0 text-[11.5px] sm:text-[13px] font-medium leading-none rounded-xl bg-white/90 dark:bg-[#082b39] border border-slate-200/90 dark:border-[#1c4657] text-slate-700 dark:text-slate-200 hover:border-emerald-400 dark:hover:border-[#00ed64]/50 active:scale-[0.97] transition-all whitespace-nowrap cursor-pointer min-w-0"
                  >
                    <SlidersHorizontal className="w-4 h-4 sm:w-3.5 sm:h-3.5 shrink-0 text-slate-500 dark:text-slate-300" />
                    <span className="truncate max-w-full">{settings.language === 'bn' ? 'ওয়ালেট' : 'Wallets'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Integrated Secondary Financial Columns */}
          <div className="grid grid-cols-3 gap-3 sm:gap-8 pt-4 lg:pt-0 border-t lg:border-t-0 lg:border-l lg:pl-9 border-slate-200/70 dark:border-[#163948] shrink-0">
            <div className="min-w-0 space-y-1">
              <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate leading-snug">
                {t.kpiTotalIncome}
              </p>
              <p className="text-[17px] sm:text-[21px] leading-tight font-mono tabular-nums font-semibold tracking-[-0.02em] text-emerald-700 dark:text-emerald-400 truncate">
                {money(summary.totalIncome, { decimals: 0 })}
              </p>
              {summary.incomeDeltaPct !== 0 && (
                <div className="leading-none">{renderDelta(summary.incomeDeltaPct)}</div>
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate leading-snug">
                {t.kpiTotalExpense}
              </p>
              <p className="text-[17px] sm:text-[21px] leading-tight font-mono tabular-nums font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 truncate">
                {money(summary.totalExpense, { decimals: 0 })}
              </p>
              {summary.expenseDeltaPct !== 0 && (
                <div className="leading-none">{renderDelta(summary.expenseDeltaPct, true)}</div>
              )}
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 truncate leading-snug">
                {t.kpiSavingsRate}
              </p>
              <p className="text-[17px] sm:text-[21px] leading-tight font-mono tabular-nums font-semibold tracking-[-0.02em] text-slate-900 dark:text-slate-50 truncate">
                {privacyMode ? '••%' : `${summary.savingsRate.toFixed(1)}%`}
              </p>
            </div>
          </div>
        </div>

        {/* Proportional Monthly Allocation Track with Pace Marker */}
        <div className="space-y-2.5 pt-0.5">
          <div className="relative h-2.5 w-full rounded-full bg-slate-100 dark:bg-[#082b39] overflow-visible flex">
            <div className="w-full h-full rounded-full overflow-hidden flex">
              <div
                className="h-full bg-emerald-600 dark:bg-[#00ed64]"
                style={{ width: `${spentPct}%` }}
              />
              <div
                className="h-full bg-amber-400 dark:bg-amber-500"
                style={{ width: `${billsPct}%` }}
              />
              <div
                className="h-full bg-emerald-200/80 dark:bg-emerald-900/50"
                style={{ width: `${remainPct}%` }}
              />
            </div>
            <span
              className="absolute -top-1 -bottom-1 w-[2px] bg-slate-700/60 dark:bg-white/70 rounded-full pointer-events-none"
              style={{ left: `${monthPacePct}%` }}
              title={`${t.paceTodayLabel}: ${monthPacePct}%`}
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 text-[12px] text-slate-600 dark:text-slate-400">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-emerald-600 dark:bg-[#00ed64] shrink-0" />
                {t.spent}{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                  {money(summary.totalExpense, { decimals: 0 })}
                </span>
              </span>
              {upcomingBillsTotal > 0 && (
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-2 h-2 rounded-full bg-amber-400 dark:bg-amber-500 shrink-0" />
                  {t.safeUpcomingLabel}{' '}
                  <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                    {money(upcomingBillsTotal, { decimals: 0 })}
                  </span>
                </span>
              )}
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span className="w-2 h-2 rounded-full bg-emerald-200 dark:bg-emerald-800 shrink-0" />
                {t.remaining}{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                  {money(Math.max(0, safeToSpend), { decimals: 0 })}
                </span>
              </span>
            </div>
            <span className="text-slate-500 dark:text-slate-400 whitespace-nowrap">
              {t.paceTodayLabel}{' '}
              <span className="font-mono tabular-nums font-semibold text-slate-700 dark:text-slate-300">
                {monthPacePct}%
              </span>
            </span>
          </div>
        </div>

        {/* Sleek Inline Natural-Language Quick-Log Bar */}
        {onQuickCreate && (
          <form onSubmit={handleQuickSubmit} className="space-y-2 pt-1">
            <div className="flex items-center gap-2 rounded-xl bg-white dark:bg-[#001118]/80 border border-slate-200/90 dark:border-[#163948] focus-within:border-emerald-600 dark:focus-within:border-emerald-400 focus-within:ring-2 focus-within:ring-emerald-600/15 pl-3 pr-1.5 py-1.5 transition-colors">
              <Zap className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <input
                type="text"
                value={quickText}
                onChange={(e) => setQuickText(e.target.value)}
                placeholder={t.quickLogPlaceholder}
                className="flex-1 min-w-0 bg-transparent py-1 text-[13.5px] sm:text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400/90 dark:placeholder:text-slate-500 focus:outline-none focus-visible:shadow-none"
              />
              <button
                type="submit"
                disabled={!parsedQuick || quickSaving}
                className="inline-flex items-center gap-1 min-h-[34px] px-3.5 py-1.5 text-[12.5px] font-semibold rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 classic:bg-[#f85606] classic:hover:bg-[#e04800] text-white dark:text-[#001118] classic:text-white disabled:bg-slate-100 disabled:text-slate-400 dark:disabled:bg-slate-800 dark:disabled:text-slate-500 classic:disabled:bg-slate-100 classic:disabled:text-slate-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-default"
              >
                <CornerDownLeft className="w-3.5 h-3.5" />
                {t.quickLogBtn}
              </button>
            </div>
            {parsedQuick ? (
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-1 text-xs text-slate-600 dark:text-slate-300 animate-panel-in">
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
                        : 'text-rose-600 dark:text-rose-400'
                  }`}
                >
                  {formatMoney(parsedQuick.amount, settings.currency, { decimals: 0 })}
                </span>
              </div>
            ) : (
              <div className="flex items-center gap-x-2 overflow-x-auto no-scrollbar px-0.5 text-[11.5px] text-slate-500 dark:text-slate-400">
                <span className="shrink-0 font-medium">
                  {settings.language === 'bn' ? 'উদাহরণ:' : 'Try:'}
                </span>
                {(settings.language === 'bn'
                  ? ['লাঞ্চ 180 নগদ', 'রিকশা 60 ক্যাশ', 'বাজার 500 বিকাশ']
                  : ['Lunch 180 cash', 'Coffee 120 bkash', 'Groceries 650 card']
                ).map((sample, idx) => (
                  <span key={sample} className="inline-flex items-center gap-x-2 shrink-0">
                    {idx > 0 && (
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => setQuickText(sample)}
                      className="hover:text-emerald-700 dark:hover:text-emerald-400 transition-colors whitespace-nowrap cursor-pointer font-mono"
                    >
                      {sample}
                    </button>
                  </span>
                ))}
              </div>
            )}
          </form>
        )}
      </section>

      {/* Actionable Real-Data Insights Strip */}
      {analytics &&
        (() => {
          const insightCount =
            (settings.monthlyIncomeGoal > 0 ? 1 : 0) +
            (analytics.insights.topExpenseAmount > 0 ? 1 : 0) +
            (analytics.insights.fastestGrowingCategory ? 1 : 0);
          if (insightCount === 0) return null;
          const gridColsClass =
            insightCount === 1
              ? 'md:grid-cols-1'
              : insightCount === 2
                ? 'md:grid-cols-2'
                : 'md:grid-cols-3';
          return (
          <section className={`grid grid-cols-1 ${gridColsClass} gap-3`}>
            {settings.monthlyIncomeGoal > 0 && (
              <div className="rounded-2xl surface-card amanah-card-teal bg-white dark:bg-[#001e2b] border p-4 space-y-2">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 font-medium">
                    <Target className="w-3.5 h-3.5 text-emerald-700 dark:text-emerald-400 shrink-0" />
                    {settings.language === 'bn' ? 'মাসিক আয়ের লক্ষ্য' : 'Income goal pace'}
                  </span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
                    {privacyMode
                      ? '••%'
                      : `${Math.min(
                          999,
                          Math.round((summary.totalIncome / settings.monthlyIncomeGoal) * 100)
                        )}%`}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-emerald-600 dark:bg-emerald-500"
                    style={{
                      width: `${Math.min(
                        100,
                        (summary.totalIncome / settings.monthlyIncomeGoal) * 100
                      )}%`,
                    }}
                  />
                </div>
                <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400">
                  {money(summary.totalIncome, { decimals: 0 })} /{' '}
                  {money(settings.monthlyIncomeGoal, { decimals: 0 })}
                </p>
              </div>
            )}

            {analytics.insights.topExpenseAmount > 0 && (
              <button
                type="button"
                onClick={() =>
                  onDrillDown?.({ category: analytics.insights.topExpenseCategory })
                }
                className="rounded-2xl surface-card amanah-card-rose bg-white dark:bg-[#001e2b] border hover:border-rose-400/70 dark:hover:border-rose-500/60 p-4 text-left space-y-1 transition-colors cursor-pointer"
              >
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {settings.language === 'bn' ? 'সর্বোচ্চ একক খরচ' : 'Largest expense'}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {analytics.insights.topExpenseTitle}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                    {money(analytics.insights.topExpenseAmount, { decimals: 0 })}
                  </span>
                  <span aria-hidden="true"> · </span>
                  {translateCategory(
                    analytics.insights.topExpenseCategory,
                    settings.language
                  )}
                </p>
              </button>
            )}

            {analytics.insights.fastestGrowingCategory && (
              <button
                type="button"
                onClick={() =>
                  onDrillDown?.({
                    category: analytics.insights.fastestGrowingCategory!.category,
                  })
                }
                className="rounded-2xl surface-card surface-interactive amanah-card-amber bg-white dark:bg-[#001e2b] border hover:border-amber-400/80 dark:hover:border-amber-400/70 p-4 text-left space-y-1 cursor-pointer"
              >
                <p className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                  <TrendingUp className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                  {settings.language === 'bn' ? 'সবচেয়ে বেশি বেড়েছে' : 'Fastest rise vs last month'}
                </p>
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                  {translateCategory(
                    analytics.insights.fastestGrowingCategory.category,
                    settings.language
                  )}
                </p>
                <p className="text-xs font-mono tabular-nums text-amber-700 dark:text-amber-400">
                  +{money(analytics.insights.fastestGrowingCategory.deltaAmount, { decimals: 0 })}
                </p>
              </button>
            )}
          </section>
          );
        })()}

      {/* 14-Day Daily Spending Velocity Strip (real ledger data) */}
      {velocityData.total14 > 0 && (
        <section className="rounded-2xl surface-card amanah-card-teal bg-white dark:bg-[#001e2b] border p-4 sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-slate-50">
                <Flame className="w-4 h-4 text-rose-500 dark:text-rose-400 shrink-0" />
                {settings.language === 'bn' ? (
                  <>গত <span className="font-mono tabular-nums">14</span> দিনের খরচের গতি</>
                ) : (
                  '14-Day Spending Pulse'
                )}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {settings.language === 'bn' ? 'মোট' : 'Total'}{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                  {money(velocityData.total14, { decimals: 0 })}
                </span>
                <span aria-hidden="true"> · </span>
                {settings.language === 'bn' ? 'দৈনিক গড়' : 'Avg/day'}{' '}
                <span className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                  {money(velocityData.avg14, { decimals: 0 })}
                </span>
                {velocityData.peak && velocityData.peak.amount > 0 && (
                  <>
                    <span aria-hidden="true"> · </span>
                    {settings.language === 'bn' ? 'সর্বোচ্চ' : 'Peak'}{' '}
                    <span className="font-mono tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                      {money(velocityData.peak.amount, { decimals: 0 })}
                    </span>{' '}
                    ({formatShortDate(velocityData.peak.date, settings.language)})
                  </>
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.viewAll}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[118px] w-full">
            <ResponsiveContainer width="100%" height={118}>
              <BarChart
                data={velocityData.days}
                margin={{ top: 6, right: 4, left: 4, bottom: 0 }}
              >
                <XAxis
                  dataKey="label"
                  axisLine={false}
                  tickLine={false}
                  tick={{ fill: chartTextColor, fontSize: 10 }}
                />
                <Tooltip
                  cursor={{ fill: isDark ? 'rgba(255,255,255,0.05)' : 'rgba(15,23,42,0.04)' }}
                  contentStyle={{
                    backgroundColor: isDark ? '#001e2b' : '#FFFFFF',
                    borderColor: isDark ? '#1c4657' : '#E2E8F0',
                    borderRadius: '12px',
                    fontSize: '12px',
                    boxShadow: '0 8px 24px rgba(15,23,42,0.14)',
                    color: isDark ? '#F1F5F9' : '#0F172A',
                  }}
                  labelFormatter={(_, payload) => {
                    const row = payload?.[0]?.payload as
                      | { date: string; count: number }
                      | undefined;
                    if (!row) return '';
                    return `${formatShortDate(row.date, settings.language)} · ${row.count} ${
                      settings.language === 'bn' ? 'টি এন্ট্রি' : row.count === 1 ? 'entry' : 'entries'
                    }`;
                  }}
                  formatter={(val: unknown) => [
                    money(Number(val ?? 0), { decimals: 0 }),
                    t.expense,
                  ]}
                />
                {velocityData.avg14 > 0 && (
                  <ReferenceLine
                    y={velocityData.avg14}
                    stroke={accentSoftHex}
                    strokeDasharray="4 4"
                    strokeOpacity={0.7}
                  />
                )}
                <Bar
                  dataKey="amount"
                  radius={[6, 6, 2, 2]}
                  maxBarSize={28}
                  isAnimationActive={false}
                  onClick={() => onNavigate('transactions')}
                  className="cursor-pointer"
                >
                  {velocityData.days.map((entry) => (
                    <Cell
                      key={entry.date}
                      fill={
                        entry.isToday
                          ? accentHex
                          : entry.amount > velocityData.avg14 * 1.35 && velocityData.avg14 > 0
                            ? expenseHex
                            : isDark
                              ? '#0d9488'
                              : isClassic
                                ? '#ffc6a6'
                                : '#71f6a8'
                      }
                    />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      )}

      {/* Live Wallet Balances & Net Worth Strip */}
      {(analytics?.walletBalances ?? []).length > 0 && (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-0.5">
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {t.walletBalancesTitle}
                </h2>
                <span
                  className={`text-sm font-mono tabular-nums font-bold ${
                    totalLiquid < 0
                      ? 'text-rose-600 dark:text-rose-400'
                      : 'text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]'
                  }`}
                >
                  {money(totalLiquid, { decimals: 0 })}
                </span>
                {(netWorthInfo.receivables > 0 || netWorthInfo.payables > 0) && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    · {settings.language === 'bn' ? 'নেট সম্পদ' : 'Net Worth'}:{' '}
                    <strong className="font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200">
                      {money(netWorthInfo.netWorth, { decimals: 0 })}
                    </strong>
                  </span>
                )}
              </div>
              {(netWorthInfo.receivables > 0 || netWorthInfo.payables > 0 || netWorthInfo.negativeWallets > 0) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-slate-400">
                  {netWorthInfo.receivables > 0 && (
                    <span>
                      {settings.language === 'bn' ? 'পাওনা' : 'Receivable'}:{' '}
                      <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                        +{money(netWorthInfo.receivables, { decimals: 0 })}
                      </span>
                    </span>
                  )}
                  {netWorthInfo.payables > 0 && (
                    <span>
                      {settings.language === 'bn' ? 'দেনা' : 'Payable'}:{' '}
                      <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        -{money(netWorthInfo.payables, { decimals: 0 })}
                      </span>
                    </span>
                  )}
                  {netWorthInfo.negativeWallets > 0 && (
                    <span>
                      {settings.language === 'bn' ? 'মাইনাস/কার্ড বকেয়া' : 'Overdrawn/Due'}:{' '}
                      <span className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                        -{money(netWorthInfo.negativeWallets, { decimals: 0 })}
                      </span>
                    </span>
                  )}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {onManageWallets && (
                <button
                  type="button"
                  onClick={onManageWallets}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 text-xs font-semibold rounded-xl border border-emerald-200/90 dark:border-emerald-500/35 classic:border-[#f85606]/35 bg-emerald-50/75 dark:bg-emerald-950/40 classic:bg-[#fff5ef] text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00] hover:bg-emerald-100/80 dark:hover:bg-emerald-950/65 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {settings.language === 'bn' ? 'ব্যালেন্স সেট / যোগ' : 'Set Balances'}
                </button>
              )}
              {onOpenTransfer && (
                <button
                  type="button"
                  onClick={onOpenTransfer}
                  className="inline-flex items-center gap-1.5 min-h-[34px] px-3 text-xs font-semibold rounded-xl border border-slate-200/80 dark:border-[#163948] bg-white dark:bg-[#001e2b] text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/35 hover:border-emerald-300 dark:hover:border-emerald-500/60 transition-colors cursor-pointer whitespace-nowrap"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  {t.quickTransferBtn}
                </button>
              )}
            </div>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
            {analytics!.walletBalances.map((w, idx, list) => {
              const meta = getWalletMeta(w.account);
              const Icon = meta.icon;
              const isLast = idx === list.length - 1;
              const orphanSpanClass = isLast
                ? [
                    list.length % 2 === 1 ? 'col-span-2' : 'col-span-1',
                    list.length % 3 === 1 ? 'sm:col-span-3' : 'sm:col-span-1',
                    list.length % 4 === 1 ? 'lg:col-span-4' : 'lg:col-span-1',
                    list.length % 5 === 1 ? 'xl:col-span-5' : 'xl:col-span-1',
                  ].join(' ')
                : '';
              const sharePct =
                positiveLiquidTotal > 0 && w.balance > 0
                  ? Math.min(100, (w.balance / positiveLiquidTotal) * 100)
                  : 0;
              return (
                <button
                  key={w.account}
                  type="button"
                  onClick={() => onDrillDown?.({ account: w.account })}
                  className={`group min-w-0 rounded-2xl surface-card surface-interactive amanah-card-slate bg-white dark:bg-[#001e2b] border hover:border-emerald-500/70 dark:hover:border-[#00ed64]/60 classic:hover:border-[#f85606]/70 p-3.5 sm:p-4 text-left cursor-pointer ${orphanSpanClass}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
                      <Icon className={`w-3.5 h-3.5 shrink-0 ${meta.accent}`} />
                      <span className="truncate">{translateAccount(w.account, settings.language)}</span>
                    </span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 group-hover:text-teal-600 dark:group-hover:text-teal-400 transition-colors shrink-0" />
                  </div>
                  <p
                    className={`mt-2.5 text-base sm:text-lg font-mono tabular-nums font-semibold tracking-tight truncate ${
                      w.balance < 0
                        ? 'text-rose-600 dark:text-rose-400'
                        : 'text-slate-900 dark:text-slate-50'
                    }`}
                  >
                    {money(w.balance, { decimals: 0 })}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <div className="flex-1 h-1 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${meta.bar}`}
                        style={{ width: `${sharePct}%` }}
                      />
                    </div>
                    <span className="text-[10px] font-mono tabular-nums text-slate-400 dark:text-slate-500 shrink-0">
                      {privacyMode ? '••%' : `${sharePct.toFixed(0)}%`}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Primary Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <div className="lg:col-span-8 rounded-2xl surface-card amanah-card-slate bg-white dark:bg-[#001e2b] border p-5 sm:p-6 flex flex-col min-w-0">
          <div className="flex items-start justify-between gap-4 mb-5">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50 truncate">
                {t.cashFlowTitle}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {t.cashFlowSub}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('analytics')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 whitespace-nowrap shrink-0 cursor-pointer min-h-[32px]"
            >
              {t.navAnalytics}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex-1 min-h-[240px]">
            <ResponsiveContainer width="100%" height={248}>
              <AreaChart
                data={analytics?.monthlySeries ?? []}
                margin={{ top: 8, right: 6, left: -8, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="incomeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={accentHex} stopOpacity={isDark ? 0.34 : 0.28} />
                    <stop offset="100%" stopColor={accentHex} stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="expenseGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor={expenseHex} stopOpacity={isDark ? 0.3 : 0.2} />
                    <stop offset="100%" stopColor={expenseHex} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke={chartGridColor} vertical={false} />
                <XAxis
                  dataKey="label"
                  stroke={chartTextColor}
                  tick={{ fill: chartTextColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                  dy={6}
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
                  cursor={{
                    stroke: isDark ? '#2b586b' : '#CBD5E1',
                    strokeWidth: 1,
                    strokeDasharray: '4 4',
                  }}
                  content={
                    <CashFlowTooltip
                      formatValue={(v) => money(v, { decimals: 0 })}
                      incomeLabel={t.income}
                      expenseLabel={t.expense}
                    />
                  }
                />
                <Area
                  type="monotone"
                  dataKey="income"
                  stroke={accentHex}
                  strokeWidth={2.5}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: isDark ? '#001e2b' : '#FFFFFF' }}
                  fill="url(#incomeGrad)"
                  isAnimationActive={false}
                />
                <Area
                  type="monotone"
                  dataKey="expense"
                  stroke={expenseHex}
                  strokeWidth={2.2}
                  activeDot={{ r: 5, strokeWidth: 2, stroke: isDark ? '#001e2b' : '#FFFFFF' }}
                  fill="url(#expenseGrad)"
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="flex items-center gap-6 mt-4 pt-3.5 border-t border-slate-100 dark:border-[#163948] text-xs text-slate-600 dark:text-slate-400">
            <span className="inline-flex items-center gap-2">
              <span
                className="w-3 h-1 rounded-full"
                style={{ backgroundColor: accentHex }}
              />
              {t.income}
            </span>
            <span className="inline-flex items-center gap-2">
              <span
                className="w-3 h-1 rounded-full"
                style={{ backgroundColor: expenseHex }}
              />
              {t.expense}
            </span>
          </div>
        </div>

        {/* Category Donut with Center Total */}
        <div className="lg:col-span-4 rounded-2xl surface-card amanah-card-sky bg-white dark:bg-[#001e2b] border p-5 sm:p-6 flex flex-col">
          <div className="mb-3">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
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
            <div className="flex-1 flex flex-col justify-between gap-4">
              <div className="relative h-[184px]">
                <ResponsiveContainer width="100%" height={184}>
                  <PieChart>
                    <Pie
                      data={topCategories}
                      dataKey="amount"
                      nameKey="category"
                      innerRadius={58}
                      outerRadius={80}
                      paddingAngle={2.5}
                      stroke="none"
                      isAnimationActive={false}
                    >
                      {topCategories.map((item, idx) => (
                        <Cell key={item.category} fill={getCategoryColor(idx)} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: isDark ? '#111827' : '#FFFFFF',
                        borderColor: isDark ? '#334155' : '#E2E8F0',
                        borderRadius: '12px',
                        fontSize: '12px',
                        boxShadow: '0 8px 24px rgba(15,23,42,0.12)',
                        color: isDark ? '#F1F5F9' : '#0F172A',
                      }}
                      formatter={(val: unknown, name: unknown) => [
                        money(Number(val ?? 0), { decimals: 0 }),
                        translateCategory(String(name ?? ''), settings.language),
                      ]}
                    />
                  </PieChart>
                </ResponsiveContainer>
                {/* Center KPI Readout */}
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-6">
                  <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {t.spent}
                  </span>
                  <span className="text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-50 mt-0.5 truncate max-w-[100px]">
                    {money(totalCategorySpend, { compact: true })}
                  </span>
                </div>
              </div>
              <div className="space-y-0.5">
                {topCategories.map((item, idx) => (
                  <button
                    key={item.category}
                    type="button"
                    onClick={() => onDrillDown?.({ category: item.category })}
                    className="w-full flex items-center justify-between gap-3 text-xs py-1.5 px-2 -mx-2 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800/50 transition-colors cursor-pointer text-left"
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
                      <span className="text-slate-400 dark:text-slate-500">
                        {item.percent.toFixed(0)}%
                      </span>{' '}
                      · {money(item.amount, { decimals: 0 })}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Split: Recent Activity + Budget Pace & Upcoming Bills */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-8 rounded-2xl surface-card amanah-card-slate bg-white dark:bg-[#001e2b] border overflow-hidden">
          <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-slate-100 dark:border-[#163948]">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
                {t.recentTransactions}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('transactions')}
              className="inline-flex items-center gap-1 text-xs font-medium text-teal-700 dark:text-teal-400 hover:text-teal-800 dark:hover:text-teal-300 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.viewAll}
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentTransactions.length === 0 ? (
            <div className="px-6 py-14 text-center">
              <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
                {t.noTransactions}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {t.noTransactionsSub}
              </p>
              <button
                type="button"
                onClick={onAddEntry}
                className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 rounded-xl transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                {t.addFirstEntry}
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
              {recentTransactions.slice(0, 7).map((tx) => (
                <div
                  key={tx.id}
                  onClick={() => onEditEntry(tx)}
                  className="group flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 hover:bg-slate-50/90 dark:hover:bg-slate-800/35 active:bg-slate-100 dark:active:bg-slate-800 transition-colors cursor-pointer"
                >
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    <CategoryIcon category={tx.category} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {tx.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {translateCategory(tx.category, settings.language)}
                        <span aria-hidden="true"> · </span>
                        {tx.type === 'transfer' && tx.toAccount
                          ? `${translateAccount(tx.account, settings.language)} → ${translateAccount(tx.toAccount, settings.language)}`
                          : translateAccount(tx.account, settings.language)}
                        <span aria-hidden="true"> · </span>
                        <span className="font-mono tabular-nums">
                          {formatShortDate(tx.date, settings.language)}
                        </span>
                      </p>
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
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700/70 cursor-pointer"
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
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-600 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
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
          <div className="rounded-2xl surface-card amanah-card-indigo bg-white dark:bg-[#001e2b] border p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-4">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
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
                    ? 'bg-rose-600 dark:bg-rose-500'
                    : warn
                      ? 'bg-amber-500'
                      : 'bg-emerald-600 dark:bg-[#00ed64]';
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
                              ? 'text-rose-600 dark:text-rose-400 font-semibold'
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

          <div className="rounded-2xl surface-card amanah-card-amber bg-white dark:bg-[#001e2b] border p-5 sm:p-6">
            <div className="flex items-center justify-between gap-3 mb-3.5">
              <div className="flex items-center gap-2 min-w-0">
                <CalendarClock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-50 truncate">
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
              <div className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {upcomingBills.slice(0, 4).map((bill) => (
                  <div
                    key={bill.id}
                    className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 dark:text-slate-100 truncate">
                        {bill.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        <span className="font-mono tabular-nums">
                          {money(bill.amount, { decimals: 0 })}
                        </span>{' '}
                        · {translateAccount(bill.account, settings.language)}
                      </p>
                    </div>
                    {(onOpenRecordRecurring || onRecordRecurring) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenRecordRecurring) {
                            onOpenRecordRecurring(bill);
                          } else if (onRecordRecurring) {
                            void onRecordRecurring(bill.id);
                          }
                        }}
                        className="px-2.5 py-1.5 text-[11px] font-semibold rounded-lg text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 hover:bg-teal-100 dark:hover:bg-teal-900/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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

      <DuplicateAlertModal
        open={Boolean(quickDupState)}
        settings={settings}
        privacyMode={privacyMode}
        candidate={quickDupState?.candidate}
        result={quickDupState?.result}
        submitting={quickSaving}
        onCancel={() => {
          setQuickDupState(null);
        }}
        onModify={() => {
          if (quickDupState) {
            const draft = quickDupState.draft;
            setQuickDupState(null);
            onModifyQuickEntry?.(draft);
          } else {
            setQuickDupState(null);
          }
        }}
        onForceAdd={() => {
          if (quickDupState) {
            void commitQuickCreate(quickDupState.draft);
          }
        }}
      />
    </div>
  );
}
