import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudDownload,
  CloudUpload,
  Database,
  HardDrive,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types';
import { api, type CloudBackupMeta } from '../lib/api';
import {
  connectGoogleDrive,
  getCachedDriveAccessToken,
  type GoogleUser,
} from '../lib/googleAuth';
import {
  deleteDriveBackup,
  downloadDriveBackup,
  findDriveBackup,
  uploadDriveBackup,
  type DriveBackupMeta,
} from '../lib/googleDrive';
import {
  countsFromSnapshot,
  getDriveAutoBackupPref,
  getMongoMirrorStatus,
  setDriveAutoBackupPref,
  syncMongoMirror,
  syncMyDirectoryEntry,
  type MongoMirrorStatus,
} from '../lib/adminDirectory';

interface GoogleDriveBackupCardProps {
  language: Language;
  user: GoogleUser;
  onRequireReauth: () => void;
  onSignOut: () => void;
  onRestored: (message: string) => Promise<void>;
  onFeedback: (message: string) => void;
}

type ConfirmAction =
  | { kind: 'fs-overwrite'; backup: CloudBackupMeta }
  | { kind: 'fs-restore'; backup: CloudBackupMeta }
  | { kind: 'fs-delete'; backup: CloudBackupMeta }
  | { kind: 'drive-overwrite'; backup: DriveBackupMeta }
  | { kind: 'drive-restore'; backup: DriveBackupMeta }
  | { kind: 'drive-delete'; backup: DriveBackupMeta }
  | null;

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${Math.max(1, bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const BACKUP_DATE_FORMAT_CACHE = new Map<Language, Intl.DateTimeFormat>();

function formatBackupTime(iso: string, language: Language): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  let formatter = BACKUP_DATE_FORMAT_CACHE.get(language);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-US', {
      dateStyle: 'medium',
      timeStyle: 'short',
    });
    BACKUP_DATE_FORMAT_CACHE.set(language, formatter);
  }
  return formatter.format(dt);
}

