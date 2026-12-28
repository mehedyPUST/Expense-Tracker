'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, Check, Edit3, PlusCircle, X } from 'lucide-react';
import type { AppSettings, RecurringRule, Transaction } from '../types';
import { translateAccount, translateCategory } from '../lib/i18n';
import { formatMoney, formatShortDate } from '../lib/format';
import type { DuplicateTxCandidate, DuplicateTxResult } from '../lib/duplicates';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';

interface DuplicateAlertModalProps {
  open: boolean;
  settings: AppSettings;
  privacyMode?: boolean;
  // Transaction duplicate mode
  candidate?: DuplicateTxCandidate | null;
  result?: DuplicateTxResult | null;
  // Recurring rule duplicate mode
  recurringCandidate?: {
    title: string;
    amount: number;
    type: 'expense' | 'income';
    category: string;
    account: string;
    frequency: RecurringRule['frequency'];
  } | null;
  recurringMatches?: RecurringRule[];
  submitting?: boolean;
  onCancel: () => void;
  onModify: () => void;
  onForceAdd: () => void;
}

export function DuplicateAlertModal({
  open,
  settings,
  privacyMode = false,
  candidate,
  result,
  recurringCandidate,
  recurringMatches = [],
  submitting = false,
  onCancel,
  onModify,
  onForceAdd,
}: DuplicateAlertModalProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !submitting) onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, submitting, onCancel]);

  const { backdropRef, sheetRef, handleProps, sheetProps } = useSwipeToDismiss({
    isOpen: open,
    onClose: onCancel,
    disabled: submitting,
  });

  if (!mounted || !open) return null;

  const isRecurringMode = Boolean(recurringCandidate && recurringMatches.length > 0);
  if (!isRecurringMode && (!candidate || !result)) return null;

  const bn = settings.language === 'bn';
  const isExact = !isRecurringMode && result?.severity === 'exact';
  const money = (amount: number) =>
    privacyMode
      ? '•••••'
      : formatMoney(amount, settings.currency, {
          decimals: Math.abs(amount) % 1 === 0 ? 0 : 2,
        });

  const freqLabel = (f: RecurringRule['frequency']) =>
    f === 'weekly'
      ? bn
        ? 'সাপ্তাহিক'
        : 'Weekly'
      : f === 'yearly'
        ? bn
          ? 'বার্ষিক'
          : 'Yearly'
        : bn
          ? 'মাসিক'
          : 'Monthly';

  const heading = isRecurringMode
    ? bn
      ? 'একই নিয়মিত বিল আগে থেকেই আছে'
      : 'Similar Recurring Rule Exists'
    : isExact
      ? bn
        ? 'ডুপ্লিকেট লেনদেন সতর্কতা!'
        : 'Duplicate Entry Detected'
      : bn
        ? 'সম্ভাব্য ডুপ্লিকেট লেনদেন'
        : 'Possible Duplicate Entry';

  const reasonText = isRecurringMode
    ? bn
      ? 'একই নাম বা একই ধরন, পরিমাণ ও ফ্রিকোয়েন্সির একটি নিয়ম ইতিমধ্যে সেভ করা আছে।'
      : 'A recurring schedule with the same name or matching amount and frequency already exists.'
    : bn
      ? result!.reasonBn
      : result!.reasonEn;

  const txMatches = result?.matches ?? [];
  const visibleTxMatches = txMatches.slice(0, 3);
  const hiddenTxCount = Math.max(0, txMatches.length - visibleTxMatches.length);

  return createPortal(
    <div
      ref={backdropRef}
      className="fixed inset-0 z-[85] flex items-end sm:items-center justify-center bg-slate-950/65 p-0 sm:p-4 animate-backdrop-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !submitting) onCancel();
      }}
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="dup-alert-title"
    >
      <div
        ref={sheetRef}
        {...sheetProps}
        className="w-full max-w-md rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/90 dark:border-[#163948] surface-elevated overflow-hidden pb-safe animate-sheet-up sm:animate-modal-in"
      >
        <div {...handleProps} className="touch-none shrink-0">
          <div
            className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden"
            aria-hidden="true"
          />

          {/* Header */}
          <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3.5 border-b border-slate-100 dark:border-[#163948]">
            <div className="flex items-start gap-3 min-w-0">
              <span
                className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${
                  isExact
                    ? 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800/70 text-rose-600 dark:text-rose-400'
                    : 'bg-amber-50 dark:bg-amber-950/50 border-amber-200 dark:border-amber-800/70 text-amber-600 dark:text-amber-400'
                }`}
              >
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="min-w-0">
                <h2
                  id="dup-alert-title"
                  className="text-base font-bold text-slate-900 dark:text-slate-100"
                >
                  {heading}
                </h2>
                <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                  {reasonText}
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-[#082b39] cursor-pointer shrink-0"
              aria-label={bn ? 'বন্ধ করুন' : 'Close'}
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-3.5 max-h-[55dvh] overflow-y-auto overscroll-contain">
          {/* Trying to add */}
          <div className="rounded-xl bg-slate-50 dark:bg-[#001118]/70 border border-slate-200/80 dark:border-[#163948] p-3 space-y-1">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {bn ? 'আপনি যা যোগ করতে চাচ্ছেন' : 'New Entry You’re Adding'}
            </p>
            {isRecurringMode && recurringCandidate ? (
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {recurringCandidate.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {translateCategory(recurringCandidate.category, settings.language)} ·{' '}
                    {translateAccount(recurringCandidate.account, settings.language)} ·{' '}
                    {freqLabel(recurringCandidate.frequency)}
                  </p>
                </div>
                <span className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 shrink-0">
                  {money(recurringCandidate.amount)}
                </span>
              </div>
            ) : candidate ? (
              <div className="flex items-baseline justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {candidate.title}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                    {candidate.type === 'transfer' && candidate.toAccount
                      ? `${translateAccount(candidate.account, settings.language)} → ${translateAccount(candidate.toAccount, settings.language)}`
                      : translateAccount(candidate.account, settings.language)}{' '}
                    ·{' '}
                    <span className="font-mono tabular-nums">
                      {formatShortDate(candidate.date, settings.language)}
                    </span>
                  </p>
                </div>
                <span className="text-sm font-mono tabular-nums font-bold text-slate-900 dark:text-slate-100 shrink-0">
                  {money(candidate.amount)}
                </span>
              </div>
            ) : null}
          </div>

          {/* Existing matching entries */}
          <div className="space-y-1.5">
            <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              {bn ? 'ইতিমধ্যে সংরক্ষিত মিল থাকা এন্ট্রি' : 'Existing Matching Entry'}
            </p>
            <div className="divide-y divide-slate-100 dark:divide-[#163948] rounded-xl border border-amber-200/80 dark:border-amber-800/50 bg-amber-50/40 dark:bg-amber-950/20 overflow-hidden">
              {isRecurringMode
                ? recurringMatches.slice(0, 3).map((r) => (
                    <div key={r.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {r.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {translateAccount(r.account, settings.language)} · {freqLabel(r.frequency)} ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatShortDate(r.nextDueDate, settings.language)}
                          </span>
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                        {money(r.amount)}
                      </span>
                    </div>
                  ))
                : visibleTxMatches.map((tx) => (
                    <div key={tx.id} className="flex items-center justify-between gap-2 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {tx.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                          {translateCategory(tx.category, settings.language)} ·{' '}
                          {tx.type === 'transfer' && tx.toAccount
                            ? `${translateAccount(tx.account, settings.language)} → ${translateAccount(tx.toAccount, settings.language)}`
                            : translateAccount(tx.account, settings.language)}{' '}
                          ·{' '}
                          <span className="font-mono tabular-nums">
                            {formatShortDate(tx.date, settings.language)}
                          </span>
                        </p>
                      </div>
                      <span className="text-xs font-mono tabular-nums font-semibold text-slate-800 dark:text-slate-200 shrink-0">
                        {money(tx.amount)}
                      </span>
                    </div>
                  ))}
            </div>
            {!isRecurringMode && hiddenTxCount > 0 && (
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {bn ? `এবং আরও ${hiddenTxCount}টি মিল পাওয়া গেছে।` : `Plus ${hiddenTxCount} more matching entry.`}
              </p>
            )}
          </div>
        </div>

        {/* 3 Clear User Actions */}
        <div className="px-5 py-4 border-t border-slate-100 dark:border-[#163948] flex flex-col gap-2 bg-slate-50/50 dark:bg-[#001118]/40">
          <button
            type="button"
            disabled={submitting}
            onClick={onModify}
            className="w-full inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 text-sm font-bold text-white dark:text-[#001118] classic:text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
          >
            <Edit3 className="w-4 h-4" />
            {bn ? 'পরিবর্তন করে যোগ করুন' : 'Modify & Add'}
          </button>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onCancel}
              className="inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 bg-white dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] hover:bg-slate-100 dark:hover:bg-[#082b39] rounded-xl transition-colors cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5" />
              {bn ? 'বুঝেছি, বাতিল' : 'Acknowledge & Cancel'}
            </button>
            <button
              type="button"
              disabled={submitting}
              onClick={onForceAdd}
              className={`inline-flex items-center justify-center gap-1.5 min-h-[40px] px-3 py-2 text-xs sm:text-sm font-semibold rounded-xl border transition-colors cursor-pointer disabled:opacity-50 ${
                isExact
                  ? 'border-rose-200 dark:border-rose-800/80 bg-rose-50 dark:bg-rose-950/45 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/75'
                  : 'border-amber-200 dark:border-amber-800/80 bg-amber-50 dark:bg-amber-950/45 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/75'
              }`}
            >
              <PlusCircle className="w-3.5 h-3.5" />
              {submitting
                ? bn
                  ? 'যোগ হচ্ছে...'
                  : 'Adding...'
                : bn
                  ? 'তবুও যোগ করুন'
                  : 'Add Duplicate Anyway'}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
