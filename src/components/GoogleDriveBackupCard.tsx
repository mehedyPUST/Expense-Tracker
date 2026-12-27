import { useCallback, useEffect, useState } from 'react';
import {
  Cloud,
  CloudDownload,
  CloudUpload,
  LogOut,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import type { Language } from '../types';
import { getFirebaseIdToken, type GoogleUser } from '../lib/googleAuth';
import { api, type CloudBackupMeta } from '../lib/api';

interface GoogleDriveBackupCardProps {
  language: Language;
  user: GoogleUser;
  onRequireReauth: () => void;
  onSignOut: () => void;
  onRestored: (message: string) => Promise<void>;
  onFeedback: (message: string) => void;
}

type ConfirmAction =
  | { kind: 'overwrite'; backup: CloudBackupMeta }
  | { kind: 'restore'; backup: CloudBackupMeta }
  | { kind: 'delete'; backup: CloudBackupMeta }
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
  onRequireReauth,
  onSignOut,
  onRestored,
  onFeedback,
}: GoogleDriveBackupCardProps) {
  const bn = language === 'bn';
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [backupMeta, setBackupMeta] = useState<CloudBackupMeta | null>(null);
  const [checking, setChecking] = useState(true);
  const [busy, setBusy] = useState<null | 'backup' | 'restore' | 'delete'>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [authExpired, setAuthExpired] = useState(false);
  const [confirmState, setConfirmState] = useState<ConfirmAction>(null);

  const runWithToken = useCallback(
    async <T,>(fn: (idToken: string) => Promise<T>): Promise<T> => {
      const token = await getFirebaseIdToken(false);
      if (!token) {
        throw new Error('AUTH_EXPIRED');
      }
      try {
        return await fn(token);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '';
        if (/invalid or expired|authentication required|401/i.test(msg)) {
          const refreshed = await getFirebaseIdToken(true);
          if (!refreshed) throw new Error('AUTH_EXPIRED');
          return fn(refreshed);
        }
        throw err;
      }
    },
    []
  );

  const handleAuthOrError = useCallback(
    (err: unknown, fallback: string) => {
      const msg = err instanceof Error ? err.message : '';
      if (msg === 'AUTH_EXPIRED' || /invalid or expired|authentication required/i.test(msg)) {
        setAuthExpired(true);
        setErrorMsg(
          bn
            ? 'সাইন-ইন সেশনের মেয়াদ শেষ হয়েছে। আবার Google দিয়ে সাইন ইন করুন।'
            : 'Your sign-in session expired. Please sign in with Google again.'
        );
      } else {
        setErrorMsg(msg || fallback);
      }
    },
    [bn]
  );

  const checkBackup = useCallback(async () => {
    setChecking(true);
    setErrorMsg('');
    setAuthExpired(false);
    try {
      const res = await runWithToken((token) => api.getCloudBackup(token));
      setBackupMeta(res.meta);
    } catch (err) {
      handleAuthOrError(
        err,
        bn ? 'ক্লাউড ব্যাকআপ যাচাই করা যায়নি।' : 'Unable to check cloud backup.'
      );
    } finally {
      setChecking(false);
    }
  }, [bn, handleAuthOrError, runWithToken]);

  useEffect(() => {
    void checkBackup();
  }, [checkBackup]);

  const executeBackup = async () => {
    setBusy('backup');
    setErrorMsg('');
    setConfirmState(null);
    try {
      const res = await runWithToken((token) => api.saveCloudBackup(token));
      setBackupMeta(res.meta);
      onFeedback(
        bn
          ? 'আপনার Google অ্যাকাউন্টের সাথে ক্লাউড ব্যাকআপ সংরক্ষিত হয়েছে।'
          : 'Cloud backup saved to your Google account.'
      );
    } catch (err) {
      handleAuthOrError(err, bn ? 'ব্যাকআপ সংরক্ষণ করা যায়নি।' : 'Backup failed.');
    } finally {
      setBusy(null);
    }
  };

  const handleBackupClick = () => {
    if (backupMeta) {
      setConfirmState({ kind: 'overwrite', backup: backupMeta });
    } else {
      void executeBackup();
    }
  };

  const executeRestore = async () => {
    setBusy('restore');
    setErrorMsg('');
    setConfirmState(null);
    try {
      const res = await runWithToken((token) => api.restoreCloudBackup(token));
      await onRestored(
        bn
          ? `ক্লাউড ব্যাকআপ থেকে ${res.importedTransactions}টি লেনদেন রিস্টোর করা হয়েছে।`
          : `Restored ${res.importedTransactions} transactions from your cloud backup.`
      );
    } catch (err) {
      handleAuthOrError(err, bn ? 'ব্যাকআপ রিস্টোর করা যায়নি।' : 'Restore failed.');
    } finally {
      setBusy(null);
    }
  };

  const executeDelete = async () => {
    setBusy('delete');
    setErrorMsg('');
    setConfirmState(null);
    try {
      await runWithToken((token) => api.deleteCloudBackup(token));
      setBackupMeta(null);
      onFeedback(
        bn ? 'ক্লাউড ব্যাকআপ মুছে ফেলা হয়েছে।' : 'Cloud backup deleted.'
      );
    } catch (err) {
      handleAuthOrError(err, bn ? 'ব্যাকআপ মোছা যায়নি।' : 'Delete failed.');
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
              {bn
                ? 'Google অ্যাকাউন্ট ক্লাউড ব্যাকআপ (সম্পূর্ণ ফ্রি)'
                : 'Free Google Account Cloud Backup'}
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

      {/* Live Cloud Backup status */}
      <div className="rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <Cloud className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <div className="min-w-0 text-xs">
            {checking ? (
              <p className="text-slate-500 dark:text-slate-400">
                {bn ? 'ক্লাউড ব্যাকআপ যাচাই করা হচ্ছে...' : 'Checking cloud backup...'}
              </p>
            ) : backupMeta ? (
              <>
                <p className="font-medium text-slate-900 dark:text-slate-100">
                  {bn
                    ? `${backupMeta.counts.transactions}টি লেনদেন · ${backupMeta.counts.budgets}টি বাজেট · ${backupMeta.counts.goals}টি লক্ষ্য`
                    : `${backupMeta.counts.transactions} transactions · ${backupMeta.counts.budgets} budgets · ${backupMeta.counts.goals} goals`}{' '}
                  <span className="font-normal font-mono tabular-nums text-slate-500 dark:text-slate-400">
                    ({formatBytes(backupMeta.sizeBytes)})
                  </span>
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                  {bn ? 'সর্বশেষ ব্যাকআপ:' : 'Last backup:'}{' '}
                  <span className="font-mono tabular-nums">
                    {formatBackupTime(backupMeta.updatedAt, language)}
                  </span>
                </p>
              </>
            ) : (
              <>
                <p className="font-medium text-slate-800 dark:text-slate-200">
                  {bn ? 'এখনো কোনো ক্লাউড ব্যাকআপ নেই' : 'No cloud backup yet'}
                </p>
                <p className="text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {bn
                    ? 'কোনো কার্ড বা Google Drive API ছাড়াই আপনার সব লেনদেন, বাজেট, লক্ষ্য ও কর্জ নিরাপদে আপনার Google অ্যাকাউন্টে সংরক্ষিত হবে।'
                    : 'Save your transactions, budgets, goals, and debts directly under your Google account—completely free, no card or Drive setup required.'}
                </p>
              </>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={() => void checkBackup()}
          disabled={checking || Boolean(busy)}
          aria-label={bn ? 'রিফ্রেশ' : 'Refresh backup status'}
          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-800 border border-transparent hover:border-slate-200 dark:hover:border-slate-700 transition-colors cursor-pointer self-start sm:self-auto disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${checking ? 'animate-spin' : ''}`} />
          {bn ? 'রিফ্রেশ' : 'Refresh'}
        </button>
      </div>

      <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400">
        <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
        <span className="leading-relaxed">
          {bn
            ? 'ব্যাকআপটি শুধু আপনার যাচাইকৃত Google অ্যাকাউন্টের সাথে যুক্ত থাকে—অন্য কোনো ব্যবহারকারী এটি দেখতে বা পরিবর্তন করতে পারবেন না।'
            : 'Each backup is strictly tied to your verified Google account and cannot be viewed or modified by anyone else.'}
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-xl px-4 py-3 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 min-w-0">
          <span className="break-words [overflow-wrap:anywhere] leading-relaxed min-w-0">
            {errorMsg}
          </span>
          {authExpired && (
            <button
              type="button"
              onClick={onRequireReauth}
              className="font-semibold underline whitespace-nowrap self-start sm:self-auto cursor-pointer shrink-0"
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
              ? 'ক্লাউডে ব্যাকআপ নিন'
              : 'Back Up Now'}
        </button>

        {backupMeta && (
          <>
            <button
              type="button"
              onClick={() => setConfirmState({ kind: 'restore', backup: backupMeta })}
              disabled={Boolean(busy) || authExpired}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap disabled:opacity-50"
            >
              <CloudDownload className="w-3.5 h-3.5" />
              {busy === 'restore'
                ? bn
                  ? 'রিস্টোর হচ্ছে...'
                  : 'Restoring...'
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

      {/* Confirmation modal for overwrite, restore, or delete */}
      {confirmState && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/50 backdrop-blur-[2px] animate-backdrop-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setConfirmState(null);
            }
          }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 space-y-4 animate-modal-in">
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {confirmState.kind === 'overwrite'
                ? bn
                  ? 'আগের ব্যাকআপ আপডেট করবেন?'
                  : 'Overwrite existing cloud backup?'
                : confirmState.kind === 'restore'
                  ? bn
                    ? 'ব্যাকআপ থেকে ডাটা রিস্টোর করবেন?'
                    : 'Restore data from cloud backup?'
                  : bn
                    ? 'ক্লাউড ব্যাকআপ মুছে ফেলবেন?'
                    : 'Delete cloud backup?'}
            </h3>

            <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
              {confirmState.kind === 'overwrite'
                ? bn
                  ? `সর্বশেষ ব্যাকআপ (${formatBackupTime(confirmState.backup.updatedAt, language)}) বর্তমান ডাটা দিয়ে প্রতিস্থাপন করা হবে।`
                  : `This will replace your cloud backup from ${formatBackupTime(confirmState.backup.updatedAt, language)} with your current records.`
                : confirmState.kind === 'restore'
                  ? bn
                    ? `বর্তমান সব রেকর্ড প্রতিস্থাপন করে ব্যাকআপের ${confirmState.backup.counts.transactions}টি লেনদেন, ${confirmState.backup.counts.budgets}টি বাজেট ও ${confirmState.backup.counts.goals}টি লক্ষ্য রিস্টোর করা হবে।`
                    : `This will replace your current records with ${confirmState.backup.counts.transactions} transactions, ${confirmState.backup.counts.budgets} budgets, and ${confirmState.backup.counts.goals} goals from your cloud backup.`
                  : bn
                    ? 'আপনার Google অ্যাকাউন্টের ক্লাউড ব্যাকআপটি স্থায়ীভাবে মুছে ফেলা হবে। এতে আপনার বর্তমান অ্যাপের ডাটা মুছবে না।'
                    : 'This will permanently delete the cloud backup saved for your Google account. Your current in-app records will not be removed.'}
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
                  if (confirmState.kind === 'overwrite') {
                    void executeBackup();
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
