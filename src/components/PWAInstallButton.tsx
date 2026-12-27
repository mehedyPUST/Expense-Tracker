'use client';

import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Download,
  HardDrive,
  RefreshCw,
  Share,
  Smartphone,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { getOfflineMeta, subscribeOfflineMeta } from '../lib/offlineCache';

interface PWAInstallButtonProps {
  language: Language;
  variant: 'sidebar' | 'card';
  collapsed?: boolean;
  uid?: string | null;
}

export function PWAInstallButton({
  language,
  variant,
  collapsed = false,
  uid,
}: PWAInstallButtonProps) {
  const { isStandalone, isIOS, canPromptInstall, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);
  const [warming, setWarming] = useState(false);
  const [warmed, setWarmed] = useState(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [pendingChanges, setPendingChanges] = useState(0);
  const bn = language === 'bn';

  useEffect(() => {
    if (!uid) return;
    const meta = getOfflineMeta(uid);
    setLastSyncedAt(meta.lastSyncedAt);
    setPendingChanges(meta.pendingChanges);
    return subscribeOfflineMeta((next) => {
      setLastSyncedAt(next.lastSyncedAt);
      setPendingChanges(next.pendingChanges);
    });
  }, [uid]);

  const handleInstallClick = async () => {
    if (canPromptInstall) {
      await install();
      return;
    }
    setShowIOSGuide(true);
  };

  const handleWarmCache = async () => {
    setWarming(true);
    setWarmed(false);
    try {
      if ('serviceWorker' in navigator) {
        const reg = await navigator.serviceWorker.ready;
        reg.active?.postMessage({ type: 'WARM_CACHE' });
      }
      await new Promise((r) => setTimeout(r, 600));
      setWarmed(true);
    } finally {
      setWarming(false);
    }
  };

  const iosModal = showIOSGuide ? (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-slate-950/60 animate-backdrop-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setShowIOSGuide(false);
      }}
    >
      <div className="w-full max-w-sm rounded-2xl bg-white dark:bg-[#001e2b] border border-slate-200 dark:border-[#163948] p-5 surface-elevated animate-modal-in space-y-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-emerald-600/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center">
              <Smartphone className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                {bn ? 'Wafir অ্যাপ ইনস্টল করুন' : 'Install Wafir App'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isIOS
                  ? bn
                    ? 'iOS Safari নির্দেশিকা'
                    : 'iOS Safari instructions'
                  : bn
                    ? 'ব্রাউজার থেকে ইনস্টল করুন'
                    : 'Install from your browser'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowIOSGuide(false)}
            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-[#082b39] cursor-pointer"
            aria-label={bn ? 'বন্ধ করুন' : 'Close'}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <ol className="space-y-2.5 text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-emerald-600/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[11px]">
              1
            </span>
            <span>
              {isIOS ? (
                <>
                  {bn ? 'নিচে Safari-এর ' : 'Tap the '}
                  <Share className="w-3.5 h-3.5 inline mx-0.5 -mt-0.5" />
                  {bn ? ' Share বোতামে ট্যাপ করুন।' : ' Share button in Safari.'}
                </>
              ) : bn ? (
                'ব্রাউজারের অ্যাড্রেস বারের ইনস্টল আইকন বা মেনু (⋮) খুলুন।'
              ) : (
                'Open your browser menu (⋮) or click the install icon in the address bar.'
              )}
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-emerald-600/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[11px]">
              2
            </span>
            <span>
              {bn
                ? '"Add to Home Screen" বা "Install app" নির্বাচন করুন।'
                : 'Choose "Add to Home Screen" or "Install app".'}
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="w-5 h-5 rounded-full bg-emerald-600/10 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[11px]">
              3
            </span>
            <span>
              {bn
                ? 'এরপর ইন্টারনেট ছাড়াও Wafir সম্পূর্ণ অ্যাপ হিসেবে চলবে।'
                : 'Wafir will launch full-screen and work seamlessly offline.'}
            </span>
          </li>
        </ol>

        <button
          type="button"
          onClick={() => setShowIOSGuide(false)}
          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#001118] text-xs font-semibold cursor-pointer transition-colors"
        >
          {bn ? 'বুঝেছি' : 'Got it'}
        </button>
      </div>
    </div>
  ) : null;

  if (variant === 'sidebar') {
    if (isStandalone) return null;
    if (!canPromptInstall && !isIOS) return null;

    return (
      <>
        <button
          type="button"
          onClick={() => void handleInstallClick()}
          title={bn ? 'অ্যাপ ইনস্টল করুন' : 'Install App'}
          className={`w-full flex items-center justify-center gap-2 rounded-xl border border-emerald-600/25 dark:border-emerald-400/25 bg-emerald-50/80 dark:bg-emerald-950/40 classic:bg-[#fff5ef] text-emerald-800 dark:text-emerald-300 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 transition-colors cursor-pointer ${
            collapsed ? 'p-2' : 'px-3 py-2 text-xs font-semibold'
          }`}
        >
          <Download className="w-3.5 h-3.5 shrink-0" />
          {!collapsed && <span className="truncate">{bn ? 'অ্যাপ ইনস্টল করুন' : 'Install App'}</span>}
        </button>
        {iosModal}
      </>
    );
  }

  return (
    <section className="rounded-2xl border border-slate-200/80 dark:border-[#163948] bg-white dark:bg-[#001e2b] amanah-card-emerald p-5 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-600/12 dark:bg-emerald-400/15 text-emerald-700 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <HardDrive className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm sm:text-base font-bold text-slate-900 dark:text-slate-100">
              {bn ? 'অ্যাপ ইনস্টল ও অফলাইন সিঙ্ক' : 'App Install & Offline Mode'}
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed max-w-md">
              {bn
                ? 'Wafir আপনার ফোনে বা কম্পিউটারে ইনস্টল করুন। ইন্টারনেট না থাকলেও লেনদেন যোগ ও দেখা যাবে এবং সংযোগ ফিরলে স্বয়ংক্রিয়ভাবে সিঙ্ক হবে।'
                : 'Install Wafir on your device for instant launch. Add, edit, and review expenses offline — changes sync automatically when you reconnect.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {!isStandalone ? (
            <button
              type="button"
              onClick={() => void handleInstallClick()}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#001118] text-xs font-semibold transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{bn ? 'ইনস্টল করুন' : 'Install App'}</span>
            </button>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600/12 dark:bg-emerald-400/15 text-emerald-800 dark:text-emerald-300 text-xs font-semibold">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {bn ? 'ইনস্টল করা আছে' : 'Installed'}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleWarmCache()}
            disabled={warming}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-[#163948] bg-white/80 dark:bg-[#082b39] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#163948]/60 text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${warming ? 'animate-spin' : ''}`} />
            <span>
              {warmed
                ? bn
                  ? 'ক্যাশ আপডেট'
                  : 'Cache Ready'
                : bn
                  ? 'অফলাইন ক্যাশ'
                  : 'Refresh Cache'}
            </span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-2 border-t border-slate-200/70 dark:border-[#163948]">
        <div className="rounded-xl bg-white/80 dark:bg-[#082b39]/70 border border-slate-200/60 dark:border-[#163948] px-3 py-2.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {bn ? 'মোড' : 'Mode'}
          </p>
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
            {isStandalone
              ? bn
                ? 'স্ট্যান্ডঅ্যালোন অ্যাপ'
                : 'Standalone PWA'
              : bn
                ? 'ওয়েব ব্রাউজার'
                : 'Web Browser'}
          </p>
        </div>
        <div className="rounded-xl bg-white/80 dark:bg-[#082b39]/70 border border-slate-200/60 dark:border-[#163948] px-3 py-2.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {bn ? 'অপেক্ষমাণ পরিবর্তন' : 'Pending Sync'}
          </p>
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 font-mono">
            {pendingChanges === 0
              ? bn
                ? 'সব সিঙ্ক আছে'
                : 'All synced'
              : bn
                ? `${pendingChanges}টি`
                : `${pendingChanges} queued`}
          </p>
        </div>
        <div className="rounded-xl bg-white/80 dark:bg-[#082b39]/70 border border-slate-200/60 dark:border-[#163948] px-3 py-2.5">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            {bn ? 'সর্বশেষ সিঙ্ক' : 'Last Synced'}
          </p>
          <p className="text-xs font-semibold text-slate-900 dark:text-slate-100 mt-0.5 truncate">
            {lastSyncedAt
              ? new Date(lastSyncedAt).toLocaleString(bn ? 'bn-BD' : 'en-US', {
                  month: 'short',
                  day: 'numeric',
                  hour: '2-digit',
                  minute: '2-digit',
                })
              : bn
                ? 'চলমান সেশন'
                : 'Active session'}
          </p>
        </div>
      </div>

      {iosModal}
    </section>
  );
}
