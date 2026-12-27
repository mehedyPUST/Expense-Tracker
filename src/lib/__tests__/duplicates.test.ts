import { describe, expect, it } from 'vitest';
import type { RecurringRule, Transaction } from '../../types';
import {
  areTitlesSimilar,
  findDuplicateRecurringRules,
  findDuplicateTransactions,
  normalizeLooseKey,
} from '../duplicates';

function makeTx(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: overrides.id ?? 'tx_1',
    title: overrides.title ?? 'WiFi Bill',
    amount: overrides.amount ?? 1000,
    type: overrides.type ?? 'expense',
    category: overrides.category ?? 'Utilities',
    account: overrides.account ?? 'bKash',
    toAccount: overrides.toAccount,
    date: overrides.date ?? '2026-03-10',
    note: overrides.note ?? '',
    createdAt: overrides.createdAt ?? '2026-03-10T10:00:00.000Z',
    updatedAt: overrides.updatedAt ?? '2026-03-10T10:00:00.000Z',
  };
}

function makeRule(overrides: Partial<RecurringRule> = {}): RecurringRule {
  return {
    id: overrides.id ?? 'r_1',
    title: overrides.title ?? 'বিদ্যুৎ বিল',
    amount: overrides.amount ?? 1500,
    type: overrides.type ?? 'expense',
    category: overrides.category ?? 'Utilities',
    account: overrides.account ?? 'bKash',
    frequency: overrides.frequency ?? 'monthly',
    nextDueDate: overrides.nextDueDate ?? '2026-03-15',
    active: overrides.active ?? true,
  };
}

describe('normalizeLooseKey & areTitlesSimilar', () => {
  it('strips punctuation and spaces for loose comparison', () => {
    expect(normalizeLooseKey('Wi-Fi / Bill!')).toBe('wifibill');
    expect(areTitlesSimilar('Wi-Fi Bill', 'wifi bill')).toBe(true);
    expect(areTitlesSimilar('বিদ্যুৎ বিল', 'মাসিক বিদ্যুৎ বিল')).toBe(true);
    expect(areTitlesSimilar('Rent', 'Grocery')).toBe(false);
  });
});

describe('findDuplicateTransactions', () => {
  it('flags exact same date, amount, and title', () => {
    const existing = [makeTx({ title: 'Internet Bill', amount: 1000, date: '2026-03-10' })];
    const res = findDuplicateTransactions(
      {
        title: 'internet bill',
        amount: 1000,
        type: 'expense',
        category: 'Utilities',
        account: 'bKash',
        date: '2026-03-10',
      },
      existing
    );
    expect(res?.severity).toBe('exact');
    expect(res?.matches).toHaveLength(1);
  });

  it('catches variable-amount recurring bills in the same month with loose title match', () => {
    const existing = [
      makeTx({ title: 'বিদ্যুৎ বিল - DESCO', amount: 1420, category: 'Utilities', date: '2026-03-04' }),
    ];
    const res = findDuplicateTransactions(
      {
        title: 'বিদ্যুৎ বিল',
        amount: 1680,
        type: 'expense',
        category: 'Utilities',
        account: 'bKash',
        date: '2026-03-20',
      },
      existing,
      { periodMode: 'monthly', matchLooseTitle: true }
    );
    expect(res?.severity).toBe('likely');
    expect(res?.reasonBn).toContain('পরিমাণ সামান্য ভিন্ন');
  });

  it('respects weekly cycle distance window', () => {
    const existing = [makeTx({ title: 'Gym', amount: 500, category: 'Health', date: '2026-03-01' })];
    const inSameWeek = findDuplicateTransactions(
      { title: 'Gym', amount: 500, type: 'expense', category: 'Health', account: 'Cash', date: '2026-03-06' },
      existing,
      { periodMode: 'weekly', matchLooseTitle: true }
    );
    const nextWeek = findDuplicateTransactions(
      { title: 'Gym', amount: 500, type: 'expense', category: 'Health', account: 'Cash', date: '2026-03-12' },
      existing,
      { periodMode: 'weekly', matchLooseTitle: true }
    );
    expect(inSameWeek?.severity).toBe('likely');
    expect(nextWeek).toBeNull();
  });

  it('ignores excluded transaction id and balance adjustments', () => {
    const existing = [
      makeTx({ id: 'keep_me', title: 'Rent', amount: 15000, date: '2026-03-01' }),
      makeTx({ id: 'adj', title: 'Rent', amount: 15000, category: 'Balance Adjustment', date: '2026-03-01' }),
    ];
    const res = findDuplicateTransactions(
      { title: 'Rent', amount: 15000, type: 'expense', category: 'Rent', account: 'bKash', date: '2026-03-01' },
      existing,
      { excludeId: 'keep_me' }
    );
    expect(res).toBeNull();
  });

  it('detects exact duplicate transfers', () => {
    const existing = [
      makeTx({ type: 'transfer', account: 'Bank', toAccount: 'bKash', amount: 3000, date: '2026-03-10' }),
    ];
    const res = findDuplicateTransactions(
      { title: 'Move money', type: 'transfer', account: 'Bank', toAccount: 'bKash', amount: 3000, date: '2026-03-10' },
      existing
    );
    expect(res?.severity).toBe('exact');
  });
});

describe('findDuplicateRecurringRules', () => {
  it('detects duplicate rules by similar title or matching signature', () => {
    const existing = [makeRule({ title: 'বিদ্যুৎ বিল', amount: 1500, category: 'Utilities', frequency: 'monthly' })];
    expect(
      findDuplicateRecurringRules(
        { title: 'বিদ্যুৎবিল', amount: 1600, type: 'expense', category: 'Utilities', frequency: 'monthly' },
        existing
      )
    ).toHaveLength(1);
    expect(
      findDuplicateRecurringRules(
        { title: 'DESCO Power', amount: 1500, type: 'expense', category: 'Utilities', frequency: 'monthly' },
        existing
      )
    ).toHaveLength(1);
    expect(
      findDuplicateRecurringRules(
        { title: 'House Rent', amount: 15000, type: 'expense', category: 'Rent', frequency: 'monthly' },
        existing
      )
    ).toHaveLength(0);
  });
});
