import { describe, expect, it } from 'vitest';
import type { AppSettings } from '../../types';
import { parseQuickEntry } from '../quickParse';

const TEST_SETTINGS: AppSettings = {
  language: 'bn',
  currency: 'BDT',
  theme: 'light',
  profileName: 'Test User',
  monthlyIncomeGoal: 50000,
  accounts: ['Cash', 'bKash', 'Nagad', 'Bank', 'Card'],
  expenseCategories: ['Food', 'Groceries', 'Transport', 'Rent', 'Utilities', 'Health', 'Shopping'],
  incomeCategories: ['Salary', 'Freelance', 'Bonus', 'Business', 'Gift'],
};

describe('parseQuickEntry', () => {
  it('parses Bengali digits, wallet, and category keywords', () => {
    const res = parseQuickEntry('বাজার ৳১,২০০ বিকাশে', TEST_SETTINGS, []);
    expect(res).not.toBeNull();
    expect(res?.amount).toBe(1200);
    expect(res?.type).toBe('expense');
    expect(res?.account).toBe('bKash');
    expect(res?.category).toBe('Groceries');
  });

  it('supports shorthand k amounts and English income detection', () => {
    const res = parseQuickEntry('Salary 45.5k Bank', TEST_SETTINGS, []);
    expect(res?.amount).toBe(45500);
    expect(res?.type).toBe('income');
    expect(res?.account).toBe('Bank');
    expect(res?.category).toBe('Salary');
  });

  it('detects transfers between two known wallets', () => {
    const res = parseQuickEntry('Bank to bKash 5000', TEST_SETTINGS, []);
    expect(res?.type).toBe('transfer');
    expect(res?.account).toBe('Bank');
    expect(res?.toAccount).toBe('bKash');
    expect(res?.amount).toBe(5000);
  });

  it('prefers user-learned category rules over static keywords', () => {
    const res = parseQuickEntry('কফি মিটিং 350', TEST_SETTINGS, [
      {
        id: 'cr_1',
        keyword: 'কফি মিটিং',
        category: 'Shopping',
        type: 'expense',
        hits: 3,
        updatedAt: '2026-03-10T00:00:00.000Z',
      },
    ]);
    expect(res?.category).toBe('Shopping');
  });

  it('returns null when no positive amount is found', () => {
    expect(parseQuickEntry('coffee with friends', TEST_SETTINGS, [])).toBeNull();
    expect(parseQuickEntry('   ', TEST_SETTINGS, [])).toBeNull();
  });
});
