import {
  Building2,
  CreditCard,
  Landmark,
  Smartphone,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import type { AppSettings, Transaction, WalletBalance } from '../types';
import { formatMoney } from './format';
import { translateAccount } from './i18n';

export const OPENING_BALANCE_CATEGORY = 'Opening Balance';
export const BALANCE_ADJUSTMENT_CATEGORY = 'Balance Adjustment';
export const TRANSFER_CHARGE_CATEGORY = 'Transfer Charge';
export const MAX_ACCOUNTS = 30;

export function isBalanceAdjustmentTx(
  tx: Pick<Transaction, 'category'>
): boolean {
  return (
    tx.category === OPENING_BALANCE_CATEGORY ||
    tx.category === BALANCE_ADJUSTMENT_CATEGORY
  );
}

export type WalletKind = 'cash' | 'bank' | 'mfs' | 'card' | 'other';

export interface WalletPresetGroup {
  kind: WalletKind;
  labelBn: string;
  labelEn: string;
  items: string[];
}

export const WALLET_PRESET_GROUPS: WalletPresetGroup[] = [
  {
    kind: 'cash',
    labelBn: 'হাতের ক্যাশ ও বাসা',
    labelEn: 'Cash & Storage',
    items: ['Hand Wallet', 'Cash', 'Home Cash', 'Office Cash', 'Safe / Locker'],
  },
  {
    kind: 'mfs',
    labelBn: 'মোবাইল ব্যাংকিং (MFS)',
    labelEn: 'Mobile Banking (MFS)',
    items: ['bKash', 'Nagad', 'Rocket', 'Upay', 'CellFin'],
  },
  {
    kind: 'bank',
    labelBn: 'ব্যাংক অ্যাকাউন্ট',
    labelEn: 'Bank Accounts',
    items: [
      'City Bank',
      'DBBL',
      'Islami Bank',
      'BRAC Bank',
      'EBL',
      'Sonali Bank',
      'Bank',
    ],
  },
  {
    kind: 'card',
    labelBn: 'কার্ড ও অন্যান্য',
    labelEn: 'Cards & Other',
    items: ['Debit Card', 'Credit Card', 'Card'],
  },
];

export interface WalletMeta {
  kind: WalletKind;
  icon: LucideIcon;
  accent: string;
  bgSoft: string;
  bar: string;
  labelBn: string;
  labelEn: string;
}

export function getWalletMeta(account: string): WalletMeta {
  const lower = (account || '').toLowerCase();

  if (
    lower.includes('bkash') ||
    lower.includes('বিকাশ') ||
    lower.includes('rocket') ||
    lower.includes('রকেট') ||
    lower.includes('upay') ||
    lower.includes('উপায়') ||
    lower.includes('cellfin') ||
    lower.includes('সেলফিন') ||
    lower.includes('mfs') ||
    lower === 'nagad' ||
    lower.includes('nagad') ||
    lower.includes('নগদ ওয়ালেট') ||
    lower.includes('নগদ ওয়ালেট')
  ) {
    const isPink = lower.includes('bkash') || lower.includes('বিকাশ');
    const isOrange = lower.includes('nagad') || lower.includes('নগদ');
    return {
      kind: 'mfs',
      icon: Smartphone,
      accent: isPink
        ? 'text-rose-700 dark:text-rose-300'
        : isOrange
          ? 'text-amber-700 dark:text-amber-300'
          : 'text-indigo-700 dark:text-indigo-300',
      bgSoft: isPink
        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200/70 dark:border-rose-800/50'
        : isOrange
          ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200/70 dark:border-amber-800/50'
          : 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200/70 dark:border-indigo-800/50',
      bar: isPink
        ? 'bg-rose-500/80 dark:bg-rose-400/80'
        : isOrange
          ? 'bg-amber-500/80 dark:bg-amber-400/80'
          : 'bg-indigo-500/80 dark:bg-indigo-400/80',
      labelBn: 'MFS',
      labelEn: 'MFS',
    };
  }

  if (
    lower.includes('card') ||
    lower.includes('কার্ড') ||
    lower.includes('visa') ||
    lower.includes('master') ||
    lower.includes('debit') ||
    lower.includes('credit')
  ) {
    return {
      kind: 'card',
      icon: CreditCard,
      accent: 'text-indigo-600 dark:text-indigo-400',
      bgSoft:
        'bg-indigo-50 dark:bg-indigo-950/50 border-indigo-200/70 dark:border-indigo-800/60',
      bar: 'bg-indigo-500/85 dark:bg-indigo-400/85',
      labelBn: 'কার্ড',
      labelEn: 'Card',
    };
  }

  if (
    lower.includes('bank') ||
    lower.includes('ব্যাংক') ||
    lower.includes('dbbl') ||
    lower.includes('ebl') ||
    lower.includes('brac') ||
    lower.includes('islami') ||
    lower.includes('city') ||
    lower.includes('sonali') ||
    lower.includes('pubali') ||
    lower.includes('dutch')
  ) {
    return {
      kind: 'bank',
      icon: Building2,
      accent: 'text-sky-600 dark:text-sky-400',
      bgSoft: 'bg-sky-50 dark:bg-sky-950/50 border-sky-200/70 dark:border-sky-800/60',
      bar: 'bg-sky-500/85 dark:bg-sky-400/85',
      labelBn: 'ব্যাংক',
      labelEn: 'Bank',
    };
  }

  if (
    lower.includes('cash') ||
    lower.includes('wallet') ||
    lower.includes('hand') ||
    lower.includes('home') ||
    lower.includes('office') ||
    lower.includes('safe') ||
    lower.includes('locker') ||
    lower.includes('ক্যাশ') ||
    lower.includes('মানিব্যাগ') ||
    lower.includes('ওয়ালেট') ||
    lower.includes('বাসা') ||
    lower.includes('নগদ') ||
    lower.includes('লকার')
  ) {
    return {
      kind: 'cash',
      icon: Wallet,
      accent: 'text-emerald-700 dark:text-emerald-400 classic:text-[#f85606]',
      bgSoft:
        'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200/70 dark:border-emerald-800/60',
      bar: 'bg-emerald-600/85 dark:bg-[#00ed64]/85 classic:bg-[#f85606]/85',
      labelBn: 'ক্যাশ',
      labelEn: 'Cash',
    };
  }

  return {
    kind: 'other',
    icon: Landmark,
    accent: 'text-teal-700 dark:text-teal-400',
    bgSoft: 'bg-teal-50 dark:bg-teal-950/50 border-teal-200/70 dark:border-teal-800/60',
    bar: 'bg-teal-600/85 dark:bg-teal-400/85',
    labelBn: 'অন্যান্য',
    labelEn: 'Other',
  };
}

export function buildBalanceMap(
  walletBalances?: WalletBalance[]
): Map<string, number> {
  const map = new Map<string, number>();
  if (!walletBalances) return map;
  for (const w of walletBalances) {
    map.set(w.account, w.balance);
  }
  return map;
}

export function formatAccountOptionLabel(
  account: string,
  balanceMap: Map<string, number>,
  settings: Pick<AppSettings, 'language' | 'currency'>,
  privacyMode = false
): string {
  const label = translateAccount(account, settings.language);
  if (!balanceMap.has(account)) return label;
  const bal = balanceMap.get(account) ?? 0;
  const formatted = privacyMode
    ? '••••'
    : formatMoney(bal, settings.currency, {
        decimals: Math.abs(bal) % 1 === 0 ? 0 : 2,
      });
  return `${label} — ${formatted}`;
}

export interface NetWorthBreakdown {
  totalLiquid: number;
  liquidAssets: number;
  negativeWallets: number;
  receivables: number;
  payables: number;
  netWorth: number;
}

export function computeNetWorthBreakdown(
  walletBalances: WalletBalance[],
  debtTotals: { totalLent: number; totalBorrowed: number }
): NetWorthBreakdown {
  let liquidAssets = 0;
  let negativeWallets = 0;
  for (const w of walletBalances) {
    if (w.balance >= 0) liquidAssets += w.balance;
    else negativeWallets += Math.abs(w.balance);
  }
  const totalLiquid = liquidAssets - negativeWallets;
  const receivables = Math.max(0, debtTotals.totalLent || 0);
  const payables = Math.max(0, debtTotals.totalBorrowed || 0);
  const netWorth = totalLiquid + receivables - payables;
  return {
    totalLiquid,
    liquidAssets,
    negativeWallets,
    receivables,
    payables,
    netWorth,
  };
}
