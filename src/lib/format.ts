import type { CurrencyCode, Language } from '../types';

const CURRENCY_META: Record<CurrencyCode, { symbol: string; locale: string }> = {
  BDT: { symbol: '৳', locale: 'en-US' },
  USD: { symbol: '$', locale: 'en-US' },
  EUR: { symbol: '€', locale: 'en-IE' },
  GBP: { symbol: '£', locale: 'en-GB' },
  INR: { symbol: '₹', locale: 'en-IN' },
};

export function getCurrencySymbol(currency: CurrencyCode): string {
  return CURRENCY_META[currency]?.symbol ?? '৳';
}

export function formatMoney(
  amount: number,
  currency: CurrencyCode,
  options?: { signed?: boolean; compact?: boolean; decimals?: number }
): string {
  const meta = CURRENCY_META[currency] ?? CURRENCY_META.BDT;
  const abs = Math.abs(amount);
  const sign = options?.signed ? (amount > 0 ? '+' : amount < 0 ? '-' : '') : amount < 0 ? '-' : '';

  if (options?.compact && abs >= 1000) {
    if (abs >= 1_000_000) {
      return `${sign}${meta.symbol}${(abs / 1_000_000).toFixed(1)}M`;
    }
    return `${sign}${meta.symbol}${(abs / 1000).toFixed(abs >= 10_000 ? 0 : 1)}k`;
  }

  const decimals = options?.decimals ?? (abs % 1 === 0 ? 0 : 2);
  const formatted = new Intl.NumberFormat(meta.locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(abs);
  return `${sign}${meta.symbol}${formatted}`;
}

export function formatShortDate(dateStr: string, lang: Language): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    day: 'numeric',
    month: 'short',
    year: y !== new Date().getFullYear() ? 'numeric' : undefined,
  }).format(dt);
}

export function formatMonthLabel(monthStr: string, lang: Language): string {
  if (monthStr === 'all') return lang === 'bn' ? 'সব সময়' : 'All Time';
  if (!/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
    month: 'long',
    year: 'numeric',
  }).format(dt);
}

export function getCurrentMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function getTodayDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

export function getRecentMonthOptions(count = 12): string[] {
  const out: string[] = [];
  const now = new Date();
  for (let i = 0; i < count; i += 1) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`);
  }
  return out;
}

export const CHART_COLORS = [
  '#0F766E',
  '#2563EB',
  '#D97706',
  '#DC2626',
  '#7C3AED',
  '#059669',
  '#4F46E5',
  '#BE123C',
  '#0284C7',
  '#64748B',
];

export function getCategoryColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length];
}
