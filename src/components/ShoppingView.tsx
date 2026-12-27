'use client';

import { useEffect, useMemo, useState } from 'react';
import { Calculator, Check, Pencil, Plus, ShoppingBag, Trash2, X } from 'lucide-react';
import type { AppSettings, ShoppingItem, Transaction, WalletBalance } from '../types';
import { COPY } from '../lib/i18n';
import { buildBalanceMap, formatAccountOptionLabel } from '../lib/wallets';
import {
  findDuplicateTransactions,
  type DuplicateTxCandidate,
  type DuplicateTxResult,
} from '../lib/duplicates';
import { NumericInput } from './NumericInput';
import { DuplicateAlertModal } from './DuplicateAlertModal';
import { banglaToEnglishDigits, formatDigitsForLanguage } from '../lib/digits';
import { formatMoney, getCurrencySymbol, getTodayDate } from '../lib/format';

interface ShoppingViewProps {
  settings: AppSettings;
  items: ShoppingItem[];
  walletBalances?: WalletBalance[];
  allTransactions?: Transaction[];
  privacyMode?: boolean;
  onAdd: (data: { name: string; quantity?: string; estimatedPrice?: number }) => Promise<void>;
  onUpdate?: (
    id: string,
    patch: Partial<Omit<ShoppingItem, 'id' | 'createdAt'>>
  ) => Promise<void>;
  onToggle: (id: string, checked: boolean) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onCheckout: (data: {
    account: string;
    category: string;
    totalAmount: number;
    title: string;
    date: string;
  }) => Promise<void>;
}

const UNIT_OPTIONS = [
  { value: 'pcs', bn: 'পিস', en: 'pcs' },
  { value: 'kg', bn: 'কেজি', en: 'kg' },
  { value: 'g', bn: 'গ্রাম', en: 'g' },
  { value: 'L', bn: 'লিটার', en: 'L' },
  { value: 'ml', bn: 'মিলি', en: 'ml' },
  { value: 'pack', bn: 'প্যাকেট', en: 'pack' },
  { value: 'dozen', bn: 'ডজন', en: 'dozen' },
  { value: 'hali', bn: 'হালি', en: 'hali' },
  { value: '', bn: '—', en: '—' },
];

