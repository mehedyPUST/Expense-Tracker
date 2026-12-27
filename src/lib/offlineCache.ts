'use client';

import type { StoreSnapshot } from '../types';

export interface OfflineSyncMeta {
  lastSyncedAt: string | null;
  pendingChanges: number;
}

const SNAPSHOT_PREFIX = 'wafir_offline_snap_v1_';
const META_PREFIX = 'wafir_offline_meta_v1_';

type Listener = (meta: OfflineSyncMeta) => void;
const listeners = new Set<Listener>();

function hasStorage(): boolean {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
}

function emit(meta: OfflineSyncMeta): void {
  for (const listener of listeners) {
    try {
      listener(meta);
    } catch {
      // ignore subscriber errors
    }
  }
}

export function subscribeOfflineMeta(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function loadOfflineSnapshot(uid: string): StoreSnapshot | null {
  if (!hasStorage() || !uid) return null;
  try {
    const raw = window.localStorage.getItem(`${SNAPSHOT_PREFIX}${uid}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoreSnapshot;
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.transactions)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveOfflineSnapshot(
  uid: string,
  snapshot: StoreSnapshot,
  options?: { synced?: boolean; incrementPending?: boolean }
): void {
  if (!hasStorage() || !uid) return;
  try {
    window.localStorage.setItem(`${SNAPSHOT_PREFIX}${uid}`, JSON.stringify(snapshot));
  } catch {
    // ignore storage quota errors
  }
  const current = getOfflineMeta(uid);
  const next: OfflineSyncMeta = {
    lastSyncedAt: options?.synced ? new Date().toISOString() : current.lastSyncedAt,
    pendingChanges: options?.incrementPending
      ? current.pendingChanges + 1
      : options?.synced
        ? 0
        : current.pendingChanges,
  };
  saveOfflineMeta(uid, next);
}

export function getOfflineMeta(uid: string): OfflineSyncMeta {
  if (!hasStorage() || !uid) return { lastSyncedAt: null, pendingChanges: 0 };
  try {
    const raw = window.localStorage.getItem(`${META_PREFIX}${uid}`);
    if (!raw) return { lastSyncedAt: null, pendingChanges: 0 };
    const parsed = JSON.parse(raw) as Partial<OfflineSyncMeta>;
    return {
      lastSyncedAt: typeof parsed.lastSyncedAt === 'string' ? parsed.lastSyncedAt : null,
      pendingChanges: Math.max(0, Number(parsed.pendingChanges) || 0),
    };
  } catch {
    return { lastSyncedAt: null, pendingChanges: 0 };
  }
}

export function saveOfflineMeta(uid: string, meta: OfflineSyncMeta): void {
  if (!hasStorage() || !uid) return;
  try {
    window.localStorage.setItem(`${META_PREFIX}${uid}`, JSON.stringify(meta));
  } catch {
    // ignore storage errors
  }
  emit(meta);
}

export function clearPendingChanges(uid: string): void {
  if (!uid) return;
  const current = getOfflineMeta(uid);
  if (current.pendingChanges === 0) return;
  saveOfflineMeta(uid, {
    lastSyncedAt: new Date().toISOString(),
    pendingChanges: 0,
  });
}

export function clearOfflineUserCache(uid?: string): void {
  if (!hasStorage()) return;
  try {
    if (uid) {
      window.localStorage.removeItem(`${SNAPSHOT_PREFIX}${uid}`);
      window.localStorage.removeItem(`${META_PREFIX}${uid}`);
    } else {
      const toRemove: string[] = [];
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (key && (key.startsWith(SNAPSHOT_PREFIX) || key.startsWith(META_PREFIX))) {
          toRemove.push(key);
        }
      }
      for (const key of toRemove) {
        window.localStorage.removeItem(key);
      }
    }
  } catch {
    // ignore storage errors
  }
  emit({ lastSyncedAt: null, pendingChanges: 0 });
}

export function isBrowserOnline(): boolean {
  if (typeof navigator === 'undefined') return true;
  return navigator.onLine;
}
