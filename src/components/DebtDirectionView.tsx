import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  HandCoins,
  Plus,
  Search,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { AppSettings, DebtDirection, DebtEntry, WalletBalance } from '../types';
import { COPY, translateAccount } from '../lib/i18n';
import { formatMoney, formatShortDate, getCurrencySymbol, getTodayDate } from '../lib/format';
import { buildBalanceMap, formatAccountOptionLabel } from '../lib/wallets';
import { DateInput } from './DateInput';
import { NumericInput } from './NumericInput';

interface DebtDirectionViewProps {
  direction: DebtDirection;
  settings: AppSettings;
  debts: DebtEntry[];
  walletBalances: WalletBalance[];
  privacyMode?: boolean;
  onCreateDebt: (
    data: Omit<DebtEntry, 'id' | 'settled' | 'createdAt' | 'updatedAt'>,
    walletAccount?: string
  ) => Promise<void>;
  onPayDebt: (id: string, amount: number, walletAccount?: string) => Promise<void>;
  onDeleteDebt: (id: string) => Promise<void>;
  onNavigate: (tab: 'receivables' | 'loans' | 'debts') => void;
}

export function DebtDirectionView({
  direction,
  settings,
  debts,
  walletBalances,
  privacyMode = false,
  onCreateDebt,
  onPayDebt,
  onDeleteDebt,
  onNavigate,
}: DebtDirectionViewProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const isLent = direction === 'lent';
  const symbol = getCurrencySymbol(settings.currency);
  const today = getTodayDate();
  const defaultWallet = settings.accounts[0] ?? '';

  const money = (value: number) =>
    privacyMode ? '•••••' : formatMoney(value, settings.currency, { decimals: 0 });

  const balanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);

  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'settled'>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Create form state
  const [person, setPerson] = useState('');
  const [amount, setAmount] = useState('');
  const [wallet, setWallet] = useState(defaultWallet);
  const [date, setDate] = useState(today);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Per-row repayment state
  const [payInputs, setPayInputs] = useState<Record<string, string>>({});
  const [payWallets, setPayWallets] = useState<Record<string, string>>({});
  const [busyDebtId, setBusyDebtId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const items = useMemo(
    () => debts.filter((d) => d.direction === direction),
    [debts, direction]
  );

  const summary = useMemo(() => {
    let totalPrincipal = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let activeCount = 0;
    let settledCount = 0;
    for (const d of items) {
      totalPrincipal += d.amount;
      totalPaid += Math.min(d.amount, d.paidAmount);
      const rem = Math.max(0, d.amount - d.paidAmount);
      if (d.settled || rem <= 0) {
        settledCount += 1;
      } else {
        activeCount += 1;
        totalRemaining += rem;
      }
    }
    const progressPct = totalPrincipal > 0 ? Math.min(100, (totalPaid / totalPrincipal) * 100) : 0;
    return { totalPrincipal, totalPaid, totalRemaining, activeCount, settledCount, progressPct };
  }, [items]);

  const visibleItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return items.filter((d) => {
      if (statusFilter === 'active' && d.settled) return false;
      if (statusFilter === 'settled' && !d.settled) return false;
      if (q && !`${d.person} ${d.note}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [items, statusFilter, searchQuery]);

  const effectiveCreateWallet =
    wallet === '' || settings.accounts.includes(wallet) ? wallet : defaultWallet;

  const getPayWallet = (id: string) => {
    if (id in payWallets) {
      const selected = payWallets[id];
      if (selected === '' || settings.accounts.includes(selected)) return selected;
    }
    return defaultWallet;
  };

  const amountNum = Number(amount);
  const createWalletHint = (() => {
    if (!effectiveCreateWallet) {
      return bn
        ? 'শুধু খাতায় সেভ হবে, কোনো ওয়ালেট ব্যালেন্স বদলাবে না।'
        : 'Saved to ledger only; wallet balances will not change.';
    }
    const accLabel = translateAccount(effectiveCreateWallet, settings.language);
    const formattedAmt =
      Number.isFinite(amountNum) && amountNum > 0
        ? money(amountNum)
        : bn
          ? 'টাকা'
          : 'amount';
    if (isLent) {
      return bn
        ? `${accLabel} থেকে ${formattedAmt} কমবে (খরচ বা বাজেটে যোগ হবে না)।`
        : `Deducts ${formattedAmt} from ${accLabel} (excluded from expense & budgets).`;
    }
    return bn
      ? `${accLabel}-এ ${formattedAmt} যোগ হবে (আয়ে যোগ হবে না)।`
      : `Adds ${formattedAmt} to ${accLabel} (excluded from income).`;
  })();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!person.trim() || !Number.isFinite(num) || num <= 0 || submitting) return;
    setSubmitting(true);
    try {
      await onCreateDebt(
        {
          person: person.trim(),
          direction,
          amount: num,
          paidAmount: 0,
          date: date || today,
          dueDate: dueDate || undefined,
          note: note.trim(),
        },
        effectiveCreateWallet || undefined
      );
      setPerson('');
      setAmount('');
      setDate(today);
      setDueDate('');
      setNote('');
      setShowForm(false);
    } finally {
      setSubmitting(false);
    }
  };

  const handlePay = async (debt: DebtEntry, amountOverride?: number) => {
    const remaining = Math.max(0, debt.amount - debt.paidAmount);
    const raw = amountOverride ?? Number(payInputs[debt.id]);
    const payAmt = Math.min(remaining, raw);
    if (!Number.isFinite(payAmt) || payAmt <= 0 || busyDebtId) return;
    const chosenWallet = getPayWallet(debt.id);
    setBusyDebtId(debt.id);
    try {
      await onPayDebt(debt.id, payAmt, chosenWallet || undefined);
      setPayInputs((prev) => ({ ...prev, [debt.id]: '' }));
    } finally {
      setBusyDebtId(null);
    }
  };

  const handleDelete = async (id: string) => {
    if (busyDebtId) return;
    setBusyDebtId(id);
    try {
      await onDeleteDebt(id);
      setConfirmDeleteId(null);
    } finally {
      setBusyDebtId(null);
    }
  };

  const subtitle = isLent
    ? bn
      ? 'কাকে কত টাকা ধার দিয়েছেন এবং কে কত টাকা ফেরত দিয়েছেন তার হিসাব'
      : 'Track money you lent to others and partial or full collections'
    : bn
      ? 'কার কাছ থেকে কত টাকা ধার নিয়েছেন এবং কত টাকা পরিশোধ করেছেন তার হিসাব'
      : 'Track money you borrowed and partial or full repayments';

  const addButtonLabel = isLent
    ? bn
      ? 'নতুন পাওনা'
      : 'Add Receivable'
    : bn
      ? 'নতুন ঋণ'
      : 'Add Loan';

  const heroTitle = isLent
    ? bn
      ? 'মোট বাকি পাওনা'
      : 'Pending Receivables'
    : bn
      ? 'মোট বাকি ঋণ'
      : 'Pending Loans';

  const paidLabel = isLent
    ? bn
      ? 'আদায় হয়েছে'
      : 'Collected'
    : bn
      ? 'পরিশোধ হয়েছে'
      : 'Repaid';

  const recordPayLabel = isLent
    ? bn
      ? 'আদায় যুক্ত'
      : 'Add Collection'
    : bn
      ? 'পরিশোধ যুক্ত'
      : 'Add Repayment';

  const settleFullLabel = isLent
    ? bn
      ? 'পূর্ণ আদায়'
      : 'Collect Full'
    : bn
      ? 'পূর্ণ পরিশোধ'
      : 'Repay Full';

  const emptyTitle = isLent
    ? bn
      ? 'কোনো পাওনা নেই'
      : 'No receivables found'
    : bn
      ? 'কোনো ঋণ নেই'
      : 'No loans found';

  const emptySub = isLent
    ? bn
      ? 'কাউকে ধার দিলে উপরে "+ নতুন পাওনা" থেকে ওয়ালেটসহ লিখে রাখুন।'
      : 'Record money lent to someone using "Add Receivable" above.'
    : bn
      ? 'কারো কাছ থেকে ধার নিলে উপরে "+ নতুন ঋণ" থেকে ওয়ালেটসহ লিখে রাখুন।'
      : 'Record money borrowed from someone using "Add Loan" above.';

  const trackOnlyLabel = bn
    ? 'শুধু খাতায় রাখুন (ওয়ালেট বদলাবে না)'
    : 'Track only (no wallet change)';

  const HeaderIcon = isLent ? ArrowDownLeft : ArrowUpRight;

  return (
    <div className="space-y-5">
      {/* Top Bar: Cross-links + Primary Add Action */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => onNavigate(isLent ? 'loans' : 'receivables')}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/85 dark:bg-[#001e2b] classic:bg-white border border-slate-200 dark:border-[#163948] classic:border-[#e5e7eb] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#082b39] transition-colors cursor-pointer"
          >
            {isLent ? (
              <ArrowUpRight className="w-3.5 h-3.5 text-rose-500" />
            ) : (
              <ArrowDownLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-[#00ed64]" />
            )}
            <span>{isLent ? t.navLoans : t.navReceivables}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('debts')}
            className="inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-xl bg-white/85 dark:bg-[#001e2b] classic:bg-white border border-slate-200 dark:border-[#163948] classic:border-[#e5e7eb] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#082b39] transition-colors cursor-pointer"
          >
            <HandCoins className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span>{bn ? 'সব দেনা-পাওনা / যাকাত' : 'All Debts / Zakat'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className={`inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[40px] px-4 py-2 text-sm font-semibold rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer ${
            isLent
              ? 'text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800]'
              : 'text-white bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400 classic:bg-rose-600 classic:hover:bg-rose-700'
          }`}
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? t.cancel : addButtonLabel}</span>
        </button>
      </div>

      <p className="text-sm text-slate-600 dark:text-slate-400">{subtitle}</p>

      {/* Hero Summary Card */}
      <div
        className={`rounded-2xl surface-card border p-5 sm:p-6 space-y-4 ${
          isLent ? 'amanah-card-emerald' : 'amanah-card-rose'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-1.5">
              <HeaderIcon
                className={`w-4 h-4 ${
                  isLent
                    ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00]'
                    : 'text-rose-600 dark:text-rose-400'
                }`}
              />
              <p
                className={`text-xs font-medium ${
                  isLent
                    ? 'text-emerald-900/80 dark:text-emerald-200/80 classic:text-[#9e3000]'
                    : 'text-rose-900/80 dark:text-rose-200/80'
                }`}
              >
                {heroTitle} ·{' '}
                <span className="font-mono tabular-nums">{summary.activeCount}</span>{' '}
                {bn ? 'টি চলমান' : 'active'}
              </p>
            </div>
            <p
              className={`font-mono text-[30px] sm:text-4xl font-semibold tabular-nums tracking-[-0.03em] ${
                isLent
                  ? 'text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00]'
                  : 'text-rose-700 dark:text-rose-400'
              }`}
            >
              {money(summary.totalRemaining)}
            </p>
          </div>

          <div className="flex items-center gap-6 sm:gap-8">
            <div>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {paidLabel}
              </p>
              <p className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-100">
                {money(summary.totalPaid)}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                {bn ? 'মোট আসল' : 'Total Principal'}
              </p>
              <p className="font-mono tabular-nums text-base font-bold text-slate-900 dark:text-slate-100">
                {money(summary.totalPrincipal)}
              </p>
            </div>
          </div>
        </div>

        {summary.totalPrincipal > 0 && (
          <div className="space-y-1.5">
            <div className="h-2.5 rounded-full bg-black/10 dark:bg-white/10 overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  isLent
                    ? 'bg-emerald-600 dark:bg-[#00ed64] classic:bg-[#f85606]'
                    : 'bg-rose-500 dark:bg-rose-400'
                }`}
                style={{ width: `${summary.progressPct}%` }}
              />
            </div>
            <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
              <span className="font-mono tabular-nums">{Math.round(summary.progressPct)}%</span>{' '}
              {paidLabel}
            </p>
          </div>
        )}
      </div>

      {/* Add Form (pre-locked to direction) */}
      {showForm && (
        <form
          onSubmit={(e) => void handleCreate(e)}
          className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] classic:bg-white border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] p-5 space-y-4 animate-panel-in"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {isLent ? (bn ? 'যাকে ধার দিয়েছেন (নাম)' : 'Borrower Name') : (bn ? 'যার থেকে নিয়েছেন (নাম)' : 'Lender Name')}
              </label>
              <input
                type="text"
                required
                value={person}
                onChange={(e) => setPerson(e.target.value)}
                placeholder={t.personPlaceholder}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldAmount} ({symbol})
              </label>
              <NumericInput
                language={settings.language}
                required
                value={amount}
                onValueChange={setAmount}
                placeholder="500"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                <Wallet className="w-3.5 h-3.5" />
                <span>
                  {isLent
                    ? bn
                      ? 'কোন ওয়ালেট থেকে দিয়েছেন'
                      : 'Paid from Wallet'
                    : bn
                      ? 'কোন ওয়ালেটে নিয়েছেন'
                      : 'Received into Wallet'}
                </span>
              </label>
              <select
                value={effectiveCreateWallet}
                onChange={(e) => setWallet(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              >
                {settings.accounts.map((acc) => (
                  <option key={acc} value={acc}>
                    {formatAccountOptionLabel(acc, balanceMap, settings, privacyMode)}
                  </option>
                ))}
                <option value="">{trackOnlyLabel}</option>
              </select>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5">
                {createWalletHint}
              </p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldDate}
              </label>
              <DateInput
                value={date}
                ariaLabel={t.fieldDate}
                onChange={setDate}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.dueDateLabel}
              </label>
              <DateInput
                value={dueDate}
                allowClear
                ariaLabel={t.dueDateLabel}
                onChange={setDueDate}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.fieldNote}
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t.fieldNotePlaceholder}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-xl cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="submit"
              disabled={submitting || !person.trim() || !(Number(amount) > 0)}
              className={`min-h-[40px] px-5 py-2 text-sm font-semibold rounded-xl cursor-pointer disabled:opacity-50 ${
                isLent
                  ? 'text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800]'
                  : 'text-white bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400'
              }`}
            >
              {t.save}
            </button>
          </div>
        </form>
      )}

      {/* Filter Pills & Search */}
      {items.length > 0 && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'all', label: bn ? `সব (${items.length})` : `All (${items.length})` },
                {
                  key: 'active',
                  label: bn ? `বাকি (${summary.activeCount})` : `Active (${summary.activeCount})`,
                },
                {
                  key: 'settled',
                  label: bn
                    ? `সম্পন্ন (${summary.settledCount})`
                    : `Settled (${summary.settledCount})`,
                },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setStatusFilter(opt.key)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === opt.key
                    ? isLent
                      ? 'bg-emerald-600 border-emerald-600 text-white dark:bg-[#00ed64] dark:border-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] classic:border-[#f85606] classic:text-white'
                      : 'bg-rose-600 border-rose-600 text-white dark:bg-rose-500 dark:border-rose-500'
                    : 'bg-white/80 dark:bg-[#001e2b] border-slate-200 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#082b39]'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={bn ? 'নাম বা নোট খুঁজুন...' : 'Search person or note...'}
              className="w-full min-h-[36px] pl-8 pr-3 py-1.5 text-xs rounded-xl bg-white/85 dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
            />
          </div>
        </div>
      )}

      {/* List */}
      {visibleItems.length === 0 ? (
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] classic:bg-white border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] px-6 py-14 text-center space-y-2">
          <div
            className={`w-11 h-11 rounded-2xl flex items-center justify-center mx-auto ${
              isLent
                ? 'bg-emerald-50 dark:bg-emerald-950/50 classic:bg-orange-50 text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]'
                : 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
            }`}
          >
            <HeaderIcon className="w-5 h-5" />
          </div>
          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {items.length > 0 && statusFilter === 'active'
              ? bn
                ? 'বাকি কোনো হিসাব নেই'
                : 'No pending records'
              : emptyTitle}
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {items.length > 0 && statusFilter === 'active'
              ? bn
                ? 'সব হিসাব সম্পন্ন হয়েছে। "সব" ট্যাবে পুরোনো রেকর্ড দেখুন।'
                : 'All entries are settled. Switch to "All" to view completed records.'
              : emptySub}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {visibleItems.map((debt) => {
            const remaining = Math.max(0, debt.amount - debt.paidAmount);
            const pct = debt.amount > 0 ? Math.min(100, (debt.paidAmount / debt.amount) * 100) : 0;
            const isOverdue = !debt.settled && Boolean(debt.dueDate && debt.dueDate < today);
            const isBusy = busyDebtId === debt.id;
            const isConfirmingDelete = confirmDeleteId === debt.id;
            const chosenPayWallet = getPayWallet(debt.id);

            return (
              <div
                key={debt.id}
                className={`rounded-2xl surface-card surface-interactive border p-5 space-y-3.5 ${
                  debt.settled
                    ? 'amanah-card-slate opacity-85'
                    : isLent
                      ? 'bg-white dark:bg-[#001e2b] classic:bg-white border-emerald-200/80 dark:border-[#163948] classic:border-[#e5e7eb]'
                      : 'bg-white dark:bg-[#001e2b] classic:bg-white border-rose-200/80 dark:border-rose-900/60 classic:border-[#e5e7eb]'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-display text-base font-bold text-slate-900 dark:text-slate-100 truncate">
                      {debt.person}
                    </h3>
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      <span
                        className={
                          debt.settled
                            ? 'text-emerald-700 dark:text-[#00ed64] font-semibold'
                            : isLent
                              ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00] font-semibold'
                              : 'text-rose-600 dark:text-rose-400 font-semibold'
                        }
                      >
                        {debt.settled
                          ? isLent
                            ? bn
                              ? 'আদায় সম্পন্ন'
                              : 'Collected'
                            : bn
                              ? 'পরিশোধ সম্পন্ন'
                              : 'Repaid'
                          : isLent
                            ? t.lentLabel
                            : t.borrowedLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                        <Calendar className="w-3 h-3 shrink-0" />
                        <span>{formatShortDate(debt.date, settings.language)}</span>
                      </span>
                      {debt.dueDate && (
                        <span
                          className={`font-mono tabular-nums ${
                            isOverdue ? 'text-rose-600 dark:text-rose-400 font-semibold' : ''
                          }`}
                        >
                          {bn ? 'সময়সীমা:' : 'Due:'}{' '}
                          {formatShortDate(debt.dueDate, settings.language)}
                        </span>
                      )}
                    </div>
                  </div>

                  {isConfirmingDelete ? (
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleDelete(debt.id)}
                        className="min-h-[34px] px-2.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-lg cursor-pointer disabled:opacity-50"
                      >
                        {bn ? 'মুছুন' : 'Delete'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="min-h-[34px] px-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-lg cursor-pointer"
                      >
                        {t.cancel}
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(debt.id)}
                      className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                      aria-label={t.delete}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                {debt.note && (
                  <p className="text-xs text-slate-600 dark:text-slate-400 break-words">
                    {debt.note}
                  </p>
                )}

                <div>
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs mb-1.5">
                    <span className="text-slate-900 dark:text-slate-100 font-semibold">
                      {t.remainingDue}:{' '}
                      <span className="font-mono tabular-nums">{money(remaining)}</span>
                    </span>
                    <span className="font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {money(debt.paidAmount)} / {money(debt.amount)}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 dark:bg-[#082b39] overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        debt.settled
                          ? 'bg-emerald-500 dark:bg-[#00ed64]'
                          : isLent
                            ? 'bg-emerald-500 dark:bg-[#00ed64] classic:bg-[#f85606]'
                            : 'bg-rose-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {!debt.settled && (
                  <div className="space-y-2.5 pt-3 border-t border-slate-100 dark:border-[#163948]">
                    {/* Wallet selector for refund / repayment */}
                    <div className="flex items-center gap-2">
                      <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                      <select
                        value={chosenPayWallet}
                        onChange={(e) =>
                          setPayWallets((prev) => ({ ...prev, [debt.id]: e.target.value }))
                        }
                        aria-label={isLent ? 'Deposit wallet' : 'Payment wallet'}
                        className="flex-1 min-w-0 min-h-[36px] px-2.5 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-800 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                      >
                        {settings.accounts.map((acc) => (
                          <option key={acc} value={acc}>
                            {formatAccountOptionLabel(acc, balanceMap, settings, privacyMode)}
                          </option>
                        ))}
                        <option value="">{trackOnlyLabel}</option>
                      </select>
                    </div>

                    <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                      <NumericInput
                        language={settings.language}
                        value={payInputs[debt.id] ?? ''}
                        onValueChange={(next) =>
                          setPayInputs((prev) => ({ ...prev, [debt.id]: next }))
                        }
                        placeholder={`${t.paymentAmount} (${symbol})`}
                        className="flex-1 min-w-0 min-h-[40px] sm:min-h-[38px] px-3 py-2 text-xs font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !(Number(payInputs[debt.id]) > 0)}
                        onClick={() => void handlePay(debt)}
                        className="min-h-[40px] sm:min-h-[38px] px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00] bg-emerald-50 dark:bg-[#082b39] classic:bg-orange-50 hover:bg-emerald-100 dark:hover:bg-[#163948] border border-emerald-200 dark:border-[#1c4657] classic:border-[#e5e7eb] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                      >
                        {recordPayLabel}
                      </button>
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handlePay(debt, remaining)}
                        className={`inline-flex items-center justify-center gap-1 min-h-[40px] sm:min-h-[38px] px-3 py-2 text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50 ${
                          isLent
                            ? 'text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#71f6a8] classic:bg-[#f85606] classic:hover:bg-[#e04800]'
                            : 'text-white bg-rose-600 hover:bg-rose-700 dark:bg-rose-500 dark:hover:bg-rose-400'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{settleFullLabel}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
