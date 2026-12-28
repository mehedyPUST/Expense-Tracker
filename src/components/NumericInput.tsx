'use client';

import type { Language } from '../types';
import { formatDigitsForLanguage, normalizeNumericInput } from '../lib/digits';

interface NumericInputProps {
  id?: string;
  name?: string;
  value: string;
  onValueChange: (canonicalValue: string) => void;
  language: Language;
  allowDecimal?: boolean;
  allowNegative?: boolean;
  placeholder?: string;
  required?: boolean;
  autoFocus?: boolean;
  disabled?: boolean;
  min?: string | number;
  max?: string | number;
  ariaLabel?: string;
  className?: string;
}

/**
 * Localized numeric input that accepts both Bangla (০-৯) and English (0-9)
 * digits, stores canonical ASCII digits in state/DB, and instantaneously
 * converts displayed digits when the user toggles language.
 */
export function NumericInput({
  id,
  name,
  value,
  onValueChange,
  language,
  allowDecimal = true,
  allowNegative = false,
  placeholder,
  required = false,
  autoFocus = false,
  disabled = false,
  ariaLabel,
  className = '',
}: NumericInputProps) {
  const displayValue = formatDigitsForLanguage(value, language);
  const displayPlaceholder = placeholder
    ? formatDigitsForLanguage(placeholder, language)
    : undefined;

  return (
    <input
      id={id}
      name={name}
      type="text"
      inputMode={allowDecimal ? 'decimal' : 'numeric'}
      autoComplete="off"
      value={displayValue}
      placeholder={displayPlaceholder}
      required={required}
      autoFocus={autoFocus}
      disabled={disabled}
      aria-label={ariaLabel}
      onChange={(e) => {
        const next = normalizeNumericInput(e.target.value, {
          allowDecimal,
          allowNegative,
        });
        onValueChange(next);
      }}
      className={`font-mono tabular-nums ${className}`}
    />
  );
}
