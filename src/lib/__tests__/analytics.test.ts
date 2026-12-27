import { describe, expect, it } from 'vitest';
import type { Transaction } from '../../types';
import {
  advanceDueDate,
  buildAnalytics,
  buildCsvFromTransactions,
  computeBudgetsWithUsage,
  filterAndSortTransactions,
  getPreviousMonth,
} from '../analytics';

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: overrides.id ?? 'tx_1',
    title: overrides.title ?? 'Lunch',
    amount: overrides.amount ?? 200,
    type: overrides.type ?? 'expense',
    category: overrides.category ?? 'Food',
    account: overrides.account ?? 'Cash',
    toAccount: overrides.toAccount,
    date: overrides.date ?? '2026-03-10',
    note: overrides.note ?? '',
    createdAt: overrides.createdAt ?? '2026-03-10T10:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-03-10T10:00:00.000Z',
  };
}

describe('getPreviousMonth', () => {
  it('rolls back across normal months and year boundaries', () => {
    expect(getPreviousMonth('2026-05')).toBe('2026-04');
    expect(getPreviousMonth('2026-01')).toBe('2025-12');
  });
});

describe('advanceDueDate', () => {
  it('advances weekly dates by 7 days', () => {
    expect(advanceDueDate('2026-03-27', 'weekly')).toBe('2026-04-03');
  });

  it('clamps month-end dates properly for monthly recurrence', () => {
    expect(advanceDueDate('2026-01-31', 'monthly')).toBe('2026-02-28');
    expect(advanceDueDate('2024-01-31', 'monthly')).toBe('2024-02-29');
    expect(advanceDueDate('2026-03-31', 'monthly')).toBe('2026-04-30');
    expect(advanceDueDate('2026-12-15', 'monthly')).toBe('2027-01-15');
  });

  it('clamps leap day properly for yearly recurrence', () => {
    expect(advanceDueDate('2024-02-29', 'yearly')).toBe('2025-02-28');
    expect(advanceDueDate('2026-07-04', 'yearly')).toBe('2027-07-04');
  });

  it('returns original value for invalid date strings', () => {
    expect(advanceDueDate('bad-date', 'monthly')).toBe('bad-date');
  });
});

describe('filterAndSortTransactions', () => {
  it('excludes balance adjustments and transfers from income/expense totals', () => {
    const txs = [
      makeTx({ id: '1', type: 'income', amount: 50000, category: 'Salary', date: '2026-03-01' }),
      makeTx({ id: '2', type: 'expense', amount: 12000, category: 'Rent', date: '2026-03-05' }),
      makeTx({
        id: '3',
        type: 'transfer',
        amount: 5000,
        category: 'Transfer',
        account: 'Bank',
        toAccount: 'bKash',
        date: '2026-03-06',
      }),
      makeTx({
        id: '4',
        type: 'income',
        amount: 20000,
        category: 'Opening Balance',
        date: '2026-03-01',
      }),
    ];

    const res = filterAndSortTransactions(txs, { month: '2026-03', sort: 'amount_desc' });
    expect(res.items.map((t) => t.id)).toEqual(['1', '4', '2', '3']);
    expect(res.totals).toEqual({
      count: 4,
      income: 50000,
      expense: 12000,
      net: 38000,
    });
  });

  it('filters by destination wallet on transfers', () => {
    const txs = [
      makeTx({ id: '1', type: 'transfer', account: 'Bank', toAccount: 'bKash', amount: 1000 }),
      makeTx({ id: '2', type: 'expense', account: 'Cash', amount: 300 }),
    ];
    const res = filterAndSortTransactions(txs, { account: 'bKash' });
    expect(res.items.map((t) => t.id)).toEqual(['1']);
  });
});

describe('computeBudgetsWithUsage & buildAnalytics', () => {
  it('computes budget spent, remaining, and percent ignoring balance adjustments', () => {
    const budgets = [
      { id: 'b1', category: 'Food', limit: 10000, month: '2026-03' },
      { id: 'b2', category: 'Food', limit: 8000, month: '2026-02' },
    ];
    const txs = [
      makeTx({ id: '1', category: 'Food', amount: 2500, date: '2026-03-02' }),
      makeTx({ id: '2', category: 'Balance Adjustment', amount: 9000, date: '2026-03-02' }),
    ];
    const out = computeBudgetsWithUsage(budgets, txs, '2026-03');
    expect(out.items).toHaveLength(1);
    expect(out.items[0].spent).toBe(2500);
    expect(out.items[0].remaining).toBe(7500);
    expect(out.items[0].percent).toBeCloseTo(25);
  });

  it('builds accurate summary and all-time wallet balances including transfers', () => {
    const txs = [
      makeTx({ id: '1', type: 'income', category: 'Opening Balance', account: 'Bank', amount: 10000, date: '2026-02-01' }),
      makeTx({ id: '2', type: 'income', category: 'Salary', account: 'Bank', amount: 40000, date: '2026-03-01' }),
      makeTx({ id: '3', type: 'transfer', category: 'Transfer', account: 'Bank', toAccount: 'bKash', amount: 5000, date: '2026-03-02' }),
      makeTx({ id: '4', type: 'expense', category: 'Groceries', account: 'bKash', amount: 1500, date: '2026-03-03' }),
    ];

    const analytics = buildAnalytics(txs, '2026-03', 3, ['Bank', 'bKash']);
    expect(analytics.summary.totalIncome).toBe(40000);
    expect(analytics.summary.totalExpense).toBe(1500);
    expect(analytics.summary.netBalance).toBe(38500);
    expect(analytics.insights.totalLiquidBalance).toBe(48500);

    const bank = analytics.walletBalances.find((w) => w.account === 'Bank');
    const bkash = analytics.walletBalances.find((w) => w.account === 'bKash');
    expect(bank?.balance).toBe(45000);
    expect(bkash?.balance).toBe(3500);
  });

  it('neutralizes CSV formula injection prefixes', () => {
    const csv = buildCsvFromTransactions([
      makeTx({ title: '=SUM(A1:A2)', note: '+cmd' }),
    ]);
    expect(csv).toContain('"\'=SUM(A1:A2)"');
    expect(csv).toContain('"\'+cmd"');
  });
});
