import { useMemo, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  HandCoins,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import type { AppSettings, DebtDirection, DebtEntry, WalletBalance } from '../types';
import { COPY, translateAccount } from '../lib/i18n';
import { DateInput } from './DateInput';
import { NumericInput } from './NumericInput';
import { formatMoney, formatShortDate, getCurrencySymbol, getTodayDate } from '../lib/format';
import { buildBalanceMap, formatAccountOptionLabel } from '../lib/wallets';

interface DebtsViewProps {
  settings: AppSettings;
  debts: DebtEntry[];
  walletBalances?: WalletBalance[];
  totals: { totalLent: number; totalBorrowed: number; net: number };
  totalLiquidBalance: number;
  privacyMode?: boolean;
  onCreateDebt: (
    data: Omit<DebtEntry, 'id' | 'settled' | 'createdAt' | 'updatedAt'>,
    walletAccount?: string
  ) => Promise<void>;
  onPayDebt: (id: string, amount: number, walletAccount?: string) => Promise<void>;
  onDeleteDebt: (id: string) => Promise<void>;
  onNavigate?: (tab: 'receivables' | 'loans') => void;
  onToast?: (message: string) => void;
}

export function DebtsView({
  settings,
  debts,
  walletBalances = [],
  totals,
  totalLiquidBalance,
  privacyMode = false,
  onCreateDebt,
  onPayDebt,
  onDeleteDebt,
  onNavigate,
  onToast,
}: DebtsViewProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const symbol = getCurrencySymbol(settings.currency);
  const defaultWallet = settings.accounts[0] ?? '';
  const trackOnlyLabel = bn
    ? 'শুধু খাতায় রাখুন (ওয়ালেট বদলাবে না)'
    : 'Track only (no wallet change)';
  const balanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);
  const money = (amount: number, signed = false) =>
    privacyMode ? '•••••' : formatMoney(amount, settings.currency, { signed, decimals: 0 });

  const [subTab, setSubTab] = useState<'ledger' | 'zakat' | 'split'>('ledger');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'settled'>('all');
  const [showForm, setShowForm] = useState(false);
  const [person, setPerson] = useState('');
  const [direction, setDirection] = useState<DebtDirection>('lent');
  const [amount, setAmount] = useState('');
  const [wallet, setWallet] = useState(defaultWallet);
  const [dueDate, setDueDate] = useState('');
  const [note, setNote] = useState('');
  const [payInputs, setPayInputs] = useState<Record<string, string>>({});
  const [payWallets, setPayWallets] = useState<Record<string, string>>({});
  const [busyDebtId, setBusyDebtId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Split Bill state
  const [splitTotal, setSplitTotal] = useState('');
  const [splitPeople, setSplitPeople] = useState('2');
  const [splitFriend, setSplitFriend] = useState('');
  const [splitSavedMsg, setSplitSavedMsg] = useState('');

  // Zakat Calculator inputs
  const [goldSilver, setGoldSilver] = useState('0');
  const [nisab, setNisab] = useState(settings.currency === 'BDT' ? '125000' : '1100');

  const activeCount = useMemo(() => debts.filter((d) => !d.settled).length, [debts]);
  const settledCount = useMemo(() => debts.filter((d) => d.settled).length, [debts]);
  const visibleDebts = useMemo(() => {
    if (statusFilter === 'active') return debts.filter((d) => !d.settled);
    if (statusFilter === 'settled') return debts.filter((d) => d.settled);
    return debts;
  }, [debts, statusFilter]);

  const grossTotal = totals.totalLent + totals.totalBorrowed;
  const lentSharePct = grossTotal > 0 ? (totals.totalLent / grossTotal) * 100 : 50;

  const zakatCalc = useMemo(() => {
    const cash = Math.max(0, totalLiquidBalance);
    const recv = Math.max(0, totals.totalLent);
    const extra = Math.max(0, Number(goldSilver) || 0);
    const pay = Math.max(0, totals.totalBorrowed);
    const nisabVal = Math.max(0, Number(nisab) || 0);
    const netWealth = Math.max(0, cash + recv + extra - pay);
    const eligible = netWealth >= nisabVal && nisabVal > 0;
    return {
      cash,
      recv,
      extra,
      pay,
      nisabVal,
      netWealth,
      eligible,
      due: eligible ? netWealth * 0.025 : 0,
    };
  }, [totalLiquidBalance, totals.totalLent, totals.totalBorrowed, goldSilver, nisab]);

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
    if (direction === 'lent') {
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
    if (!person.trim() || !Number.isFinite(num) || num <= 0) return;
    await onCreateDebt(
      {
        person: person.trim(),
        direction,
        amount: num,
        paidAmount: 0,
        date: getTodayDate(),
        dueDate: dueDate || undefined,
        note: note.trim(),
      },
      effectiveCreateWallet || undefined
    );
    setPerson('');
    setAmount('');
    setDueDate('');
    setNote('');
    setShowForm(false);
  };

  const handlePay = async (id: string, amountOverride?: number) => {
    const debt = debts.find((d) => d.id === id);
    const remaining = debt ? Math.max(0, debt.amount - debt.paidAmount) : Infinity;
    const num = Math.min(remaining, amountOverride ?? Number(payInputs[id]));
    if (!Number.isFinite(num) || num <= 0 || busyDebtId) return;
    const chosenWallet = getPayWallet(id);
    setBusyDebtId(id);
    try {
      await onPayDebt(id, num, chosenWallet || undefined);
      setPayInputs((prev) => ({ ...prev, [id]: '' }));
    } finally {
      setBusyDebtId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Sub-navigation: Ledger / Split Bill / Zakat */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="grid grid-cols-3 sm:inline-flex gap-1 p-1 rounded-xl bg-slate-100/90 dark:bg-[#082b39] classic:bg-orange-50 border border-slate-200/70 dark:border-[#163948] classic:border-[#e5e7eb]">
          {(['ledger', 'split', 'zakat'] as const).map((tab) => (
            <button
              key={tab}
              type="button"
              onClick={() => setSubTab(tab)}
              className={`min-h-[38px] px-3 sm:px-4 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                subTab === tab
                  ? 'bg-emerald-600 text-white dark:bg-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] classic:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {tab === 'ledger' ? t.debtsTabLedger : tab === 'split' ? t.debtsTabSplit : t.debtsTabZakat}
            </button>
          ))}
        </div>

        {subTab === 'ledger' && (
          <button
            type="button"
            onClick={() => setShowForm((v) => !v)}
            className="inline-flex items-center justify-center gap-1.5 min-h-[42px] sm:min-h-[40px] px-4 py-2 text-sm font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl shadow-xs transition-all whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {t.addDebt}
          </button>
        )}
      </div>

      {subTab === 'ledger' ? (
        <>
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <p className="text-sm text-slate-600 dark:text-slate-400">{t.debtsSubtitle}</p>
            {onNavigate && (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => onNavigate('receivables')}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-xl bg-emerald-50/90 dark:bg-[#082b39] classic:bg-orange-50 text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00] border border-emerald-200/80 dark:border-[#1c4657] classic:border-[#e5e7eb] hover:bg-emerald-100/80 dark:hover:bg-[#163948] cursor-pointer"
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>{t.navReceivables}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('loans')}
                  className="inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1 text-xs font-semibold rounded-xl bg-rose-50/90 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 border border-rose-200/80 dark:border-rose-900/60 hover:bg-rose-100/80 dark:hover:bg-rose-950/60 cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>{t.navLoans}</span>
                </button>
              </div>
            )}
          </div>

          {/* Net Lending Position Hero */}
          <div
            className={`rounded-2xl surface-card border p-5 sm:p-6 space-y-4 ${
              totals.net >= 0 ? 'amanah-card-emerald' : 'amanah-card-rose'
            }`}
          >
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
              <div className="space-y-1">
                <p
                  className={`text-xs font-medium ${
                    totals.net >= 0
                      ? 'text-emerald-900/80 dark:text-emerald-200/80 classic:text-[#9e3000]'
                      : 'text-rose-900/80 dark:text-rose-200/80'
                  }`}
                >
                  {t.netDebtLabel} ·{' '}
                  <span className="font-mono tabular-nums">{activeCount}</span>{' '}
                  {bn ? 'টি চলমান' : 'active'}
                </p>
                <p
                  className={`font-mono text-[30px] sm:text-4xl font-semibold tabular-nums tracking-[-0.03em] ${
                    totals.net >= 0
                      ? 'text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00]'
                      : 'text-rose-700 dark:text-rose-400'
                  }`}
                >
                  {money(totals.net, true)}
                </p>
              </div>
              <div className="flex items-center gap-6 sm:gap-8">
                <div>
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {t.lentLabel}
                  </p>
                  <p className="font-mono tabular-nums text-base font-bold text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00]">
                    {money(totals.totalLent)}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                    {t.borrowedLabel}
                  </p>
                  <p className="font-mono tabular-nums text-base font-bold text-rose-600 dark:text-rose-400">
                    {money(totals.totalBorrowed)}
                  </p>
                </div>
              </div>
            </div>

            {grossTotal > 0 && (
              <div className="h-2.5 rounded-full bg-rose-200/70 dark:bg-rose-950/70 overflow-hidden flex">
                <div
                  className="h-full bg-emerald-500 dark:bg-[#00ed64] classic:bg-[#f85606] transition-all duration-300"
                  style={{ width: `${lentSharePct}%` }}
                />
                <div
                  className="h-full bg-rose-500 transition-all duration-300"
                  style={{ width: `${100 - lentSharePct}%` }}
                />
              </div>
            )}
          </div>

          {showForm && (
            <form
              onSubmit={handleCreate}
              className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb]/80 p-5 space-y-4 animate-panel-in"
            >
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#082b39]">
                <button
                  type="button"
                  onClick={() => setDirection('lent')}
                  className={`min-h-[40px] py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                    direction === 'lent'
                      ? 'bg-white dark:bg-[#001e2b] text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606] shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.lentLabel}
                </button>
                <button
                  type="button"
                  onClick={() => setDirection('borrowed')}
                  className={`min-h-[40px] py-2 rounded-lg text-xs sm:text-sm font-semibold cursor-pointer transition-colors ${
                    direction === 'borrowed'
                      ? 'bg-white dark:bg-[#001e2b] text-rose-600 dark:text-rose-400 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.borrowedLabel}
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.personName}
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
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    <Wallet className="w-3.5 h-3.5" />
                    <span>
                      {direction === 'lent'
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
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    {t.fieldNote}
                  </label>
                  <input
                    type="text"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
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
                  className="min-h-[40px] px-5 py-2 text-sm font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl cursor-pointer"
                >
                  {t.save}
                </button>
              </div>
            </form>
          )}

          {/* Status Filter Strip */}
          {debts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { key: 'all', label: bn ? `সব (${debts.length})` : `All (${debts.length})` },
                  { key: 'active', label: bn ? `চলমান (${activeCount})` : `Active (${activeCount})` },
                  { key: 'settled', label: bn ? `পরিশোধিত (${settledCount})` : `Settled (${settledCount})` },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => setStatusFilter(opt.key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-xl border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    statusFilter === opt.key
                      ? 'bg-emerald-600 border-emerald-600 text-white dark:bg-[#00ed64] dark:border-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] classic:border-[#f85606] classic:text-white'
                      : 'bg-white/80 dark:bg-[#001e2b] border-slate-200 dark:border-[#163948] text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-[#082b39]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {visibleDebts.length === 0 ? (
            <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb]/80 px-6 py-16 text-center space-y-2">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 classic:bg-orange-50 text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606] flex items-center justify-center mx-auto">
                <HandCoins className="w-5 h-5" />
              </div>
              <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">{t.noDebts}</p>
              <p className="text-xs text-slate-500 dark:text-slate-400">{t.noDebtsSub}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {visibleDebts.map((debt) => {
                const remaining = Math.max(0, debt.amount - debt.paidAmount);
                const pct = debt.amount > 0 ? Math.min(100, (debt.paidAmount / debt.amount) * 100) : 0;
                const isLent = debt.direction === 'lent';
                const isBusy = busyDebtId === debt.id;

                return (
                  <div
                    key={debt.id}
                    className={`rounded-2xl surface-card surface-interactive border p-5 space-y-3.5 ${
                      debt.settled
                        ? 'amanah-card-slate opacity-85'
                        : isLent
                          ? 'bg-white dark:bg-[#001e2b] border-emerald-200/80 dark:border-[#163948] classic:border-[#e5e7eb]/80'
                          : 'bg-white dark:bg-[#001e2b] border-rose-200/80 dark:border-rose-900/60'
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
                                ? 'text-emerald-700 dark:text-[#00ed64] font-medium'
                                : isLent
                                  ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00] font-medium'
                                  : 'text-rose-600 dark:text-rose-400 font-medium'
                            }
                          >
                            {debt.settled ? t.settledLabel : isLent ? t.lentLabel : t.borrowedLabel}
                          </span>
                          {debt.dueDate && (
                            <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                              <Calendar className="w-3 h-3 shrink-0" />
                              <span>{formatShortDate(debt.dueDate, settings.language)}</span>
                            </span>
                          )}
                        </div>
                      </div>
                      {confirmDeleteId === debt.id ? (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => {
                              setBusyDebtId(debt.id);
                              void onDeleteDebt(debt.id).finally(() => {
                                setBusyDebtId(null);
                                setConfirmDeleteId(null);
                              });
                            }}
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
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer shrink-0"
                          aria-label={t.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>

                    {debt.note && (
                      <p className="text-xs text-slate-600 dark:text-slate-400">{debt.note}</p>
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
                        <div className="flex items-center gap-2">
                          <Wallet className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <select
                            value={getPayWallet(debt.id)}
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
                            className="flex-1 min-w-0 min-h-[42px] sm:min-h-[38px] px-3 py-2 text-xs font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
                          />
                          <button
                            type="button"
                            disabled={isBusy || !(Number(payInputs[debt.id]) > 0)}
                            onClick={() => void handlePay(debt.id)}
                            className="min-h-[42px] sm:min-h-[38px] px-3.5 py-2 text-xs font-semibold text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00] bg-emerald-50 dark:bg-[#082b39] classic:bg-orange-50 hover:bg-emerald-100 dark:hover:bg-[#163948] border border-emerald-200 dark:border-[#1c4657] classic:border-[#e5e7eb] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            {t.recordPayment}
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handlePay(debt.id, remaining)}
                            className="inline-flex items-center justify-center gap-1 min-h-[42px] sm:min-h-[38px] px-3 py-2 text-xs font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#71f6a8] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{bn ? 'পূর্ণ পরিশোধ' : 'Settle Full'}</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : subTab === 'split' ? (
        /* Equal Bill Splitter */
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb]/80 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.splitTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.splitSub}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.splitTotalLabel} ({symbol})
              </label>
              <NumericInput
                language={settings.language}
                value={splitTotal}
                onValueChange={setSplitTotal}
                placeholder="1200"
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                {t.splitPeopleLabel}
              </label>
              <NumericInput
                language={settings.language}
                allowDecimal={false}
                value={splitPeople}
                onValueChange={setSplitPeople}
                className="w-full min-h-[42px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
          </div>
          <div className="rounded-2xl amanah-card-emerald border p-5 flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-emerald-900 dark:text-emerald-200 classic:text-[#9e3000]">
              {t.splitPerPerson}
            </span>
            <span className="font-mono text-[28px] font-semibold tabular-nums tracking-[-0.03em] text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00]">
              {money(Math.max(0, (Number(splitTotal) || 0) / Math.max(2, Number(splitPeople) || 2)))}
            </span>
          </div>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const total = Number(splitTotal);
              const ppl = Math.max(2, Number(splitPeople) || 2);
              const perPerson = Math.round((total / ppl) * 100) / 100;
              if (!splitFriend.trim() || !Number.isFinite(perPerson) || perPerson <= 0) return;
              await onCreateDebt({
                person: splitFriend.trim(),
                direction: 'lent',
                amount: perPerson,
                paidAmount: 0,
                date: getTodayDate(),
                note: `${t.splitTitle} (${formatMoney(total, settings.currency, { decimals: 0 })} / ${ppl})`,
              });
              setSplitFriend('');
              setSplitSavedMsg(t.splitLoggedToast);
              onToast?.(t.splitLoggedToast);
              window.setTimeout(() => setSplitSavedMsg(''), 2500);
            }}
            className="flex flex-col sm:flex-row gap-2.5 pt-2 border-t border-slate-100 dark:border-[#163948]"
          >
            <input
              type="text"
              value={splitFriend}
              onChange={(e) => setSplitFriend(e.target.value)}
              placeholder={t.splitFriendName}
              className="flex-1 min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
            />
            <button
              type="submit"
              disabled={!splitFriend.trim() || !(Number(splitTotal) > 0)}
              className="min-h-[42px] px-5 py-2 text-sm font-semibold text-white dark:text-[#001118] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-all whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
            >
              {t.splitLogAsDebt}
            </button>
          </form>
          {splitSavedMsg && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-[#00ed64]">
              {splitSavedMsg}
            </p>
          )}
        </div>
      ) : (
        /* Zakat Calculator Tab */
        <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb]/80 p-5 sm:p-6 space-y-5">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-slate-100">
              {t.zakatTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">{t.zakatSub}</p>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-[#163948] text-sm">
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-600 dark:text-slate-300">{t.zakatCashBank}</span>
              <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100">
                {money(zakatCalc.cash)}
              </span>
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-600 dark:text-slate-300">{t.zakatReceivables}</span>
              <span className="font-mono tabular-nums font-medium text-emerald-700 dark:text-[#00ed64]">
                +{money(zakatCalc.recv)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <label htmlFor="zakat-gold" className="text-slate-600 dark:text-slate-300">
                {t.zakatGoldSilver}
              </label>
              <NumericInput
                id="zakat-gold"
                language={settings.language}
                value={goldSilver}
                onValueChange={setGoldSilver}
                className="w-36 px-3 py-1.5 text-right text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between py-3">
              <span className="text-slate-600 dark:text-slate-300">{t.zakatPayables}</span>
              <span className="font-mono tabular-nums font-medium text-rose-600 dark:text-rose-400">
                -{money(zakatCalc.pay)}
              </span>
            </div>
            <div className="flex items-center justify-between gap-4 py-3">
              <label htmlFor="zakat-nisab" className="text-slate-600 dark:text-slate-300">
                {t.zakatNisab}
              </label>
              <NumericInput
                id="zakat-nisab"
                language={settings.language}
                value={nisab}
                onValueChange={setNisab}
                className="w-36 px-3 py-1.5 text-right text-sm font-mono tabular-nums rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-[#00ed64] classic:focus:border-[#f85606] focus:outline-none"
              />
            </div>
          </div>

          <div
            className={`rounded-2xl border p-5 space-y-2 ${
              zakatCalc.eligible ? 'amanah-card-emerald' : 'amanah-card-amber'
            }`}
          >
            <div className="flex items-baseline justify-between gap-3">
              <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                {t.zakatNetWealth}
              </span>
              <span className="text-base font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100">
                {money(zakatCalc.netWealth)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-3 pt-2 border-t border-black/10 dark:border-white/10">
              <span className="text-sm font-bold text-slate-900 dark:text-white">
                {t.zakatPayableAmount}
              </span>
              <span className="font-mono text-[28px] font-semibold tabular-nums tracking-[-0.03em] text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00]">
                {money(zakatCalc.due)}
              </span>
            </div>
            <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300 classic:text-[#9e3000]">
              {zakatCalc.eligible ? t.zakatEligible : t.zakatNotEligible}
            </p>
          </div>

          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t.zakatDisclaimer}
          </p>
        </div>
      )}
    </div>
  );
}
