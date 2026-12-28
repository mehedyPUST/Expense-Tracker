import type { CurrencyCode, Language } from '../types';

const CURRENCY_META: Record<CurrencyCode, { symbol: string; locale: string }> = {
  BDT: { symbol: '৳', locale: 'en-US' },
  USD: { symbol: '$', locale: 'en-US' },
  EUR: { symbol: '€', locale: 'en-IE' },
  GBP: { symbol: '£', locale: 'en-GB' },
  INR: { symbol: '₹', locale: 'en-IN' },
};

const NUMBER_FORMAT_CACHE = new Map<string, Intl.NumberFormat>();
const MONTH_LABEL_FORMAT_CACHE = new Map<string, Intl.DateTimeFormat>();

function getNumberFormatter(locale: string, decimals: number): Intl.NumberFormat {
  const key = `${locale}:${decimals}`;
  let formatter = NUMBER_FORMAT_CACHE.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    NUMBER_FORMAT_CACHE.set(key, formatter);
  }
  return formatter;
}

function getMonthLabelFormatter(lang: Language): Intl.DateTimeFormat {
  let formatter = MONTH_LABEL_FORMAT_CACHE.get(lang);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(lang === 'bn' ? 'bn-BD' : 'en-US', {
      month: 'long',
      year: 'numeric',
      numberingSystem: 'latn',
    });
    MONTH_LABEL_FORMAT_CACHE.set(lang, formatter);
  }
  return formatter;
}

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
  const formatted = getNumberFormatter(meta.locale, decimals).format(abs);
  return `${sign}${meta.symbol}${formatted}`;
}

export function formatShortDate(dateStr: string, _lang?: Language): string {
  void _lang;
  if (!dateStr) return '';
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr);
  if (isoMatch) {
    const [, y, m, d] = isoMatch;
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(dateStr);
  if (Number.isNaN(dt.getTime())) return dateStr;
  return `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(
    2,
    '0'
  )}/${dt.getFullYear()}`;
}

export function formatDateTimeDDMMYYYY(
  value: string | number | Date,
  options?: { includeTime?: boolean }
): string {
  const dt = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(dt.getTime())) return typeof value === 'string' ? value : '—';
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const datePart = `${dd}/${mm}/${yyyy}`;
  if (options?.includeTime === false) return datePart;
  const rawHours = dt.getHours();
  const period = rawHours >= 12 ? 'PM' : 'AM';
  const hh = String(rawHours % 12 || 12).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${datePart}, ${hh}:${min} ${period}`;
}

export function formatMonthLabel(monthStr: string, lang: Language): string {
  if (monthStr === 'all') return lang === 'bn' ? 'সব সময়' : 'All Time';
  if (!/^\d{4}-\d{2}$/.test(monthStr)) return monthStr;
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1, 1);
  return getMonthLabelFormatter(lang).format(dt);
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
  '#0284C7',
  '#D97706',
  '#BE123C',
  '#7C3AED',
  '#059669',
  '#4F46E5',
  '#DC2626',
  '#2563EB',
  '#64748B',
];

export function getCategoryColor(index: number): string {
  return CHART_COLORS[index % CHART_COLORS.length];
}
