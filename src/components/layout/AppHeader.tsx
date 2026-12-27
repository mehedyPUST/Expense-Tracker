'use client';

import {
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Menu,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { Language } from '../../types';
import type { AppThemeMode } from '../../lib/routes';
import { formatMonthLabel } from '../../lib/format';
import { COPY } from '../../lib/i18n';
import { ThemeSwitcher } from '../ThemeSwitcher';

interface AppHeaderProps {
  language: Language;
  pageTitle: string;
  mobileNavOpen: boolean;
  privacyMode: boolean;
  isRefreshing: boolean;
  themeMode: AppThemeMode;
  showMonthSelector: boolean;
  selectedMonth: string;
  monthOptions: string[];
  onOpenMobileNav: () => void;
  onOpenCommand: () => void;
  onTogglePrivacy: () => void;
  onManualRefresh: () => void;
  onSelectThemeMode: (next: AppThemeMode) => void;
  onChangeMonth: (month: string) => void;
  onStepMonth: (dir: -1 | 1) => void;
  onAddEntry: () => void;
}

export function AppHeader({
  language,
  pageTitle,
  mobileNavOpen,
  privacyMode,
  isRefreshing,
  themeMode,
  showMonthSelector,
  selectedMonth,
  monthOptions,
  onOpenMobileNav,
  onOpenCommand,
  onTogglePrivacy,
  onManualRefresh,
  onSelectThemeMode,
  onChangeMonth,
  onStepMonth,
  onAddEntry,
}: AppHeaderProps) {
  const t = COPY[language];
  const bn = language === 'bn';

  return (
    <header className="sticky top-0 lg:static z-20 h-14 lg:h-[60px] px-3.5 sm:px-5 flex items-center justify-between gap-3 bg-white/85 dark:bg-[#001f2f]/82 classic:bg-white/88 backdrop-blur-xl border-b lg:border border-emerald-200/70 dark:border-[#164458] classic:border-[#ffd2b8] lg:rounded-2xl surface-card">
      <div className="flex items-center gap-2 sm:gap-2.5 min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpenMobileNav}
          aria-label={bn ? 'মেনু খুলুন' : 'Open menu'}
          aria-expanded={mobileNavOpen}
          className="lg:hidden min-h-[38px] min-w-[38px] -ml-1 flex items-center justify-center rounded-xl text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors shrink-0 cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
        <span className="hidden lg:inline text-xs font-semibold text-slate-400 dark:text-slate-500 whitespace-nowrap">
          {t.brand} /
        </span>
        <h1 className="text-[15px] sm:text-[17px] font-bold tracking-tight text-slate-900 dark:text-slate-100 truncate">
          {pageTitle}
        </h1>
        {showMonthSelector && (
          <span className="hidden xl:inline-flex items-center text-xs text-slate-400 dark:text-slate-500 font-medium pl-1 whitespace-nowrap">
            <span aria-hidden="true" className="mr-2">·</span>
            {selectedMonth === 'all' ? t.allTime : formatMonthLabel(selectedMonth, language)}
          </span>
        )}
      </div>

      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 no-print">
        <button
          type="button"
          onClick={onOpenCommand}
          aria-label={t.commandPlaceholder}
          title="Ctrl+K"
          className="lg:hidden min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onTogglePrivacy}
          aria-label={privacyMode ? t.privacyShow : t.privacyHide}
          title={privacyMode ? t.privacyShow : t.privacyHide}
          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 transition-colors cursor-pointer"
        >
          {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
        </button>
        <ThemeSwitcher
          mode={themeMode}
          language={language}
          variant="icon"
          onChange={onSelectThemeMode}
        />
        <button
          type="button"
          onClick={onManualRefresh}
          disabled={isRefreshing}
          aria-label={bn ? 'রিফ্রেশ' : 'Refresh'}
          title={bn ? 'রিফ্রেশ' : 'Refresh'}
          className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-slate-50/90 dark:bg-[#082f42] border border-slate-200/80 dark:border-[#164458] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>
        {showMonthSelector && (
          <div className="hidden sm:flex items-center rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] overflow-hidden">
            <button
              type="button"
              onClick={() => onStepMonth(-1)}
              disabled={monthOptions.indexOf(selectedMonth) >= monthOptions.length - 1}
              aria-label="Previous month"
              className="px-2 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#163948]/60 disabled:opacity-30 transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <select
              aria-label={t.monthLabel}
              value={selectedMonth}
              onChange={(e) => onChangeMonth(e.target.value)}
              className="px-2 py-2 text-xs font-semibold bg-transparent text-slate-800 dark:text-slate-200 focus:outline-none cursor-pointer"
            >
              {monthOptions.map((m) => (
                <option key={m} value={m} className="bg-white dark:bg-[#001e2b]">
                  {formatMonthLabel(m, language)}
                </option>
              ))}
              <option value="all" className="bg-white dark:bg-[#001e2b]">
                {t.allTime}
              </option>
            </select>
            <button
              type="button"
              onClick={() => onStepMonth(1)}
              disabled={selectedMonth === 'all' || monthOptions.indexOf(selectedMonth) <= 0}
              aria-label="Next month"
              className="px-2 py-2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#163948]/60 disabled:opacity-30 transition-colors cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        <button
          type="button"
          onClick={onAddEntry}
          className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-4 text-[13px] font-bold text-white dark:text-[#000f18] classic:text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 dark:from-[#00ff84] dark:to-[#00f5e0] dark:hover:opacity-95 classic:from-[#ff5200] classic:to-[#ff7a00] classic:hover:from-[#e64400] classic:hover:to-[#e66900] rounded-xl shadow-sm active:scale-[0.97] transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{t.addEntry}</span>
        </button>
        {showMonthSelector && (
          <select
            aria-label={t.monthLabel}
            value={selectedMonth}
            onChange={(e) => onChangeMonth(e.target.value)}
            className="sm:hidden min-h-[38px] max-w-[118px] px-2 py-1.5 text-xs font-semibold rounded-xl bg-slate-50 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] text-slate-700 dark:text-slate-200 truncate"
          >
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {formatMonthLabel(m, language)}
              </option>
            ))}
            <option value="all">{t.allTime}</option>
          </select>
        )}
      </div>
    </header>
  );
}
