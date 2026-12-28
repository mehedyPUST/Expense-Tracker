'use client';

import { Calendar, ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react';
import type { Language } from '../types';
import { formatMonthLabel, getCurrentMonth } from '../lib/format';
import { COPY } from '../lib/i18n';

interface MonthFilterBarProps {
  language: Language;
  selectedMonth: string;
  monthOptions: string[];
  onChangeMonth: (month: string) => void;
  onStepMonth: (dir: -1 | 1) => void;
}

export function MonthFilterBar({
  language,
  selectedMonth,
  monthOptions,
  onChangeMonth,
  onStepMonth,
}: MonthFilterBarProps) {
  const t = COPY[language];
  const bn = language === 'bn';
  const currentMonth = getCurrentMonth();
  const isAll = selectedMonth === 'all';
  const isCurrentMonth = selectedMonth === currentMonth;
  const currentIdx = isAll ? -1 : monthOptions.indexOf(selectedMonth);
  const canStepPrev = !isAll && currentIdx !== -1 && currentIdx < monthOptions.length - 1;
  const canStepNext = !isAll && currentIdx > 0;

  return (
    <div className="no-print mb-3.5 sm:mb-4 flex items-center justify-between gap-2.5 sm:gap-3">
      <div className="hidden sm:flex items-center gap-2 min-w-0">
        <span className="inline-flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-700 dark:bg-[#00ed64]/12 dark:text-[#00ed64] classic:bg-[#f85606]/10 classic:text-[#f85606] shrink-0">
          <Calendar className="w-3.5 h-3.5" />
        </span>
        <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 classic:text-[#5c6370] whitespace-nowrap">
          {bn ? 'সময়কাল' : 'Period'}
        </span>
      </div>

      <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
        {!isCurrentMonth && (
          <button
            type="button"
            onClick={() => onChangeMonth(currentMonth)}
            className="min-h-[40px] px-3 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 border border-emerald-200/90 dark:border-[#00ed64]/30 classic:border-[#f85606]/30 bg-emerald-50/90 hover:bg-emerald-100/90 dark:bg-[#00ed64]/10 dark:hover:bg-[#00ed64]/18 classic:bg-[#fff5ef] classic:hover:bg-[#ffe4d4] text-emerald-700 dark:text-[#00ed64] classic:text-[#e04800] transition-colors cursor-pointer"
          >
            {bn ? 'এই মাস' : 'This month'}
          </button>
        )}

        <div className="flex items-center flex-1 sm:flex-initial min-w-0 h-[40px] rounded-xl bg-white dark:bg-[#001e2b] classic:bg-white border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] surface-card overflow-hidden">
          <button
            type="button"
            onClick={() => onStepMonth(-1)}
            disabled={!canStepPrev}
            aria-label={bn ? 'আগের মাস' : 'Previous month'}
            className="h-full w-10 flex items-center justify-center shrink-0 text-slate-500 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-[#082b39] classic:text-[#5c6370] classic:hover:text-[#212121] classic:hover:bg-[#f5f5f5] disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-not-allowed border-r border-slate-100 dark:border-[#163948]/70 classic:border-[#f0f0f0]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div className="relative flex items-center justify-center flex-1 sm:flex-initial sm:min-w-[168px] h-full min-w-0">
            <Calendar className="w-3.5 h-3.5 text-emerald-600 dark:text-[#00ed64] classic:text-[#f85606] pointer-events-none shrink-0 ml-3 sm:hidden" />
            <select
              aria-label={t.monthLabel}
              value={selectedMonth}
              onChange={(e) => onChangeMonth(e.target.value)}
              className="w-full h-full appearance-none bg-transparent pl-2 pr-7 sm:pl-3.5 sm:pr-8 text-[13px] font-semibold font-mono text-slate-800 dark:text-slate-100 classic:text-[#212121] text-center focus:outline-none cursor-pointer truncate"
            >
              {monthOptions.map((m) => (
                <option
                  key={m}
                  value={m}
                  className="bg-white dark:bg-[#001e2b] classic:bg-white text-slate-900 dark:text-slate-100 classic:text-[#212121]"
                >
                  {formatMonthLabel(m, language)}
                </option>
              ))}
              <option
                value="all"
                className="bg-white dark:bg-[#001e2b] classic:bg-white text-slate-900 dark:text-slate-100 classic:text-[#212121]"
              >
                {t.allTime}
              </option>
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 classic:text-[#757575] pointer-events-none absolute right-2.5" />
          </div>

          <button
            type="button"
            onClick={() => onStepMonth(1)}
            disabled={!canStepNext}
            aria-label={bn ? 'পরের মাস' : 'Next month'}
            className="h-full w-10 flex items-center justify-center shrink-0 text-slate-500 hover:text-slate-900 hover:bg-slate-50 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-[#082b39] classic:text-[#5c6370] classic:hover:text-[#212121] classic:hover:bg-[#f5f5f5] disabled:opacity-30 disabled:hover:bg-transparent transition-colors cursor-pointer disabled:cursor-not-allowed border-l border-slate-100 dark:border-[#163948]/70 classic:border-[#f0f0f0]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
