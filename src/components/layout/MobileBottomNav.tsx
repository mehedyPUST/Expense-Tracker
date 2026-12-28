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
      className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/94 dark:bg-[#001e2b]/94 classic:bg-white/94 backdrop-blur-xl border-t border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] pb-safe"
    >
      <div className="grid grid-cols-5 items-center h-14 px-1">
        <Link
          href={TAB_PATHS.overview}
          aria-current={activeTab === 'overview' ? 'page' : undefined}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeTab === 'overview'
              ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {activeTab === 'overview' && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-emerald-500 dark:bg-[#00ed64] classic:bg-[#f85606]" />
          )}
          <Home className="w-5 h-5" />
          <span className="text-[11px] font-semibold leading-[1.35] whitespace-nowrap max-w-full px-0.5">
            {t.navHomeShort}
          </span>
        </Link>

        <Link
          href={TAB_PATHS.transactions}
          aria-current={activeTab === 'transactions' ? 'page' : undefined}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeTab === 'transactions'
              ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {activeTab === 'transactions' && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-emerald-500 dark:bg-[#00ed64] classic:bg-[#f85606]" />
          )}
          <ListOrdered className="w-5 h-5" />
          <span className="text-[11px] font-semibold leading-[1.35] whitespace-nowrap max-w-full px-0.5">
            {t.navTransactions}
          </span>
        </Link>

        <button
          type="button"
          onClick={onAddEntry}
          aria-label={t.addEntry}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 cursor-pointer"
        >
          <span className="w-11 h-11 aspect-square shrink-0 -mt-3 rounded-full bg-emerald-600 dark:bg-[#00ed64] classic:bg-[#f85606] text-white dark:text-[#001118] classic:text-white flex items-center justify-center shadow-md ring-4 ring-white dark:ring-[#001e2b] classic:ring-white active:scale-95 transition-transform">
            <Plus className="w-5 h-5 stroke-[2.5]" />
          </span>
        </button>

        <Link
          href={TAB_PATHS.budgets}
          aria-current={activeTab === 'budgets' ? 'page' : undefined}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeTab === 'budgets'
              ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {activeTab === 'budgets' && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-emerald-500 dark:bg-[#00ed64] classic:bg-[#f85606]" />
          )}
          <PieChart className="w-5 h-5" />
          <span className="text-[11px] font-semibold leading-[1.35] whitespace-nowrap max-w-full px-0.5">
            {t.navBudgets}
          </span>
        </Link>

        <Link
          href={TAB_PATHS.analytics}
          aria-current={activeTab === 'analytics' ? 'page' : undefined}
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 transition-colors ${
            activeTab === 'analytics'
              ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]'
              : 'text-slate-500 dark:text-slate-400'
          }`}
        >
          {activeTab === 'analytics' && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-emerald-500 dark:bg-[#00ed64] classic:bg-[#f85606]" />
          )}
          <BarChart3 className="w-5 h-5" />
          <span className="text-[11px] font-semibold leading-[1.35] whitespace-nowrap max-w-full px-0.5">
            {t.navAnalytics}
          </span>
        </Link>
      </div>
    </nav>
  );
}
