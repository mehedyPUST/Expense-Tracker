import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  BarChart3,
  Download,
  Eye,
  EyeOff,
  HandCoins,
  Home,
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
  Zap,
} from 'lucide-react';
import type { AppSettings, Transaction } from '../types';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { formatMoney, formatShortDate } from '../lib/format';
import { parseQuickEntry } from '../lib/quickParse';

export type CommandTabKey =
  | 'overview'
  | 'transactions'
  | 'analytics'
  | 'budgets'
  | 'goals'
  | 'debts'
  | 'receivables'
  | 'loans'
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
  onOpenTransfer?: () => void;
  onQuickCreate?: (data: Omit<Transaction, 'id' | 'createdAt' | 'updatedAt'>) => Promise<void>;
  onExportCsv?: () => void;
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
  onOpenTransfer,
  onQuickCreate,
  onExportCsv,
  onEditTx,
  onTogglePrivacy,
  onToggleTheme,
  onToggleLanguage,
}: CommandPaletteProps) {
  const t = COPY[settings.language];
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const itemRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const navActions = useMemo(
    () => [
      { key: 'overview' as CommandTabKey, label: t.navOverview, icon: Home },
      { key: 'transactions' as CommandTabKey, label: t.navTransactions, icon: ListOrdered },
      { key: 'analytics' as CommandTabKey, label: t.navAnalytics, icon: BarChart3 },
      { key: 'budgets' as CommandTabKey, label: t.navBudgets, icon: PieChart },
      { key: 'goals' as CommandTabKey, label: t.navGoals, icon: Target },
      { key: 'debts' as CommandTabKey, label: t.navDebts, icon: HandCoins },
      { key: 'receivables' as CommandTabKey, label: t.navReceivables, icon: ArrowDownLeft },
      { key: 'loans' as CommandTabKey, label: t.navLoans, icon: ArrowUpRight },
      { key: 'shopping' as CommandTabKey, label: t.navShopping, icon: ShoppingBag },
      { key: 'recurring' as CommandTabKey, label: t.navRecurring, icon: Repeat },
      { key: 'settings' as CommandTabKey, label: t.navSettings, icon: Settings },
    ],
    [t]
  );

  const q = query.trim().toLowerCase();

  const parsedQuick = useMemo(
    () => (onQuickCreate ? parseQuickEntry(query, settings) : null),
    [query, settings, onQuickCreate]
  );

  const quickActions = useMemo(
    () => {
      const list: Array<{
        id: string;
        label: string;
        sub?: string;
        icon: typeof Plus | null;
        badge?: string;
        accent: boolean;
        run: () => void;
      }> = [];

      if (parsedQuick && onQuickCreate) {
        const metaText =
          parsedQuick.type === 'transfer' && parsedQuick.toAccount
            ? `${translateAccount(parsedQuick.account, settings.language)} → ${translateAccount(parsedQuick.toAccount, settings.language)}`
            : `${translateCategory(parsedQuick.category, settings.language)} · ${translateAccount(parsedQuick.account, settings.language)}`;
        list.push({
          id: 'quick-log-parsed',
          label: `${settings.language === 'bn' ? 'দ্রুত যুক্ত করুন' : 'Quick log'}: ${parsedQuick.title} — ${formatMoney(parsedQuick.amount, settings.currency, { decimals: 0 })}`,
          sub: metaText,
          icon: Zap,
          accent: true,
          run: () => {
            void onQuickCreate(parsedQuick);
            onClose();
          },
        });
      }

      list.push({
        id: 'add-entry',
        label: t.addEntry,
        icon: Plus,
        accent: !parsedQuick,
        run: () => {
          onClose();
          onAddEntry();
        },
      });

      if (onOpenTransfer) {
        list.push({
          id: 'quick-transfer',
          label: t.quickTransferBtn,
          icon: ArrowLeftRight,
          accent: false,
          run: () => {
            onClose();
            onOpenTransfer();
          },
        });
      }

      if (onExportCsv) {
        list.push({
          id: 'export-csv',
          label: t.exportCsv,
          icon: Download,
          accent: false,
          run: () => {
            onExportCsv();
            onClose();
          },
        });
      }

      list.push(
        {
          id: 'toggle-privacy',
          label: privacyMode ? t.privacyShow : t.privacyHide,
          icon: privacyMode ? Eye : EyeOff,
          accent: false,
          run: () => {
            onTogglePrivacy();
            onClose();
          },
        },
        {
          id: 'toggle-theme',
          label: settings.theme === 'dark' ? t.lightMode : t.darkMode,
          icon: settings.theme === 'dark' ? Sun : Moon,
          accent: false,
          run: () => {
            onToggleTheme();
            onClose();
          },
        },
        {
          id: 'toggle-lang',
          label: settings.language === 'bn' ? 'Switch to English' : 'বাংলায় পরিবর্তন করুন',
          icon: null,
          badge: settings.language === 'bn' ? 'EN' : 'বাং',
          accent: false,
          run: () => {
            onToggleLanguage();
            onClose();
          },
        }
      );

      return list.filter((a) => a.id === 'quick-log-parsed' || !q || a.label.toLowerCase().includes(q));
    },
    [
      parsedQuick,
      onQuickCreate,
      onOpenTransfer,
      onExportCsv,
      t,
      privacyMode,
      settings.theme,
      settings.language,
      settings.currency,
      q,
      onClose,
      onAddEntry,
      onTogglePrivacy,
      onToggleTheme,
      onToggleLanguage,
    ]
  );

  const matchedTx = useMemo(
    () =>
      q
        ? transactions
            .filter((tx) =>
              `${tx.title} ${tx.category} ${tx.account} ${tx.note}`.toLowerCase().includes(q)
            )
            .slice(0, 6)
        : [],
    [q, transactions]
  );

  const matchedNav = useMemo(
    () => navActions.filter((n) => !q || n.label.toLowerCase().includes(q)),
    [navActions, q]
  );

  const flatRunners = useMemo(() => {
    const runners: Array<() => void> = [];
    for (const action of quickActions) runners.push(action.run);
    for (const tx of matchedTx) {
      runners.push(() => {
        onClose();
        onEditTx(tx);
      });
    }
    for (const nav of matchedNav) {
      runners.push(() => {
        onNavigate(nav.key);
        onClose();
      });
    }
    return runners;
  }, [quickActions, matchedTx, matchedNav, onClose, onEditTx, onNavigate]);

  useEffect(() => {
    if (!open) {
      setQuery('');
      setActiveIndex(0);
    }
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [q]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (flatRunners.length === 0) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (prev + 1) % flatRunners.length);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) => (prev - 1 + flatRunners.length) % flatRunners.length);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        const runner = flatRunners[activeIndex];
        if (runner) runner();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, flatRunners, activeIndex]);

  useEffect(() => {
    const node = itemRefs.current[activeIndex];
    if (node) {
      node.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex]);

  if (!open) return null;

  const hasResults = flatRunners.length > 0;
  let runningIdx = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] sm:pt-[14vh] px-3 sm:px-4 bg-slate-950/55 animate-backdrop-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
    >
      <div className="w-full max-w-lg rounded-2xl surface-elevated bg-white dark:bg-[#001e2b] border border-slate-200/90 dark:border-[#163948] overflow-hidden animate-modal-in">
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-200/80 dark:border-[#163948]">
          <Search className="w-4 h-4 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.commandPlaceholder}
            className="flex-1 min-w-0 bg-transparent text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus-visible:shadow-none"
          />
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[58vh] overflow-y-auto overscroll-contain p-2 space-y-3">
          {!hasResults ? (
            <div className="py-10 text-center space-y-1">
              <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                {settings.language === 'bn' ? 'কোনো ফলাফল পাওয়া যায়নি' : 'No matching commands or entries'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {settings.language === 'bn'
                  ? 'অন্য কোনো শব্দ বা লেনদেনের নাম লিখে খুঁজুন'
                  : 'Try another keyword, page name, or transaction title'}
              </p>
            </div>
          ) : (
            <>
              {/* Quick Actions */}
              {quickActions.length > 0 && (
                <div>
                  <p className="px-3 py-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {t.commandActions}
                  </p>
                  {quickActions.map((action) => {
                    const idx = runningIdx++;
                    const isActive = activeIndex === idx;
                    const Icon = action.icon;
                    return (
                      <button
                        key={action.id}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={action.run}
                        className={`w-full flex items-center gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors cursor-pointer text-left ${
                          isActive
                            ? 'bg-teal-50/90 dark:bg-teal-950/60 text-teal-900 dark:text-teal-100 ring-1 ring-inset ring-teal-200/70 dark:ring-teal-800/50'
                            : 'text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {Icon ? (
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              action.accent || isActive
                                ? 'text-teal-700 dark:text-teal-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          />
                        ) : (
                          <span className="w-4 text-center text-xs font-semibold text-slate-500 dark:text-slate-400">
                            {action.badge}
                          </span>
                        )}
                        <div className="min-w-0 flex-1">
                          <span className="block truncate">{action.label}</span>
                          {action.sub && (
                            <span className="block text-[11px] text-slate-500 dark:text-slate-400 truncate">
                              {action.sub}
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Matching Transactions */}
              {matchedTx.length > 0 && (
                <div>
                  <p className="px-3 py-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {t.navTransactions}
                  </p>
                  {matchedTx.map((tx) => {
                    const idx = runningIdx++;
                    const isActive = activeIndex === idx;
                    return (
                      <button
                        key={tx.id}
                        ref={(el) => {
                          itemRefs.current[idx] = el;
                        }}
                        type="button"
                        onMouseEnter={() => setActiveIndex(idx)}
                        onClick={() => {
                          onClose();
                          onEditTx(tx);
                        }}
                        className={`w-full flex items-center justify-between gap-3 px-3 py-2.5 text-sm rounded-lg transition-colors cursor-pointer text-left ${
                          isActive
                            ? 'bg-teal-50/90 dark:bg-teal-950/60 ring-1 ring-inset ring-teal-200/70 dark:ring-teal-800/50'
                            : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                            {tx.title}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {translateCategory(tx.category, settings.language)} ·{' '}
                            {formatShortDate(tx.date, settings.language)}
                          </p>
                        </div>
                        <span className="font-mono tabular-nums text-xs font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                          {privacyMode
                            ? '••••'
                            : formatMoney(tx.amount, settings.currency, { decimals: 0 })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Navigation */}
              {matchedNav.length > 0 && (
                <div>
                  <p className="px-3 py-1 text-[11px] font-medium text-slate-400 dark:text-slate-500">
                    {t.commandQuickJump}
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-0.5">
                    {matchedNav.map(({ key, label, icon: Icon }) => {
                      const idx = runningIdx++;
                      const isActive = activeIndex === idx;
                      return (
                        <button
                          key={key}
                          ref={(el) => {
                            itemRefs.current[idx] = el;
                          }}
                          type="button"
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => {
                            onNavigate(key);
                            onClose();
                          }}
                          className={`flex items-center gap-2.5 px-3 py-2 text-sm rounded-lg transition-colors cursor-pointer text-left ${
                            isActive
                              ? 'bg-teal-50/90 dark:bg-teal-950/60 text-teal-900 dark:text-teal-100 ring-1 ring-inset ring-teal-200/70 dark:ring-teal-800/50'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          <Icon
                            className={`w-4 h-4 shrink-0 ${
                              isActive
                                ? 'text-teal-700 dark:text-teal-400'
                                : 'text-slate-500 dark:text-slate-400'
                            }`}
                          />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          )}
        </div>

        {/* Keyboard hint bar */}
        <div className="hidden sm:flex items-center justify-between px-4 py-2 border-t border-slate-100 dark:border-[#163948] bg-slate-50/70 dark:bg-slate-950/50 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 font-mono text-[10px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                ↑↓
              </kbd>
              <span>{settings.language === 'bn' ? 'নির্বাচন' : 'Navigate'}</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 font-mono text-[10px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300">
                ↵
              </kbd>
              <span>{settings.language === 'bn' ? 'খুলুন' : 'Select'}</span>
            </span>
          </div>
          <span className="inline-flex items-center gap-1">
            <kbd className="px-1.5 py-0.5 font-mono text-[10px] rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300">
              ESC
            </kbd>
            <span>{t.close}</span>
          </span>
        </div>
      </div>
    </div>
  );
}
