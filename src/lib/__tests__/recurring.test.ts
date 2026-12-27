import { describe, expect, it } from 'vitest';
import type { RecurringRule, Transaction } from '../../types';
import {
  getDaysUntilDate,
  getMonthlyNormalizedTotal,
  getRecurringPriceChange,
  getRecurringRuleStatus,
  sortRecurringByUrgency,
} from '../recurring';

function makeRule(overrides: Partial<RecurringRule> = {}): RecurringRule {
  return {
    id: overrides.id ?? 'r1',
    title: overrides.title ?? 'Internet Bill',
    amount: overrides.amount ?? 1200,
    type: overrides.type ?? 'expense',
    category: overrides.category ?? 'Utilities',
    account: overrides.account ?? 'bKash',
    frequency: overrides.frequency ?? 'monthly',
    nextDueDate: overrides.nextDueDate ?? '2026-03-15',
    lastRecordedAt: overrides.lastRecordedAt,
    active: overrides.active ?? true,
  };
}

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: overrides.id ?? 't1',
    title: overrides.title ?? 'Internet Bill',
    amount: overrides.amount ?? 1200,
    type: overrides.type ?? 'expense',
    category: overrides.category ?? 'Utilities',
    account: overrides.account ?? 'bKash',
    date: overrides.date ?? '2026-03-12',
    note: overrides.note ?? '',
    createdAt: overrides.createdAt ?? '2026-03-12T10:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-03-12T10:00:00.000Z',
  };
}

describe('getDaysUntilDate', () => {
  it('computes positive, zero, and negative day deltas', () => {
    expect(getDaysUntilDate('2026-03-20', '2026-03-15')).toBe(5);
    expect(getDaysUntilDate('2026-03-15', '2026-03-15')).toBe(0);
    expect(getDaysUntilDate('2026-03-10', '2026-03-15')).toBe(-5);
  });
});

describe('getRecurringRuleStatus', () => {
  it('marks overdue, due_today, upcoming, and paid accurately', () => {
    expect(getRecurringRuleStatus(makeRule({ nextDueDate: '2026-03-10' }), [], '2026-03-15').state).toBe('overdue');
    expect(getRecurringRuleStatus(makeRule({ nextDueDate: '2026-03-15' }), [], '2026-03-15').state).toBe('due_today');
    expect(getRecurringRuleStatus(makeRule({ nextDueDate: '2026-03-20' }), [], '2026-03-15').state).toBe('upcoming');
    expect(
      getRecurringRuleStatus(
        makeRule({ nextDueDate: '2026-03-20' }),
        [makeTx({ title: 'Internet Bill', date: '2026-03-04' })],
        '2026-03-15'
      ).state
    ).toBe('paid');
  });

  it('does not treat last week payment as paid for next week due date', () => {
    const weeklyRule = makeRule({
      title: 'Gym',
      frequency: 'weekly',
      nextDueDate: '2026-03-22',
    });
    const lastWeekTx = makeTx({ title: 'Gym', date: '2026-03-15' });
    const status = getRecurringRuleStatus(weeklyRule, [lastWeekTx], '2026-03-19');
    expect(status.state).toBe('upcoming');
    expect(status.paidViaTx).toBe(false);
  });

  it('marks monthly rule paid when nextDueDate already advanced past current month', () => {
    const rule = makeRule({
      nextDueDate: '2026-04-15',
      lastRecordedAt: '2026-03-15T10:00:00.000Z',
    });
    const status = getRecurringRuleStatus(rule, [], '2026-03-20');
    expect(status.state).toBe('paid');
    expect(status.paidViaSchedule).toBe(true);
  });
});

describe('sortRecurringByUrgency & getMonthlyNormalizedTotal', () => {
  it('orders overdue -> due_today -> upcoming -> paid', () => {
    const statuses = [
      getRecurringRuleStatus(makeRule({ id: 'paid', nextDueDate: '2026-04-10', lastRecordedAt: '2026-03-10' }), [], '2026-03-15'),
      getRecurringRuleStatus(makeRule({ id: 'up', nextDueDate: '2026-03-25' }), [], '2026-03-15'),
      getRecurringRuleStatus(makeRule({ id: 'due', nextDueDate: '2026-03-15' }), [], '2026-03-15'),
      getRecurringRuleStatus(makeRule({ id: 'over', nextDueDate: '2026-03-08' }), [], '2026-03-15'),
    ];
    expect(sortRecurringByUrgency(statuses).map((s) => s.rule.id)).toEqual([
      'over',
      'due',
      'up',
      'paid',
    ]);
  });

  it('normalizes weekly, monthly, yearly active rules to a monthly total', () => {
    const rules = [
      makeRule({ frequency: 'monthly', amount: 1000, active: true }),
      makeRule({ frequency: 'yearly', amount: 12000, active: true }),
      makeRule({ frequency: 'weekly', amount: 300, active: true }),
      makeRule({ frequency: 'monthly', amount: 9999, active: false }),
    ];
    expect(getMonthlyNormalizedTotal(rules)).toBe(Math.round(1000 + 1000 + 300 * (52 / 12)));
  });
});

describe('getRecurringPriceChange', () => {
  it('detects price hikes and drops across monthly cycles', () => {
    const rule = makeRule({ title: 'Internet Bill', amount: 1200, frequency: 'monthly' });
    const txs = [
      makeTx({ id: 'old', title: 'Internet Bill', amount: 1000, date: '2026-02-10' }),
      makeTx({ id: 'new', title: 'Internet Bill', amount: 1200, date: '2026-03-10' }),
    ];
    const hike = getRecurringPriceChange(rule, txs);
    expect(hike).not.toBeNull();
    expect(hike?.deltaAmount).toBe(200);
    expect(hike?.deltaPct).toBeCloseTo(20);

    const drop = getRecurringPriceChange(rule, [
      makeTx({ id: 'old', title: 'Internet Bill', amount: 1000, date: '2026-02-10' }),
      makeTx({ id: 'new', title: 'Internet Bill', amount: 900, date: '2026-03-10' }),
    ]);
    expect(drop?.deltaPct).toBeCloseTo(-10);
  });

  it('returns null when change is less than 1% or only one cycle exists', () => {
    const rule = makeRule({ title: 'Internet Bill', amount: 1000, frequency: 'monthly' });
    expect(
      getRecurringPriceChange(rule, [
        makeTx({ id: 'a', title: 'Internet Bill', amount: 1000, date: '2026-03-10' }),
      ])
    ).toBeNull();
    expect(
      getRecurringPriceChange(rule, [
        makeTx({ id: 'old', title: 'Internet Bill', amount: 1000, date: '2026-02-10' }),
        makeTx({ id: 'new', title: 'Internet Bill', amount: 1005, date: '2026-03-10' }),
      ])
    ).toBeNull();
  });
});

