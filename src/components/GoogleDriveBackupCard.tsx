import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  LogOut,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types';
import type { GoogleUser } from '../lib/googleAuth';
import {
  BACKUP_FILENAME,
  deleteDriveBackup,
  downloadDriveBackup,
  DriveAuthError,
  findDriveBackup,
  saveBackupToDrive,
  type DriveBackupMeta,
} from '../lib/googleDriveBackup';
import { api } from '../lib/api';

interface GoogleDriveBackupCardProps {
  language: Language;
  user: GoogleUser;
  accessToken: string;
  onRequireReauth: () => void;
  onSignOut: () => void;
  onRestored: (message: string) => Promise<void>;
  onFeedback: (message: string) => void;
}

type ConfirmAction =
  | { kind: 'overwrite'; backup: DriveBackupMeta }
  | { kind: 'restore'; backup: DriveBackupMeta; txCount: number; budgetCount: number; goalCount: number }
  | { kind: 'delete'; backup: DriveBackupMeta }
  | null;

function formatBytes(bytes: number): string {
  if (!bytes || bytes < 1024) return `${Math.max(1, bytes)} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatBackupTime(iso: string, language: Language): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-US', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(dt);
}

export function GoogleDriveBackupCard({
  language,
  user,
  accessToken,
  onRequireReauth,
  onSignOut,
  onRestored,
  onFeedback,
}: GoogleDriveBackupCardProps) {
  const bn = language === 'bn';
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [backupMeta, setBackupMeta] = useState<DriveBackupMeta | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState<null | 'backup' | 'restore' | 'delete'>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [authExpired, setAuthExpired] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmAction>(null);
  const [pendingRestorePayload, setPendingRestorePayload] = useState<Record<string, unknown> | null>(null);

  const checkBackup = useCallback(async () => {
    setChecking(true);
    setErrorMsg('');
    setAuthExpired(false);
    try {
      const meta = await findDriveBackup(accessToken);
      setBackupMeta(meta);
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setAuthExpired(true);
        setErrorMsg(
          bn
            ? 'Google Drive সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।'
            : err.message
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to reach Google Drive');
      }
    } finally {
      setChecking(false);
    }
  }, [accessToken, bn]);

  useEffect(() => {
    void checkBackup();
  }, [checkBackup]);

  const executeBackup = async (existingId?: string | null) => {
    setBusy('backup');
    setErrorMsg('');
    setConfirmState(null);
    try {
      const snapshot = await api.exportSnapshot();
      const saved = await saveBackupToDrive(accessToken, snapshot, existingId);
      setBackupMeta(saved);
      onFeedback(
        bn
          ? 'Google Drive-এ ব্যাকআপ সফলভাবে সংরক্ষিত হয়েছে।'
          : 'Backup saved to Google Drive.'
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setAuthExpired(true);
        setErrorMsg(
          bn
            ? 'Google Drive সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।'
            : err.message
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Backup failed');
      }
    } finally {
      setBusy(null);
    }
  };

  const handleBackupClick = () => {
    if (backupMeta) {
      setConfirmState({ kind: 'overwrite', backup: backupMeta });
    } else {
      void executeBackup(null);
    }
  };

  const handlePrepareRestore = async () => {
    if (!backupMeta) return;
    setBusy('restore');
    setErrorMsg('');
    try {
      const payload = await downloadDriveBackup(accessToken, backupMeta.id);
      setPendingRestorePayload(payload as Record<string, unknown>);
      setConfirmState({
        kind: 'restore',
        backup: backupMeta,
        txCount: payload.transactions?.length ?? 0,
        budgetCount: payload.budgets?.length ?? 0,
        goalCount: payload.goals?.length ?? 0,
      });
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setAuthExpired(true);
        setErrorMsg(
          bn
            ? 'Google Drive সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।'
            : err.message
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Failed to load backup');
      }
    } finally {
      setBusy(null);
    }
  };

  const executeRestore = async () => {
    if (!pendingRestorePayload) return;
    setBusy('restore');
    setErrorMsg('');
    setConfirmState(null);
    try {
      const res = await api.importSnapshot(pendingRestorePayload);
      setPendingRestorePayload(null);
      await onRestored(
        bn
          ? `Google Drive থেকে ${res.importedTransactions}টি লেনদেন রিস্টোর করা হয়েছে।`
          : `Restored ${res.importedTransactions} transactions from Google Drive.`
      );
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Restore failed');
    } finally {
      setBusy(null);
    }
  };

  const executeDelete = async () => {
    if (!backupMeta) return;
    setBusy('delete');
    setErrorMsg('');
    setConfirmState(null);
    try {
      await deleteDriveBackup(accessToken, backupMeta.id);
      setBackupMeta(null);
      onFeedback(
        bn
          ? 'Google Drive থেকে ব্যাকআপ ফাইলটি মুছে ফেলা হয়েছে।'
          : 'Backup deleted from Google Drive.'
      );
    } catch (err) {
      if (err instanceof DriveAuthError) {
        setAuthExpired(true);
        setErrorMsg(
          bn
            ? 'Google Drive সেশনের মেয়াদ শেষ হয়েছে। আবার সাইন ইন করুন।'
            : err.message
        );
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'Delete failed');
      }
    } finally {
      setBusy(null);
    }
  };

  const displayName = user.displayName || user.email || 'Google Account';

  return (
    <div className="rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-6 space-y-5">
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
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 truncate">
              {bn ? 'Google অ্যাকাউন্ট ও Drive ব্যাকআপ' : 'Google Account & Drive Backup'}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
              {displayName}
              {user.email ? ` · ${user.email}` : ''}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer self-start sm:self-auto whitespace-nowrap"
        >
          <LogOut className="w-3.5 h-3.5" />
          {bn ? 'সাইন আউট' : 'Sign out'}
        </button>
      </div>

      {/* Live Drive status */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Cloud className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <div className="min-w-0 text-xs">
            {checking ? (
              <p className="text-slate-500 dark:text-slate-400">
                {bn ? 'Google Drive ব্যাকআপ যাচাই করা হচ্ছে...' : 'Checking Google Drive backup...'}
              </p>
            ) : backupMeta ? (
              <>
                <p className="font-medium text-slate-900 dark:text-slate-100 truncate">
                  {backupMeta.name}{' '}
                  <span className="font-normal font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    ({formatBytes(backupMeta.sizeBytes)})
                  </span>
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  {bn ? 'সর্বশেষ ব্যাকআপ:' : 'Last backup:'}{' '}
                  <span className="font-mono tabular-nums">
                    {formatBackupTime(backupMeta.modifiedTime, language)}
                  </span>
                </p>
              </>
            ) : (
              <>
                <p className="font-medium text-slate-800 dark:text-slate-200">
                  {bn ? 'এখনো কোনো Google Drive ব্যাকআপ নেই' : 'No Google Drive backup yet'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  {bn
                    ? `আপনার সব লেনদেন, বাজেট, লক্ষ্য ও কর্জ ${BACKUP_FILENAME} ফাইলে সংরক্ষিত হবে।`
                    : `Your transactions, budgets, goals, and debts will be saved to ${BACKUP_FILENAME}.`}
                </p>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void checkBackup()}
          disabled={checking || Boolean(busy)}
          aria-label="Refresh Drive status"
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors cursor-pointer self-start sm:self-auto disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          {bn ? 'রিফ্রেশ' : 'Refresh'}
        </button>
      </div>

      {errorMsg && (
        <div className="rounded-lg px-4 py-3 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <span>{errorMsg}</span>
          {authExpired && (
            <button
              type="button"
              onClick={onRequireReauth}
              className="font-semibold underline whitespace-nowrap self-start sm:self-auto cursor-pointer"
            >
              {bn ? 'পুনরায় সাইন ইন করুন' : 'Reconnect Google'}
            </button>
          )}
        </div>
      )}

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-2.5">
        <button
          type="button"
          onClick={handleBackupClick}
          disabled={Boolean(busy) || authExpired}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium rounded-lg text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
        >
          <CloudUpload className="w-3.5 h-3.5" />
          {busy === 'backup'
            ? bn
              ? 'ব্যাকআপ হচ্ছে...'
              : 'Backing up...'
            : bn
              ? 'Google Drive-এ ব্যাকআপ নিন'
              : 'Back Up Now'}
        </button>

        {backupMeta && (
          <>
            <button
              type="button"
              onClick={() => void handlePrepareRestore()}
              disabled={Boolean(busy) || authExpired}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              {busy === 'restore'
                ? bn
                  ? 'লোড হচ্ছে...'
                  : 'Loading...'
                : bn
                  ? 'ব্যাকআপ রিস্টোর করুন'
                  : 'Restore Backup'}
            </button>
            <button
              type="button"
              onClick={() => setConfirmState({ kind: 'delete', backup: backupMeta })}
              disabled={Boolean(busy) || authExpired}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <Trash2 className="w-3.5 h-3.5" />
              {bn ? 'ব্যাকআপ মুছুন' : 'Delete Backup'}
            </button>
          </>
        )}
      </div>

      {/* Explicit confirmation modal for overwrite, restore, or delete */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px]"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setConfirmState(null);
              setPendingRestorePayload(null);
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-4">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {confirmState.kind === 'overwrite'
                ? bn
                  ? 'আগের ব্যাকআপ আপডেট করবেন?'
                  : 'Overwrite existing Drive backup?'
                : confirmState.kind === 'restore'
                  ? bn
                    ? 'ব্যাকআপ থেকে ডাটা রিস্টোর করবেন?'
                    : 'Restore data from Google Drive?'
                  : bn
                    ? 'Google Drive ব্যাকআপ মুছে ফেলবেন?'
                    : 'Delete backup from Google Drive?'}
            </h3>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmState.kind === 'overwrite'
                ? bn
                  ? `আপনার Google Drive-এর '${confirmState.backup.name}' (সর্বশেষ: ${formatBackupTime(confirmState.backup.modifiedTime, language)}) ফাইলটি বর্তমান ডাটা দিয়ে প্রতিস্থাপন করা হবে।`
                  : `This will replace '${confirmState.backup.name}' (last saved ${formatBackupTime(confirmState.backup.modifiedTime, language)}) in your Google Drive with your current records.`
                : confirmState.kind === 'restore'
                  ? bn
                    ? `বর্তমান সব রেকর্ড প্রতিস্থাপন করে ব্যাকআপের ${confirmState.txCount}টি লেনদেন, ${confirmState.budgetCount}টি বাজেট ও ${confirmState.goalCount}টি লক্ষ্য রিস্টোর করা হবে।`
                    : `This will replace your current records with ${confirmState.txCount} transactions, ${confirmState.budgetCount} budgets, and ${confirmState.goalCount} goals from your Google Drive backup.`
                  : bn
                    ? `আপনার Google Drive থেকে '${confirmState.backup.name}' ফাইলটি স্থায়ীভাবে মুছে ফেলা হবে। এতে আপনার বর্তমান অ্যাপের ডাটা মুছবে না।`
                    : `This will permanently delete '${confirmState.backup.name}' from your Google Drive. Your current in-app records will not be removed.`}
            </p>

            <div className="flex items-center justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => {
                  setConfirmState(null);
                  setPendingRestorePayload(null);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (confirmState.kind === 'overwrite') {
                    void executeBackup(confirmState.backup.id);
                  } else if (confirmState.kind === 'restore') {
                    void executeRestore();
                  } else {
                    void executeDelete();
                  }
                }}
                className={`px-4 py-2 text-xs font-medium rounded-lg text-white cursor-pointer ${
                  confirmState.kind === 'delete'
                    ? 'bg-rose-600 hover:bg-rose-700'
                    : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                }`}
              >
                {confirmState.kind === 'overwrite'
                  ? bn
                    ? 'হ্যাঁ, আপডেট করুন'
                    : 'Confirm Overwrite'
                  : confirmState.kind === 'restore'
                    ? bn
                      ? 'হ্যাঁ, রিস্টোর করুন'
                      : 'Confirm Restore'
                    : bn
                      ? 'হ্যাঁ, মুছে ফেলুন'
                      : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
