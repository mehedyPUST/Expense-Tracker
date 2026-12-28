'use client';

import { useRef } from 'react';
import { Calendar, X } from 'lucide-react';
import { formatShortDate } from '../lib/format';

interface DateInputProps {
  id?: string;
  value: string; // YYYY-MM-DD or ''
  onChange: (value: string) => void;
  required?: boolean;
  min?: string;
  max?: string;
  allowClear?: boolean;
  placeholder?: string;
  ariaLabel?: string;
  className?: string;
}

/**
 * Date picker that always displays the selected date as dd/mm/yyyy regardless
 * of OS/browser locale, while keeping the underlying value as ISO YYYY-MM-DD.
 */
export function DateInput({
  id,
  value,
  onChange,
  required = false,
  min,
  max,
  allowClear = false,
  placeholder = 'dd/mm/yyyy',
  ariaLabel,
  className = '',
}: DateInputProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const display = value ? formatShortDate(value) : '';

  const openPicker = () => {
    const el = inputRef.current;
    if (!el) return;
    try {
      if (typeof el.showPicker === 'function') {
        el.showPicker();
        return;
      }
    } catch {
      // Fallback for browsers blocking showPicker()
    }
    el.focus();
  };

  return (
    <div
      className={`relative flex items-center justify-between gap-2 min-w-0 font-mono tabular-nums cursor-pointer focus-within:border-emerald-600 dark:focus-within:border-emerald-400 classic:focus-within:border-[#b4532a] ${className}`}
      onClick={openPicker}
    >
      <span
        className={`truncate select-none ${
          display ? 'text-inherit' : 'text-slate-400 dark:text-slate-500'
        }`}
      >
        {display || placeholder}
      </span>

      <div className="flex items-center gap-1 shrink-0">
        {allowClear && value && (
          <button
            type="button"
            aria-label="Clear date"
            onClick={(e) => {
              e.stopPropagation();
              onChange('');
            }}
            className="relative z-20 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
        <Calendar className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 pointer-events-none" />
      </div>

      <input
        ref={inputRef}
        id={id}
        type="date"
        value={value}
        required={required}
        min={min}
        max={max}
        aria-label={ariaLabel}
        onChange={(e) => onChange(e.target.value)}
        className="absolute inset-0 z-10 w-full h-full opacity-0 cursor-pointer"
      />
    </div>
  );
}
