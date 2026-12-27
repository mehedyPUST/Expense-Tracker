import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
} from 'firebase/firestore';
import type { StoreSnapshot } from '../types';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import {
  getCachedDriveAccessToken,
  getFirebaseIdToken,
  isVerifiedAdmin,
} from './googleAuth';
import { findDriveBackup, uploadDriveBackup } from './googleDrive';
import type { CloudBackupCounts } from './firestoreStore';

export type DirectoryRole = 'user' | 'admin';
export type DirectoryStatus = 'active' | 'disabled';

export interface DirectoryUser {
  ownerUid: string;
  displayName: string;
  email: string;
  role: DirectoryRole;
  status: DirectoryStatus;
  driveBackupEnabled: boolean;
  counts: CloudBackupCounts;
  lastActiveAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface MongoMirrorStatus {
  mongoConfigured: boolean;
  backend: 'mongodb' | 'local-json';
  synced: boolean;
  updatedAt: string | null;
  sizeBytes: number;
  counts: CloudBackupCounts | null;
}

function toIso(val: unknown): string {
  if (val instanceof Timestamp) return val.toDate().toISOString();
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

function sanitizeCounts(counts: CloudBackupCounts): CloudBackupCounts {
  return {
    transactions: Math.max(0, Math.floor(Number(counts.transactions) || 0)),
    budgets: Math.max(0, Math.floor(Number(counts.budgets) || 0)),
    goals: Math.max(0, Math.floor(Number(counts.goals) || 0)),
    recurring: Math.max(0, Math.floor(Number(counts.recurring) || 0)),
    debts: Math.max(0, Math.floor(Number(counts.debts) || 0)),
    shoppingList: Math.max(0, Math.floor(Number(counts.shoppingList) || 0)),
  };
}

export function countsFromSnapshot(snapshot: StoreSnapshot): CloudBackupCounts {
  return {
    transactions: snapshot.transactions.length,
    budgets: snapshot.budgets.length,
    goals: snapshot.goals.length,
    recurring: snapshot.recurring.length,
    debts: snapshot.debts.length,
    shoppingList: snapshot.shoppingList.length,
  };
}

export async function syncMyDirectoryEntry(
  counts: CloudBackupCounts,
  driveBackupEnabled: boolean
): Promise<{ status: DirectoryStatus; role: DirectoryRole }> {
  const user = auth.currentUser;
  const fallbackRole: DirectoryRole = isVerifiedAdmin(user) ? 'admin' : 'user';
  if (!user || !user.uid || !user.emailVerified) {
    return { status: 'active', role: fallbackRole };
  }

  const uid = user.uid;
  const path = `userDirectory/${uid}`;
  const ref = doc(db, 'userDirectory', uid);
  const safeCounts = sanitizeCounts(counts);

  try {
    const snap = await getDoc(ref);
    if (!snap.exists()) {
      const role: DirectoryRole = isVerifiedAdmin(user) ? 'admin' : 'user';
      await setDoc(ref, {
        ownerUid: uid,
        displayName: (user.displayName ?? user.email ?? 'Wafir User').slice(0, 140),
        email: (user.email ?? '').slice(0, 200),
        role,
        status: 'active',
        driveBackupEnabled: Boolean(driveBackupEnabled),
        counts: safeCounts,
        lastActiveAt: serverTimestamp(),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      return { status: 'active', role };
    }

    const existing = snap.data();
    const currentStatus: DirectoryStatus =
      existing.status === 'disabled' ? 'disabled' : 'active';
    const currentRole: DirectoryRole =
      isVerifiedAdmin(user) || existing.role === 'admin' ? 'admin' : 'user';

    await updateDoc(ref, {
      displayName: (user.displayName ?? user.email ?? 'Wafir User').slice(0, 140),
      email: (user.email ?? '').slice(0, 200),
      counts: safeCounts,
      driveBackupEnabled: Boolean(driveBackupEnabled),
      lastActiveAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { status: currentStatus, role: currentRole };
  } catch (error) {
    // Non-fatal on background sync, log structured context
    console.warn('Directory metadata sync skipped:', error instanceof Error ? error.message : error);
    void path;
    return { status: 'active', role: fallbackRole };
  }
}

export async function getMyDirectoryStatus(): Promise<DirectoryStatus> {
  const user = auth.currentUser;
  if (!user || !user.uid) return 'active';
  const path = `userDirectory/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'userDirectory', user.uid));
    if (!snap.exists()) return 'active';
    return snap.data().status === 'disabled' ? 'disabled' : 'active';
  } catch (error) {
    console.warn('Directory status check skipped:', path, error instanceof Error ? error.message : error);
    return 'active';
  }
}

export async function listAllDirectoryUsers(): Promise<DirectoryUser[]> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required');
  }
  const path = 'userDirectory';
  try {
    const q = query(collection(db, path), limit(250));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data();
        return {
          ownerUid: String(data.ownerUid ?? d.id),
          displayName: String(data.displayName ?? ''),
          email: String(data.email ?? ''),
          role: (data.role === 'admin' ? 'admin' : 'user') as DirectoryRole,
          status: (data.status === 'disabled' ? 'disabled' : 'active') as DirectoryStatus,
          driveBackupEnabled: Boolean(data.driveBackupEnabled),
          counts: sanitizeCounts(data.counts as CloudBackupCounts),
          lastActiveAt: toIso(data.lastActiveAt),
          createdAt: toIso(data.createdAt),
          updatedAt: toIso(data.updatedAt),
        };
      })
      .sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function setDirectoryUserStatus(
  targetUid: string,
  status: DirectoryStatus
): Promise<void> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Authentication required');
  }
  const path = `userDirectory/${targetUid}`;
  try {
    await updateDoc(doc(db, 'userDirectory', targetUid), {
      status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function setDirectoryUserRole(
  targetUid: string,
  role: DirectoryRole
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdmin(user)) {
    throw new Error('Super Admin access required');
  }
  const path = `userDirectory/${targetUid}`;
  try {
    await updateDoc(doc(db, 'userDirectory', targetUid), {
      role,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function removeDirectoryUser(targetUid: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !isVerifiedAdmin(user)) {
    throw new Error('Super Admin access required');
  }
  const path = `userDirectory/${targetUid}`;
  try {
    await deleteDoc(doc(db, 'userDirectory', targetUid));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

// ---- Optional Server MongoDB Mirror ----
export async function getMongoMirrorStatus(): Promise<MongoMirrorStatus> {
  const token = await getFirebaseIdToken(false);
  if (!token) {
    return {
      mongoConfigured: false,
      backend: 'local-json',
      synced: false,
      updatedAt: null,
      sizeBytes: 0,
      counts: null,
    };
  }
  try {
    const res = await fetch('/api/mirror/status', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) throw new Error('status failed');
    return (await res.json()) as MongoMirrorStatus;
  } catch {
    return {
      mongoConfigured: false,
      backend: 'local-json',
      synced: false,
      updatedAt: null,
      sizeBytes: 0,
      counts: null,
    };
  }
}

export async function syncMongoMirror(
  snapshot: StoreSnapshot
): Promise<{ configured: boolean; synced: boolean; updatedAt?: string }> {
  const token = await getFirebaseIdToken(false);
  if (!token) return { configured: false, synced: false };
  try {
    const res = await fetch('/api/mirror/sync', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(snapshot),
    });
    if (!res.ok) return { configured: false, synced: false };
    return (await res.json()) as { configured: boolean; synced: boolean; updatedAt?: string };
  } catch {
    return { configured: false, synced: false };
  }
}

// ---- Debounced Triple-Sync Coordinator (Directory Counts + Drive Auto-Backup + MongoDB Mirror) ----
const DRIVE_AUTO_PREF_KEY = 'artho_drive_auto_backup';
let autoSyncTimer: number | null = null;
let cachedDriveFileId: string | null = null;

export function getDriveAutoBackupPref(): boolean {
  try {
    const raw = window.localStorage.getItem(DRIVE_AUTO_PREF_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setDriveAutoBackupPref(enabled: boolean): void {
  try {
    window.localStorage.setItem(DRIVE_AUTO_PREF_KEY, String(enabled));
  } catch {
    // ignore storage errors
  }
}

export function resetAutoSyncState(): void {
  if (autoSyncTimer !== null) {
    window.clearTimeout(autoSyncTimer);
    autoSyncTimer = null;
  }
  cachedDriveFileId = null;
}

export function scheduleTripleSync(snapshotLoader: () => Promise<StoreSnapshot>): void {
  if (autoSyncTimer !== null) {
    window.clearTimeout(autoSyncTimer);
  }
  autoSyncTimer = window.setTimeout(() => {
    autoSyncTimer = null;
    void (async () => {
      const user = auth.currentUser;
      if (!user) return;
      try {
        const snapshot = await snapshotLoader();
        const counts = countsFromSnapshot(snapshot);
        const driveEnabled = getDriveAutoBackupPref();
        const driveToken = getCachedDriveAccessToken();

        // 1. Update basic non-personal metadata & counts in Firestore userDirectory
        await syncMyDirectoryEntry(counts, driveEnabled && Boolean(driveToken));

        // 2. Mirror to user's private Google Drive appDataFolder (if enabled & token active)
        if (driveEnabled && driveToken) {
          try {
            if (!cachedDriveFileId) {
              const found = await findDriveBackup(driveToken);
              cachedDriveFileId = found?.fileId ?? null;
            }
            const meta = await uploadDriveBackup(driveToken, snapshot, cachedDriveFileId);
            cachedDriveFileId = meta.fileId;
          } catch (driveErr) {
            console.warn(
              'Google Drive auto-backup paused:',
              driveErr instanceof Error ? driveErr.message : driveErr
            );
          }
        }

        // 3. Mirror to MongoDB (only active if server MONGODB_URI is configured)
        await syncMongoMirror(snapshot);
      } catch (err) {
        console.warn('Background triple-sync skipped:', err instanceof Error ? err.message : err);
      }
    })();
  }, 3500);
}
