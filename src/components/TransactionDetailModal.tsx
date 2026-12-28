'use client';

import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Calendar,
  Clock,
  Copy,
  FileText,
  Pencil,
  Tag,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import type { AppSettings, Transaction } from '../types';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { formatDateTimeDDMMYYYY, formatMoney, formatShortDate } from '../lib/format';
import { CategoryIcon } from './CategoryIcon';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';

interface TransactionDetailModalProps {
  tx: Transaction | null;
  settings: AppSettings;
  privacyMode?: boolean;
  onClose: () => void;
  onEdit: (tx: Transaction) => void;
  onDuplicate?: (tx: Transaction) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}

export function TransactionDetailModal({
  tx,
  settings,
  privacyMode = false,
  onClose,
  onEdit,
  onDuplicate,
  onDelete,
}: TransactionDetailModalProps) {
  const [busy, setBusy] = useState<'dup' | 'del' | null>(null);

  useEffect(() => {
    if (!tx) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [tx, onClose]);

  useEffect(() => {
    setBusy(null);
  }, [tx?.id]);

  useEffect(() => {
    if (!tx) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, [tx]);

  const { backdropRef, sheetRef, handleProps, sheetProps } = useSwipeToDismiss({
    isOpen: Boolean(tx),
    onClose,
    disabled: busy !== null,
  });

  if (!tx || typeof document === 'undefined') return null;

  const bn = settings.language === 'bn';
  const t = COPY[settings.language];

  const typeLabel =
    tx.type === 'income' ? t.income : tx.type === 'transfer' ? t.transfer : t.expense;

  const formattedAmount = privacyMode
    ? '•••••'
    : tx.type === 'transfer'
      ? formatMoney(tx.amount, settings.currency)
      : formatMoney(tx.type === 'income' ? tx.amount : -tx.amount, settings.currency, {
          signed: true,
        });

  const amountTone =
    tx.type === 'income'
      ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#c43c00]'
      : tx.type === 'transfer'
        ? 'text-teal-700 dark:text-teal-300 classic:text-[#c43c00]'
        : 'text-rose-600 dark:text-rose-400';

  const heroSurface =
    tx.type === 'income'
      ? 'bg-emerald-50/70 dark:bg-emerald-950/35 classic:bg-[#fff5ef] border-emerald-200/60 dark:border-emerald-800/50 classic:border-[#ffd8c2]'
      : tx.type === 'transfer'
        ? 'bg-teal-50/70 dark:bg-teal-950/35 classic:bg-[#fff5ef] border-teal-200/60 dark:border-teal-800/50 classic:border-[#ffd8c2]'
        : 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-200/60 dark:border-rose-900/50';

  const showUpdated = (() => {
    if (!tx.updatedAt || !tx.createdAt) return false;
    const c = new Date(tx.createdAt).getTime();
    const u = new Date(tx.updatedAt).getTime();
    return Number.isFinite(c) && Number.isFinite(u) && Math.abs(u - c) > 60_000;
  })();

  const handleDuplicate = async () => {
    if (!onDuplicate || busy) return;
    setBusy('dup');
    try {
      await onDuplicate(tx);
      onClose();
    } finally {
      setBusy(null);
    }
  };

  const handleDelete = async () => {
    if (busy) return;
    setBusy('del');
    try {
      await onDelete(tx.id);
      onClose();
    } finally {
      setBusy(null);
    }
  };

  return createPortal(
    <div
      ref={backdropRef}
      className="fixed inset-0 z-[70] flex items-end sm:items-center justify-center bg-slate-950/55 p-0 sm:p-4 animate-backdrop-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="tx-detail-title"
    >
      <div
        ref={sheetRef}
        {...sheetProps}
        className="w-full max-w-md max-h-[90dvh] flex flex-col rounded-t-3xl sm:rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200/90 dark:border-[#163948] surface-elevated overflow-hidden pb-safe animate-sheet-up sm:animate-modal-in"
      >
        <div {...handleProps} className="touch-none shrink-0">
          <div
            className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-700 mx-auto mt-2.5 sm:hidden"
            aria-hidden="true"
          />

          {/* Header */}
          <div className="flex items-start justify-between gap-3 px-5 pt-4 pb-3 border-b border-slate-100 dark:border-[#163948]/80">
            <div className="flex items-center gap-3 min-w-0">
              <CategoryIcon category={tx.category} size="md" />
              <div className="min-w-0">
                <h2
                  id="tx-detail-title"
                  className="text-[15.5px] font-semibold text-slate-900 dark:text-slate-50 leading-[1.4] break-words"
                >
                  {tx.title}
                </h2>
                <p className="text-[12px] font-medium text-slate-500 dark:text-slate-400 leading-[1.45] mt-0.5">
                  {typeLabel}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors shrink-0 cursor-pointer"
            >
              <X className="w-4.5 h-4.5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="px-5 py-4 space-y-4 overflow-y-auto overscroll-contain">
          {/* Amount Summary */}
          <div
            className={`rounded-xl border px-4 py-3.5 flex flex-col items-center justify-center text-center gap-1 ${heroSurface}`}
          >
            <span
              className={`text-[28px] sm:text-[32px] font-mono tabular-nums font-semibold tracking-[-0.03em] leading-[1.2] ${amountTone}`}
            >
              {formattedAmount}
            </span>
            <span className="text-[12.5px] font-medium text-slate-600 dark:text-slate-300 leading-[1.45]">
              {translateCategory(tx.category, settings.language)}
            </span>
          </div>

          {/* Detail Rows */}
          <dl className="divide-y divide-slate-100 dark:divide-[#163948]/70 text-[13.5px]">
            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 shrink-0 leading-[1.5]">
                <Tag className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
                <span>{bn ? 'ক্যাটাগরি' : 'Category'}</span>
              </dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100 text-right leading-[1.5]">
                {translateCategory(tx.category, settings.language)}
              </dd>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 shrink-0 leading-[1.5]">
                <Wallet className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
                <span>{tx.type === 'transfer' ? (bn ? 'ট্রান্সফার পথ' : 'Transfer') : (bn ? 'অ্যাকাউন্ট' : 'Account')}</span>
              </dt>
              <dd className="font-medium text-slate-900 dark:text-slate-100 text-right leading-[1.5]">
                {tx.type === 'transfer' && tx.toAccount ? (
                  <span className="inline-flex items-center flex-wrap justify-end gap-1.5">
                    <span>{translateAccount(tx.account, settings.language)}</span>
                    <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span>{translateAccount(tx.toAccount, settings.language)}</span>
                  </span>
                ) : (
                  translateAccount(tx.account, settings.language)
                )}
              </dd>
            </div>

            <div className="py-2.5 flex items-center justify-between gap-4">
              <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 shrink-0 leading-[1.5]">
                <Calendar className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
                <span>{bn ? 'তারিখ' : 'Date'}</span>
              </dt>
              <dd className="font-mono tabular-nums font-medium text-slate-900 dark:text-slate-100 text-right">
                {formatShortDate(tx.date, settings.language)}
              </dd>
            </div>

            {tx.note && tx.note.trim().length > 0 && (
              <div className="py-2.5 flex flex-col gap-1.5">
                <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 leading-[1.5]">
                  <FileText className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
                  <span>{bn ? 'নোট' : 'Note'}</span>
                </dt>
                <dd className="rounded-lg bg-slate-50 dark:bg-[#082b39]/70 classic:bg-[#f5f5f5] border border-slate-200/70 dark:border-[#163948] px-3 py-2 text-[13px] text-slate-700 dark:text-slate-200 whitespace-pre-wrap break-words leading-[1.55]">
                  {tx.note}
                </dd>
              </div>
            )}

            {tx.createdAt && (
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 shrink-0 leading-[1.5]">
                  <Clock className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
                  <span>{bn ? 'যোগ করা হয়েছে' : 'Created'}</span>
                </dt>
                <dd className="font-mono tabular-nums text-[12px] text-slate-500 dark:text-slate-400 text-right">
                  {formatDateTimeDDMMYYYY(tx.createdAt)}
                </dd>
              </div>
            )}

            {showUpdated && (
              <div className="py-2.5 flex items-center justify-between gap-4">
                <dt className="inline-flex items-center gap-2 text-slate-500 dark:text-slate-400 shrink-0 leading-[1.5]">
                  <Clock className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
                  <span>{bn ? 'সর্বশেষ আপডেট' : 'Updated'}</span>
                </dt>
                <dd className="font-mono tabular-nums text-[12px] text-slate-500 dark:text-slate-400 text-right">
                  {formatDateTimeDDMMYYYY(tx.updatedAt)}
                </dd>
              </div>
            )}
          </dl>
        </div>

        {/* Footer Actions */}
        <div className="flex items-center justify-between gap-2 px-5 py-3.5 bg-slate-50/70 dark:bg-[#001118]/50 classic:bg-[#f5f5f5]/80 border-t border-slate-100 dark:border-[#163948]/80">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDelete()}
              disabled={busy !== null}
              aria-label={t.delete}
              className="inline-flex items-center justify-center gap-1.5 h-9 px-3 rounded-lg border border-rose-200 dark:border-rose-900/60 bg-white dark:bg-[#082b39] text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-[12.5px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>{t.delete}</span>
            </button>
            {onDuplicate && (
              <button
                type="button"
                onClick={() => void handleDuplicate()}
                disabled={busy !== null}
                aria-label={t.duplicateEntry}
                title={t.duplicateEntry}
                className="inline-flex items-center justify-center gap-1.5 h-9 px-2.5 rounded-lg border border-slate-200 dark:border-[#1c4657] bg-white dark:bg-[#082b39] text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:border-slate-300 dark:hover:border-[#2b586b] text-[12.5px] font-medium transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 shrink-0" />
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const target = tx;
              onClose();
              onEdit(target);
            }}
            disabled={busy !== null}
            className="inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 dark:bg-[#00ed64] dark:hover:bg-[#71f6a8] classic:bg-[#f85606] classic:hover:bg-[#e04800] text-white dark:text-[#001118] classic:text-white text-[13px] font-semibold shadow-xs active:scale-[0.98] transition-all disabled:opacity-50 cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5 shrink-0" />
            <span>{t.edit}</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
