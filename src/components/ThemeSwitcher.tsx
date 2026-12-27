'use client';

import { Moon, Palette, Sun } from 'lucide-react';
import type { Language } from '../types';
import type { AppThemeMode } from '../lib/routes';

interface ThemeSwitcherProps {
  mode: AppThemeMode;
  language: Language;
  variant?: 'icon' | 'labeled' | 'selector';
  fullWidth?: boolean;
  showDots?: boolean;
  onChange: (next: AppThemeMode) => void;
}

const ORDER: AppThemeMode[] = ['light', 'dark', 'classic'];

function nextThemeMode(current: AppThemeMode): AppThemeMode {
  const idx = ORDER.indexOf(current);
  return ORDER[(idx + 1) % ORDER.length];
}

export function ThemeSwitcher({
  mode,
  language,
  variant = 'icon',
  fullWidth = false,
  showDots = false,
  onChange,
}: ThemeSwitcherProps) {
  const bn = language === 'bn';

  const meta: Record<AppThemeMode, { label: string; desc: string; swatch: string }> = {
    light: {
      label: bn ? 'হালকা (এমেরাল্ড)' : 'Light Pearl',
      desc: bn ? 'পরিচ্ছন্ন সবুজাভ সাদা' : 'Crisp emerald pearl',
      swatch: 'bg-[#00ba66]',
    },
    dark: {
      label: bn ? 'ডার্ক (ফরেস্ট)' : 'Forest Slate',
      desc: bn ? 'গভীর স্লেট ও নিয়ন গ্রিন' : 'Deep slate & neon emerald',
      swatch: 'bg-[#00ff84]',
    },
    classic: {
      label: bn ? 'ক্লাসিক (অরেঞ্জ)' : 'Classic Orange',
      desc: bn ? 'উষ্ণ কমলা ও স্লেট' : 'Warm orange & slate',
      swatch: 'bg-[#ff4d00]',
    },
  };

  if (variant === 'selector') {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {ORDER.map((key) => {
          const active = mode === key;
          const item = meta[key];
          return (
            <button
              key={key}
              type="button"
              onClick={() => onChange(key)}
              className={`text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                active
                  ? 'border-emerald-600 dark:border-emerald-400 bg-emerald-50/70 dark:bg-emerald-950/40 classic:bg-[#fff5ef] ring-1 ring-emerald-600/20 dark:ring-emerald-400/25'
                  : 'border-slate-200 dark:border-[#163948] bg-white dark:bg-[#082b39]/40 hover:border-slate-300 dark:hover:border-[#2b586b]'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-2">
                <div className="flex items-center gap-1.5">
                  <span className={`w-3.5 h-3.5 rounded-full ${item.swatch} shadow-xs`} />
                  {key === 'light' && <Sun className="w-3.5 h-3.5 text-emerald-700" />}
                  {key === 'dark' && <Moon className="w-3.5 h-3.5 text-emerald-400" />}
                  {key === 'classic' && <Palette className="w-3.5 h-3.5 text-[#ff4d00]" />}
                </div>
                {active && (
                  <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    {bn ? 'সক্রিয়' : 'Active'}
                  </span>
                )}
              </div>
              <p className="text-xs font-bold text-slate-900 dark:text-slate-100">{item.label}</p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.desc}</p>
            </button>
          );
        })}
      </div>
    );
  }

  const CurrentIcon = mode === 'dark' ? Moon : mode === 'classic' ? Palette : Sun;
  const label = meta[mode].label;

  if (variant === 'icon') {
    return (
      <button
        type="button"
        onClick={() => onChange(nextThemeMode(mode))}
        aria-label={label}
        title={`${label} — ${bn ? 'থিম বদলান' : 'Cycle theme'}`}
        className="p-2 rounded-xl border border-slate-200 dark:border-[#163948] bg-white dark:bg-[#082b39] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#163948]/70 transition-colors shrink-0 cursor-pointer"
      >
        <CurrentIcon className="w-4 h-4" />
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={() => onChange(nextThemeMode(mode))}
      title={bn ? 'থিম বদলান' : 'Cycle theme'}
      className={`${fullWidth ? 'w-full' : ''} flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200 dark:border-[#163948] bg-slate-50/80 dark:bg-[#082b39]/80 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#163948]/60 transition-colors cursor-pointer`}
    >
      <span className="inline-flex items-center gap-2 min-w-0">
        <CurrentIcon
          className={`w-3.5 h-3.5 shrink-0 ${
            mode === 'dark'
              ? 'text-emerald-400'
              : mode === 'classic'
                ? 'text-[#f85606]'
                : 'text-emerald-700'
          }`}
        />
        <span className="truncate">{label}</span>
      </span>
      {showDots && (
        <span className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
          <span
            className={`w-2 h-2 rounded-full transition-transform ${
              mode === 'light' ? 'bg-[#00ba66] scale-125' : 'bg-slate-300 dark:bg-[#2a657d]'
            }`}
          />
          <span
            className={`w-2 h-2 rounded-full transition-transform ${
              mode === 'dark' ? 'bg-[#00ff84] scale-125' : 'bg-slate-300 dark:bg-[#2a657d]'
            }`}
          />
          <span
            className={`w-2 h-2 rounded-full transition-transform ${
              mode === 'classic' ? 'bg-[#ff4d00] scale-125' : 'bg-slate-300 dark:bg-[#2a657d]'
            }`}
          />
        </span>
      )}
    </button>
  );
}
