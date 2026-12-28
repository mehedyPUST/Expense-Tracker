'use client';

import {
  Eye,
  EyeOff,
  Menu,
  Plus,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { Language } from '../../types';
import type { AppThemeMode } from '../../lib/routes';
import { COPY } from '../../lib/i18n';
import { ThemeSwitcher } from '../ThemeSwitcher';

interface AppHeaderProps {
  language: Language;
  pageTitle: string;
  mobileNavOpen: boolean;
  privacyMode: boolean;
  isRefreshing: boolean;
  themeMode: AppThemeMode;
  onOpenMobileNav: () => void;
  onOpenCommand: () => void;
  onTogglePrivacy: () => void;
  onManualRefresh: () => void;
  onSelectThemeMode: (next: AppThemeMode) => void;
  onAddEntry: () => void;
}

export function AppHeader({
  language,
  pageTitle,
  mobileNavOpen,
  privacyMode,
  isRefreshing,
  themeMode,
  onOpenMobileNav,
  onOpenCommand,
  onTogglePrivacy,
  onManualRefresh,
  onSelectThemeMode,
  onAddEntry,
}: AppHeaderProps) {
  const t = COPY[language];
  const bn = language === 'bn';

  return (
    <header className="sticky top-0 lg:static z-20 h-14 lg:h-[60px] px-3.5 sm:px-5 flex items-center justify-between gap-3 bg-white/92 dark:bg-[#001e2b]/92 classic:bg-white/92 backdrop-blur-xl border-b lg:border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] lg:rounded-2xl surface-card">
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
          className="hidden sm:flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-slate-50/90 dark:bg-[#082b39] border border-slate-200/80 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-slate-100 disabled:opacity-50 transition-colors cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
        </button>
        <button
          type="button"
          onClick={onAddEntry}
          className="hidden sm:inline-flex items-center gap-1.5 min-h-[38px] px-4 text-[13px] font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl shadow-xs active:scale-[0.98] transition-all whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>{t.addEntry}</span>
        </button>
      </div>
    </header>
  );
}
