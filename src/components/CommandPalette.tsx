import { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Eye,
  EyeOff,
  HandCoins,
  LayoutDashboard,
  ListOrdered,
  Moon,
  PieChart,
  Plus,
  Repeat,
  Search,
  Settings,
  ShoppingBag,
  Sun,
  Target,
  X,
} from 'lucide-react';
import type { AppSettings, Transaction } from '../types';
import { COPY, translateCategory } from '../lib/i18n';
import { formatMoney, formatShortDate } from '../lib/format';

export type CommandTabKey =
  | 'overview'
  | 'transactions'
  | 'analytics'
  | 'budgets'
  | 'goals'
  | 'debts'
  | 'shopping'
  | 'recurring'
  | 'settings';

interface CommandPaletteProps {
  open: boolean;
  settings: AppSettings;
  privacyMode: boolean;
  transactions: Transaction[];
  onClose: () => void;
  onNavigate: (tab: CommandTabKey) => void;
  onAddEntry: () => void;
  onEditTx: (tx: Transaction) => void;
  onTogglePrivacy: () => void;
  onToggleTheme: () => void;
  onToggleLanguage: () => void;
}

export function CommandPalette({
  open,
  settings,
  privacyMode,
  transactions,
  onClose,
  onNavigate,
  onAddEntry,
  onEditTx,
  onTogglePrivacy,
  onToggleTheme,
  onToggleLanguage,
}: CommandPaletteProps) {
  const t = COPY[settings.language];
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const navActions = useMemo(
    () => [
      { key: 'overview' as CommandTabKey, label: t.navOverview, icon: LayoutDashboard },
      { key: 'transactions' as CommandTabKey, label: t.navTransactions, icon: ListOrdered },
      { key: 'analytics' as CommandTabKey, label: t.navAnalytics, icon: BarChart3 },
      { key: 'budgets' as CommandTabKey, label: t.navBudgets, icon: PieChart },
      { key: 'goals' as CommandTabKey, label: t.navGoals, icon: Target },
      { key: 'debts' as CommandTabKey, label: t.navDebts, icon: HandCoins },
      { key: 'shopping' as CommandTabKey, label: t.navShopping, icon: ShoppingBag },
      { key: 'recurring' as CommandTabKey, label: t.navRecurring, icon: Repeat },
      { key: 'settings' as CommandTabKey, label: t.navSettings, icon: Settings },
    ],
    [t]
  );

  const q = query.trim().toLowerCase();

  const matchedNav = navActions.filter((n) => !q || n.label.toLowerCase().includes(q));
  const matchedTx = q
    ? transactions
        .filter((tx) =>
          `${tx.title} ${tx.category} ${tx.account} ${tx.note}`.toLowerCase().includes(q)
        )
        .slice(0, 6)
    : [];

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-3 sm:px-4 bg-slate-950/45 backdrop-blur-[2px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.commandPlaceholder}
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {/* Quick Actions */}
          <div>
            <p className="px-3 py-1 text-[11px] font-medium text-slate-400">{t.commandActions}</p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onAddEntry();
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4 text-teal-700 dark:text-teal-400" />
              <span>{t.addEntry}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onTogglePrivacy();
                onClose();
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {privacyMode ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>{privacyMode ? t.privacyShow : t.privacyHide}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleTheme();
                onClose();
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {settings.theme === 'dark' ? (
                <Sun className="w-4 h-4" />
              ) : (
                <Moon className="w-4 h-4" />
              )}
              <span>{settings.theme === 'dark' ? t.lightMode : t.darkMode}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onToggleLanguage();
                onClose();
              }}
              className="w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              <span className="w-4 text-center text-xs font-semibold">
                {settings.language === 'bn' ? 'EN' : 'বাং'}
              </span>
              <span>{settings.language === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন'}</span>
            </button>
          </div>

          {/* Matching Transactions */}
          {matchedTx.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-medium text-slate-400">
                {t.navTransactions}
              </p>
              {matchedTx.map((tx) => (
                <button
                  key={tx.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onEditTx(tx);
                  }}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer text-left"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                      {tx.title}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {translateCategory(tx.category, settings.language)} ·{' '}
                      {formatShortDate(tx.date, settings.language)}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                    {privacyMode ? '••••' : formatMoney(tx.amount, settings.currency, { decimals: 0 })}
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* Navigation */}
          {matchedNav.length > 0 && (
            <div>
              <p className="px-3 py-1 text-[11px] font-medium text-slate-400">
                {t.commandQuickJump}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-0.5">
                {matchedNav.map(({ key, label, icon: Icon }) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      onNavigate(key);
                      onClose();
                    }}
                    className="flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <Icon className="w-4 h-4 shrink-0 text-slate-500" />
                    <span className="truncate">{label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
