'use client';

import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Scale, Trash2, Wallet, X } from 'lucide-react';
import type { AppSettings, WalletBalance } from '../types';
import { COPY, translateAccount } from '../lib/i18n';
import { formatMoney, getCurrencySymbol } from '../lib/format';
import {
  buildBalanceMap,
  computeNetWorthBreakdown,
  getWalletMeta,
  MAX_ACCOUNTS,
  WALLET_PRESET_GROUPS,
} from '../lib/wallets';
import { formatDigitsForLanguage } from '../lib/digits';
import { NumericInput } from './NumericInput';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';

export interface WalletAdjustment {
  account: string;
  currentBalance: number;
  targetBalance: number;
  delta: number;
}

interface WalletManagerModalProps {
  open: boolean;
  settings: AppSettings;
  walletBalances: WalletBalance[];
  debtTotals?: { totalLent: number; totalBorrowed: number; net: number };
  privacyMode?: boolean;
  onClose: () => void;
  onSave: (payload: {
    accounts: string[];
    adjustments: WalletAdjustment[];
  }) => Promise<void>;
}

function formatPlainValue(value: number): string {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2).replace(/\.?0+$/, '');
}

export function WalletManagerModal({
  open,
  settings,
  walletBalances,
  debtTotals = { totalLent: 0, totalBorrowed: 0, net: 0 },
  privacyMode = false,
  onClose,
  onSave,
}: WalletManagerModalProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const symbol = getCurrencySymbol(settings.currency);

  const [mounted, setMounted] = useState(false);
  const [draftAccounts, setDraftAccounts] = useState<string[]>([]);
  const [draftBalances, setDraftBalances] = useState<Record<string, string>>({});
  const [newName, setNewName] = useState('');
  const [newBalance, setNewBalance] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMounted(true);
  }, []);

  const currentBalanceMap = useMemo(
    () => buildBalanceMap(walletBalances),
    [walletBalances]
  );

  useEffect(() => {
    if (!open) return;
    const list = [...settings.accounts];
    const map: Record<string, string> = {};
    for (const acc of list) {
      map[acc] = formatPlainValue(currentBalanceMap.get(acc) ?? 0);
    }
    setDraftAccounts(list);
    setDraftBalances(map);
    setNewName('');
    setNewBalance('');
    setError('');
  }, [open, settings.accounts, currentBalanceMap]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [open, onClose]);

  const draftWalletObjects = useMemo<WalletBalance[]>(() => {
    return draftAccounts.map((acc) => {
      const raw = draftBalances[acc];
      const num = raw === '' || raw === '-' ? 0 : Number(raw);
      return {
        account: acc,
        balance: Number.isFinite(num) ? Math.round(num * 100) / 100 : 0,
        income: 0,
        expense: 0,
        transferIn: 0,
        transferOut: 0,
        count: 0,
      };
    });
  }, [draftAccounts, draftBalances]);

  const currentTotalLiquid = useMemo(
    () => walletBalances.reduce((s, w) => s + w.balance, 0),
    [walletBalances]
  );

  const previewNetWorth = useMemo(
    () => computeNetWorthBreakdown(draftWalletObjects, debtTotals),
    [draftWalletObjects, debtTotals]
  );

  const netDelta = Math.round((previewNetWorth.totalLiquid - currentTotalLiquid) * 100) / 100;

  const pendingAdjustments = useMemo<WalletAdjustment[]>(() => {
    const list: WalletAdjustment[] = [];
    for (const acc of draftAccounts) {
      const raw = draftBalances[acc];
      if (raw === '' || raw === '-') continue;
      const target = Number(raw);
      if (!Number.isFinite(target)) continue;
      const roundedTarget = Math.round(target * 100) / 100;
      const current = Math.round((currentBalanceMap.get(acc) ?? 0) * 100) / 100;
      const delta = Math.round((roundedTarget - current) * 100) / 100;
      if (Math.abs(delta) >= 0.01) {
        list.push({
          account: acc,
          currentBalance: current,
          targetBalance: roundedTarget,
          delta,
        });
      }
    }
    return list;
  }, [draftAccounts, draftBalances, currentBalanceMap]);

  const accountsChanged = useMemo(() => {
    if (draftAccounts.length !== settings.accounts.length) return true;
    return draftAccounts.some((acc, idx) => acc !== settings.accounts[idx]);
  }, [draftAccounts, settings.accounts]);

  const hasChanges = accountsChanged || pendingAdjustments.length > 0;

  const { backdropRef, sheetRef, handleProps, sheetProps } = useSwipeToDismiss({
    isOpen: open,
    onClose,
    disabled: saving,
  });

  if (!mounted || !open) return null;

  const money = (amount: number, signed = false) =>
    privacyMode
      ? '•••••'
      : formatMoney(amount, settings.currency, {
          signed,
          decimals: Math.abs(amount) % 1 === 0 ? 0 : 2,
        });

  const addSource = (rawName: string, initialBalStr?: string) => {
    setError('');
    const trimmed = rawName.trim().slice(0, 64);
    if (!trimmed) return;
    if (draftAccounts.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setError(
        bn
          ? 'এই সোর্সটি ইতিমধ্যে যোগ করা আছে।'
          : 'This money source is already in your list.'
      );
      return;
    }
    if (draftAccounts.length >= MAX_ACCOUNTS) {
      setError(
        bn
          ? `সর্বোচ্চ ${formatDigitsForLanguage(MAX_ACCOUNTS, 'bn')}টি সোর্স যোগ করা যাবে।`
          : `You can add up to ${MAX_ACCOUNTS} sources.`
      );
      return;
    }
    const existingBal = currentBalanceMap.get(trimmed) ?? 0;
    const initStr =
      initialBalStr && initialBalStr.trim() !== '' && initialBalStr.trim() !== '-'
        ? initialBalStr.trim()
        : formatPlainValue(existingBal);
    setDraftAccounts((prev) => [...prev, trimmed]);
    setDraftBalances((prev) => ({ ...prev, [trimmed]: initStr }));
    setNewName('');
    setNewBalance('');
  };

  const removeSource = (name: string) => {
    if (draftAccounts.length <= 1) return;
    setDraftAccounts((prev) => prev.filter((a) => a !== name));
    setDraftBalances((prev) => {
      const next = { ...prev };
      delete next[name];
      return next;
    });
  };

  const handleSave = async () => {
    setError('');
    if (draftAccounts.length === 0) {
      setError(bn ? 'কমপক্ষে একটি সোর্স রাখতে হবে।' : 'Keep at least one money source.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        accounts: draftAccounts,
        adjustments: pendingAdjustments,
      });
      onClose();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
            ? 'ব্যালেন্স সংরক্ষণ করা যায়নি।'
            : 'Failed to save wallet balances.'
      );
    } finally {
      setSaving(false);
    }
  };

  return createPortal(
    <div
      ref={backdropRef}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/60 p-0 sm:p-4 animate-backdrop-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !saving) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="wallet-manager-title"
    >
      <div
        ref={sheetRef}
        {...sheetProps}
        className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/90 dark:border-[#163948] surface-elevated overflow-hidden pb-safe animate-sheet-up sm:animate-modal-in"
      >
        <div {...handleProps} className="touch-none shrink-0">
          <div
            className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden"
            aria-hidden="true"
          />

          {/* Header */}
          <div className="flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-slate-200/80 dark:border-[#163948]">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 classic:bg-[#fff5ef] border border-emerald-200/70 dark:border-emerald-800/60 classic:border-[#f85606]/30 text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606] flex items-center justify-center shrink-0">
                <Wallet className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h2
                  id="wallet-manager-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100 truncate"
                >
                  {bn ? 'টাকার সোর্স ও বর্তমান ব্যালেন্স' : 'Money Sources & Live Balances'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {bn
                    ? 'কোথায় এখন কত টাকা আছে সেট করুন — লেনদেনের ড্রপডাউনে লাইভ দেখাবে'
                    : 'Set where your money lives now — synced live to all dropdowns'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors cursor-pointer shrink-0"
              aria-label={t.close}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Live Totals Summary Bar */}
        <div className="px-5 sm:px-6 py-3.5 bg-emerald-50/55 dark:bg-[#001118]/75 classic:bg-[#eff0f5] border-b border-slate-200/70 dark:border-[#163948] shrink-0">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {bn ? 'মোট হাতে ও অ্যাকাউন্টে' : 'Total Liquid Balance'}
              </p>
              <p
                className={`text-lg font-mono tabular-nums font-bold truncate ${
                  previewNetWorth.totalLiquid < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-emerald-800 dark:text-[#00ed64] classic:text-[#f85606]'
                }`}
              >
                {money(previewNetWorth.totalLiquid)}
              </p>
            </div>
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                {bn ? 'নেট সম্পদ (দেনা-পাওনাসহ)' : 'Net Worth (incl. Debts)'}
              </p>
              <p
                className={`text-lg font-mono tabular-nums font-bold truncate ${
                  previewNetWorth.netWorth < 0
                    ? 'text-rose-600 dark:text-rose-400'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {money(previewNetWorth.netWorth)}
              </p>
            </div>
            <div className="col-span-2 sm:col-span-1 flex sm:flex-col items-center sm:items-end justify-between sm:justify-center gap-1 min-w-0">
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                {bn ? 'সমন্বয় পরিবর্তন' : 'Net Adjustment'}
              </span>
              <span
                className={`text-sm font-mono tabular-nums font-semibold ${
                  Math.abs(netDelta) < 0.01
                    ? 'text-slate-400 dark:text-slate-500'
                    : netDelta > 0
                      ? 'text-emerald-700 dark:text-emerald-400'
                      : 'text-rose-600 dark:text-rose-400'
                }`}
              >
                {Math.abs(netDelta) < 0.01 ? '0' : money(netDelta, true)}
              </span>
            </div>
          </div>
          {(previewNetWorth.receivables > 0 || previewNetWorth.payables > 0) && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 pt-2 border-t border-emerald-200/50 dark:border-[#163948] text-[11px] text-slate-600 dark:text-slate-400">
              <span>
                {bn ? 'পাওনা (+):' : 'Receivable (+):'}{' '}
                <strong className="font-mono tabular-nums text-emerald-700 dark:text-emerald-400">
                  {money(previewNetWorth.receivables)}
                </strong>
              </span>
              <span>
                {bn ? 'দেনা (−):' : 'Payable (−):'}{' '}
                <strong className="font-mono tabular-nums text-rose-600 dark:text-rose-400">
                  {money(previewNetWorth.payables)}
                </strong>
              </span>
            </div>
          )}
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-5 sm:p-6 space-y-6">
          {/* Active Sources & Editable Current Balances */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                {bn ? 'আপনার সোর্সসমূহ' : 'Your Sources'} (
                {formatDigitsForLanguage(draftAccounts.length, settings.language)}/
                {formatDigitsForLanguage(MAX_ACCOUNTS, settings.language)})
              </h3>
              <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                <Scale className="w-3 h-3" />
                {bn ? 'পরিবর্তনগুলো আয়/ব্যয়ে যোগ হবে না' : 'Adjustments won’t inflate charts'}
              </span>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#163948] rounded-2xl border border-slate-200/80 dark:border-[#163948] bg-white dark:bg-[#001118]/45 overflow-hidden">
              {draftAccounts.map((acc) => {
                const meta = getWalletMeta(acc);
                const Icon = meta.icon;
                const currentBal = Math.round((currentBalanceMap.get(acc) ?? 0) * 100) / 100;
                const rawVal = draftBalances[acc] ?? '0';
                const parsedVal =
                  rawVal === '' || rawVal === '-' ? 0 : Number(rawVal);
                const safeVal = Number.isFinite(parsedVal)
                  ? Math.round(parsedVal * 100) / 100
                  : 0;
                const delta = Math.round((safeVal - currentBal) * 100) / 100;
                const isNew = !currentBalanceMap.has(acc) && !settings.accounts.includes(acc);

                return (
                  <div
                    key={acc}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 px-3.5 sm:px-4 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.bgSoft}`}
                      >
                        <Icon className={`w-4 h-4 ${meta.accent}`} />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                            {translateAccount(acc, settings.language)}
                          </p>
                          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#082b39] text-slate-500 dark:text-slate-400 shrink-0">
                            {bn ? meta.labelBn : meta.labelEn}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                          {isNew ? (
                            <span className="text-emerald-700 dark:text-emerald-400 font-medium">
                              {bn ? 'নতুন সোর্স' : 'New source'}
                            </span>
                          ) : (
                            <span className="font-mono tabular-nums">
                              {bn ? 'আগের:' : 'Prev:'} {money(currentBal)}
                            </span>
                          )}
                          {Math.abs(delta) >= 0.01 && (
                            <span
                              className={`font-mono tabular-nums font-semibold ${
                                delta > 0
                                  ? 'text-emerald-700 dark:text-emerald-400'
                                  : 'text-rose-600 dark:text-rose-400'
                              }`}
                            >
                              ({money(delta, true)})
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 sm:w-52">
                      <div className="relative flex-1 min-w-0">
                        <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 dark:text-slate-500 pointer-events-none">
                          {symbol}
                        </span>
                        <NumericInput
                          language={settings.language}
                          allowNegative
                          value={rawVal}
                          onValueChange={(next) =>
                            setDraftBalances((prev) => ({ ...prev, [acc]: next }))
                          }
                          ariaLabel={`${translateAccount(acc, settings.language)} ${bn ? 'ব্যালেন্স' : 'balance'}`}
                          placeholder="0"
                          className="w-full min-h-[40px] pl-7 pr-3 py-1.5 text-sm font-mono tabular-nums font-semibold rounded-xl bg-slate-50 dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 classic:focus:border-[#f85606] focus:outline-none text-right"
                        />
                      </div>
                      {draftAccounts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeSource(acc)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
                          aria-label={t.delete}
                          title={t.delete}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Add Custom Source */}
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-[#2b586b] bg-slate-50/70 dark:bg-[#001118]/40 p-4 space-y-4">
            <div className="space-y-2.5">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-300">
                {bn ? 'নতুন টাকার সোর্স যোগ করুন' : 'Add a New Money Source'}
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                <input
                  type="text"
                  maxLength={64}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder={
                    bn
                      ? 'যেমন: হাতের মানিব্যাগ, ব্র্যাক ব্যাংক, বিকাশ'
                      : 'e.g. Hand Wallet, BRAC Bank, Office Cash'
                  }
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSource(newName, newBalance);
                    }
                  }}
                  className="sm:col-span-6 min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-white dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                />
                <div className="relative sm:col-span-4">
                  <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-mono text-slate-400 pointer-events-none">
                    {symbol}
                  </span>
                  <NumericInput
                    language={settings.language}
                    allowNegative
                    value={newBalance}
                    onValueChange={setNewBalance}
                    placeholder={bn ? 'বর্তমান টাকা' : 'Current balance'}
                    className="w-full min-h-[42px] pl-7 pr-3 py-2 text-sm font-mono tabular-nums rounded-xl bg-white dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => addSource(newName, newBalance)}
                  disabled={!newName.trim() || draftAccounts.length >= MAX_ACCOUNTS}
                  className="sm:col-span-2 inline-flex items-center justify-center gap-1 min-h-[42px] px-3 py-2 text-xs font-bold text-white dark:text-[#001118] classic:text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors cursor-pointer disabled:opacity-45 whitespace-nowrap"
                >
                  <Plus className="w-4 h-4" />
                  {t.addButton}
                </button>
              </div>
            </div>

            {/* Logical Quick Presets */}
            <div className="space-y-3 pt-2 border-t border-slate-200/70 dark:border-[#163948]">
              {WALLET_PRESET_GROUPS.map((group) => {
                const available = group.items.filter(
                  (item) =>
                    !draftAccounts.some((a) => a.toLowerCase() === item.toLowerCase())
                );
                if (available.length === 0) return null;
                return (
                  <div key={group.kind} className="space-y-1.5">
                    <p className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                      {bn ? group.labelBn : group.labelEn}
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {available.map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          disabled={draftAccounts.length >= MAX_ACCOUNTS}
                          onClick={() => addSource(preset)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#163948] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 hover:border-emerald-500/60 dark:hover:border-emerald-400/60 hover:text-emerald-800 dark:hover:text-[#00ed64] classic:hover:border-[#f85606]/60 classic:hover:text-[#f85606] transition-colors cursor-pointer disabled:opacity-40"
                        >
                          <Plus className="w-3 h-3 shrink-0" />
                          <span>{translateAccount(preset, settings.language)}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {error && (
            <p className="text-sm text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl px-4 py-2.5">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 sm:px-6 py-3.5 border-t border-slate-200/80 dark:border-[#163948] bg-white dark:bg-[#001e2b] shrink-0">
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {pendingAdjustments.length > 0
              ? bn
                ? `${formatDigitsForLanguage(pendingAdjustments.length, 'bn')}টি ব্যালেন্স সমন্বয় সংরক্ষণ হবে`
                : `${pendingAdjustments.length} balance adjustment${pendingAdjustments.length === 1 ? '' : 's'} will be saved`
              : bn
                ? 'যে কোনো সোর্সের বর্তমান টাকা লিখে সেভ করুন'
                : 'Edit any source balance or add a new place'}
          </p>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="min-h-[40px] px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-xl transition-colors cursor-pointer"
            >
              {t.cancel}
            </button>
            <button
              type="button"
              disabled={saving || !hasChanges}
              onClick={() => void handleSave()}
              className="min-h-[40px] px-5 py-2 text-sm font-bold text-white dark:text-[#001118] classic:text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors cursor-pointer disabled:opacity-45"
            >
              {saving ? (bn ? 'সংরক্ষণ হচ্ছে...' : 'Saving...') : t.save}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
