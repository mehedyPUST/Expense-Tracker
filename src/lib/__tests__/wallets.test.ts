import { describe, expect, it } from 'vitest';
import type { WalletBalance } from '../../types';
import {
  BALANCE_ADJUSTMENT_CATEGORY,
  OPENING_BALANCE_CATEGORY,
  computeNetWorthBreakdown,
  getWalletMeta,
  isBalanceAdjustmentTx,
} from '../wallets';

describe('isBalanceAdjustmentTx', () => {
  it('recognizes opening balance and adjustment categories', () => {
    expect(isBalanceAdjustmentTx({ category: OPENING_BALANCE_CATEGORY })).toBe(true);
    expect(isBalanceAdjustmentTx({ category: BALANCE_ADJUSTMENT_CATEGORY })).toBe(true);
    expect(isBalanceAdjustmentTx({ category: 'Food' })).toBe(false);
  });
});

describe('getWalletMeta', () => {
  it('classifies MFS, bank, card, cash, and other accounts accurately', () => {
    expect(getWalletMeta('bKash').kind).toBe('mfs');
    expect(getWalletMeta('নগদ ওয়ালেট').kind).toBe('mfs');
    expect(getWalletMeta('City Bank').kind).toBe('bank');
    expect(getWalletMeta('Credit Card').kind).toBe('card');
    expect(getWalletMeta('Hand Wallet').kind).toBe('cash');
    expect(getWalletMeta('Secret Jar').kind).toBe('other');
  });
});

describe('computeNetWorthBreakdown', () => {
  it('separates positive liquid assets, negative wallets, receivables, and payables', () => {
    const wallets: WalletBalance[] = [
      { account: 'Bank', balance: 50000, income: 50000, expense: 0, transferIn: 0, transferOut: 0, count: 1 },
      { account: 'Card', balance: -5000, income: 0, expense: 5000, transferIn: 0, transferOut: 0, count: 1 },
    ];
    const res = computeNetWorthBreakdown(wallets, { totalLent: 8000, totalBorrowed: 3000 });
    expect(res).toEqual({
      liquidAssets: 50000,
      negativeWallets: 5000,
      totalLiquid: 45000,
      receivables: 8000,
      payables: 3000,
      netWorth: 50000,
    });
  });
});
