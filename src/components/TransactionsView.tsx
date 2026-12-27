import { useEffect, useMemo, useState } from 'react';
import { Check, Download, Pencil, Plus, RotateCcw, Search, Trash2 } from 'lucide-react';
import type { AppSettings, Transaction, TransactionType } from '../types';
import { api } from '../lib/api';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { formatMoney, formatShortDate, getTodayDate } from '../lib/format';
import { CategoryIcon } from './CategoryIcon';

interface TransactionsViewProps {
  settings: AppSettings;
  selectedMonth: string;
  refreshToken: number;
  initialCategory?: string;
  initialAccount?: string;
  privacyMode?: boolean;
  onAddEntry: () => void;
  onEditEntry: (tx: Transaction) => void;
  onDeleteEntry: (id: string) => Promise<void>;
  onBulkDelete?: (ids: string[]) => Promise<void>;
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
  selectedMonth,
  refreshToken,
  initialCategory = 'all',
  initialAccount = 'all',
  privacyMode = false,
  onAddEntry,
  onEditEntry,
  onDeleteEntry,
  onBulkDelete,
}: TransactionsViewProps) {
  const t = COPY[settings.language];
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
    const timer = window.setTimeout(async () => {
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
    }, 120);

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

  const hasFilters = Boolean(
    search ||
      type !== 'all' ||
      category !== 'all' ||
      account !== 'all' ||
      from ||
      to ||
      preset !== 'month' ||
      sort !== 'date_desc'
  );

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
    <div className="space-y-5">
      {/* Filter Toolbar */}
      <div className="rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full pl-10 pr-4 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 shrink-0 overflow-x-auto">
            {(['all', 'expense', 'income', 'transfer'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setType(key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  type === key
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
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

          <a
            href="/api/export/csv"
            download="artho-expenses.csv"
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" />
            {t.exportCsv}
          </a>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">{t.allCategories}</option>
            {allCategories.map((c) => (
              <option key={c} value={c}>
                {translateCategory(c, settings.language)}
              </option>
            ))}
          </select>

          <select
            value={account}
            onChange={(e) => setAccount(e.target.value)}
            className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:border-teal-600 focus:outline-none"
          >
            <option value="all">{t.allAccounts}</option>
            {settings.accounts.map((a) => (
              <option key={a} value={a}>
                {translateAccount(a, settings.language)}
              </option>
            ))}
          </select>

          <select
            value={sort}
            onChange={(e) => setSort(e.target.value)}
            className="min-h-[40px] sm:min-h-0 px-3 py-1.5 text-xs rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:border-teal-600 focus:outline-none col-span-2 sm:col-span-1"
          >
            <option value="date_desc">{t.sortNewest}</option>
            <option value="date_asc">{t.sortOldest}</option>
            <option value="amount_desc">{t.sortHighest}</option>
            <option value="amount_asc">{t.sortLowest}</option>
          </select>

          <div className="col-span-2 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <input
              type="date"
              value={from}
              aria-label={t.fromDate}
              onChange={(e) => {
                setFrom(e.target.value);
                setPreset('custom');
              }}
              className="flex-1 min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:border-teal-600 focus:outline-none"
            />
            <span>–</span>
            <input
              type="date"
              value={to}
              aria-label={t.toDate}
              onChange={(e) => {
                setTo(e.target.value);
                setPreset('custom');
              }}
              className="flex-1 min-w-0 min-h-[40px] sm:min-h-0 px-2.5 py-1.5 text-xs font-mono tabular-nums rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 focus:border-teal-600 focus:outline-none"
            />
          </div>

          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1 min-h-[38px] sm:min-h-0 px-2.5 py-1.5 text-xs font-medium text-teal-700 dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-950/40 rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              {t.clearFilters}
            </button>
          )}
        </div>

        {/* 1-tap Date Range Presets */}
        <div className="flex items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800/80 overflow-x-auto">
          {(
            [
              { key: 'month', label: settings.language === 'bn' ? 'এই মাস' : 'This Month' },
              { key: '7d', label: settings.language === 'bn' ? 'গত ৭ দিন' : 'Last 7 Days' },
              { key: '30d', label: settings.language === 'bn' ? 'গত ৩০ দিন' : 'Last 30 Days' },
              { key: 'all', label: settings.language === 'bn' ? 'সব সময়' : 'All Time' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => applyPreset(item.key)}
              className={`px-3 py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                preset === item.key
                  ? 'bg-teal-700 text-white dark:bg-teal-600'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Totals or Batch Action Strip */}
      {selectedIds.length > 0 ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 px-4 py-2.5">
          <span className="text-xs font-semibold text-teal-900 dark:text-teal-200 font-mono tabular-nums">
            {selectedIds.length} {t.selectedCount}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="px-3 py-1.5 text-xs font-medium rounded-lg text-slate-700 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
            >
              {t.clearSelection}
            </button>
            <button
              type="button"
              disabled={deletingBulk}
              onClick={handleBulkDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-60"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {t.deleteSelected}
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-x-6 gap-y-2 px-1 text-xs">
          <span className="text-slate-600 dark:text-slate-400 font-mono tabular-nums">
            {totals.count} {t.entries}
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            {t.income}:{' '}
            <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
              {money(totals.income)}
            </strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            {t.expense}:{' '}
            <strong className="font-mono tabular-nums text-rose-700 dark:text-rose-400">
              {money(totals.expense)}
            </strong>
          </span>
          <span className="text-slate-600 dark:text-slate-400">
            {t.net}:{' '}
            <strong className="font-mono tabular-nums text-slate-900 dark:text-slate-100">
              {money(totals.net, { signed: true })}
            </strong>
          </span>
        </div>
      )}

      {/* Ledger */}
      <div className="rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 overflow-hidden">
        {loading ? (
          <div className="p-6 space-y-3">
            {[1, 2, 3, 4, 5].map((i) => (
              <div key={i} className="h-12 rounded-lg bg-slate-100 dark:bg-slate-800 animate-pulse" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t.noTransactions}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t.noTransactionsSub}
            </p>
            <button
              type="button"
              onClick={onAddEntry}
              className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-teal-700 hover:bg-teal-800 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              {t.addFirstEntry}
            </button>
          </div>
        ) : useDateGrouping ? (
          <div>
            {groupedByDate.map((group) => (
              <div key={group.date}>
                <div className="flex items-center justify-between px-4 sm:px-6 py-2.5 bg-slate-50/90 dark:bg-slate-950/60 border-y border-slate-100 dark:border-slate-800 first:border-t-0">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    {group.label}
                  </span>
                  <span
                    className={`text-xs font-mono tabular-nums font-medium ${
                      group.net > 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : group.net < 0
                          ? 'text-slate-600 dark:text-slate-400'
                          : 'text-slate-400'
                    }`}
                  >
                    {group.net === 0 ? money(0) : money(group.net, { signed: true, decimals: 0 })}
                  </span>
                </div>
                <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                  {group.rows.map((tx) => {
                    const checked = selectedIds.includes(tx.id);
                    return (
                      <div
                        key={tx.id}
                        className={`group flex items-center gap-3 px-4 sm:px-6 py-3 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                          checked ? 'bg-teal-50/50 dark:bg-teal-950/25' : ''
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => toggleSelect(tx.id)}
                          aria-label={`Select ${tx.title}`}
                          className={`hidden sm:flex w-4.5 h-4.5 rounded border items-center justify-center shrink-0 transition-colors cursor-pointer ${
                            checked
                              ? 'bg-teal-700 border-teal-700 text-white'
                              : 'border-slate-300 dark:border-slate-700 opacity-0 group-hover:opacity-100 focus:opacity-100'
                          }`}
                        >
                          {checked && <Check className="w-3 h-3" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => onEditEntry(tx)}
                          className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <CategoryIcon category={tx.category} size="md" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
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
                            className={`text-sm font-mono tabular-nums font-semibold ${
                              tx.type === 'income'
                                ? 'text-emerald-700 dark:text-emerald-400'
                                : tx.type === 'transfer'
                                  ? 'text-teal-700 dark:text-teal-400'
                                  : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {tx.type === 'transfer'
                              ? money(tx.amount)
                              : money(tx.type === 'income' ? tx.amount : -tx.amount, {
                                  signed: true,
                                })}
                          </span>
                          <div className="hidden sm:flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <button
                              type="button"
                              onClick={() => onEditEntry(tx)}
                              className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-200/70 dark:hover:bg-slate-700 cursor-pointer"
                              aria-label={t.edit}
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteEntry(tx.id)}
                              className="p-1.5 rounded-md text-slate-500 hover:text-rose-700 dark:text-slate-400 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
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
            ))}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((tx) => (
              <button
                key={tx.id}
                type="button"
                onClick={() => onEditEntry(tx)}
                className="w-full flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors text-left cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <CategoryIcon category={tx.category} size="md" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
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
                </div>
                <span
                  className={`text-sm font-mono tabular-nums font-semibold shrink-0 ${
                    tx.type === 'income'
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : tx.type === 'transfer'
                        ? 'text-teal-700 dark:text-teal-400'
                        : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {tx.type === 'transfer'
                    ? money(tx.amount)
                    : money(tx.type === 'income' ? tx.amount : -tx.amount, { signed: true })}
                </span>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
