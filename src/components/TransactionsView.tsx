import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Trash2,
  X,
} from 'lucide-react';
import type { AppSettings, Transaction, TransactionType, WalletBalance } from '../types';
import { api } from '../lib/api';
import { downloadTransactionsCsv } from '../lib/analytics';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { buildBalanceMap, formatAccountOptionLabel } from '../lib/wallets';
import { DateInput } from './DateInput';
import { formatMoney, formatShortDate, getTodayDate } from '../lib/format';
import { CategoryIcon } from './CategoryIcon';
import { TransactionDetailModal } from './TransactionDetailModal';

interface TransactionsViewProps {
  settings: AppSettings;
  walletBalances?: WalletBalance[];
  selectedMonth: string;
  refreshToken: number;
  initialCategory?: string;
  initialAccount?: string;
  privacyMode?: boolean;
  onAddEntry: () => void;
  onEditEntry: (tx: Transaction) => void;
  onDuplicateEntry?: (tx: Transaction) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onBulkDelete?: (ids: string[]) => Promise<void>;
  onBulkRecategorize?: (ids: string[], category: string) => Promise<void>;
}

function getYesterdayDate(): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

function getDaysAgoDate(days: number): string {
  const dt = new Date();
  dt.setDate(dt.getDate() - days);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(
    dt.getDate()
  ).padStart(2, '0')}`;
}

export function TransactionsView({
  settings,
  walletBalances = [],
  selectedMonth,
  refreshToken,
  initialCategory = 'all',
  initialAccount = 'all',
  privacyMode = false,
  onAddEntry,
  onEditEntry,
  onDuplicateEntry,
  onDeleteEntry,
  onBulkDelete,
  onBulkRecategorize,
}: TransactionsViewProps) {
  const t = COPY[settings.language];
  const balanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);
  const [search, setSearch] = useState('');
  const [type, setType] = useState<'all' | TransactionType>('all');
  const [category, setCategory] = useState(initialCategory);
  const [account, setAccount] = useState(initialAccount);
  const [sort, setSort] = useState('date_desc');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [preset, setPreset] = useState<'month' | '7d' | '30d' | 'all' | 'custom'>('month');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [deletingBulk, setDeletingBulk] = useState(false);
  const [bulkCategory, setBulkCategory] = useState('');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [viewingTx, setViewingTx] = useState<Transaction | null>(null);

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setAccount(initialAccount);
  }, [initialAccount]);

  const [items, setItems] = useState<Transaction[]>([]);
  const [totals, setTotals] = useState({ count: 0, income: 0, expense: 0, net: 0 });
  const [loading, setLoading] = useState(true);

  const money = (
    amount: number,
    options?: { signed?: boolean; decimals?: number }
  ) => (privacyMode ? '•••••' : formatMoney(amount, settings.currency, options));

  const allCategories = [
    ...new Set([...settings.expenseCategories, ...settings.incomeCategories]),
  ];

  const queryMonth =
    preset === 'all' ? 'all' : from || to ? 'all' : selectedMonth;

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const delay = search.trim() ? 120 : 0;

    const run = async () => {
      try {
        const res = await api.listTransactions({
          search,
          type,
          category,
          account,
          month: queryMonth,
          from,
          to,
          sort,
        });
        if (!cancelled) {
          setItems(res.items);
          setTotals(res.totals);
          setSelectedIds([]);
        }
      } catch (err) {
        console.error('Failed to load transactions:', err);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    if (delay === 0) {
      void run();
      return () => {
        cancelled = true;
      };
    }

    const timer = window.setTimeout(() => {
      void run();
    }, delay);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [search, type, category, account, queryMonth, from, to, sort, refreshToken]);

  const applyPreset = (next: 'month' | '7d' | '30d' | 'all') => {
    setPreset(next);
    const today = getTodayDate();
    if (next === 'month' || next === 'all') {
      setFrom('');
      setTo('');
    } else if (next === '7d') {
      setFrom(getDaysAgoDate(6));
      setTo(today);
    } else if (next === '30d') {
      setFrom(getDaysAgoDate(29));
      setTo(today);
    }
  };

  const activeFilterCount =
    (type !== 'all' ? 1 : 0) +
    (category !== 'all' ? 1 : 0) +
    (account !== 'all' ? 1 : 0) +
    (from || to || preset !== 'month' ? 1 : 0) +
    (sort !== 'date_desc' ? 1 : 0);

  const hasFilters = Boolean(search || activeFilterCount > 0);

  const activeFilterSummary = useMemo(() => {
    const parts: string[] = [];
    if (type !== 'all') {
      parts.push(
        type === 'expense' ? t.filterExpense : type === 'income' ? t.filterIncome : t.transfer
      );
    }
    if (category !== 'all') {
      parts.push(translateCategory(category, settings.language));
    }
    if (account !== 'all') {
      parts.push(translateAccount(account, settings.language));
    }
    if (preset === '7d') {
      parts.push(settings.language === 'bn' ? 'গত 7 দিন' : 'Last 7 days');
    } else if (preset === '30d') {
      parts.push(settings.language === 'bn' ? 'গত 30 দিন' : 'Last 30 days');
    } else if (preset === 'all') {
      parts.push(settings.language === 'bn' ? 'সব সময়' : 'All time');
    } else if (from || to) {
      parts.push(`${from || '…'} – ${to || '…'}`);
    }
    if (sort !== 'date_desc') {
      parts.push(
        sort === 'date_asc'
          ? t.sortOldest
          : sort === 'amount_desc'
            ? t.sortHighest
            : t.sortLowest
      );
    }
    return parts;
  }, [type, category, account, preset, from, to, sort, settings.language, t]);

  const resetFilters = () => {
    setSearch('');
    setType('all');
    setCategory('all');
    setAccount('all');
    setFrom('');
    setTo('');
    setPreset('month');
    setSort('date_desc');
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const allSelected = items.length > 0 && selectedIds.length === items.length;
  const toggleSelectAll = () => {
    setSelectedIds(allSelected ? [] : items.map((tx) => tx.id));
  };

  const handleExportCsv = () => {
    const target =
      selectedIds.length > 0
        ? items.filter((tx) => selectedIds.includes(tx.id))
        : items;
    const suffix = queryMonth === 'all' ? 'all' : queryMonth;
    downloadTransactionsCsv(target, `wafir-expenses-${suffix}.csv`);
  };

  const handleBulkCategoryApply = async () => {
    if (!bulkCategory || selectedIds.length === 0 || !onBulkRecategorize) return;
    setDeletingBulk(true);
    try {
      await onBulkRecategorize(selectedIds, bulkCategory);
      setSelectedIds([]);
      setBulkCategory('');
    } finally {
      setDeletingBulk(false);
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setDeletingBulk(true);
    try {
      if (onBulkDelete) {
        await onBulkDelete(selectedIds);
      } else {
        await Promise.all(selectedIds.map((id) => onDeleteEntry(id)));
      }
      setSelectedIds([]);
    } finally {
      setDeletingBulk(false);
    }
  };

  const groupedByDate = useMemo(() => {
    const today = getTodayDate();
    const yesterday = getYesterdayDate();
    const groups: Array<{
      date: string;
      label: string;
      net: number;
      rows: Transaction[];
    }> = [];
    const map = new Map<string, Transaction[]>();

    for (const tx of items) {
      const list = map.get(tx.date) ?? [];
      list.push(tx);
      map.set(tx.date, list);
    }

    for (const [date, rows] of map.entries()) {
      const short = formatShortDate(date, settings.language);
      const label =
        date === today
          ? `${t.todayLabel} · ${short}`
          : date === yesterday
            ? `${t.yesterdayLabel} · ${short}`
            : short;
      const net = rows.reduce(
        (s, r) => (r.type === 'income' ? s + r.amount : r.type === 'expense' ? s - r.amount : s),
        0
      );
      groups.push({ date, label, net, rows });
    }
    return groups;
  }, [items, settings.language, t.todayLabel, t.yesterdayLabel]);

  const useDateGrouping = sort === 'date_desc' || sort === 'date_asc';

  return (
    <div className="space-y-4">
      {/* Compact Search + Collapsible Filter Toolbar */}
      <div className="rounded-2xl surface-card amanah-card-slate bg-white dark:bg-[#001e2b] border p-3.5 sm:p-4 space-y-3">
        <div className="flex items-center gap-2">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full h-10 pl-9 pr-8 text-sm rounded-xl bg-white/85 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 classic:focus:border-[#f85606] focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label={t.close}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            aria-expanded={filtersOpen}
            className={`inline-flex items-center justify-center gap-1.5 h-10 px-3 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              filtersOpen || activeFilterCount > 0
                ? 'bg-emerald-50 dark:bg-emerald-950/60 classic:bg-[#fff5ef] border-emerald-300 dark:border-emerald-600 classic:border-[#f85606]/40 text-emerald-800 dark:text-emerald-300 classic:text-[#c43c00]'
                : 'bg-white dark:bg-[#082b39] border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#163948]/60'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5 shrink-0" />
            <span>{settings.language === 'bn' ? 'ফিল্টার' : 'Filter'}</span>
            {activeFilterCount > 0 && (
              <span className="font-mono tabular-nums text-[11px] font-bold">
                ({activeFilterCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleExportCsv}
            disabled={items.length === 0}
            aria-label={t.exportCsv}
            title={
              selectedIds.length > 0
                ? `${t.exportCsv} (${selectedIds.length})`
                : t.exportCsv
            }
            className="inline-flex items-center justify-center gap-1.5 h-10 w-10 sm:w-auto sm:px-3 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#163948] bg-white dark:bg-[#082b39] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#163948]/60 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-40"
          >
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">{t.exportCsv}</span>
          </button>
        </div>

        {/* One-tap quick type filter bar */}
        <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-[#082b39] classic:bg-orange-50/90 border border-slate-200/60 dark:border-[#163948]/70 classic:border-[#e5e7eb]/70">
          {(['all', 'expense', 'income', 'transfer'] as const).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setType(key)}
              className={`min-h-[34px] px-2 text-xs font-semibold rounded-lg transition-all whitespace-nowrap truncate cursor-pointer ${
                type === key
                  ? key === 'expense'
                    ? 'bg-rose-600 text-white shadow-xs'
                    : key === 'income'
                      ? 'bg-emerald-600 dark:bg-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] text-white shadow-xs'
                      : key === 'transfer'
                        ? 'bg-sky-600 text-white shadow-xs'
                        : 'bg-white dark:bg-[#001e2b] text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {key === 'all'
                ? t.filterAll
                : key === 'expense'
                  ? t.filterExpense
                  : key === 'income'
                    ? t.filterIncome
                    : t.transfer}
            </button>
          ))}
        </div>

        {/* Quiet inline summary of active filters when panel is collapsed */}
        {!filtersOpen && activeFilterSummary.length > 0 && (
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80 text-xs">
            <p className="text-slate-600 dark:text-slate-300 truncate">
              {activeFilterSummary.join(' · ')}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 font-medium text-teal-700 dark:text-teal-400 hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {t.clearFilters}
            </button>
          </div>
        )}

        {/* Expanded Filter Drawer */}
        {filtersOpen && (
          <div className="pt-3 border-t border-slate-200/70 dark:border-[#163948] space-y-3 animate-panel-in">
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs rounded-xl bg-white/85 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-200 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              >
                <option value="all" className="bg-white dark:bg-[#001e2b]">{t.allCategories}</option>
                {allCategories.map((c) => (
                  <option key={c} value={c} className="bg-white dark:bg-[#001e2b]">
                    {translateCategory(c, settings.language)}
                  </option>
                ))}
              </select>

              <select
                value={account}
                onChange={(e) => setAccount(e.target.value)}
                className="min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs rounded-xl bg-white/85 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-200 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              >
                <option value="all" className="bg-white dark:bg-[#001e2b]">{t.allAccounts}</option>
                {settings.accounts.map((a) => (
                  <option key={a} value={a} className="bg-white dark:bg-[#001e2b]">
                    {formatAccountOptionLabel(a, balanceMap, settings, privacyMode)}
                  </option>
                ))}
              </select>

              <select
                value={sort}
                onChange={(e) => setSort(e.target.value)}
                className="min-h-[40px] sm:min-h-[36px] px-3 py-1.5 text-xs rounded-xl bg-white/85 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-200 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none col-span-2 sm:col-span-1"
              >
                <option value="date_desc" className="bg-white dark:bg-[#001e2b]">{t.sortNewest}</option>
                <option value="date_asc" className="bg-white dark:bg-[#001e2b]">{t.sortOldest}</option>
                <option value="amount_desc" className="bg-white dark:bg-[#001e2b]">{t.sortHighest}</option>
                <option value="amount_asc" className="bg-white dark:bg-[#001e2b]">{t.sortLowest}</option>
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
              <DateInput
                value={from}
                ariaLabel={t.fromDate}
                allowClear
                onChange={(next) => {
                  setFrom(next);
                  setPreset('custom');
                }}
                className="w-full min-w-0 min-h-[40px] sm:min-h-[36px] px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-xl bg-white/85 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-200"
              />
              <span className="hidden sm:inline text-center">–</span>
              <DateInput
                value={to}
                ariaLabel={t.toDate}
                allowClear
                onChange={(next) => {
                  setTo(next);
                  setPreset('custom');
                }}
                className="w-full min-w-0 min-h-[40px] sm:min-h-[36px] px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-xl bg-white/85 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-200"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 no-scrollbar">
              {(
                [
                  { key: 'month', label: settings.language === 'bn' ? 'এই মাস' : 'This Month' },
                  { key: '7d', label: settings.language === 'bn' ? 'গত 7 দিন' : 'Last 7 Days' },
                  { key: '30d', label: settings.language === 'bn' ? 'গত 30 দিন' : 'Last 30 Days' },
                  { key: 'all', label: settings.language === 'bn' ? 'সব সময়' : 'All Time' },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => applyPreset(item.key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    preset === item.key
                      ? 'bg-emerald-600 dark:bg-emerald-400 classic:bg-[#f85606] text-white dark:text-[#001118] classic:text-white'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-[#082b39] hover:text-slate-900 dark:hover:text-slate-100'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between pt-2 border-t border-slate-200/70 dark:border-[#163948]">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-700 dark:text-emerald-400 classic:text-[#c43c00] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 rounded-lg transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                  {t.clearFilters}
                </button>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => setFiltersOpen(false)}
                className="px-4 py-1.5 text-xs font-bold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors cursor-pointer"
              >
                {settings.language === 'bn' ? 'সম্পন্ন' : 'Done'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Totals or Batch Action Strip */}
      {selectedIds.length > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 classic:bg-[#fff5ef] border border-emerald-200 dark:border-emerald-700 classic:border-[#f85606]/30 px-4 py-2.5">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={toggleSelectAll}
              className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 classic:text-[#c43c00] hover:underline cursor-pointer"
            >
              {allSelected
                ? settings.language === 'bn'
                  ? 'সব বাদ দিন'
                  : 'Deselect all'
                : settings.language === 'bn'
                  ? `সব (${items.length})`
                  : `Select all (${items.length})`}
            </button>
            <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 classic:text-[#7c2808] font-mono tabular-nums">
              {selectedIds.length} {t.selectedCount}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {onBulkRecategorize && (
              <div className="flex items-center gap-1.5">
                <select
                  value={bulkCategory}
                  onChange={(e) => setBulkCategory(e.target.value)}
                  aria-label={settings.language === 'bn' ? 'ক্যাটাগরি পরিবর্তন' : 'Change category'}
                  className="h-8 px-2 text-xs rounded-lg bg-white dark:bg-[#001e2b] border border-emerald-200 dark:border-[#163948] text-slate-800 dark:text-slate-100 focus:outline-none"
                >
                  <option value="">
                    {settings.language === 'bn' ? 'ক্যাটাগরি...' : 'Move to...'}
                  </option>
                  {allCategories.map((c) => (
                    <option key={c} value={c}>
                      {translateCategory(c, settings.language)}
                    </option>
                  ))}
                </select>
                {bulkCategory && (
                  <button
                    type="button"
                    disabled={deletingBulk}
                    onClick={() => void handleBulkCategoryApply()}
                    className="h-8 px-2.5 text-xs font-bold rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 classic:bg-[#f85606] text-white dark:text-[#001118] classic:text-white cursor-pointer disabled:opacity-60"
                  >
                    {settings.language === 'bn' ? 'প্রয়োগ' : 'Apply'}
                  </button>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1 h-8 px-2.5 text-xs font-semibold rounded-lg bg-white/90 dark:bg-[#001e2b] border border-emerald-200 dark:border-[#163948] text-emerald-800 dark:text-emerald-200 hover:bg-white cursor-pointer"
            >
              <Download className="w-3 h-3" />
              CSV
            </button>
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="h-8 px-2.5 text-xs font-semibold rounded-lg text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-[#082b39] cursor-pointer"
            >
              {t.clearSelection}
            </button>
            <button
              type="button"
              disabled={deletingBulk}
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 h-8 px-3 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.deleteSelected}
            </button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-3 gap-2.5 sm:gap-3">
          <div className="rounded-2xl surface-card amanah-card-emerald bg-white dark:bg-[#001e2b] border px-3 sm:px-4 py-2.5 sm:py-3 min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {t.income}
            </p>
            <p className="mt-0.5 text-xs sm:text-base font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 truncate">
              {money(totals.income, { decimals: 0 })}
            </p>
          </div>
          <div className="rounded-2xl surface-card amanah-card-rose bg-white dark:bg-[#001e2b] border px-3 sm:px-4 py-2.5 sm:py-3 min-w-0">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
              {t.expense}
            </p>
            <p className="mt-0.5 text-xs sm:text-base font-mono tabular-nums font-bold text-rose-600 dark:text-rose-400 truncate">
              {money(totals.expense, { decimals: 0 })}
            </p>
          </div>
          <div className="rounded-2xl surface-card amanah-card-slate bg-white dark:bg-[#001e2b] border px-3 sm:px-4 py-2.5 sm:py-3 min-w-0 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {t.net} · <span className="font-mono tabular-nums">{totals.count}</span>
              </p>
              <p className="mt-0.5 text-xs sm:text-base font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 truncate">
                {money(totals.net, { signed: true, decimals: 0 })}
              </p>
            </div>
            {items.length > 0 && (
              <button
                type="button"
                onClick={toggleSelectAll}
                className="hidden sm:inline-flex items-center px-2.5 py-1 rounded-lg text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 classic:text-[#c43c00] hover:bg-emerald-50 dark:hover:bg-[#082b39] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {settings.language === 'bn' ? 'সব নির্বাচন' : 'Select all'}
              </button>
            )}
          </div>
        </div>
      )}

      {/* Ledger (no overflow-hidden so sticky date headers work seamlessly inside both mobile & desktop scroll containers) */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] overflow-x-clip">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 rounded-xl bg-slate-100 dark:bg-[#082b39] animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {t.noTransactions}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t.noTransactionsSub}
            </p>
            <button
              type="button"
              onClick={onAddEntry}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-400 dark:hover:bg-emerald-300 classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addFirstEntry}
            </button>
          </div>
        ) : useDateGrouping ? (
          <div>
            {groupedByDate.map((group, groupIdx) => {
              const isFirst = groupIdx === 0;
              const isLast = groupIdx === groupedByDate.length - 1;
              return (
                <div key={group.date}>
                  <div
                    className={`sticky top-14 lg:top-0 z-10 flex items-center justify-between px-4 sm:px-6 py-2.5 bg-slate-50/95 dark:bg-[#082b39]/95 classic:bg-[#f5f5f5]/95 backdrop-blur-xs border-b border-slate-200/70 dark:border-[#163948] ${
                      isFirst ? 'rounded-t-2xl' : 'border-t'
                    }`}
                  >
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      {group.label}
                    </span>
                    <span
                      className={`text-xs font-mono tabular-nums font-semibold ${
                        group.net > 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : group.net < 0
                            ? 'text-rose-600 dark:text-rose-400'
                            : 'text-slate-400'
                      }`}
                    >
                      {group.net === 0 ? money(0) : money(group.net, { signed: true, decimals: 0 })}
                    </span>
                  </div>
                  <div className="divide-y divide-slate-100 dark:divide-[#163948]/70">
                    {group.rows.map((tx, rowIdx) => {
                      const checked = selectedIds.includes(tx.id);
                      const isVeryLast = isLast && rowIdx === group.rows.length - 1;
                      return (
                        <div
                          key={tx.id}
                          className={`group flex items-center gap-3 px-4 sm:px-6 py-3 hover:bg-slate-50/90 dark:hover:bg-[#082b39]/55 classic:hover:bg-[#f5f5f5]/80 transition-colors ${
                            checked ? 'bg-emerald-50/60 dark:bg-emerald-950/35 classic:bg-[#fff5ef]' : ''
                          } ${isVeryLast ? 'rounded-b-2xl' : ''}`}
                        >
                          <button
                            type="button"
                            onClick={() => toggleSelect(tx.id)}
                            aria-label={`Select ${tx.title}`}
                            className={`hidden sm:flex w-[18px] h-[18px] rounded border items-center justify-center shrink-0 transition-colors cursor-pointer ${
                              checked
                                ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-400 dark:border-emerald-400 classic:bg-[#f85606] classic:border-[#f85606] text-white dark:text-[#001118] classic:text-white'
                                : 'border-slate-300 dark:border-[#2b586b] opacity-60 group-hover:opacity-100 focus:opacity-100'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewingTx(tx)}
                            className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                          >
                            <CategoryIcon category={tx.category} size="md" />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                                {tx.title}
                              </p>
                              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {translateCategory(tx.category, settings.language)}
                                <span aria-hidden="true"> · </span>
                                {tx.type === 'transfer' && tx.toAccount
                                  ? `${translateAccount(tx.account, settings.language)} → ${translateAccount(tx.toAccount, settings.language)}`
                                  : translateAccount(tx.account, settings.language)}
                                {tx.note ? ` · ${tx.note}` : ''}
                              </p>
                            </div>
                          </button>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-sm font-mono tabular-nums font-bold text-right ${
                                tx.type === 'income'
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : tx.type === 'transfer'
                                    ? 'text-teal-700 dark:text-teal-400 classic:text-[#c43c00]'
                                    : 'text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              {tx.type === 'transfer'
                                ? money(tx.amount)
                                : money(tx.type === 'income' ? tx.amount : -tx.amount, {
                                    signed: true,
                                  })}
                            </span>
                            <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                              {onDuplicateEntry && (
                                <button
                                  type="button"
                                  onClick={() => void onDuplicateEntry(tx)}
                                  className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                                  aria-label={t.duplicateEntry}
                                  title={t.duplicateEntry}
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onEditEntry(tx)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-[#163948] cursor-pointer"
                                aria-label={t.edit}
                              >
                                <Pencil className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => void onDeleteEntry(tx.id)}
                                className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                                aria-label={t.delete}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#163948]/70">
            {items.map((tx, idx) => {
              const checked = selectedIds.includes(tx.id);
              const isFirst = idx === 0;
              const isLast = idx === items.length - 1;
              return (
                <div
                  key={tx.id}
                  className={`group flex items-center gap-3 px-4 sm:px-6 py-3.5 hover:bg-slate-50/90 dark:hover:bg-[#082b39]/55 transition-colors ${
                    checked ? 'bg-emerald-50/60 dark:bg-emerald-950/35 classic:bg-[#fff5ef]' : ''
                  } ${isFirst ? 'rounded-t-2xl' : ''} ${isLast ? 'rounded-b-2xl' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => toggleSelect(tx.id)}
                    aria-label={`Select ${tx.title}`}
                    className={`hidden sm:flex w-[18px] h-[18px] rounded border items-center justify-center shrink-0 transition-colors cursor-pointer ${
                      checked
                        ? 'bg-emerald-600 border-emerald-600 dark:bg-emerald-400 dark:border-emerald-400 classic:bg-[#f85606] classic:border-[#f85606] text-white dark:text-[#001118] classic:text-white'
                        : 'border-slate-300 dark:border-[#2b586b] opacity-60 group-hover:opacity-100 focus:opacity-100'
                    }`}
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewingTx(tx)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                  >
                    <CategoryIcon category={tx.category} size="md" />
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {tx.title}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        {translateCategory(tx.category, settings.language)} ·{' '}
                        {translateAccount(tx.account, settings.language)} ·{' '}
                        <span className="font-mono tabular-nums">
                          {formatShortDate(tx.date, settings.language)}
                        </span>
                      </p>
                    </div>
                  </button>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-sm font-mono tabular-nums font-bold text-right ${
                        tx.type === 'income'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : tx.type === 'transfer'
                            ? 'text-teal-700 dark:text-teal-400 classic:text-[#c43c00]'
                            : 'text-slate-900 dark:text-slate-100'
                      }`}
                    >
                      {tx.type === 'transfer'
                        ? money(tx.amount)
                        : money(tx.type === 'income' ? tx.amount : -tx.amount, { signed: true })}
                    </span>
                    <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                      {onDuplicateEntry && (
                        <button
                          type="button"
                          onClick={() => void onDuplicateEntry(tx)}
                          className="p-1.5 rounded-lg text-slate-500 hover:text-emerald-700 dark:text-slate-400 dark:hover:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 cursor-pointer"
                          aria-label={t.duplicateEntry}
                          title={t.duplicateEntry}
                        >
                          <Copy className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEditEntry(tx)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-[#163948] cursor-pointer"
                        aria-label={t.edit}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteEntry(tx.id)}
                        className="p-1.5 rounded-lg text-slate-500 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                        aria-label={t.delete}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <TransactionDetailModal
        tx={viewingTx}
        settings={settings}
        privacyMode={privacyMode}
        onClose={() => setViewingTx(null)}
        onEdit={onEditEntry}
        onDuplicate={onDuplicateEntry}
        onDelete={onDeleteEntry}
      />
    </div>
  );
}
