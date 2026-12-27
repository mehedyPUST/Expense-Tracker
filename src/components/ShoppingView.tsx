import { useState } from 'react';
import { Check, Plus, ShoppingBag, Trash2 } from 'lucide-react';
import type { AppSettings, ShoppingItem } from '../types';
import { COPY, translateAccount } from '../lib/i18n';
import { formatMoney, getCurrencySymbol, getTodayDate } from '../lib/format';

interface ShoppingViewProps {
  settings: AppSettings;
  items: ShoppingItem[];
  privacyMode?: boolean;
  onAdd: (data: { name: string; quantity?: string; estimatedPrice?: number }) => Promise<void>;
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

export function ShoppingView({
  settings,
  items,
  privacyMode = false,
  onAdd,
  onToggle,
  onDelete,
  onCheckout,
}: ShoppingViewProps) {
  const t = COPY[settings.language];
  const symbol = getCurrencySymbol(settings.currency);
  const money = (amount: number) =>
    privacyMode ? '•••••' : formatMoney(amount, settings.currency, { decimals: 0 });

  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [estimatedPrice, setEstimatedPrice] = useState('');
  const [account, setAccount] = useState(settings.accounts[0] ?? 'Cash');
  const [actualTotal, setActualTotal] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const checkedItems = items.filter((i) => i.checked);
  const checkedTotal = checkedItems.reduce((s, i) => s + (i.estimatedPrice || 0), 0);
  const totalEstimated = items.reduce((s, i) => s + (i.estimatedPrice || 0), 0);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onAdd({
        name: name.trim(),
        quantity: quantity.trim(),
        estimatedPrice: Math.max(0, Number(estimatedPrice) || 0),
      });
      setName('');
      setQuantity('');
      setEstimatedPrice('');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheckout = async () => {
    const finalAmount = Number(actualTotal) || checkedTotal;
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) return;
    setSubmitting(true);
    try {
      await onCheckout({
        account,
        category: settings.expenseCategories.includes('Groceries')
          ? 'Groceries'
          : settings.expenseCategories[0] ?? 'Food',
        totalAmount: finalAmount,
        title: settings.language === 'bn' ? 'বাজারের খরচ' : 'Grocery Shopping',
        date: getTodayDate(),
      });
      setActualTotal('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <p className="text-sm text-slate-500 dark:text-slate-400">{t.shoppingSubtitle}</p>

      {/* Quick add bar */}
      <form
        onSubmit={handleAdd}
        className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-12 gap-3"
      >
        <input
          type="text"
          required
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder={t.shoppingItemPlaceholder}
          className="sm:col-span-5 min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
        />
        <input
          type="text"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          placeholder={t.shoppingQtyPlaceholder}
          className="sm:col-span-3 min-h-[42px] px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
        />
        <input
          type="number"
          min="0"
          step="1"
          value={estimatedPrice}
          onChange={(e) => setEstimatedPrice(e.target.value)}
          placeholder={`${t.shoppingPricePlaceholder} (${symbol})`}
          className="sm:col-span-2 min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
        />
        <button
          type="submit"
          disabled={submitting || !name.trim()}
          className="sm:col-span-2 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-50"
        >
          <Plus className="w-4 h-4" />
          {t.addButton}
        </button>
      </form>

      {/* Checklist */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 overflow-hidden">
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
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {items.map((item) => (
              <div
                key={item.id}
                className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
              >
                <button
                  type="button"
                  onClick={() => void onToggle(item.id, !item.checked)}
                  className="flex items-center gap-3 min-w-0 flex-1 text-left cursor-pointer min-h-[40px]"
                >
                  <span
                    className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                      item.checked
                        ? 'bg-teal-700 border-teal-700 text-white'
                        : 'border-slate-300 dark:border-slate-600'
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
                      <p className="text-xs text-slate-500 dark:text-slate-400">{item.quantity}</p>
                    )}
                  </div>
                </button>
                <div className="flex items-center gap-2 shrink-0">
                  {item.estimatedPrice > 0 && (
                    <span className="text-sm font-mono tabular-nums font-medium text-slate-700 dark:text-slate-300">
                      {money(item.estimatedPrice)}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void onDelete(item.id)}
                    className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    aria-label={t.delete}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Checkout to real expense bar */}
      {items.length > 0 && (
        <div className="rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-900 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs font-medium text-teal-900 dark:text-teal-200">
              {t.shoppingCheckedTotal} ({checkedItems.length}/{items.length})
            </p>
            <p className="text-xl font-mono tabular-nums font-bold text-teal-800 dark:text-teal-300">
              {money(checkedTotal)}
              <span className="ml-2 text-xs font-normal text-slate-600 dark:text-slate-400">
                / {money(totalEstimated)}
              </span>
            </p>
          </div>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <input
              type="number"
              min="1"
              value={actualTotal}
              onChange={(e) => setActualTotal(e.target.value)}
              placeholder={checkedTotal > 0 ? String(checkedTotal) : `${t.fieldAmount} (${symbol})`}
              className="min-h-[42px] px-3 py-2 text-sm font-mono tabular-nums rounded-lg bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none sm:w-36"
            />
            <select
              value={account}
              onChange={(e) => setAccount(e.target.value)}
              className="min-h-[42px] px-3 py-2 text-sm rounded-lg bg-white dark:bg-slate-900 border border-teal-200 dark:border-teal-800 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            >
              {settings.accounts.map((acc) => (
                <option key={acc} value={acc}>
                  {translateAccount(acc, settings.language)}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={submitting || (checkedTotal <= 0 && !(Number(actualTotal) > 0))}
              onClick={handleCheckout}
              className="min-h-[42px] px-4 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {t.shoppingLogExpense}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
