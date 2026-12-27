import type { Language } from '../types';

const BN_TO_EN: Record<string, string> = {
  '০': '0',
  '১': '1',
  '২': '2',
  '৩': '3',
  '৪': '4',
  '৫': '5',
  '৬': '6',
  '৭': '7',
  '৮': '8',
  '৯': '9',
};

const EN_TO_BN: Record<string, string> = {
  '0': '০',
  '1': '১',
  '2': '২',
  '3': '৩',
  '4': '৪',
  '5': '৫',
  '6': '৬',
  '7': '৭',
  '8': '৮',
  '9': '৯',
};

export function banglaToEnglishDigits(input: string): string {
  return input.replace(/[০-৯]/g, (ch) => BN_TO_EN[ch] ?? ch);
}

export function englishToBanglaDigits(input: string): string {
  return input.replace(/[0-9]/g, (ch) => EN_TO_BN[ch] ?? ch);
}

export function formatDigitsForLanguage(
  value: string | number,
  language: Language
): string {
  const str = String(value ?? '');
  return language === 'bn' ? englishToBanglaDigits(str) : banglaToEnglishDigits(str);
}

export function normalizeNumericInput(
  raw: string,
  options?: { allowDecimal?: boolean; allowNegative?: boolean }
): string {
  const allowDecimal = options?.allowDecimal !== false;
  const allowNegative = options?.allowNegative === true;
  const ascii = banglaToEnglishDigits(raw).replace(/,/g, '').replace(/\s+/g, '');

  let out = '';
  let hasDot = false;

  for (let i = 0; i < ascii.length; i += 1) {
    const ch = ascii[i];
    if (ch >= '0' && ch <= '9') {
      out += ch;
    } else if (ch === '.' && allowDecimal && !hasDot) {
      hasDot = true;
      out += ch;
    } else if (ch === '-' && allowNegative && out.length === 0) {
      out += ch;
    }
  }
  return out;
}

export function normalizeMathExpression(raw: string): string {
  return banglaToEnglishDigits(raw)
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/,/g, '')
    .replace(/[^0-9+\-*/.\s]/g, '');
}
