import { useMemo, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { AnalyticsResponse, AppSettings, Transaction } from '../types';
import { downloadTransactionsCsv } from '../lib/analytics';
import { isBalanceAdjustmentTx } from '../lib/wallets';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import {
  formatMoney,
  formatMonthLabel,
  formatShortDate,
  getCategoryColor,
  getCurrentMonth,
  getTodayDate,
} from '../lib/format';
import { CashFlowSankey } from './CashFlowSankey';
import { CategoryIcon } from './CategoryIcon';

interface AnalyticsViewProps {
  settings: AppSettings;
  analytics: AnalyticsResponse | null;
  rangeMonths: 6 | 12;
  onChangeRange: (months: 6 | 12) => void;
  transactions?: Transaction[];
  selectedMonth?: string;
  privacyMode?: boolean;
  onEditEntry?: (tx: Transaction) => void;
  onSelectCategory?: (category: string) => void;
}

const WEEKDAYS_BN = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
const WEEKDAYS_EN = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AnalyticsView({
  settings,
  analytics,
  rangeMonths,
  onChangeRange,
  transactions = [],
  selectedMonth = getCurrentMonth(),
  privacyMode = false,
  onEditEntry,
  onSelectCategory,
}: AnalyticsViewProps) {
  const t = COPY[settings.language];
  const isDark = settings.theme === 'dark';
  const gridColor = isDark ? '#1A2233' : '#EEF2F6';
  const tickColor = isDark ? '#94A3B8' : '#64748B';
  const tooltipStyle = {
    backgroundColor: isDark ? '#111827' : '#FFFFFF',
    borderColor: isDark ? '#334155' : '#E2E8F0',
    borderRadius: '12px',
    fontSize: '12px',
    boxShadow: isDark ? '0 12px 32px rgba(0,0,0,0.5)' : '0 8px 24px rgba(15,23,42,0.08)',
    color: isDark ? '#F1F5F9' : '#0F172A',
  };

  const activeMonth = selectedMonth === 'all' ? getCurrentMonth() : selectedMonth;
  const [selectedDay, setSelectedDay] = useState<string | null>(null);

  const money = (
    amount: number,
    options?: { signed?: boolean; compact?: boolean; decimals?: number }
  ) => (privacyMode ? '•••••' : formatMoney(amount, settings.currency, options));

  const heatmap = useMemo(() => {
    const [yearStr, monthStr] = activeMonth.split('-');
    const year = Number(yearStr) || new Date().getFullYear();
    const monthIdx = (Number(monthStr) || new Date().getMonth() + 1) - 1;
    const firstDay = new Date(year, monthIdx, 1).getDay();
    const daysInMonth = new Date(year, monthIdx + 1, 0).getDate();

    const dailySpend = new Map<string, number>();
    const dailyCount = new Map<string, number>();
    for (const tx of transactions) {
      if (isBalanceAdjustmentTx(tx)) continue;
      if (!tx.date.startsWith(`${activeMonth}-`)) continue;
      dailyCount.set(tx.date, (dailyCount.get(tx.date) ?? 0) + 1);
      if (tx.type === 'expense') {
        dailySpend.set(tx.date, (dailySpend.get(tx.date) ?? 0) + tx.amount);
      }
    }

    let maxSpend = 0;
    dailySpend.forEach((v) => {
      if (v > maxSpend) maxSpend = v;
    });

    const cells: Array<{
      date: string | null;
      day: number;
      spend: number;
      count: number;
      level: 0 | 1 | 2 | 3 | 4;
    }> = [];

    for (let pad = 0; pad < firstDay; pad += 1) {
      cells.push({ date: null, day: 0, spend: 0, count: 0, level: 0 });
    }
    for (let d = 1; d <= daysInMonth; d += 1) {
      const dateStr = `${activeMonth}-${String(d).padStart(2, '0')}`;
      const spend = dailySpend.get(dateStr) ?? 0;
      const count = dailyCount.get(dateStr) ?? 0;
      let level: 0 | 1 | 2 | 3 | 4 = 0;
      if (spend > 0 && maxSpend > 0) {
        const ratio = spend / maxSpend;
        if (ratio >= 0.75) level = 4;
        else if (ratio >= 0.45) level = 3;
        else if (ratio >= 0.2) level = 2;
        else level = 1;
      }
      cells.push({ date: dateStr, day: d, spend, count, level });
    }

    let noSpendDays = 0;
    let peakDay: { date: string; spend: number } | null = null;
    const todayStr = getTodayDate();
    for (const c of cells) {
      if (!c.date) continue;
      if (c.date <= todayStr && c.spend === 0) noSpendDays += 1;
      if (c.spend > 0 && (!peakDay || c.spend > peakDay.spend)) {
        peakDay = { date: c.date, spend: c.spend };
      }
    }

    return { cells, maxSpend, noSpendDays, peakDay };
  }, [activeMonth, transactions]);

  const selectedDayTxs = useMemo(() => {
    if (!selectedDay || !selectedDay.startsWith(`${activeMonth}-`)) return [];
    return transactions.filter((tx) => tx.date === selectedDay);
  }, [activeMonth, selectedDay, transactions]);

  const weekdaySeries = useMemo(() => {
    const labels = settings.language === 'bn' ? WEEKDAYS_BN : WEEKDAYS_EN;
    const totals = [0, 0, 0, 0, 0, 0, 0];
    const counts = [0, 0, 0, 0, 0, 0, 0];
    for (const tx of transactions) {
      if (isBalanceAdjustmentTx(tx)) continue;
      if (tx.type !== 'expense') continue;
      const [y, m, d] = tx.date.split('-').map(Number);
      if (!y || !m || !d) continue;
      const dow = new Date(y, m - 1, d).getDay();
      totals[dow] += tx.amount;
      counts[dow] += 1;
    }
    return labels.map((day, idx) => ({
      day,
      amount: Math.round(totals[idx]),
      count: counts[idx],
    }));
  }, [transactions, settings.language]);

  const topPayees = useMemo(() => {
    const map = new Map<string, { title: string; category: string; total: number; count: number }>();
    for (const tx of transactions) {
      if (isBalanceAdjustmentTx(tx)) continue;
      if (tx.type !== 'expense') continue;
      const key = tx.title.trim().toLowerCase();
      const prev = map.get(key);
      if (prev) {
        prev.total += tx.amount;
        prev.count += 1;
      } else {
        map.set(key, {
          title: tx.title,
          category: tx.category,
          total: tx.amount,
          count: 1,
        });
      }
    }
    return [...map.values()].sort((a, b) => b.total - a.total).slice(0, 6);
  }, [transactions]);

  const levelClasses = (level: 0 | 1 | 2 | 3 | 4) => {
    switch (level) {
      case 1:
        return 'bg-teal-100 dark:bg-teal-950/70 text-teal-900 dark:text-teal-200 border-teal-200/80 dark:border-teal-900';
      case 2:
        return 'bg-teal-300/75 dark:bg-teal-800/80 text-teal-950 dark:text-teal-50 border-teal-300 dark:border-teal-700';
      case 3:
        return 'bg-teal-600 dark:bg-teal-600 text-white border-teal-700 dark:border-teal-500';
      case 4:
        return 'bg-amber-500 dark:bg-amber-600 text-white border-amber-600 dark:border-amber-500';
      default:
        return 'bg-slate-50 dark:bg-slate-800/50 text-slate-600 dark:text-slate-400 border-slate-200/70 dark:border-[#163948]';
    }
  };

  const weekdays = settings.language === 'bn' ? WEEKDAYS_BN : WEEKDAYS_EN;
  const activeSelectedDay =
    selectedDay && selectedDay.startsWith(`${activeMonth}-`) ? selectedDay : null;

  return (
    <div className="space-y-6">
      {/* Print-only executive monthly PDF report */}
      <div className="hidden print:block pb-6 mb-6 border-b-2 border-slate-300 space-y-5 text-slate-900">
        <div className="flex items-end justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-slate-900">
              {t.brand} — {settings.language === 'bn' ? 'মাসিক আর্থিক প্রতিবেদন' : 'Monthly Financial Report'}
            </h1>
            <p className="text-sm text-slate-600 mt-1">
              {settings.profileName} · {formatMonthLabel(selectedMonth, settings.language)}
            </p>
          </div>
          <div className="text-right text-xs text-slate-500">
            <p>{settings.language === 'bn' ? 'প্রস্তুতির তারিখ' : 'Generated on'}</p>
            <p className={`${settings.language === 'bn' ? 'font-sans' : 'font-mono'} tabular-nums font-medium text-slate-700`}>
              {formatShortDate(getTodayDate(), settings.language)}
            </p>
          </div>
        </div>

        {analytics && (
          <>
            <div className="grid grid-cols-4 gap-3">
              <div className="rounded-xl border border-slate-300 p-3">
                <p className="text-[11px] font-medium text-slate-500">{t.kpiTotalIncome}</p>
                <p className={`mt-1 text-base font-bold text-emerald-800 ${settings.language === 'bn' ? 'font-sans' : 'font-mono'} tabular-nums`}>
                  {money(analytics.summary.totalIncome, { decimals: 0 })}
                </p>
              </div>
              <div className="rounded-xl border border-slate-300 p-3">
                <p className="text-[11px] font-medium text-slate-500">{t.kpiTotalExpense}</p>
                <p className={`mt-1 text-base font-bold text-slate-900 ${settings.language === 'bn' ? 'font-sans' : 'font-mono'} tabular-nums`}>
                  {money(analytics.summary.totalExpense, { decimals: 0 })}
                </p>
              </div>
              <div className="rounded-xl border border-slate-300 p-3">
                <p className="text-[11px] font-medium text-slate-500">{t.kpiNetBalance}</p>
                <p className={`mt-1 text-base font-bold text-slate-900 ${settings.language === 'bn' ? 'font-sans' : 'font-mono'} tabular-nums`}>
                  {money(analytics.summary.netBalance, { signed: true, decimals: 0 })}
                </p>
              </div>
              <div className="rounded-xl border border-slate-300 p-3">
                <p className="text-[11px] font-medium text-slate-500">{t.kpiSavingsRate}</p>
                <p className={`mt-1 text-base font-bold text-slate-900 ${settings.language === 'bn' ? 'font-sans' : 'font-mono'} tabular-nums`}>
                  {privacyMode ? '••%' : `${analytics.summary.savingsRate.toFixed(1)}%`}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-6 pt-1">
              {analytics.categoryBreakdown.length > 0 && (
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    {settings.language === 'bn' ? 'শীর্ষ খরচের খাত' : 'Top Spending Categories'}
                  </h2>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-300 text-left text-slate-500">
                        <th className="py-1.5 font-semibold">{settings.language === 'bn' ? 'ক্যাটাগরি' : 'Category'}</th>
                        <th className="py-1.5 text-right font-semibold">{settings.language === 'bn' ? 'পরিমাণ' : 'Amount'}</th>
                        <th className="py-1.5 text-right font-semibold">{settings.language === 'bn' ? 'অংশ' : 'Share'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.categoryBreakdown.slice(0, 8).map((item) => (
                        <tr key={item.category} className="border-b border-slate-100">
                          <td className="py-1.5 text-slate-800">
                            {translateCategory(item.category, settings.language)}
                          </td>
                          <td className={`py-1.5 text-right font-medium ${settings.language === 'bn' ? 'font-sans' : 'font-mono'} tabular-nums`}>
                            {money(item.amount, { decimals: 0 })}
                          </td>
                          <td className={`py-1.5 text-right text-slate-600 ${settings.language === 'bn' ? 'font-sans' : 'font-mono'} tabular-nums`}>
                            {item.percent.toFixed(1)}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              {analytics.walletBalances.length > 0 && (
                <div>
                  <h2 className="text-xs font-bold uppercase tracking-wider text-slate-600 mb-2">
                    {settings.language === 'bn' ? 'ওয়ালেট ব্যালেন্স' : 'Wallet Balances'}
                  </h2>
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-300 text-left text-slate-500">
                        <th className="py-1.5 font-semibold">{settings.language === 'bn' ? 'অ্যাকাউন্ট' : 'Account'}</th>
                        <th className="py-1.5 text-right font-semibold">{settings.language === 'bn' ? 'বর্তমান ব্যালেন্স' : 'Current Balance'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {analytics.walletBalances.map((w) => (
                        <tr key={w.account} className="border-b border-slate-100">
                          <td className="py-1.5 text-slate-800">
                            {translateAccount(w.account, settings.language)}
                          </td>
                          <td className={`py-1.5 text-right font-medium ${settings.language === 'bn' ? 'font-sans' : 'font-mono'} tabular-nums`}>
                            {money(w.balance, { decimals: 0 })}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}
      </div>

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-sm text-slate-500 dark:text-slate-400">{t.analyticsSubtitle}</p>
        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto no-print">
          <button
            type="button"
            disabled={transactions.length === 0}
            onClick={() => {
              const target =
                selectedMonth === 'all'
                  ? transactions
                  : transactions.filter((tx) => tx.date.startsWith(selectedMonth));
              downloadTransactionsCsv(
                target,
                `wafir-statement-${selectedMonth === 'all' ? 'all' : selectedMonth}.csv`
              );
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5" />
            {t.exportCsv}
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            {t.printReport}
          </button>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
            {([6, 12] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => onChangeRange(m)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  rangeMonths === m
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
                }`}
              >
                {m === 6 ? t.range6m : t.range12m}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Period KPI Summary Strip */}
      {analytics && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.kpiTotalIncome}</p>
            <p className="mt-1 text-lg sm:text-xl font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
              {money(analytics.summary.totalIncome, { decimals: 0 })}
            </p>
          </div>
          <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.kpiTotalExpense}</p>
            <p className="mt-1 text-lg sm:text-xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {money(analytics.summary.totalExpense, { decimals: 0 })}
            </p>
          </div>
          <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">{t.kpiSavingsRate}</p>
            <p className="mt-1 text-lg sm:text-xl font-mono tabular-nums font-semibold text-teal-700 dark:text-teal-400">
              {privacyMode ? '••%' : `${analytics.summary.savingsRate.toFixed(1)}%`}
            </p>
          </div>
          <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {settings.language === 'bn' ? 'দৈনিক গড় খরচ' : 'Avg daily spend'}
            </p>
            <p className="mt-1 text-lg sm:text-xl font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100">
              {money(analytics.summary.avgDailyExpense, { decimals: 0 })}
            </p>
          </div>
        </div>
      )}

      {/* Interactive Daily Spending Heatmap Calendar */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4 sm:p-6 min-w-0">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.heatmapTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {formatMonthLabel(activeMonth, settings.language)} ·{' '}
              <span className="font-mono tabular-nums text-teal-700 dark:text-teal-400">
                {heatmap.noSpendDays}{' '}
                {settings.language === 'bn' ? 'দিন খরচমুক্ত' : 'no-spend days'}
              </span>
              {heatmap.peakDay && (
                <>
                  {' '}
                  · {settings.language === 'bn' ? 'সর্বোচ্চ' : 'Peak'}{' '}
                  <span className="font-mono tabular-nums">
                    {formatShortDate(heatmap.peakDay.date, settings.language)} (
                    {money(heatmap.peakDay.spend, { decimals: 0 })})
                  </span>
                </>
              )}
            </p>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 shrink-0">
            <span>{t.heatmapLess}</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={lvl}
                className={`w-3.5 h-3.5 rounded border ${levelClasses(lvl)}`}
              />
            ))}
            <span>{t.heatmapMore}</span>
          </div>
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2 mb-1.5">
          {weekdays.map((dayName) => (
            <div
              key={dayName}
              className="text-center text-[11px] font-medium text-slate-400 dark:text-slate-500 py-1"
            >
              {dayName}
            </div>
          ))}
        </div>

        <div className="grid grid-cols-7 gap-1.5 sm:gap-2">
          {heatmap.cells.map((cell, idx) => {
            if (!cell.date) {
              return <div key={`pad-${idx}`} className="h-11 sm:h-14" aria-hidden="true" />;
            }
            const isSelected = activeSelectedDay === cell.date;
            return (
              <button
                key={cell.date}
                type="button"
                onClick={() =>
                  setSelectedDay((prev) => (prev === cell.date ? null : cell.date))
                }
                className={`h-11 sm:h-14 rounded-lg border p-1 sm:p-1.5 flex flex-col items-start justify-between transition-colors cursor-pointer text-left ${levelClasses(
                  cell.level
                )} ${
                  isSelected
                    ? 'ring-2 ring-teal-700 dark:ring-teal-300 ring-offset-1 dark:ring-offset-slate-900'
                    : 'hover:opacity-90'
                }`}
                title={`${cell.date}: ${money(cell.spend, { decimals: 0 })}`}
              >
                <span className="text-[11px] sm:text-xs font-mono tabular-nums font-medium leading-none">
                  {cell.day}
                </span>
                {cell.spend > 0 && (
                  <span className="hidden sm:block text-[10px] font-mono tabular-nums leading-none truncate w-full opacity-95">
                    {privacyMode
                      ? '••'
                      : formatMoney(cell.spend, settings.currency, { compact: true })}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {activeSelectedDay && (
          <div className="mt-4 pt-4 border-t border-slate-100 dark:border-[#163948] space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                {formatShortDate(activeSelectedDay, settings.language)} · {selectedDayTxs.length}{' '}
                {t.entries}
              </p>
              <button
                type="button"
                onClick={() => setSelectedDay(null)}
                className="text-xs text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 cursor-pointer no-print"
              >
                {t.close}
              </button>
            </div>
            {selectedDayTxs.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400 py-2">
                {t.noActivityDay}
              </p>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {selectedDayTxs.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => onEditEntry?.(tx)}
                    className="w-full flex items-center justify-between gap-3 py-2 text-left hover:bg-slate-50 dark:hover:bg-slate-800/40 rounded-lg px-2 -mx-2 transition-colors cursor-pointer"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <CategoryIcon category={tx.category} size="sm" />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                          {tx.title}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          {translateCategory(tx.category, settings.language)} ·{' '}
                          {translateAccount(tx.account, settings.language)}
                        </p>
                      </div>
                    </div>
                    <span
                      className={`text-sm font-mono tabular-nums font-semibold shrink-0 ${
                        tx.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : tx.type === 'expense'
                            ? 'text-rose-700 dark:text-rose-400'
                            : 'text-teal-700 dark:text-teal-400'
                      }`}
                    >
                      {privacyMode
                        ? '•••••'
                        : formatMoney(
                            tx.type === 'expense' ? -tx.amount : tx.amount,
                            settings.currency,
                            { signed: tx.type !== 'transfer', decimals: 0 }
                          )}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Monarch-style Interactive Cash Flow River (Sankey) */}
      <CashFlowSankey
        settings={settings}
        transactions={transactions}
        privacyMode={privacyMode}
        onSelectCategory={onSelectCategory}
      />

      {/* Monthly Bar Chart */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4 sm:p-6 min-w-0">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4 sm:mb-5">
          {t.monthlyComparison}
        </h2>
        <div className="h-[240px] sm:h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={analytics?.monthlySeries ?? []}
              margin={{ top: 8, right: 4, left: -10, bottom: 0 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="label"
                stroke={tickColor}
                tick={{ fill: tickColor, fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                stroke={tickColor}
                tick={{ fill: tickColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) =>
                  privacyMode ? '••' : formatMoney(v, settings.currency, { compact: true })
                }
                width={62}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(value: unknown, name: unknown) => [
                  money(Number(value ?? 0)),
                  name === 'income' ? t.income : name === 'expense' ? t.expense : t.net,
                ]}
              />
              <Bar dataKey="income" fill={isDark ? '#14B8A6' : '#0F766E'} radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              <Bar dataKey="expense" fill="#E11D48" radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={false} />
              <Bar dataKey="savings" fill="#3B82F6" radius={[5, 5, 0, 0]} maxBarSize={28} isAnimationActive={false} />
            </BarChart>
          </ResponsiveContainer>
        </div>
        <div className="flex flex-wrap items-center gap-6 mt-4 pt-3 border-t border-slate-100 dark:border-[#163948] text-xs text-slate-600 dark:text-slate-400">
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm bg-teal-700" />
            {t.income}
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm bg-rose-600" />
            {t.expense}
          </span>
          <span className="inline-flex items-center gap-2">
            <span className="w-2.5 h-2.5 rounded-sm bg-blue-600" />
            {t.net}
          </span>
        </div>
      </div>

      {/* Cumulative daily curve */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4 sm:p-6 min-w-0">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4 sm:mb-5">
          {t.dailyCumulative}
        </h2>
        <div className="h-[220px] sm:h-[240px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart
              data={analytics?.dailySeries ?? []}
              margin={{ top: 8, right: 4, left: -10, bottom: 0 }}
            >
              <defs>
                <linearGradient id="cumExpenseGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0F766E" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="#0F766E" stopOpacity={0.01} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
              <XAxis
                dataKey="day"
                stroke={tickColor}
                tick={{ fill: tickColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                stroke={tickColor}
                tick={{ fill: tickColor, fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(v: number) =>
                  privacyMode ? '••' : formatMoney(v, settings.currency, { compact: true })
                }
                width={62}
              />
              <Tooltip
                contentStyle={tooltipStyle}
                formatter={(val: unknown) => [money(Number(val ?? 0)), t.dailyCumulative]}
              />
              <Area
                type="monotone"
                dataKey="cumulativeExpense"
                stroke="#0F766E"
                strokeWidth={2}
                fill="url(#cumExpenseGrad)"
                isAnimationActive={false}
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Weekday Pattern & Top Spending Items */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4 sm:p-6 min-w-0">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.weekdayTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.weekdaySub}</p>
          </div>
          <div className="h-[220px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weekdaySeries} margin={{ top: 8, right: 4, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} />
                <XAxis
                  dataKey="day"
                  stroke={tickColor}
                  tick={{ fill: tickColor, fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  stroke={tickColor}
                  tick={{ fill: tickColor, fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v: number) =>
                    privacyMode ? '••' : formatMoney(v, settings.currency, { compact: true })
                  }
                  width={56}
                />
                <Tooltip
                  contentStyle={tooltipStyle}
                  formatter={(value: unknown) => [money(Number(value ?? 0)), t.expense]}
                />
                <Bar dataKey="amount" fill="#0F766E" radius={[6, 6, 0, 0]} maxBarSize={36} isAnimationActive={false} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-[#163948]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.topPayeesTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.topPayeesSub}</p>
          </div>
          {topPayees.length === 0 ? (
            <p className="px-6 py-10 text-sm text-center text-slate-500 dark:text-slate-400">
              {t.noTransactions}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {topPayees.map((item) => (
                <button
                  key={item.title}
                  type="button"
                  onClick={() => onSelectCategory?.(item.category)}
                  className="w-full flex items-center justify-between gap-3 px-6 py-3 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <CategoryIcon category={item.category} size="sm" />
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {item.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                        {translateCategory(item.category, settings.language)} · {item.count}×
                      </p>
                    </div>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-slate-100 shrink-0">
                    {money(item.total, { decimals: 0 })}
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Ranking tables */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-[#163948]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.categoryRanking}
            </h2>
          </div>
          {(analytics?.categoryBreakdown ?? []).length === 0 ? (
            <p className="px-6 py-10 text-sm text-center text-slate-500 dark:text-slate-400">
              {t.noTransactions}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {analytics!.categoryBreakdown.map((item, idx) => (
                <button
                  key={item.category}
                  type="button"
                  onClick={() => onSelectCategory?.(item.category)}
                  className="w-full px-6 py-3.5 space-y-1.5 hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors cursor-pointer text-left"
                >
                  <div className="flex items-center justify-between gap-3 text-sm">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: getCategoryColor(idx) }}
                      />
                      <span className="font-medium text-slate-900 dark:text-slate-100 truncate">
                        {translateCategory(item.category, settings.language)}
                      </span>
                      <span className="text-xs text-slate-400 shrink-0">
                        · {item.count}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
                      {money(item.amount, { decimals: 0 })}
                    </span>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, item.percent)}%`,
                          backgroundColor: getCategoryColor(idx),
                        }}
                      />
                    </div>
                    <span className="text-[11px] text-slate-500 dark:text-slate-400 text-right whitespace-nowrap shrink-0">
                      <span className="font-mono tabular-nums">{item.percent.toFixed(1)}%</span>
                      {' · '}
                      {t.avgPerEntry}{' '}
                      <span className="font-mono tabular-nums">
                        {money(item.avg, { decimals: 0 })}
                      </span>
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-100 dark:border-[#163948]">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.walletSummary}
            </h2>
          </div>
          {(analytics?.accountBreakdown ?? []).length === 0 ? (
            <p className="px-6 py-10 text-sm text-center text-slate-500 dark:text-slate-400">
              {t.noTransactions}
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-[#163948] text-xs font-medium text-slate-500 dark:text-slate-400 bg-slate-50/70 dark:bg-slate-950/40">
                    <th className="py-3 pl-6 pr-3">{t.colAccount}</th>
                    <th className="py-3 px-3 text-right">{t.income}</th>
                    <th className="py-3 px-3 text-right">{t.expense}</th>
                    <th className="py-3 pl-3 pr-6 text-right">{t.net}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                  {analytics!.accountBreakdown.map((acc) => (
                    <tr key={acc.account}>
                      <td className="py-3.5 pl-6 pr-3 font-medium text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {translateAccount(acc.account, settings.language)}
                        <span className="ml-1.5 text-xs text-slate-400 font-normal">
                          · {acc.count}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap">
                        {money(acc.income, { decimals: 0 })}
                      </td>
                      <td className="py-3.5 px-3 text-right font-mono tabular-nums text-rose-700 dark:text-rose-400 whitespace-nowrap">
                        {money(acc.expense, { decimals: 0 })}
                      </td>
                      <td className="py-3.5 pl-3 pr-6 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 whitespace-nowrap">
                        {money(acc.balance, { signed: true, decimals: 0 })}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