function formatNumCompact(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

function buildQuantityLabel(
  units: number,
  unit: string,
  unitPrice: number,
  symbol: string
): string {
  const qtyText = unit ? `${formatNumCompact(units)} ${unit}` : formatNumCompact(units);
  const raw =
    unitPrice > 0
      ? `${qtyText} × ${symbol}${formatNumCompact(unitPrice)}`
      : qtyText;
  return raw.slice(0, 64);
}

function parseQuantityMeta(
  rawQty: string,
  estimatedPrice: number
): { units: string; unit: string; unitPrice: string } {
  const trimmed = banglaToEnglishDigits(rawQty || '').trim();
  const match =
    /^(\d+(?:\.\d+)?)\s*([a-zA-Z\u0980-\u09FF]+)?\s*[×x*]\s*[^\d.]*(\d+(?:\.\d+)?)$/.exec(
      trimmed
    );
  if (match) {
    const [, u, rawUnit = '', p] = match;
    const matchedUnit =
      UNIT_OPTIONS.find(
        (opt) => opt.value.toLowerCase() === rawUnit.toLowerCase() || opt.bn === rawUnit
      )?.value ?? '';
    return { units: u, unit: matchedUnit, unitPrice: p };
  }
  const simpleQty = /^(\d+(?:\.\d+)?)\s*([a-zA-Z\u0980-\u09FF]+)?$/.exec(trimmed);
  if (simpleQty) {
    const [, u, rawUnit = ''] = simpleQty;
    const qtyNum = Number(u) || 1;
    const matchedUnit =
      UNIT_OPTIONS.find(
        (opt) => opt.value.toLowerCase() === rawUnit.toLowerCase() || opt.bn === rawUnit
      )?.value ?? '';
    return {
      units: u,
      unit: matchedUnit,
      unitPrice: estimatedPrice > 0 ? formatNumCompact(estimatedPrice / qtyNum) : '',
    };
  }
  return {
    units: '1',
    unit: 'pcs',
    unitPrice: estimatedPrice > 0 ? formatNumCompact(estimatedPrice) : '',
  };
}

export function ShoppingView({
  settings,
  items,
  walletBalances = [],
  allTransactions = [],
  privacyMode = false,
  onAdd,
  onUpdate,
  onToggle,
  onDelete,
  onCheckout,
}: ShoppingViewProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const symbol = getCurrencySymbol(settings.currency);
  const balanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);
  const money = (amount: number) =>
    privacyMode
      ? '•••••'
      : formatMoney(amount, settings.currency, {
          decimals: Math.abs(amount) % 1 === 0 ? 0 : 2,
        });

  const [name, setName] = useState('');
  const [units, setUnits] = useState('1');
  const [unit, setUnit] = useState('kg');
  const [unitPrice, setUnitPrice] = useState('');
  const [account, setAccount] = useState(settings.accounts[0] ?? 'Cash');
  const [actualTotal, setActualTotal] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [dupCheckout, setDupCheckout] = useState<{
    candidate: DuplicateTxCandidate;
    result: DuplicateTxResult;
    payload: {
      account: string;
      category: string;
      totalAmount: number;
      title: string;
      date: string;
    };
  } | null>(null);

  useEffect(() => {
    if (!settings.accounts.includes(account) && settings.accounts.length > 0) {
      setAccount(settings.accounts[0]);
    }
  }, [settings.accounts, account]);

  // Inline edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editUnits, setEditUnits] = useState('1');
  const [editUnit, setEditUnit] = useState('kg');
  const [editUnitPrice, setEditUnitPrice] = useState('');

  const parsedUnits = Math.max(0, Number(units) || 0);
  const parsedUnitPrice = Math.max(0, Number(unitPrice) || 0);
  const calculatedTotal = useMemo(
    () => Math.round(parsedUnits * parsedUnitPrice * 100) / 100,
    [parsedUnits, parsedUnitPrice]
  );

  const editCalcTotal = useMemo(() => {
    const u = Math.max(0, Number(editUnits) || 0);
    const p = Math.max(0, Number(editUnitPrice) || 0);
    return Math.round(u * p * 100) / 100;
  }, [editUnits, editUnitPrice]);

  const checkedItems = items.filter((i) => i.checked);
  const checkedTotal =
    Math.round(checkedItems.reduce((s, i) => s + (i.estimatedPrice || 0), 0) * 100) / 100;
  const totalEstimated =
    Math.round(items.reduce((s, i) => s + (i.estimatedPrice || 0), 0) * 100) / 100;

  const unitLabel = (val: string) => {
    const found = UNIT_OPTIONS.find((o) => o.value === val);
    if (!found) return val;
    return bn ? found.bn : found.en;
  };

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    const safeUnits = parsedUnits > 0 ? parsedUnits : 1;
    const safeTotal = Math.round(safeUnits * parsedUnitPrice * 100) / 100;
    const quantityStr = buildQuantityLabel(
      safeUnits,
      unit ? unitLabel(unit) : '',
      parsedUnitPrice,
      symbol
    );
    setSubmitting(true);
    try {
      await onAdd({
        name: name.trim(),
        quantity: quantityStr,
        estimatedPrice: safeTotal,
      });
      setName('');
      setUnits('1');
      setUnitPrice('');
    } finally {
      setSubmitting(false);
    }
  };

  const startEdit = (item: ShoppingItem) => {
    const parsed = parseQuantityMeta(item.quantity, item.estimatedPrice);
    setEditingId(item.id);
    setEditName(item.name);
    setEditUnits(parsed.units);
    setEditUnit(parsed.unit);
    setEditUnitPrice(parsed.unitPrice);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId || !onUpdate || !editName.trim()) return;
    const safeUnits = Math.max(0, Number(editUnits) || 0) || 1;
    const safePrice = Math.max(0, Number(editUnitPrice) || 0);
    const total = Math.round(safeUnits * safePrice * 100) / 100;
    const quantityStr = buildQuantityLabel(
      safeUnits,
      editUnit ? unitLabel(editUnit) : '',
      safePrice,
      symbol
    );
    setSubmitting(true);
    try {
      await onUpdate(editingId, {
        name: editName.trim(),
        quantity: quantityStr,
        estimatedPrice: total,
      });
      setEditingId(null);
    } finally {
      setSubmitting(false);
    }
  };

  const commitCheckout = async (payload: {
    account: string;
    category: string;
    totalAmount: number;
    title: string;
    date: string;
  }) => {
    setSubmitting(true);
    try {
      await onCheckout(payload);
      setActualTotal('');
      setDupCheckout(null);
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckout = async () => {
    const finalAmount = Number(actualTotal) || checkedTotal;
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) return;
    const payload = {
      account,
      category: settings.expenseCategories.includes('Groceries')
        ? 'Groceries'
        : settings.expenseCategories[0] ?? 'Food',
      totalAmount: finalAmount,
      title: bn ? 'বাজারের খরচ' : 'Grocery Shopping',
      date: getTodayDate(),
    };
    const candidate: DuplicateTxCandidate = {
      title: payload.title,
      amount: payload.totalAmount,
      type: 'expense',
      category: payload.category,
      account: payload.account,
      date: payload.date,
    };
    const dup = findDuplicateTransactions(candidate, allTransactions);
    if (dup) {
      setDupCheckout({ candidate, result: dup, payload });
      return;
    }
    await commitCheckout(payload);
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      <p className="text-sm text-slate-500 dark:text-slate-400">{t.shoppingSubtitle}</p>

      {/* Add item form with Units × Unit Price calculator */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-4 sm:p-5 space-y-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
          <div className="sm:col-span-5">
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {bn ? 'পণ্যের নাম' : 'Item Name'}
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t.shoppingItemPlaceholder}
              className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 classic:focus:border-[#f85606] focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-2 sm:col-span-4">
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {bn ? 'ইউনিট / পরিমাণ' : 'Units'}
              </label>
              <NumericInput
                language={settings.language}
                value={units}
                onValueChange={setUnits}
                placeholder="1"
                className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                {bn ? 'একক' : 'Unit'}
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="w-full min-h-[42px] px-2 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 classic:focus:border-[#f85606] focus:outline-none"
              >
                {UNIT_OPTIONS.map((opt) => (
                  <option
                    key={opt.value || 'none'}
                    value={opt.value}
                    className="bg-white dark:bg-[#001e2b]"
                  >
                    {bn ? opt.bn : opt.en}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="sm:col-span-3">
            <label className="block text-[11px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
              {bn ? `একক দাম (${symbol})` : `Unit Price (${symbol})`}
            </label>
            <NumericInput
              language={settings.language}
              value={unitPrice}
              onValueChange={setUnitPrice}
              placeholder={`0 ${symbol}`}
              className="w-full min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 classic:focus:border-[#f85606] focus:outline-none"
            />
          </div>
        </div>

        {/* Live calculation bar + submit */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2.5 border-t border-slate-100 dark:border-[#163948]">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 min-w-0">
            <Calculator className="w-4 h-4 text-emerald-700 dark:text-emerald-400 classic:text-[#f85606] shrink-0" />
            <span className="truncate">
              {parsedUnitPrice > 0 ? (
                <>
                  <span className="font-mono tabular-nums">
                    {formatDigitsForLanguage(formatNumCompact(parsedUnits > 0 ? parsedUnits : 1), settings.language)}
                  </span>
                  {unit ? ` ${unitLabel(unit)}` : ''} ×{' '}
                  <span className="font-mono tabular-nums">
                    {symbol}
                    {formatDigitsForLanguage(formatNumCompact(parsedUnitPrice), settings.language)}
                  </span>{' '}
                  ={' '}
                  <strong className="font-mono tabular-nums text-sm text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]">
                    {money(calculatedTotal)}
                  </strong>
                </>
              ) : (
                <span className="font-sans text-slate-500 dark:text-slate-400">
                  {bn
                    ? 'ইউনিট ও একক দাম লিখলেই মোট দাম হিসাব হবে'
                    : 'Enter units and unit price to auto-calculate total'}
                </span>
              )}
            </span>
          </div>

          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] px-5 py-2 text-sm font-semibold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 dark:from-[#00ff84] dark:to-[#00e5cf] dark:text-[#000f18] classic:from-[#ff4d00] classic:to-[#ff7a00] rounded-xl shadow-sm transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-4 h-4" />
            {t.addButton}
          </button>
        </div>

        {/* Quick-tap Bengali/English grocery staples */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 mr-1">
            {bn ? 'দ্রুত যোগ:' : 'Quick add:'}
          </span>
          {(bn
            ? ['চাল', 'ডাল', 'সয়াবিন তেল', 'ডিম', 'দুধ', 'সবজি', 'মুরগি', 'পেঁয়াজ']
            : ['Rice', 'Lentils', 'Cooking Oil', 'Eggs', 'Milk', 'Vegetables', 'Chicken', 'Onions']
          ).map((staple) => (
            <button
              key={staple}
              type="button"
              onClick={() => setName(staple)}
              className="px-2.5 py-1 text-[11px] font-medium rounded-lg border border-slate-200/80 dark:border-[#164458] classic:border-[#ffd2b8] bg-slate-50/80 dark:bg-[#082b39] classic:bg-orange-50/60 text-slate-700 dark:text-slate-200 hover:border-emerald-400 dark:hover:border-[#00ff84] classic:hover:border-[#ff4d00] transition-colors cursor-pointer"
            >
              + {staple}
            </button>
          ))}
        </div>
      </form>

      {/* Live Shopping Progress Strip */}
      {items.length > 0 && (
        <div className="rounded-2xl surface-card bg-white/90 dark:bg-[#001f2f] border border-slate-200/80 dark:border-[#164458] classic:border-[#ffd2b8]/80 px-4 sm:px-5 py-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-slate-800 dark:text-slate-100">
              {bn ? 'কেনাকাটার অগ্রগতি' : 'Cart progress'} ·{' '}
              <span className="font-mono tabular-nums text-emerald-700 dark:text-[#00ff84] classic:text-[#ff4d00]">
                {checkedItems.length}/{items.length}
              </span>
            </span>
            <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
              {bn ? 'মোট আনুমানিক' : 'Est. total'}: {money(totalEstimated)}
            </span>
          </div>
          <div className="h-2 rounded-full bg-slate-100 dark:bg-[#082b39] overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-teal-500 dark:from-[#00ff84] dark:to-[#00e5cf] classic:from-[#ff4d00] classic:to-[#ff9500] transition-all duration-300"
              style={{
                width: `${items.length > 0 ? Math.min(100, (checkedItems.length / items.length) * 100) : 0}%`,
              }}
            />
          </div>
        </div>
      )}

      {/* Checklist */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#001f2f] border border-slate-200/80 dark:border-[#164458] classic:border-[#ffd2b8]/80 overflow-hidden">
        {items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <ShoppingBag className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              {t.shoppingEmpty}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {t.shoppingEmptySub}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-[#163948]">
            {items.map((item) =>
              editingId === item.id ? (
                <form
                  key={item.id}
                  onSubmit={saveEdit}
                  className="p-4 bg-emerald-50/45 dark:bg-[#082b39]/60 classic:bg-[#fff5ef]/60 space-y-2.5"
                >
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                    <input
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="sm:col-span-5 min-h-[38px] px-3 py-1.5 text-sm rounded-lg bg-white dark:bg-[#001118] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                    />
                    <div className="grid grid-cols-[minmax(0,1fr)_80px] gap-1.5 sm:col-span-4">
                      <NumericInput
                        language={settings.language}
                        value={editUnits}
                        onValueChange={setEditUnits}
                        ariaLabel={bn ? 'ইউনিট' : 'Units'}
                        className="w-full min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums rounded-lg bg-white dark:bg-[#001118] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                      />
                      <select
                        value={editUnit}
                        onChange={(e) => setEditUnit(e.target.value)}
                        aria-label={bn ? 'একক' : 'Unit'}
                        className="w-full min-h-[38px] px-1.5 py-1.5 text-xs rounded-lg bg-white dark:bg-[#001118] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                      >
                        {UNIT_OPTIONS.map((opt) => (
                          <option
                            key={opt.value || 'none'}
                            value={opt.value}
                            className="bg-white dark:bg-[#001e2b]"
                          >
                            {bn ? opt.bn : opt.en}
                          </option>
                        ))}
                      </select>
                    </div>
                    <NumericInput
                      language={settings.language}
                      value={editUnitPrice}
                      onValueChange={setEditUnitPrice}
                      placeholder={`${bn ? 'একক দাম' : 'Price'} (${symbol})`}
                      className="sm:col-span-3 min-h-[38px] px-2.5 py-1.5 text-sm font-mono tabular-nums rounded-lg bg-white dark:bg-[#001118] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-mono tabular-nums font-semibold text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]">
                      {bn ? 'মোট:' : 'Total:'} {money(editCalcTotal)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#082b39] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                        {bn ? 'বাতিল' : 'Cancel'}
                      </button>
                      <button
                        type="submit"
                        disabled={submitting || !editName.trim()}
                        className="inline-flex items-center gap-1 min-h-[34px] px-3 text-xs font-semibold rounded-lg text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] cursor-pointer disabled:opacity-50"
                      >
                        <Check className="w-3.5 h-3.5" />
                        {bn ? 'সেভ' : 'Save'}
                      </button>
                    </div>
                  </div>
                </form>
              ) : (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 hover:bg-slate-50/80 dark:hover:bg-[#082b39]/45 transition-colors"
                >
                  <button
                    type="button"
                    onClick={() => void onToggle(item.id, !item.checked)}
                    className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer min-h-[40px]"
                  >
                    <span
                      className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                        item.checked
                          ? 'bg-emerald-700 border-emerald-700 dark:bg-[#00ed64] dark:border-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] classic:border-[#f85606] text-white'
                          : 'border-slate-300 dark:border-[#2b586b]'
                      }`}
                    >
                      {item.checked && <Check className="w-3.5 h-3.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p
                        className={`text-sm font-medium truncate ${
                          item.checked
                            ? 'line-through text-slate-400 dark:text-slate-500'
                            : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {item.name}
                      </p>
                      {item.quantity && (
                        <p className="text-xs tabular-nums text-slate-500 dark:text-slate-400 truncate">
                          {item.quantity}
                        </p>
                      )}
                    </div>
                  </button>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.estimatedPrice > 0 && (
                      <span className="text-sm font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 mr-1">
                        {money(item.estimatedPrice)}
                      </span>
                    )}
                    {onUpdate && (
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-emerald-700 dark:hover:text-[#00ed64] classic:hover:text-[#f85606] hover:bg-emerald-50 dark:hover:bg-[#082b39] cursor-pointer"
                        aria-label={bn ? 'সম্পাদনা' : 'Edit'}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void onDelete(item.id)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                      aria-label={t.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </div>

      {/* Checkout to real expense bar */}
      {items.length > 0 && (
        <div className="rounded-2xl amanah-card-emerald border p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-semibold text-emerald-900 dark:text-emerald-200 classic:text-[#9e3000]">
              {t.shoppingCheckedTotal} ({checkedItems.length}/{items.length})
            </p>
            <p className="text-xl font-mono tabular-nums font-bold text-emerald-800 dark:text-[#00ed64] classic:text-[#f85606]">
              {money(checkedTotal)}
              <span className="ml-2 text-xs font-normal text-slate-600 dark:text-slate-400">
                / {money(totalEstimated)}
              </span>
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <NumericInput
              language={settings.language}
              value={actualTotal}
              onValueChange={setActualTotal}
              placeholder={checkedTotal > 0 ? formatDigitsForLanguage(checkedTotal, settings.language) : `${t.fieldAmount} (${symbol})`}
              className="min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-xl bg-white dark:bg-[#001118] border border-emerald-200 dark:border-[#163948] classic:border-[#ffc6a6] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 classic:focus:border-[#f85606] focus:outline-none sm:w-36"
            />
            <select
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              className="min-h-[42px] px-3 py-2 text-sm rounded-xl bg-white dark:bg-[#001118] border border-emerald-200 dark:border-[#163948] classic:border-[#ffc6a6] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 classic:focus:border-[#f85606] focus:outline-none"
            >
              {settings.accounts.map((acc) => (
                <option key={acc} value={acc} className="bg-white dark:bg-[#001e2b]">
                  {formatAccountOptionLabel(acc, balanceMap, settings, privacyMode)}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={submitting || (checkedTotal <= 0 && !(Number(actualTotal) > 0))}
              onClick={handleCheckout}
              className="min-h-[42px] px-4 py-2 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-[#00ed64] dark:hover:bg-[#16f576] dark:text-[#001118] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {t.shoppingLogExpense}
            </button>
          </div>
        </div>
      )}

      <DuplicateAlertModal
        open={Boolean(dupCheckout)}
        settings={settings}
        privacyMode={privacyMode}
        candidate={dupCheckout?.candidate}
        result={dupCheckout?.result}
        submitting={submitting}
        onCancel={() => setDupCheckout(null)}
        onModify={() => setDupCheckout(null)}
        onForceAdd={() => {
          if (dupCheckout) void commitCheckout(dupCheckout.payload);
        }}
      />
    </div>
  );
}

