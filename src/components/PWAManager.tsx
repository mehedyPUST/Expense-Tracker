'use client';

import { useEffect } from 'react';
import { clearPendingChanges, getOfflineMeta } from '../lib/offlineCache';

interface PWAManagerProps {
  uid?: string | null;
  onOnlineSync?: (clearedCount: number) => void;
  onUpdateReady?: () => void;
}

export function PWAManager({ uid, onOnlineSync, onUpdateReady }: PWAManagerProps) {
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;

    if (process.env.NODE_ENV !== 'production') {
      void navigator.serviceWorker
        .getRegistrations()
        .then((registrations) =>
          Promise.all(registrations.map((reg) => reg.unregister()))
        )
        .catch(() => undefined);
      if ('caches' in window) {
        void caches
          .keys()
          .then((keys) =>
            Promise.all(
              keys
                .filter((key) => key.startsWith('wafir-pwa-'))
                .map((key) => caches.delete(key))
            )
          )
          .catch(() => undefined);
      }
      return;
    }

    let registration: ServiceWorkerRegistration | undefined;
    let mounted = true;

    const register = async () => {
      try {
        registration = await navigator.serviceWorker.register('/sw.js', { scope: '/' });
        if (!mounted) return;

        registration.addEventListener('updatefound', () => {
          const installing = registration?.installing;
          if (!installing) return;
          installing.addEventListener('statechange', () => {
            if (installing.state === 'installed' && navigator.serviceWorker.controller) {
              installing.postMessage({ type: 'SKIP_WAITING' });
              onUpdateReady?.();
            }
          });
        });
      } catch {
        // Service worker registration optional in unsupported contexts
      }
    };

    void register();

    return () => {
      mounted = false;
    };
  }, [onUpdateReady]);

  useEffect(() => {
    if (typeof window === 'undefined') return;

    const handleOnline = () => {
      const pending = uid ? getOfflineMeta(uid).pendingChanges : 0;
      if (uid && pending > 0) {
        clearPendingChanges(uid);
      }
      onOnlineSync?.(pending);
    };

    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [uid, onOnlineSync]);

  return null;
}
