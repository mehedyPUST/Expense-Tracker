import type { RecurringRule, Transaction } from '../types';
import { areTitlesSimilar } from './duplicates';
import { getTodayDate } from './format';
import { isBalanceAdjustmentTx } from './wallets';

export type RecurringCycleState = 'overdue' | 'due_today' | 'upcoming' | 'paid';

export interface RecurringRuleStatus {
  rule: RecurringRule;
  state: RecurringCycleState;
  daysDiff: number;
  cycleMatches: Transaction[];
  paidViaSchedule: boolean;
  paidViaTx: boolean;
}

export function getDaysUntilDate(targetDate: string, todayStr = getTodayDate()): number {
  const tp = (targetDate || '').split('-').map(Number);
  const np = (todayStr || '').split('-').map(Number);
  if (tp.length !== 3 || np.length !== 3) return 0;
  if (tp.some((n) => !Number.isFinite(n)) || np.some((n) => !Number.isFinite(n))) return 0;
  const targetUtc = Date.UTC(tp[0], tp[1] - 1, tp[2]);
  const todayUtc = Date.UTC(np[0], np[1] - 1, np[2]);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

function txInCurrentCycle(
  txDate: string,
  rule: RecurringRule,
  todayStr: string
): boolean {
  if (rule.frequency === 'yearly') {
    return txDate.slice(0, 4) === todayStr.slice(0, 4);
  }
  if (rule.frequency === 'weekly') {
    const diffToDue = getDaysUntilDate(txDate, rule.nextDueDate);
    return diffToDue >= -2 && diffToDue <= 6;
  }
  return txDate.slice(0, 7) === todayStr.slice(0, 7);
}

function isNextDuePastCurrentCycle(rule: RecurringRule, todayStr: string): boolean {
  if (rule.frequency === 'yearly') {
    return rule.nextDueDate.slice(0, 4) > todayStr.slice(0, 4);
  }
  if (rule.frequency === 'weekly') {
    return getDaysUntilDate(rule.nextDueDate, todayStr) >= 4;
  }
  return rule.nextDueDate.slice(0, 7) > todayStr.slice(0, 7);
}

export function findCycleTransactionsForRule(
  rule: RecurringRule,
  allTransactions: Transaction[],
  refDate = getTodayDate()
): Transaction[] {
  return allTransactions.filter((tx) => {
    if (isBalanceAdjustmentTx(tx)) return false;
    if (tx.type !== rule.type) return false;
    if (!txInCurrentCycle(tx.date, rule, refDate)) return false;
    if (areTitlesSimilar(tx.title, rule.title)) return true;
    const sameAmount = Math.abs(tx.amount - rule.amount) < 0.01;
    if (sameAmount && tx.category === rule.category) return true;
    return false;
  });
}

export function getRecurringRuleStatus(
  rule: RecurringRule,
  allTransactions: Transaction[] = [],
  todayStr = getTodayDate()
): RecurringRuleStatus {
  const daysDiff = getDaysUntilDate(rule.nextDueDate, todayStr);
  const cycleMatches = findCycleTransactionsForRule(rule, allTransactions, todayStr);
  const paidViaTx = cycleMatches.length > 0;
  const paidViaSchedule = Boolean(rule.lastRecordedAt) && isNextDuePastCurrentCycle(rule, todayStr);

  let state: RecurringCycleState;
  if (paidViaSchedule || paidViaTx) {
    state = 'paid';
  } else if (daysDiff < 0) {
    state = 'overdue';
  } else if (daysDiff === 0) {
    state = 'due_today';
  } else {
    state = 'upcoming';
  }

  return {
    rule,
    state,
    daysDiff,
    cycleMatches,
    paidViaSchedule,
    paidViaTx,
  };
}

const STATE_ORDER: Record<RecurringCycleState, number> = {
  overdue: 0,
  due_today: 1,
  upcoming: 2,
  paid: 3,
};

export function sortRecurringByUrgency(statuses: RecurringRuleStatus[]): RecurringRuleStatus[] {
  return [...statuses].sort((a, b) => {
    const orderDiff = STATE_ORDER[a.state] - STATE_ORDER[b.state];
    if (orderDiff !== 0) return orderDiff;
    if (a.state === 'paid') {
      return b.rule.nextDueDate.localeCompare(a.rule.nextDueDate);
    }
    return a.rule.nextDueDate.localeCompare(b.rule.nextDueDate);
  });
}

export interface RecurringPriceChange {
  latestAmount: number;
  previousAmount: number;
  latestDate: string;
  previousDate: string;
  deltaAmount: number;
  deltaPct: number;
}

export function getRecurringPriceChange(
  rule: RecurringRule,
  allTransactions: Transaction[] = []
): RecurringPriceChange | null {
  const matches = allTransactions
    .filter((tx) => {
      if (isBalanceAdjustmentTx(tx)) return false;
      if (tx.type !== rule.type) return false;
      if (areTitlesSimilar(tx.title, rule.title)) return true;
      return tx.category === rule.category && Math.abs(tx.amount - rule.amount) < 0.01;
    })
    .sort((a, b) =>
      b.date === a.date ? b.createdAt.localeCompare(a.createdAt) : b.date.localeCompare(a.date)
    );

  if (matches.length < 2) return null;

  const latest = matches[0];
  // Find the most recent match from an earlier billing cycle (or earlier date)
  const previous = matches.slice(1).find((tx) => {
    if (rule.frequency === 'yearly') return tx.date.slice(0, 4) < latest.date.slice(0, 4);
    if (rule.frequency === 'weekly') return getDaysUntilDate(latest.date, tx.date) >= 5;
    return tx.date.slice(0, 7) < latest.date.slice(0, 7);
  });

  if (!previous || previous.amount <= 0) return null;
  const deltaAmount = Math.round((latest.amount - previous.amount) * 100) / 100;
  const deltaPct = Math.round(((latest.amount - previous.amount) / previous.amount) * 1000) / 10;
  if (Math.abs(deltaPct) < 1) return null;

  return {
    latestAmount: latest.amount,
    previousAmount: previous.amount,
    latestDate: latest.date,
    previousDate: previous.date,
    deltaAmount,
    deltaPct,
  };
}

export function getMonthlyNormalizedTotal(rules: RecurringRule[]): number {
  const total = rules.reduce((sum, r) => {
    if (!r.active) return sum;
    if (r.frequency === 'weekly') return sum + r.amount * (52 / 12);
    if (r.frequency === 'yearly') return sum + r.amount / 12;
    return sum + r.amount;
  }, 0);
  return Math.round(total);
}

