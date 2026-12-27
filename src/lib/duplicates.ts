import type { RecurringRule, Transaction, TransactionType } from '../types';
import { isBalanceAdjustmentTx } from './wallets';

export interface DuplicateTxCandidate {
  title: string;
  amount: number;
  type: TransactionType;
  category?: string;
  account: string;
  toAccount?: string;
  date: string;
}

export interface DuplicateTxResult {
  severity: 'exact' | 'likely';
  matches: Transaction[];
  reasonBn: string;
  reasonEn: string;
}

export function normalizeText(str: string): string {
  return (str || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function amountsMatch(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.01;
}

export function findDuplicateTransactions(
  candidate: DuplicateTxCandidate,
  existingTransactions: Transaction[],
  options?: {
    excludeId?: string;
    checkSameMonth?: boolean;
  }
): DuplicateTxResult | null {
  const normTitle = normalizeText(candidate.title);
  const candMonth = candidate.date.slice(0, 7);
  const exactMatches: Transaction[] = [];
  const likelyMatches: Transaction[] = [];

  for (const tx of existingTransactions) {
    if (options?.excludeId && tx.id === options.excludeId) continue;
    if (isBalanceAdjustmentTx(tx)) continue;
    if (tx.type !== candidate.type) continue;
    if (!amountsMatch(tx.amount, candidate.amount)) continue;

    const txTitle = normalizeText(tx.title);
    const sameDate = tx.date === candidate.date;
    const sameTitle = normTitle.length > 0 && txTitle === normTitle;
    const sameMonth = candMonth.length === 7 && tx.date.startsWith(candMonth);
    const sameAccount = tx.account === candidate.account;

    if (candidate.type === 'transfer') {
      const sameTo = (tx.toAccount ?? '') === (candidate.toAccount ?? '');
      if (sameDate && sameAccount && sameTo) {
        exactMatches.push(tx);
      } else if (sameDate && sameTitle) {
        likelyMatches.push(tx);
      }
      continue;
    }

    if (sameDate && sameTitle) {
      exactMatches.push(tx);
    } else if (sameDate && (sameAccount || (candidate.category && tx.category === candidate.category))) {
      likelyMatches.push(tx);
    } else if (options?.checkSameMonth && sameMonth && sameTitle) {
      likelyMatches.push(tx);
    }
  }

  if (exactMatches.length > 0) {
    return {
      severity: 'exact',
      matches: exactMatches,
      reasonBn: 'একই তারিখ, পরিমাণ ও শিরোনামের একটি লেনদেন ইতিমধ্যে আছে।',
      reasonEn: 'An entry with the exact same date, amount, and title already exists.',
    };
  }

  if (likelyMatches.length > 0) {
    const hasSameDate = likelyMatches.some((tx) => tx.date === candidate.date);
    return {
      severity: 'likely',
      matches: likelyMatches,
      reasonBn: hasSameDate
        ? 'একই তারিখে সমপরিমাণ আরেকটি লেনদেন ইতিমধ্যে আছে।'
        : 'চলতি মাসে একই শিরোনাম ও সমপরিমাণ লেনদেন ইতিমধ্যে যুক্ত হয়েছে।',
      reasonEn: hasSameDate
        ? 'A similar transaction with the same amount already exists on this date.'
        : 'A recurring or matching entry with the same title and amount already exists this month.',
    };
  }

  return null;
}

export interface DuplicateRecurringCandidate {
  title: string;
  amount: number;
  type: 'expense' | 'income';
  category: string;
  frequency: RecurringRule['frequency'];
}

export function findDuplicateRecurringRules(
  candidate: DuplicateRecurringCandidate,
  existingRules: RecurringRule[]
): RecurringRule[] {
  const normTitle = normalizeText(candidate.title);
  return existingRules.filter((r) => {
    if (r.type !== candidate.type) return false;
    const sameTitle = normTitle.length > 0 && normalizeText(r.title) === normTitle;
    const sameSignature =
      r.category === candidate.category &&
      r.frequency === candidate.frequency &&
      amountsMatch(r.amount, candidate.amount);
    return sameTitle || sameSignature;
  });
}
