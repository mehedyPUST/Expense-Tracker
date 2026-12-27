import type {
  AnalyticsResponse,
  Budget,
  DebtEntry,
  RecurringFrequency,
  ShoppingItem,
  Transaction,
  TransactionType,
  WalletBalance,
} from '../types';
import { formatShortDate, getCurrentMonth } from './format';
import { isBalanceAdjustmentTx } from './wallets';

export { isBalanceAdjustmentTx };

export interface TransactionFilterParams {
  search?: string;
  type?: 'all' | TransactionType;
  category?: string;
  account?: string;
  month?: string;
  from?: string;
  to?: string;
  sort?: string;
}

export function getPreviousMonth(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 2, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

export function advanceDueDate(dateStr: string, frequency: RecurringFrequency): string {
  const parts = (dateStr || '').split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return dateStr;
  }
  const [y, m, d] = parts;
  if (frequency === 'weekly') {
    const dt = new Date(y, m - 1, d);
    dt.setDate(dt.getDate() + 7);
    return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
      dt.getDate()
    ).padStart(2, '0')}`;
  }
  if (frequency === 'yearly') {
    const targetYear = y + 1;
    const maxDay = new Date(targetYear, m, 0).getDate();
    return `${targetYear}-${String(m).padStart(2, '0')}-${String(Math.min(d, maxDay)).padStart(
      2,
      '0'
    )}`;
  }
  const targetTotalMonth = y * 12 + (m - 1) + 1;
  const targetYear = Math.floor(targetTotalMonth / 12);
  const targetMonth = (targetTotalMonth % 12) + 1;
  const maxDay = new Date(targetYear, targetMonth, 0).getDate();
  return `${targetYear}-${String(targetMonth).padStart(2, '0')}-${String(
    Math.min(d, maxDay)
  ).padStart(2, '0')}`;
}

export function getDaysRemainingInMonth(monthStr: string): number {
  const [y, m] = monthStr.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const current = getCurrentMonth();
  if (monthStr === current) {
    const today = new Date().getDate();
    return Math.max(1, daysInMonth - today + 1);
  }
  return daysInMonth;
}

export function filterAndSortTransactions(
  transactions: Transaction[],
  params: TransactionFilterParams
): {
  items: Transaction[];
  totals: { count: number; income: number; expense: number; net: number };
} {
  let list = transactions;

  if (params.month && params.month !== 'all') {
    list = list.filter((tx) => tx.date.startsWith(params.month!));
  }
  if (params.from) {
    list = list.filter((tx) => tx.date >= params.from!);
  }
  if (params.to) {
    list = list.filter((tx) => tx.date <= params.to!);
  }
  if (params.type && params.type !== 'all') {
    list = list.filter((tx) => tx.type === params.type);
  }
  if (params.category && params.category !== 'all') {
    list = list.filter((tx) => tx.category === params.category);
  }
  if (params.account && params.account !== 'all') {
    list = list.filter(
      (tx) => tx.account === params.account || tx.toAccount === params.account
    );
  }
  if (params.search && params.search.trim()) {
    const needle = params.search.trim().toLowerCase();
    list = list.filter(
      (tx) =>
        tx.title.toLowerCase().includes(needle) ||
        tx.note.toLowerCase().includes(needle) ||
        tx.category.toLowerCase().includes(needle) ||
        tx.account.toLowerCase().includes(needle) ||
        (tx.toAccount ? tx.toAccount.toLowerCase().includes(needle) : false)
    );
  }

  const sorted = [...list];
  const sort = params.sort ?? 'date_desc';
  sorted.sort((a, b) => {
    switch (sort) {
      case 'date_asc':
        return a.date === b.date ? a.createdAt.localeCompare(b.createdAt) : a.date.localeCompare(b.date);
      case 'amount_desc':
        return b.amount - a.amount;
      case 'amount_asc':
        return a.amount - b.amount;
      case 'date_desc':
      default:
        return b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date);
    }
  });

  let income = 0;
  let expense = 0;
  for (const tx of sorted) {
    if (isBalanceAdjustmentTx(tx)) continue;
    if (tx.type === 'income') income += tx.amount;
    else if (tx.type === 'expense') expense += tx.amount;
  }

  return {
    items: sorted,
    totals: { count: sorted.length, income, expense, net: income - expense },
  };
}

export function computeBudgetsWithUsage(
  budgets: Budget[],
  transactions: Transaction[],
  month: string
): { month: string; items: Budget[]; daysRemaining: number } {
  const daysRemaining = getDaysRemainingInMonth(month);
  const spendByCategory = new Map<string, number>();
  for (const tx of transactions) {
    if (isBalanceAdjustmentTx(tx)) continue;
    if (tx.type === 'expense' && tx.date.startsWith(month)) {
      spendByCategory.set(tx.category, (spendByCategory.get(tx.category) ?? 0) + tx.amount);
    }
  }
  const items = budgets
    .filter((b) => b.month === month)
    .map((b) => {
      const spent = spendByCategory.get(b.category) ?? 0;
      const percent = b.limit > 0 ? (spent / b.limit) * 100 : 0;
      const remaining = b.limit - spent;
      const dailyAllowance = remaining > 0 ? remaining / daysRemaining : 0;
      return { ...b, spent, percent, remaining, dailyAllowance };
    });

  return { month, items, daysRemaining };
}

export function computeDebtTotals(debts: DebtEntry[]): {
  totalLent: number;
  totalBorrowed: number;
  net: number;
} {
  let totalLent = 0;
  let totalBorrowed = 0;
  for (const d of debts) {
    if (d.settled) continue;
    const rem = Math.max(0, d.amount - d.paidAmount);
    if (d.direction === 'lent') totalLent += rem;
    else totalBorrowed += rem;
  }
  return { totalLent, totalBorrowed, net: totalLent - totalBorrowed };
}

export function computeShoppingTotals(items: ShoppingItem[]): {
  totalEstimated: number;
  checkedEstimated: number;
  count: number;
} {
  let totalEstimated = 0;
  let checkedEstimated = 0;
  for (const i of items) {
    totalEstimated += i.estimatedPrice;
    if (i.checked) checkedEstimated += i.estimatedPrice;
  }
  return { totalEstimated, checkedEstimated, count: items.length };
}

export function buildAnalytics(
  transactions: Transaction[],
  periodMonth: string,
  rangeMonths: number,
  knownAccounts: string[]
): AnalyticsResponse {
  const isAll = periodMonth === 'all';
  const targetMonth = isAll ? getCurrentMonth() : periodMonth;
  const prevMonth = getPreviousMonth(targetMonth);

  const flowTransactions = transactions.filter((t) => !isBalanceAdjustmentTx(t));

  const inPeriod = isAll
    ? flowTransactions
    : flowTransactions.filter((t) => t.date.startsWith(targetMonth));
  const inPrev = isAll
    ? []
    : flowTransactions.filter((t) => t.date.startsWith(prevMonth));

  const totalIncome = inPeriod
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const totalExpense = inPeriod
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);
  const prevIncome = inPrev
    .filter((t) => t.type === 'income')
    .reduce((sum, t) => sum + t.amount, 0);
  const prevExpense = inPrev
    .filter((t) => t.type === 'expense')
    .reduce((sum, t) => sum + t.amount, 0);

  const netBalance = totalIncome - totalExpense;
  const savingsRate = totalIncome > 0 ? ((totalIncome - totalExpense) / totalIncome) * 100 : 0;
  const incomeDeltaPct =
    prevIncome > 0 ? ((totalIncome - prevIncome) / prevIncome) * 100 : 0;
  const expenseDeltaPct =
    prevExpense > 0 ? ((totalExpense - prevExpense) / prevExpense) * 100 : 0;

  const [ty, tm] = targetMonth.split('-').map(Number);
  const daysInTargetMonth = new Date(ty, tm, 0).getDate();
  const now = new Date();
  const elapsedDays =
    isAll
      ? Math.max(1, new Set(inPeriod.map((t) => t.date)).size)
      : targetMonth === getCurrentMonth()
        ? Math.max(1, now.getDate())
        : daysInTargetMonth;
  const avgDailyExpense = totalExpense / elapsedDays;
  const projectedMonthExpense =
    targetMonth === getCurrentMonth() && !isAll
      ? avgDailyExpense * daysInTargetMonth
      : totalExpense;

  // All-time live wallet balances
  const walletMap = new Map<string, WalletBalance>();
  for (const name of knownAccounts) {
    walletMap.set(name, {
      account: name,
      balance: 0,
      income: 0,
      expense: 0,
      transferIn: 0,
      transferOut: 0,
      count: 0,
    });
  }
  const ensureWallet = (name: string): WalletBalance => {
    let w = walletMap.get(name);
    if (!w) {
      w = {
        account: name,
        balance: 0,
        income: 0,
        expense: 0,
        transferIn: 0,
        transferOut: 0,
        count: 0,
      };
      walletMap.set(name, w);
    }
    return w;
  };
  for (const tx of transactions) {
    const src = ensureWallet(tx.account);
    if (tx.type === 'income') {
      src.income += tx.amount;
      src.balance += tx.amount;
      src.count += 1;
    } else if (tx.type === 'expense') {
      src.expense += tx.amount;
      src.balance -= tx.amount;
      src.count += 1;
    } else if (tx.type === 'transfer' && tx.toAccount) {
      src.transferOut += tx.amount;
      src.balance -= tx.amount;
      src.count += 1;
      const dst = ensureWallet(tx.toAccount);
      dst.transferIn += tx.amount;
      dst.balance += tx.amount;
      dst.count += 1;
    }
  }
  const walletBalances = [...walletMap.values()];
  const totalLiquidBalance = walletBalances.reduce((s, w) => s + w.balance, 0);

  // Monthly cash flow series (exclude transfers)
  const monthlySeries: AnalyticsResponse['monthlySeries'] = [];
  const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  for (let i = rangeMonths - 1; i >= 0; i -= 1) {
    const dt = new Date(ty, tm - 1 - i, 1);
    const key = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
    const label = `${monthNames[dt.getMonth()]} ${String(dt.getFullYear()).slice(-2)}`;
    const slice = flowTransactions.filter((t) => t.date.startsWith(key));
    const income = slice.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = slice.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    monthlySeries.push({ month: key, label, income, expense, savings: income - expense });
  }

  // Daily series for selected month
  const dailySeries: AnalyticsResponse['dailySeries'] = [];
  let cumulativeExpense = 0;
  const maxDayPlot =
    targetMonth === getCurrentMonth() ? Math.min(daysInTargetMonth, now.getDate()) : daysInTargetMonth;
  for (let d = 1; d <= maxDayPlot; d += 1) {
    const dateKey = `${targetMonth}-${String(d).padStart(2, '0')}`;
    const dayTx = flowTransactions.filter((t) => t.date === dateKey);
    const income = dayTx.filter((t) => t.type === 'income').reduce((s, t) => s + t.amount, 0);
    const expense = dayTx.filter((t) => t.type === 'expense').reduce((s, t) => s + t.amount, 0);
    cumulativeExpense += expense;
    dailySeries.push({
      date: dateKey,
      day: String(d).padStart(2, '0'),
      income,
      expense,
      cumulativeExpense,
    });
  }

  // Category breakdown (expenses)
  const catMap = new Map<string, { amount: number; count: number }>();
  const prevCatMap = new Map<string, number>();
  let topTx: Transaction | null = null;

  for (const tx of inPeriod) {
    if (tx.type !== 'expense') continue;
    const prev = catMap.get(tx.category) ?? { amount: 0, count: 0 };
    catMap.set(tx.category, { amount: prev.amount + tx.amount, count: prev.count + 1 });
    if (!topTx || tx.amount > topTx.amount) topTx = tx;
  }
  for (const tx of inPrev) {
    if (tx.type !== 'expense') continue;
    prevCatMap.set(tx.category, (prevCatMap.get(tx.category) ?? 0) + tx.amount);
  }

  const categoryBreakdown = [...catMap.entries()]
    .map(([category, v]) => ({
      category,
      amount: v.amount,
      percent: totalExpense > 0 ? (v.amount / totalExpense) * 100 : 0,
      count: v.count,
      avg: v.count > 0 ? v.amount / v.count : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  let fastestGrowingCategory: AnalyticsResponse['insights']['fastestGrowingCategory'] = null;
  if (!isAll) {
    for (const item of categoryBreakdown) {
      const prevAmt = prevCatMap.get(item.category) ?? 0;
      const delta = item.amount - prevAmt;
      if (delta > 0 && (!fastestGrowingCategory || delta > fastestGrowingCategory.deltaAmount)) {
        fastestGrowingCategory = {
          category: item.category,
          current: item.amount,
          previous: prevAmt,
          deltaAmount: delta,
        };
      }
    }
  }

  // Account breakdown (selected period)
  const accMap = new Map<string, { income: number; expense: number; count: number }>();
  for (const tx of inPeriod) {
    if (tx.type === 'transfer') continue;
    const prev = accMap.get(tx.account) ?? { income: 0, expense: 0, count: 0 };
    if (tx.type === 'income') prev.income += tx.amount;
    else prev.expense += tx.amount;
    prev.count += 1;
    accMap.set(tx.account, prev);
  }
  const accountBreakdown = [...accMap.entries()]
    .map(([account, v]) => ({
      account,
      income: v.income,
      expense: v.expense,
      balance: v.income - v.expense,
      count: v.count,
    }))
    .sort((a, b) => b.expense + b.income - (a.expense + a.income));

  return {
    period: periodMonth,
    rangeMonths,
    summary: {
      totalIncome,
      totalExpense,
      netBalance,
      savingsRate,
      prevIncome,
      prevExpense,
      incomeDeltaPct,
      expenseDeltaPct,
      transactionCount: inPeriod.length,
      avgDailyExpense,
    },
    insights: {
      projectedMonthExpense,
      daysElapsed: elapsedDays,
      daysInMonth: daysInTargetMonth,
      topExpenseTitle: topTx?.title ?? '',
      topExpenseAmount: topTx?.amount ?? 0,
      topExpenseCategory: topTx?.category ?? '',
      fastestGrowingCategory,
      totalLiquidBalance,
    },
    walletBalances,
    monthlySeries,
    dailySeries,
    categoryBreakdown,
    accountBreakdown,
  };
}

export function buildCsvFromTransactions(transactions: Transaction[]): string {
  const esc = (val: string | number) => {
    const raw = String(val ?? '');
    const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
    return `"${neutralized.replace(/"/g, '""')}"`;
  };
  const header = ['Date', 'Title', 'Type', 'Category', 'Account', 'ToAccount', 'Amount', 'Note'];
  const rows = transactions.map((tx) =>
    [
      formatShortDate(tx.date),
      tx.title,
      tx.type,
      tx.category,
      tx.account,
      tx.toAccount ?? '',
      tx.amount.toFixed(2),
      tx.note,
    ]
      .map(esc)
      .join(',')
  );
  return `\uFEFF${[header.map(esc).join(','), ...rows].join('\n')}`;
}

export function downloadTransactionsCsv(transactions: Transaction[], filename: string): void {
  const csv = buildCsvFromTransactions(transactions);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