export function GoogleDriveBackupCard({
  language,
  user,
  onSignOut,
  onRestored,
  onFeedback,
}: GoogleDriveBackupCardProps) {
  const bn = language === 'bn';
  const [avatarFailed, setAvatarFailed] = useState(false);

  // Firestore backup state
  const [backupMeta, setBackupMeta] = useState<CloudBackupMeta | null>(null);
  const [checkingFs, setCheckingFs] = useState(true);

  // Google Drive appDataFolder state
  const [driveConnected, setDriveConnected] = useState(() => Boolean(getCachedDriveAccessToken()));
  const [driveAuto, setDriveAuto] = useState(() => getDriveAutoBackupPref());
  const [driveMeta, setDriveMeta] = useState<DriveBackupMeta | null>(null);
  const [checkingDrive, setCheckingDrive] = useState(false);

  // MongoDB Mirror state
  const [mongoStatus, setMongoStatus] = useState<MongoMirrorStatus | null>(null);
  const [checkingMongo, setCheckingMongo] = useState(true);

  const [busy, setBusy] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmState, setConfirmState] = useState<ConfirmAction>(null);

  const refreshAll = useCallback(async () => {
    setErrorMsg('');
    setCheckingFs(true);
    setCheckingMongo(true);

    try {
      const [fsRes, mongoRes] = await Promise.all([
        api.getCloudBackup(),
        getMongoMirrorStatus(),
      ]);
      setBackupMeta(fsRes.meta);
      setMongoStatus(mongoRes);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : bn
            ? 'ব্যাকআপ স্ট্যাটাস যাচাই করা যায়নি।'
            : 'Unable to check backup status.'
      );
    } finally {
      setCheckingFs(false);
      setCheckingMongo(false);
    }

    const token = getCachedDriveAccessToken();
    setDriveConnected(Boolean(token));
    if (token) {
      setCheckingDrive(true);
      try {
        const found = await findDriveBackup(token);
        setDriveMeta(found);
      } catch (err) {
        if (err instanceof Error && err.message === 'DRIVE_AUTH_EXPIRED') {
          setDriveConnected(false);
        }
      } finally {
        setCheckingDrive(false);
      }
    }
  }, [bn]);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  // ---- Firestore Cloud Backup handlers ----
  const executeFsBackup = async () => {
    setBusy('fs-backup');
    setErrorMsg('');
    setConfirmState(null);
    try {
      const res = await api.saveCloudBackup();
      setBackupMeta(res.meta);
      onFeedback(
        bn
          ? 'Firebase Firestore ক্লাউড ব্যাকআপ সংরক্ষিত হয়েছে।'
          : 'Firestore cloud backup saved.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Backup failed.');
    } finally {
      setBusy(null);
    }
  };

  const executeFsRestore = async () => {
    setBusy('fs-restore');
    setErrorMsg('');
    setConfirmState(null);
    try {
      const res = await api.restoreCloudBackup();
      await onRestored(
        bn
          ? `Firestore ব্যাকআপ থেকে ${res.importedTransactions}টি লেনদেন রিস্টোর করা হয়েছে।`
          : `Restored ${res.importedTransactions} transactions from Firestore backup.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed.');
    } finally {
      setBusy(null);
    }
  };

  const executeFsDelete = async () => {
    setBusy('fs-delete');
    setErrorMsg('');
    setConfirmState(null);
    try {
      await api.deleteCloudBackup();
      setBackupMeta(null);
      onFeedback(bn ? 'Firestore ব্যাকআপ মুছে ফেলা হয়েছে।' : 'Firestore backup deleted.');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusy(null);
    }
  };

  // ---- Google Drive App Folder handlers ----
  const handleConnectDrive = async () => {
    setBusy('drive-connect');
    setErrorMsg('');
    try {
      const token = await connectGoogleDrive();
      setDriveConnected(true);
      const found = await findDriveBackup(token);
      setDriveMeta(found);
      const snapshot = await api.exportSnapshot();
      await syncMyDirectoryEntry(countsFromSnapshot(snapshot), driveAuto);
      onFeedback(
        bn
          ? 'Google Drive সফলভাবে সংযুক্ত হয়েছে।'
          : 'Google Drive connected.'
      );
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : bn
            ? 'Google Drive সংযুক্ত করা যায়নি।'
            : 'Could not connect Google Drive.'
      );
    } finally {
      setBusy(null);
    }
  };

  const handleToggleDriveAuto = async () => {
    const next = !driveAuto;
    setDriveAuto(next);
    setDriveAutoBackupPref(next);
    const snapshot = await api.exportSnapshot();
    await syncMyDirectoryEntry(countsFromSnapshot(snapshot), next && driveConnected);
    onFeedback(
      next
        ? bn
          ? 'Google Drive অটো-ব্যাকআপ চালু হয়েছে।'
          : 'Google Drive auto-backup enabled.'
        : bn
          ? 'Google Drive অটো-ব্যাকআপ বন্ধ করা হয়েছে।'
          : 'Google Drive auto-backup paused.'
    );
  };

  const executeDriveBackup = async () => {
    setBusy('drive-backup');
    setErrorMsg('');
    setConfirmState(null);
    try {
      let token = getCachedDriveAccessToken();
      if (!token) {
        token = await connectGoogleDrive();
        setDriveConnected(true);
      }
      const snapshot = await api.exportSnapshot();
      const meta = await uploadDriveBackup(token, snapshot, driveMeta?.fileId);
      setDriveMeta(meta);
      await syncMyDirectoryEntry(countsFromSnapshot(snapshot), driveAuto);
      onFeedback(
        bn
          ? 'আপনার নিজস্ব Google Drive-এ ব্যাকআপ সংরক্ষিত হয়েছে।'
          : 'Backup saved to your personal Google Drive.'
      );
    } catch (err) {
      if (err instanceof Error && err.message === 'DRIVE_AUTH_EXPIRED') {
        setDriveConnected(false);
        setErrorMsg(
          bn
            ? 'Google Drive সেশনের মেয়াদ শেষ হয়েছে। আবার সংযুক্ত করুন।'
            : 'Google Drive session expired. Please reconnect.'
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Google Drive backup failed.');
      }
    } finally {
      setBusy(null);
    }
  };

  const executeDriveRestore = async () => {
    if (!driveMeta) return;
    setBusy('drive-restore');
    setErrorMsg('');
    setConfirmState(null);
    try {
      let token = getCachedDriveAccessToken();
      if (!token) {
        token = await connectGoogleDrive();
        setDriveConnected(true);
      }
      const snap = await downloadDriveBackup(token, driveMeta.fileId);
      const res = await api.importSnapshot(snap);
      await onRestored(
        bn
          ? `Google Drive থেকে ${res.importedTransactions}টি লেনদেন রিস্টোর করা হয়েছে।`
          : `Restored ${res.importedTransactions} transactions from Google Drive.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Drive restore failed.');
    } finally {
      setBusy(null);
    }
  };

  const executeDriveDelete = async () => {
    if (!driveMeta) return;
    setBusy('drive-delete');
    setErrorMsg('');
    setConfirmState(null);
    try {
      let token = getCachedDriveAccessToken();
      if (!token) {
        token = await connectGoogleDrive();
        setDriveConnected(true);
      }
      await deleteDriveBackup(token, driveMeta.fileId);
      setDriveMeta(null);
      onFeedback(
        bn
          ? 'আপনার Google Drive ব্যাকআপ ফাইলটি মুছে ফেলা হয়েছে।'
          : 'Deleted backup file from your Google Drive.'
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Google Drive delete failed.');
    } finally {
      setBusy(null);
    }
  };

  // ---- MongoDB Mirror manual sync ----
  const handleMongoSync = async () => {
    setBusy('mongo-sync');
    setErrorMsg('');
    try {
      const snapshot = await api.exportSnapshot();
      const res = await syncMongoMirror(snapshot);
      if (res.synced) {
        const refreshed = await getMongoMirrorStatus();
        setMongoStatus(refreshed);
        onFeedback(bn ? 'MongoDB মিরর আপডেট হয়েছে।' : 'MongoDB mirror synced.');
      } else {
        onFeedback(
          bn
            ? 'সার্ভারে MONGODB_URI এখনো সেট করা হয়নি।'
            : 'MONGODB_URI is not set on the server yet.'
        );
      }
    } finally {
      setBusy(null);
    }
  };

  const displayName = user.displayName || user.email || 'Google Account';

  return (
    <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-6 space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3 min-w-0">
          {user.photoURL && !avatarFailed ? (
            <img
              src={user.photoURL}
              alt={displayName}
              referrerPolicy="no-referrer"
              onError={() => setAvatarFailed(true)}
              className="w-11 h-11 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
            />
          ) : (
            <div className="w-11 h-11 rounded-full bg-teal-700 text-white text-sm font-semibold flex items-center justify-center shrink-0">
              {displayName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0">
            <h2 className="text-[15px] sm:text-base font-semibold leading-snug text-slate-900 dark:text-slate-100">
              {bn
                ? 'ট্রিপল-লেয়ার ক্লাউড ব্যাকআপ (Drive + Firestore + MongoDB)'
                : 'Triple-Layer Cloud Backup'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {displayName}
              {user.email ? ` · ${user.email}` : ''}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={() => void refreshAll()}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingFs || checkingDrive || checkingMongo ? 'animate-spin' : ''}`} />
            {bn ? 'রিফ্রেশ' : 'Refresh'}
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            {bn ? 'সাইন আউট' : 'Sign out'}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="rounded-xl px-4 py-3 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 break-words">
          {errorMsg}
        </div>
      )}

      {/* 1. Personal Google Drive Auto-Backup */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5 min-w-0">
            <HardDrive className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {bn ? '১. আপনার নিজস্ব Google Drive' : '1. Your Personal Google Drive'}
                </p>
                {driveConnected && (
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 dark:text-emerald-400">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    {bn ? 'সংযুক্ত' : 'Connected'}
                  </span>
                )}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                {driveMeta
                  ? `${bn ? 'সর্বশেষ অটো-ব্যাকআপ:' : 'Last saved:'} ${formatBackupTime(driveMeta.modifiedTime, language)} (${formatBytes(driveMeta.sizeBytes)})`
                  : driveConnected
                    ? bn
                      ? 'প্রাইভেট অ্যাপ ফোল্ডারে এখনো কোনো ব্যাকআপ ফাইল নেই।'
                      : 'No backup file in your private app folder yet.'
                    : bn
                      ? 'আপনার নিজস্ব Drive-এর লুকানো অ্যাপ ফোল্ডারে ব্যাকআপ রাখতে অনুমতি দিন।'
                      : 'Connect once to save private backups inside your own Drive app folder.'}
              </p>
            </div>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300 cursor-pointer shrink-0 select-none">
            <input
              type="checkbox"
              checked={driveAuto}
              onChange={() => void handleToggleDriveAuto()}
              className="w-4 h-4 accent-teal-700 rounded"
            />
            {bn ? 'অটো-ব্যাকআপ' : 'Auto-backup'}
          </label>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          {!driveConnected ? (
            <button
              type="button"
              onClick={() => void handleConnectDrive()}
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors cursor-pointer disabled:opacity-50"
            >
              <HardDrive className="w-3.5 h-3.5" />
              {busy === 'drive-connect'
                ? bn
                  ? 'সংযুক্ত হচ্ছে...'
                  : 'Connecting...'
                : bn
                  ? 'Google Drive সংযুক্ত করুন'
                  : 'Connect Google Drive'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() =>
                driveMeta
                  ? setConfirmState({ kind: 'drive-overwrite', backup: driveMeta })
                  : void executeDriveBackup()
              }
              disabled={Boolean(busy)}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors cursor-pointer disabled:opacity-50"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              {busy === 'drive-backup'
                ? bn
                  ? 'ব্যাকআপ হচ্ছে...'
                  : 'Saving...'
                : bn
                  ? 'Drive-এ ব্যাকআপ নিন'
                  : 'Back Up to Drive'}
            </button>
          )}
          {driveConnected && driveMeta && (
            <>
              <button
                type="button"
                onClick={() => setConfirmState({ kind: 'drive-restore', backup: driveMeta })}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                {bn ? 'রিস্টোর' : 'Restore'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmState({ kind: 'drive-delete', backup: driveMeta })}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {bn ? 'মুছুন' : 'Delete'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* 2. Firebase Firestore Snapshot Backup */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 space-y-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Cloud className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {bn ? '২. Firebase Firestore ব্যাকআপ' : '2. Firebase Firestore Snapshot'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {checkingFs
                ? bn
                  ? 'যাচাই করা হচ্ছে...'
                  : 'Checking...'
                : backupMeta
                  ? `${backupMeta.counts.transactions} ${bn ? 'লেনদেন' : 'tx'} · ${backupMeta.counts.budgets} ${bn ? 'বাজেট' : 'budgets'} · ${formatBackupTime(backupMeta.updatedAt, language)} (${formatBytes(backupMeta.sizeBytes)})`
                  : bn
                    ? 'লাইভ ডাটা সবসময় Firestore-এ থাকে; চাইলে আলাদা রিস্টোর পয়েন্ট রাখুন।'
                    : 'Live data is always in Firestore; save a manual restore point anytime.'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={() =>
              backupMeta
                ? setConfirmState({ kind: 'fs-overwrite', backup: backupMeta })
                : void executeFsBackup()
            }
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-lg border border-teal-200 dark:border-teal-800 bg-white dark:bg-slate-900 text-teal-800 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/40 transition-colors cursor-pointer disabled:opacity-50"
          >
            <CloudUpload className="w-3.5 h-3.5" />
            {busy === 'fs-backup'
              ? bn
                ? 'সংরক্ষণ হচ্ছে...'
                : 'Saving...'
              : bn
                ? 'স্ন্যাপশট নিন'
                : 'Save Snapshot'}
          </button>
          {backupMeta && (
            <>
              <button
                type="button"
                onClick={() => setConfirmState({ kind: 'fs-restore', backup: backupMeta })}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 transition-colors cursor-pointer disabled:opacity-50"
              >
                <CloudDownload className="w-3.5 h-3.5" />
                {bn ? 'রিস্টোর' : 'Restore'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmState({ kind: 'fs-delete', backup: backupMeta })}
                disabled={Boolean(busy)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-50"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {bn ? 'মুছুন' : 'Delete'}
              </button>
            </>
          )}
        </div>
      </div>

      {/* 3. Optional MongoDB Mirror */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/80 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Database className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <div className="min-w-0">
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {bn ? '৩. MongoDB মিরর ব্যাকআপ' : '3. MongoDB Mirror Backup'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
              {checkingMongo
                ? bn
                  ? 'স্ট্যাটাস যাচাই হচ্ছে...'
                  : 'Checking...'
                : mongoStatus?.mongoConfigured
                  ? mongoStatus.updatedAt
                    ? `${bn ? 'সংযুক্ত · সর্বশেষ সিঙ্ক:' : 'Connected · Last sync:'} ${formatBackupTime(mongoStatus.updatedAt, language)}`
                    : bn
                      ? 'MongoDB সংযুক্ত — সিঙ্ক করতে প্রস্তুত।'
                      : 'MongoDB connected — ready to mirror.'
                  : bn
                    ? 'সার্ভারে MONGODB_URI যোগ করলেই স্বয়ংক্রিয় MongoDB মিরর চালু হয়ে যাবে।'
                    : 'Set MONGODB_URI on the server to activate automatic MongoDB mirroring.'}
            </p>
          </div>
        </div>
        {mongoStatus?.mongoConfigured && (
          <button
            type="button"
            onClick={() => void handleMongoSync()}
            disabled={Boolean(busy)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer shrink-0 disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busy === 'mongo-sync' ? 'animate-spin' : ''}`} />
            {bn ? 'এখনই সিঙ্ক করুন' : 'Sync Now'}
          </button>
        )}
      </div>

      <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
        <span className="leading-relaxed">
          {bn
            ? 'আপনার সব লেনদেন, নোট, বাজেট ও Google Drive ফাইল সম্পূর্ণ ব্যক্তিগত। অ্যাডমিন প্যানেল থেকেও কোনো ব্যক্তিগত আর্থিক তথ্য দেখা যায় না।'
            : 'All transactions, notes, budgets, and Drive files stay strictly private. Even the Admin Panel can only see basic account status and record counts.'}
        </span>
      </div>

      {/* Confirmation modal for destructive overwrite, restore, or delete */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 animate-backdrop-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busy) setConfirmState(null);
          }}
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl surface-elevated bg-white dark:bg-[#0D121D] border border-slate-200/90 dark:border-slate-800 p-6 space-y-4 animate-modal-in">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {confirmState.kind === 'drive-overwrite'
                ? bn
                  ? 'Google Drive ব্যাকআপ আপডেট করবেন?'
                  : 'Overwrite Google Drive backup?'
                : confirmState.kind === 'drive-restore'
                  ? bn
                    ? 'Google Drive থেকে রিস্টোর করবেন?'
                    : 'Restore from Google Drive?'
                  : confirmState.kind === 'drive-delete'
                    ? bn
                      ? 'Google Drive ব্যাকআপ ফাইল মুছবেন?'
                      : 'Delete Google Drive backup?'
                    : confirmState.kind === 'fs-overwrite'
                      ? bn
                        ? 'Firestore স্ন্যাপশট আপডেট করবেন?'
                        : 'Overwrite Firestore snapshot?'
                      : confirmState.kind === 'fs-restore'
                        ? bn
                          ? 'Firestore ব্যাকআপ থেকে রিস্টোর করবেন?'
                          : 'Restore from Firestore snapshot?'
                        : bn
                          ? 'Firestore ব্যাকআপ মুছে ফেলবেন?'
                          : 'Delete Firestore snapshot?'}
            </h3>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmState.kind.endsWith('delete')
                ? bn
                  ? 'ব্যাকআপ ফাইলটি স্থায়ীভাবে মুছে ফেলা হবে। এতে আপনার বর্তমান অ্যাপের লাইভ ডাটা মুছবে না।'
                  : 'This backup copy will be permanently deleted. Your live in-app data will not be removed.'
                : confirmState.kind.endsWith('restore')
                  ? bn
                    ? 'বর্তমান লাইভ রেকর্ডগুলো ব্যাকআপের ডাটা দিয়ে প্রতিস্থাপন করা হবে।'
                    : 'Your current live records will be replaced with the data saved in this backup.'
                  : bn
                    ? 'আগের ব্যাকআপটি বর্তমান ডাটা দিয়ে প্রতিস্থাপন করা হবে।'
                    : 'The existing backup copy will be replaced with your current records.'}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmState(null)}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  switch (confirmState.kind) {
                    case 'drive-overwrite':
                      void executeDriveBackup();
                      break;
                    case 'drive-restore':
                      void executeDriveRestore();
                      break;
                    case 'drive-delete':
                      void executeDriveDelete();
                      break;
                    case 'fs-overwrite':
                      void executeFsBackup();
                      break;
                    case 'fs-restore':
                      void executeFsRestore();
                      break;
                    case 'fs-delete':
                      void executeFsDelete();
                      break;
                  }
                }}
                className={`px-4 py-2 text-xs font-medium rounded-lg text-white cursor-pointer ${
                  confirmState.kind.endsWith('delete')
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                }`}
              >
                {confirmState.kind.endsWith('delete')
                  ? bn
                    ? 'হ্যাঁ, মুছে ফেলুন'
                    : 'Confirm Delete'
                  : confirmState.kind.endsWith('restore')
                    ? bn
                      ? 'হ্যাঁ, রিস্টোর করুন'
                      : 'Confirm Restore'
                    : bn
                      ? 'হ্যাঁ, আপডেট করুন'
                      : 'Confirm Overwrite'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
