'use client';

import { useEffect, useState } from 'react';
import { CloudOff, CheckCircle2 } from 'lucide-react';
import type { Language } from '../types';
import { getOfflineMeta, subscribeOfflineMeta } from '../lib/offlineCache';

interface OfflineIndicatorProps {
  language: Language;
  uid?: string | null;
}

export function OfflineIndicator({ language, uid }: OfflineIndicatorProps) {
  const [online, setOnline] = useState(true);
  const [showReconnected, setShowReconnected] = useState(false);
  const [pendingChanges, setPendingChanges] = useState(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    setOnline(navigator.onLine);
    if (uid) {
      setPendingChanges(getOfflineMeta(uid).pendingChanges);
    }

    const unsubMeta = subscribeOfflineMeta((meta) => {
      setPendingChanges(meta.pendingChanges);
    });

    let reconnectTimer: number | undefined;
    const onOffline = () => {
      setShowReconnected(false);
      setOnline(false);
    };
    const onOnline = () => {
      setOnline(true);
      setShowReconnected(true);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      reconnectTimer = window.setTimeout(() => setShowReconnected(false), 3200);
    };

    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);

    return () => {
      unsubMeta();
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
    };
  }, [uid]);

  if (online && !showReconnected) return null;

  const bn = language === 'bn';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`fixed bottom-[70px] lg:bottom-5 left-1/2 -translate-x-1/2 z-40 px-3.5 py-2 rounded-2xl border text-xs font-semibold flex items-center gap-2 surface-elevated animate-sheet-up max-w-[calc(100vw-2rem)] ${
        !online
          ? 'bg-amber-50 dark:bg-[#1e1a0b] classic:bg-amber-50 border-amber-300/80 dark:border-amber-700/70 text-amber-900 dark:text-amber-200'
          : 'bg-emerald-50 dark:bg-[#022a1f] classic:bg-[#fff5ef] border-emerald-300/80 dark:border-emerald-700/70 text-emerald-900 dark:text-emerald-200'
      }`}
    >
      {!online ? (
        <>
          <CloudOff className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {bn
              ? pendingChanges > 0
                ? `অফলাইন মোড · ${pendingChanges}টি পরিবর্তন সংরক্ষিত`
                : 'অফলাইন মোড · লোকাল ডেটা চালু আছে'
              : pendingChanges > 0
                ? `Offline · ${pendingChanges} queued change${pendingChanges === 1 ? '' : 's'}`
                : 'Offline mode · Saving locally'}
          </span>
        </>
      ) : (
        <>
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">
            {bn ? 'আবার অনলাইনে — সিঙ্ক সম্পন্ন' : 'Back online — synced'}
          </span>
        </>
      )}
    </div>
  );
}
