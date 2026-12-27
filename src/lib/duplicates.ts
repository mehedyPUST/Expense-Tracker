import type { RecurringFrequency, RecurringRule, Transaction, TransactionType } from '../types';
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

export function normalizeLooseKey(str: string): string {
  return (str || '')
    .trim()
    .toLowerCase()
    .replace(/[\s\-_./\\,;:()[\]{}'"`।!?]+/g, '');
}

export function areTitlesSimilar(a: string, b: string): boolean {
  const na = normalizeText(a);
  const nb = normalizeText(b);
  if (!na || !nb) return false;
  if (na === nb) return true;

  const ka = normalizeLooseKey(a);
  const kb = normalizeLooseKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;

  const shorter = ka.length <= kb.length ? ka : kb;
  const longer = ka.length <= kb.length ? kb : ka;
  return shorter.length >= 4 && longer.includes(shorter);
}

function amountsMatch(a: number, b: number): boolean {
  return Math.abs(a - b) < 0.01;
}

function dateDiffDays(a: string, b: string): number {
  const pa = a.split('-').map(Number);
  const pb = b.split('-').map(Number);
  if (pa.length !== 3 || pb.length !== 3) return Number.POSITIVE_INFINITY;
  if (pa.some((n) => !Number.isFinite(n)) || pb.some((n) => !Number.isFinite(n))) {
    return Number.POSITIVE_INFINITY;
  }
  const da = Date.UTC(pa[0], pa[1] - 1, pa[2]);
  const db = Date.UTC(pb[0], pb[1] - 1, pb[2]);
  return Math.abs(Math.round((da - db) / 86_400_000));
}

function inSamePeriod(
  txDate: string,
  candDate: string,
  periodMode: RecurringFrequency
): boolean {
  if (periodMode === 'weekly') {
    return dateDiffDays(txDate, candDate) <= 6;
  }
  if (periodMode === 'yearly') {
    return candDate.length >= 4 && txDate.slice(0, 4) === candDate.slice(0, 4);
  }
  return candDate.length >= 7 && txDate.slice(0, 7) === candDate.slice(0, 7);
}

export function findDuplicateTransactions(
  candidate: DuplicateTxCandidate,
  existingTransactions: Transaction[],
  options?: {
    excludeId?: string;
    checkSameMonth?: boolean;
    periodMode?: RecurringFrequency;
    matchLooseTitle?: boolean;
  }
): DuplicateTxResult | null {
  const normTitle = normalizeText(candidate.title);
  const candMonth = candidate.date.slice(0, 7);
  const effectivePeriod: RecurringFrequency | null =
    options?.periodMode ?? (options?.checkSameMonth ? 'monthly' : null);

  const exactMatches: Transaction[] = [];
  const likelyMatches: Transaction[] = [];

  for (const tx of existingTransactions) {
    if (options?.excludeId && tx.id === options.excludeId) continue;
    if (isBalanceAdjustmentTx(tx)) continue;
    if (tx.type !== candidate.type) continue;

    const sameAmount = amountsMatch(tx.amount, candidate.amount);
    const txTitle = normalizeText(tx.title);
    const sameDate = tx.date === candidate.date;
    const sameTitle = normTitle.length > 0 && txTitle === normTitle;
    const similarTitle =
      sameTitle || (Boolean(options?.matchLooseTitle) && areTitlesSimilar(tx.title, candidate.title));
    const sameMonth = candMonth.length === 7 && tx.date.startsWith(candMonth);
    const sameAccount = tx.account === candidate.account;
    const sameCategory = Boolean(candidate.category && tx.category === candidate.category);

    if (candidate.type === 'transfer') {
      if (!sameAmount) continue;
      const sameTo = (tx.toAccount ?? '') === (candidate.toAccount ?? '');
      if (sameDate && sameAccount && sameTo) {
        exactMatches.push(tx);
      } else if (sameDate && sameTitle) {
        likelyMatches.push(tx);
      }
      continue;
    }

    if (sameAmount && sameDate && sameTitle) {
      exactMatches.push(tx);
      continue;
    }

    if (sameAmount && sameDate && (sameAccount || sameCategory)) {
      likelyMatches.push(tx);
      continue;
    }

    if (effectivePeriod) {
      const sameCycle = inSamePeriod(tx.date, candidate.date, effectivePeriod);
      if (sameCycle) {
        if (similarTitle && sameAmount) {
          likelyMatches.push(tx);
        } else if (similarTitle && (sameCategory || !candidate.category)) {
          // Catches variable bills (e.g. electricity/gas/water) recorded in the same cycle with slightly different amounts
          likelyMatches.push(tx);
        } else if (sameAmount && sameCategory && options?.matchLooseTitle) {
          // Catches same bill logged under a slightly different label in the same billing cycle
          likelyMatches.push(tx);
        }
      }
    } else if (options?.checkSameMonth && sameMonth && sameAmount && sameTitle) {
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
    const hasAmountDiff = likelyMatches.some((tx) => !amountsMatch(tx.amount, candidate.amount));
    const periodWordBn =
      effectivePeriod === 'weekly'
        ? 'এই সপ্তাহে'
        : effectivePeriod === 'yearly'
          ? 'এই বছরে'
          : 'চলতি মাসে';
    const periodWordEn =
      effectivePeriod === 'weekly'
        ? 'this week'
        : effectivePeriod === 'yearly'
          ? 'this year'
          : 'this month';

    return {
      severity: 'likely',
      matches: likelyMatches,
      reasonBn: hasSameDate
        ? 'একই তারিখে মিল থাকা আরেকটি লেনদেন ইতিমধ্যে আছে।'
        : hasAmountDiff
          ? `${periodWordBn} একই বিল বা শিরোনামে একটি লেনদেন ইতিমধ্যে যুক্ত হয়েছে (টাকার পরিমাণ সামান্য ভিন্ন)।`
          : `${periodWordBn} একই বিল বা সমপরিমাণ লেনদেন ইতিমধ্যে যুক্ত হয়েছে।`,
      reasonEn: hasSameDate
        ? 'A matching transaction already exists on this date.'
        : hasAmountDiff
          ? `A matching bill or entry with a different amount already exists ${periodWordEn}.`
          : `A matching recurring entry already exists ${periodWordEn}.`,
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
  return existingRules.filter((r) => {
    if (r.type !== candidate.type) return false;
    const similarTitle = areTitlesSimilar(r.title, candidate.title);
    const sameSignature =
      r.category === candidate.category &&
      r.frequency === candidate.frequency &&
      amountsMatch(r.amount, candidate.amount);
    return similarTitle || sameSignature;
  });
}
