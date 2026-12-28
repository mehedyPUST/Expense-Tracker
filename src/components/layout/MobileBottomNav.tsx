'use client';

import Link from 'next/link';
import { BarChart3, Home, ListOrdered, PieChart, Plus } from 'lucide-react';
import type { Language } from '../../types';
import { COPY } from '../../lib/i18n';
import { TAB_PATHS, type TabKey } from '../../lib/routes';

interface MobileBottomNavProps {
  language: Language;
  activeTab: TabKey;
  onAddEntry: () => void;
}

export function MobileBottomNav({ language, activeTab, onAddEntry }: MobileBottomNavProps) {
  const t = COPY[language];

  return (
    <nav
      aria-label="Mobile Navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/94 dark:bg-[#151c24]/94 classic:bg-white/94 backdrop-blur-xl border-t border-slate-200/90 dark:border-[#283442] classic:border-[#e3ded5] pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-14 px-1">
        <Link
          href={TAB_PATHS.overview}
          aria-current={activeTab === 'overview' ? 'page' : undefined}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeTab === 'overview'
              ? 'text-emerald-700 dark:text-[#58b594] classic:text-[#b4532a]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {activeTab === 'overview' && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-emerald-500 dark:bg-[#58b594] classic:bg-[#b4532a]" />
          )}
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-semibold leading-none truncate max-w-full px-0.5">
            {t.navHomeShort}
          </span>
        </Link>

        <Link
          href={TAB_PATHS.transactions}
          aria-current={activeTab === 'transactions' ? 'page' : undefined}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeTab === 'transactions'
              ? 'text-emerald-700 dark:text-[#58b594] classic:text-[#b4532a]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {activeTab === 'transactions' && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-emerald-500 dark:bg-[#58b594] classic:bg-[#b4532a]" />
          )}
          <ListOrdered className="w-5 h-5" />
          <span className="text-[11px] font-semibold leading-none truncate max-w-full px-0.5">
            {t.navTransactions}
          </span>
        </Link>

        <button
          type="button"
          onClick={onAddEntry}
          aria-label={t.addEntry}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
        >
          <span className="w-11 h-11 -mt-3 rounded-2xl bg-emerald-600 dark:bg-[#58b594] classic:bg-[#b4532a] text-white dark:text-[#0e1318] classic:text-white flex items-center justify-center shadow-sm active:scale-95 transition-transform">
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </span>
        </button>

        <Link
          href={TAB_PATHS.budgets}
          aria-current={activeTab === 'budgets' ? 'page' : undefined}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeTab === 'budgets'
              ? 'text-emerald-700 dark:text-[#58b594] classic:text-[#b4532a]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {activeTab === 'budgets' && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-emerald-500 dark:bg-[#58b594] classic:bg-[#b4532a]" />
          )}
          <PieChart className="w-5 h-5" />
          <span className="text-[11px] font-semibold leading-none truncate max-w-full px-0.5">
            {t.navBudgets}
          </span>
        </Link>

        <Link
          href={TAB_PATHS.analytics}
          aria-current={activeTab === 'analytics' ? 'page' : undefined}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeTab === 'analytics'
              ? 'text-emerald-700 dark:text-[#58b594] classic:text-[#b4532a]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {activeTab === 'analytics' && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-emerald-500 dark:bg-[#58b594] classic:bg-[#b4532a]" />
          )}
          <BarChart3 className="w-5 h-5" />
          <span className="text-[11px] font-semibold leading-none truncate max-w-full px-0.5">
            {t.navAnalytics}
          </span>
        </Link>
      </div>
    </nav>
  );
}
