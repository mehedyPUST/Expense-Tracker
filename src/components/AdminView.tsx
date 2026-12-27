import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Database,
  HardDrive,
  Lock,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  ShieldOff,
  Trash2,
  UserCheck,
  UserX,
  Users,
  X,
} from 'lucide-react';
import type { Language } from '../types';
import { ADMIN_EMAIL, type GoogleUser } from '../lib/googleAuth';
import {
  getMongoMirrorStatus,
  listAllDirectoryUsers,
  removeDirectoryUser,
  setDirectoryUserRole,
  setDirectoryUserStatus,
  type DirectoryRole,
  type DirectoryStatus,
  type DirectoryUser,
  type MongoMirrorStatus,
} from '../lib/adminDirectory';

interface AdminViewProps {
  language: Language;
  currentUser: GoogleUser;
  isSuperAdmin: boolean;
  onFeedback: (msg: string) => void;
}

type StatusFilter = 'all' | DirectoryStatus;

type ConfirmAction =
  | { kind: 'status'; user: DirectoryUser; nextStatus: DirectoryStatus }
  | { kind: 'role'; user: DirectoryUser; nextRole: DirectoryRole }
  | { kind: 'delete'; user: DirectoryUser }
  | null;

const ADMIN_DATE_CACHE = new Map<Language, Intl.DateTimeFormat>();

function formatDateTime(iso: string, language: Language): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  let formatter = ADMIN_DATE_CACHE.get(language);
  if (!formatter) {
    formatter = new Intl.DateTimeFormat(language === 'bn' ? 'bn-BD' : 'en-US', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    });
    ADMIN_DATE_CACHE.set(language, formatter);
  }
  return formatter.format(dt);
}

function sumUserRecords(user: DirectoryUser): number {
  const c = user.counts;
  return (
    (c?.transactions ?? 0) +
    (c?.budgets ?? 0) +
    (c?.goals ?? 0) +
    (c?.recurring ?? 0) +
    (c?.debts ?? 0) +
    (c?.shoppingList ?? 0)
  );
}

export function AdminView({
  language,
  currentUser,
  isSuperAdmin,
  onFeedback,
}: AdminViewProps) {
  const bn = language === 'bn';
  const [users, setUsers] = useState<DirectoryUser[]>([]);
  const [mongoStatus, setMongoStatus] = useState<MongoMirrorStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [confirmState, setConfirmState] = useState<ConfirmAction>(null);

  const loadDirectory = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [userList, mongo] = await Promise.all([
        listAllDirectoryUsers(),
        getMongoMirrorStatus(),
      ]);
      setUsers(userList);
      setMongoStatus(mongo);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
            ? 'ব্যবহারকারী তালিকা লোড করা যায়নি।'
            : 'Unable to load user directory.'
      );
    } finally {
      setLoading(false);
    }
  }, [bn]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const kpis = useMemo(() => {
    let active = 0;
    let disabled = 0;
    let driveEnabled = 0;
    let totalRecords = 0;
    for (const u of users) {
      if (u.status === 'disabled') disabled += 1;
      else active += 1;
      if (u.driveBackupEnabled) driveEnabled += 1;
      totalRecords += sumUserRecords(u);
    }
    return {
      total: users.length,
      active,
      disabled,
      driveEnabled,
      totalRecords,
    };
  }, [users]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (!q) return true;
      return (
        u.displayName.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        u.ownerUid.toLowerCase().includes(q)
      );
    });
  }, [users, search, statusFilter]);

  const executeConfirm = async () => {
    if (!confirmState) return;
    const target = confirmState.user;
    setBusyUid(target.ownerUid);
    setError('');
    try {
      if (confirmState.kind === 'status') {
        await setDirectoryUserStatus(target.ownerUid, confirmState.nextStatus);
        setUsers((prev) =>
          prev.map((u) =>
            u.ownerUid === target.ownerUid
              ? { ...u, status: confirmState.nextStatus, updatedAt: new Date().toISOString() }
              : u
          )
        );
        onFeedback(
          confirmState.nextStatus === 'disabled'
            ? bn
              ? `${target.displayName || target.email} সাসপেন্ড করা হয়েছে।`
              : `Suspended ${target.displayName || target.email}.`
            : bn
              ? `${target.displayName || target.email} পুনরায় সক্রিয় করা হয়েছে।`
              : `Reactivated ${target.displayName || target.email}.`
        );
      } else if (confirmState.kind === 'role') {
        await setDirectoryUserRole(target.ownerUid, confirmState.nextRole);
        setUsers((prev) =>
          prev.map((u) =>
            u.ownerUid === target.ownerUid
              ? { ...u, role: confirmState.nextRole, updatedAt: new Date().toISOString() }
              : u
          )
        );
        onFeedback(
          confirmState.nextRole === 'admin'
            ? bn
              ? `${target.displayName || target.email}-কে অ্যাডমিন বানানো হয়েছে।`
              : `Promoted ${target.displayName || target.email} to Admin.`
            : bn
              ? `${target.displayName || target.email}-এর অ্যাডমিন অধিকার সরানো হয়েছে।`
              : `Removed Admin role from ${target.displayName || target.email}.`
        );
      } else {
        await removeDirectoryUser(target.ownerUid);
        setUsers((prev) => prev.filter((u) => u.ownerUid !== target.ownerUid));
        onFeedback(
          bn
            ? 'ডিরেক্টরি এন্ট্রি মুছে ফেলা হয়েছে।'
            : 'Directory entry removed.'
        );
      }
      setConfirmState(null);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : bn
            ? 'অ্যাকশন সম্পন্ন করা যায়নি।'
            : 'Could not complete action.'
      );
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Privacy Guarantee Banner */}
      <section className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-teal-200/80 dark:border-teal-900/70 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/70 text-teal-700 dark:text-teal-300 flex items-center justify-center shrink-0">
            <Lock className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-[15px] font-semibold text-slate-900 dark:text-slate-50">
                {bn ? 'জিরো পার্সোনাল ডেটা অ্যাক্সেস' : 'Zero Personal Data Access'}
              </h2>
              <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/70">
                {bn ? 'রুলেস দ্বারা সুরক্ষিত' : 'Rules Enforced'}
              </span>
            </div>
            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 mt-1 leading-relaxed">
              {bn
                ? 'এই প্যানেল থেকে শুধুমাত্র ব্যবহারকারীর বেসিক অ্যাকাউন্ট তথ্য, স্ট্যাটাস ও মোট রেকর্ডের সংখ্যা দেখা যায়। কারও লেনদেন, টাকার পরিমাণ, নোট, বাজেট, ঋণ বা Google Drive ফাইল অ্যাডমিন দেখতে পারবেন না।'
                : 'This panel only displays basic account metadata, status, and aggregate record counts. Personal transactions, amounts, notes, budgets, debts, and Google Drive files are structurally inaccessible to admins.'}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void loadDirectory()}
          disabled={loading}
          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 rounded-xl text-xs font-medium bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{bn ? 'রিফ্রেশ' : 'Refresh'}</span>
        </button>
      </section>

      {/* KPI Row */}
      <section className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
        {[
          {
            label: bn ? 'মোট ব্যবহারকারী' : 'Total Users',
            value: kpis.total,
            accent: 'text-slate-900 dark:text-slate-50',
          },
          {
            label: bn ? 'সক্রিয়' : 'Active',
            value: kpis.active,
            accent: 'text-teal-700 dark:text-teal-400',
          },
          {
            label: bn ? 'সাসপেন্ডেড' : 'Suspended',
            value: kpis.disabled,
            accent: kpis.disabled > 0 ? 'text-rose-600 dark:text-rose-400' : 'text-slate-900 dark:text-slate-50',
          },
          {
            label: bn ? 'Drive ব্যাকআপ চালু' : 'Drive Auto-Backup',
            value: kpis.driveEnabled,
            accent: 'text-blue-700 dark:text-blue-400',
          },
          {
            label: bn ? 'মোট রেকর্ড' : 'Total Records',
            value: kpis.totalRecords,
            accent: 'text-slate-900 dark:text-slate-50',
          },
        ].map((item) => (
          <div
            key={item.label}
            className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-4"
          >
            <p className="text-[11px] sm:text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {item.label}
            </p>
            <p className={`text-2xl font-bold font-mono tabular-nums mt-1.5 ${item.accent}`}>
              {item.value.toLocaleString('en-US')}
            </p>
          </div>
        ))}
      </section>

      {/* Storage Infrastructure Overview */}
      <section className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-5">
        <div className="flex items-center gap-2 mb-4">
          <Database className="w-4 h-4 text-teal-700 dark:text-teal-400" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            {bn ? 'স্টোরেজ ও ব্যাকআপ ইনফ্রাস্ট্রাকচার' : 'Storage & Backup Infrastructure'}
          </h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {/* Firestore */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Database className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                Firebase Firestore
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {bn ? 'সক্রিয়' : 'Live'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              {bn
                ? 'প্রাইমারি পার-ইউজার ডাটাবেজ। শুধুমাত্র ডেটার মালিক নিজের কালেকশন পড়তে পারবেন।'
                : 'Primary per-user database. Strictly isolated by owner UID rules.'}
            </p>
          </div>

          {/* Google Drive */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <HardDrive className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400" />
                Google Drive App Folder
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-blue-700 dark:text-blue-400">
                <CheckCircle2 className="w-3.5 h-3.5" />
                {bn ? 'OAuth চালু' : 'OAuth Active'}
              </span>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              {bn
                ? 'প্রতিটি ব্যবহারকারীর নিজস্ব Drive-এর গোপন appDataFolder-এ অটো ব্যাকআপ সংরক্ষিত হয়।'
                : 'Per-user hidden appDataFolder auto-backup owned solely by each user.'}
            </p>
          </div>

          {/* MongoDB Mirror */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-slate-100">
                <Shield className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400" />
                MongoDB Mirror
              </span>
              {mongoStatus?.mongoConfigured ? (
                <span className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700 dark:text-teal-400">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  {bn ? 'সংযুক্ত' : 'Connected'}
                </span>
              ) : (
                <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium rounded bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-900/70">
                  {bn ? 'অপেক্ষমাণ' : 'Optional'}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1.5 leading-relaxed">
              {mongoStatus?.mongoConfigured
                ? bn
                  ? 'MONGODB_URI সংযুক্ত আছে; পরিবর্তন হলে অটো-মিরর হচ্ছে।'
                  : 'MONGODB_URI connected; snapshots mirror automatically per UID.'
                : bn
                  ? 'সক্রিয় করতে সার্ভারের .env ফাইলে MONGODB_URI সেট করুন।'
                  : 'Set MONGODB_URI in server environment to activate automatic mirroring.'}
            </p>
          </div>
        </div>
      </section>

      {error && (
        <div className="rounded-xl px-4 py-3 text-sm bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200">
          {error}
        </div>
      )}

      {/* User Directory Table */}
      <section className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 overflow-hidden">
        <div className="p-4 sm:p-5 border-b border-slate-200/75 dark:border-slate-800/80 flex flex-col gap-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4 text-teal-700 dark:text-teal-400" />
            <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {bn ? 'ব্যবহারকারী ডিরেক্টরি' : 'User Directory'}
            </h3>
            <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
              ({filteredUsers.length})
            </span>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={bn ? 'নাম বা ইমেইল খুঁজুন...' : 'Search name or email...'}
                className="w-full sm:w-56 pl-8 pr-3 py-1.5 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-teal-500/30"
              />
            </div>

            <div className="grid grid-cols-3 sm:inline-flex rounded-xl bg-slate-100 dark:bg-slate-900 p-0.5 border border-slate-200/70 dark:border-slate-800">
              {(
                [
                  { id: 'all', label: bn ? 'সব' : 'All' },
                  { id: 'active', label: bn ? 'সক্রিয়' : 'Active' },
                  { id: 'disabled', label: bn ? 'সাসপেন্ড' : 'Suspended' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1.5 sm:py-1 text-xs font-medium rounded-lg transition-colors whitespace-nowrap cursor-pointer text-center ${
                    statusFilter === tab.id
                      ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
          </div>
          {isSuperAdmin && (
            <p className="text-[11px] sm:text-xs text-slate-500 dark:text-slate-400">
              {bn
                ? 'নতুন অ্যাডমিন যোগ করতে: যাকে অ্যাডমিন বানাতে চান তাকে একবার Google দিয়ে সাইন ইন করতে বলুন, তারপর নিচের তালিকা থেকে তার পাশে "Make Admin" বাটনে ক্লিক করুন।'
                : 'To add a new admin: ask them to sign in once with Google, then click "Make Admin" next to their account below.'}
            </p>
          )}
        </div>

        {loading ? (
          <div className="py-16 flex items-center justify-center">
            <div className="w-6 h-6 rounded-full border-2 border-teal-700/20 border-t-teal-700 dark:border-teal-400/20 dark:border-t-teal-400 animate-spin" />
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-14 px-6 text-center">
            <Users className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-700 mb-2" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
              {bn ? 'কোনো ব্যবহারকারী পাওয়া যায়নি' : 'No matching users found'}
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              {bn
                ? 'সার্চ বা ফিল্টার পরিবর্তন করে আবার দেখুন।'
                : 'Try adjusting your search query or status filter.'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200/70 dark:border-slate-800/80 bg-slate-50/70 dark:bg-slate-900/40">
                  <th className="py-2.5 px-4 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {bn ? 'ব্যবহারকারী' : 'User'}
                  </th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {bn ? 'রোল / স্ট্যাটাস' : 'Role / Status'}
                  </th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {bn ? 'ব্যাকআপ' : 'Drive'}
                  </th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {bn ? 'মোট রেকর্ড (গণনা)' : 'Record Counts'}
                  </th>
                  <th className="py-2.5 px-3 text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {bn ? 'যোগদান / সর্বশেষ সক্রিয়' : 'Joined / Active'}
                  </th>
                  <th className="py-2.5 px-4 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                    {bn ? 'অ্যাকশন' : 'Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                {filteredUsers.map((u) => {
                  const isSelf = u.ownerUid === currentUser.uid;
                  const isSuperRow = u.email.toLowerCase() === ADMIN_EMAIL;
                  const isAdminRole = u.role === 'admin' || isSuperRow;
                  const isBusy = busyUid === u.ownerUid;
                  const canToggleRole = isSuperAdmin && !isSelf && !isSuperRow && !isBusy;
                  const canToggleStatus =
                    !isSelf && !isSuperRow && (isSuperAdmin || !isAdminRole) && !isBusy;
                  const canRemove = isSuperAdmin && !isSelf && !isSuperRow && !isBusy;
                  return (
                    <tr
                      key={u.ownerUid}
                      className="hover:bg-slate-50/70 dark:hover:bg-slate-900/35 transition-colors"
                    >
                      <td className="py-3 px-4 min-w-[200px]">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-full bg-teal-700/10 dark:bg-teal-400/15 text-teal-800 dark:text-teal-300 text-xs font-semibold flex items-center justify-center shrink-0">
                            {(u.displayName || u.email || 'U').slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="text-[13px] font-medium text-slate-900 dark:text-slate-100 truncate max-w-[200px]">
                              {u.displayName || (bn ? 'নামহীন ব্যবহারকারী' : 'Unnamed User')}
                              {isSelf && (
                                <span className="ml-1.5 text-[10px] font-semibold text-teal-700 dark:text-teal-400">
                                  ({bn ? 'আপনি' : 'You'})
                                </span>
                              )}
                            </p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                              {u.email || u.ownerUid}
                            </p>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                              isSuperRow
                                ? 'bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border-indigo-200/80 dark:border-indigo-800/80'
                                : isAdminRole
                                  ? 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border-teal-200/80 dark:border-teal-800/80'
                                  : 'bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border-slate-200/80 dark:border-slate-700/80'
                            }`}
                          >
                            {isSuperRow
                              ? bn
                                ? 'সুপার অ্যাডমিন'
                                : 'Super Admin'
                              : isAdminRole
                                ? bn
                                  ? 'অ্যাডমিন'
                                  : 'Admin'
                                : bn
                                  ? 'ইউজার'
                                  : 'User'}
                          </span>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 text-[11px] font-medium rounded-md border ${
                              u.status === 'disabled'
                                ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200/80 dark:border-rose-900/70'
                                : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200/80 dark:border-emerald-900/60'
                            }`}
                          >
                            {u.status === 'disabled'
                              ? bn
                                ? 'সাসপেন্ড'
                                : 'Suspended'
                              : bn
                                ? 'সক্রিয়'
                                : 'Active'}
                          </span>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                            u.driveBackupEnabled
                              ? 'text-blue-700 dark:text-blue-400'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          <HardDrive className="w-3.5 h-3.5" />
                          {u.driveBackupEnabled ? (bn ? 'চালু' : 'On') : bn ? 'বন্ধ' : 'Off'}
                        </span>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="text-xs font-mono tabular-nums text-slate-800 dark:text-slate-200">
                          {u.counts.transactions} {bn ? 'লেনদেন' : 'Tx'} · {u.counts.budgets}{' '}
                          {bn ? 'বাজেট' : 'Bdg'} · {u.counts.goals} {bn ? 'লক্ষ্য' : 'Goal'}
                        </p>
                        <p className="text-[11px] font-mono tabular-nums text-slate-500 dark:text-slate-400 mt-0.5">
                          {u.counts.recurring} {bn ? 'রিকারিং' : 'Rec'} · {u.counts.debts}{' '}
                          {bn ? 'ঋণ' : 'Debt'} · {u.counts.shoppingList} {bn ? 'বাজার' : 'Shop'}
                        </p>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-500 dark:text-slate-400">
                        <div>{formatDateTime(u.createdAt, language)}</div>
                        <div className="text-[11px] text-slate-400 dark:text-slate-500">
                          {bn ? 'সক্রিয়:' : 'Active:'} {formatDateTime(u.lastActiveAt, language)}
                        </div>
                      </td>

                      <td className="py-3 px-4 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1.5">
                          {isSuperAdmin && (
                            <button
                              type="button"
                              disabled={!canToggleRole}
                              onClick={() =>
                                setConfirmState({
                                  kind: 'role',
                                  user: u,
                                  nextRole: isAdminRole ? 'user' : 'admin',
                                })
                              }
                              title={
                                isSuperRow || isSelf
                                  ? bn
                                    ? 'সুপার অ্যাডমিন রোল পরিবর্তন করা যাবে না'
                                    : 'Super Admin role cannot be changed'
                                  : isAdminRole
                                    ? bn
                                      ? 'অ্যাডমিন অধিকার সরান'
                                      : 'Remove Admin'
                                    : bn
                                      ? 'অ্যাডমিন বানান'
                                      : 'Make Admin'
                              }
                              className={`inline-flex items-center gap-1 min-h-[34px] px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                                isAdminRole
                                  ? 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  : 'border-teal-200 dark:border-teal-800/80 text-teal-700 dark:text-teal-300 hover:bg-teal-50 dark:hover:bg-teal-950/50'
                              }`}
                            >
                              {isAdminRole ? (
                                <>
                                  <ShieldOff className="w-3.5 h-3.5" />
                                  <span>{bn ? 'রোল সরান' : 'Demote'}</span>
                                </>
                              ) : (
                                <>
                                  <ShieldCheck className="w-3.5 h-3.5" />
                                  <span>{bn ? 'অ্যাডমিন বানান' : 'Make Admin'}</span>
                                </>
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            disabled={!canToggleStatus}
                            onClick={() =>
                              setConfirmState({
                                kind: 'status',
                                user: u,
                                nextStatus: u.status === 'disabled' ? 'active' : 'disabled',
                              })
                            }
                            title={
                              isSelf || isSuperRow
                                ? bn
                                  ? 'সুপার অ্যাডমিন অ্যাকাউন্ট পরিবর্তন করা যাবে না'
                                  : 'Super Admin account cannot be suspended'
                                : !isSuperAdmin && isAdminRole
                                  ? bn
                                    ? 'শুধুমাত্র সুপার অ্যাডমিন অন্য অ্যাডমিনকে সাসপেন্ড করতে পারবেন'
                                    : 'Only Super Admin can suspend another admin'
                                  : u.status === 'disabled'
                                    ? bn
                                      ? 'পুনরায় সক্রিয় করুন'
                                      : 'Reactivate'
                                    : bn
                                      ? 'সাসপেন্ড করুন'
                                      : 'Suspend'
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed ${
                              u.status === 'disabled'
                                ? 'border-emerald-200 dark:border-emerald-900/70 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40'
                                : 'border-amber-200 dark:border-amber-900/70 text-amber-700 dark:text-amber-300 hover:bg-amber-50 dark:hover:bg-amber-950/40'
                            }`}
                          >
                            {u.status === 'disabled' ? (
                              <>
                                <UserCheck className="w-3.5 h-3.5" />
                                <span>{bn ? 'সক্রিয়' : 'Activate'}</span>
                              </>
                            ) : (
                              <>
                                <UserX className="w-3.5 h-3.5" />
                                <span>{bn ? 'সাসপেন্ড' : 'Suspend'}</span>
                              </>
                            )}
                          </button>

                          {isSuperAdmin && (
                            <button
                              type="button"
                              disabled={!canRemove}
                              onClick={() => setConfirmState({ kind: 'delete', user: u })}
                              aria-label={bn ? 'ডিরেক্টরি থেকে মুছুন' : 'Remove directory entry'}
                              title={
                                isSelf || isSuperRow
                                  ? bn
                                    ? 'সুপার অ্যাডমিন এন্ট্রি মুছা যাবে না'
                                    : 'Super Admin entry cannot be removed'
                                  : bn
                                    ? 'ডিরেক্টরি থেকে মুছুন'
                                    : 'Remove directory entry'
                              }
                              className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:border-rose-200 dark:hover:border-rose-900/70 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Confirmation Modal */}
      {confirmState && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/55 animate-backdrop-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !busyUid) setConfirmState(null);
          }}
        >
          <div className="w-full max-w-md max-h-[90dvh] overflow-y-auto overscroll-contain rounded-2xl surface-elevated bg-white dark:bg-[#0D121D] border border-slate-200 dark:border-slate-800 p-5 space-y-4 animate-modal-in">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    confirmState.kind === 'delete' ||
                    (confirmState.kind === 'status' && confirmState.nextStatus === 'disabled')
                      ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-600 dark:text-rose-400'
                      : confirmState.kind === 'role' && confirmState.nextRole === 'user'
                        ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400'
                        : 'bg-teal-50 dark:bg-teal-950/50 text-teal-700 dark:text-teal-300'
                  }`}
                >
                  {confirmState.kind === 'delete' ? (
                    <Trash2 className="w-4 h-4" />
                  ) : confirmState.kind === 'role' ? (
                    confirmState.nextRole === 'admin' ? (
                      <ShieldCheck className="w-4 h-4" />
                    ) : (
                      <ShieldOff className="w-4 h-4" />
                    )
                  ) : confirmState.nextStatus === 'disabled' ? (
                    <UserX className="w-4 h-4" />
                  ) : (
                    <UserCheck className="w-4 h-4" />
                  )}
                </div>
                <h4 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {confirmState.kind === 'delete'
                    ? bn
                      ? 'ডিরেক্টরি এন্ট্রি মুছবেন?'
                      : 'Remove Directory Entry?'
                    : confirmState.kind === 'role'
                      ? confirmState.nextRole === 'admin'
                        ? bn
                          ? 'অ্যাডমিন বানাবেন?'
                          : 'Promote to Admin?'
                        : bn
                          ? 'অ্যাডমিন রোল সরাবেন?'
                          : 'Remove Admin Role?'
                      : confirmState.nextStatus === 'disabled'
                        ? bn
                          ? 'ব্যবহারকারীকে সাসপেন্ড করবেন?'
                          : 'Suspend User Account?'
                        : bn
                          ? 'ব্যবহারকারীকে পুনরায় সক্রিয় করবেন?'
                          : 'Reactivate User Account?'}
                </h4>
              </div>
              <button
                type="button"
                disabled={Boolean(busyUid)}
                onClick={() => setConfirmState(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                aria-label={bn ? 'বন্ধ করুন' : 'Close'}
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-xs sm:text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed">
              {confirmState.kind === 'delete'
                ? bn
                  ? `${confirmState.user.displayName || confirmState.user.email}-এর শুধুমাত্র ডিরেক্টরি মেটাডেটা মুছে যাবে। ব্যবহারকারীর ব্যক্তিগত Firestore বা Google Drive ডেটা অক্ষত থাকবে।`
                  : `This only removes ${confirmState.user.displayName || confirmState.user.email}'s metadata entry from the admin directory. Their personal Firestore and Google Drive data remain untouched.`
                : confirmState.kind === 'role'
                  ? confirmState.nextRole === 'admin'
                    ? bn
                      ? `${confirmState.user.displayName || confirmState.user.email} এখন থেকে Admin Panel দেখতে পারবেন এবং সাধারণ ব্যবহারকারীদের বেসিক মেটাডেটা ও স্ট্যাটাস ম্যানেজ করতে পারবেন। কারও ব্যক্তিগত আর্থিক ডেটা তিনি দেখতে পারবেন না।`
                      : `${confirmState.user.displayName || confirmState.user.email} will gain access to the Admin Panel to view basic metadata and manage regular user statuses. Personal financial data remains strictly hidden.`
                    : bn
                      ? `${confirmState.user.displayName || confirmState.user.email} আর Admin Panel দেখতে পারবেন না, তবে তার ব্যক্তিগত অ্যাকাউন্ট স্বাভাবিক থাকবে।`
                      : `${confirmState.user.displayName || confirmState.user.email} will lose Admin Panel access while keeping their personal account intact.`
                  : confirmState.nextStatus === 'disabled'
                    ? bn
                      ? `${confirmState.user.displayName || confirmState.user.email} আর অ্যাপে প্রবেশ করতে পারবেন না যতক্ষণ না আপনি পুনরায় সক্রিয় করেন।`
                      : `${confirmState.user.displayName || confirmState.user.email} will be blocked from accessing the app until reactivated.`
                    : bn
                      ? `${confirmState.user.displayName || confirmState.user.email} আবার স্বাভাবিকভাবে অ্যাপ ব্যবহার করতে পারবেন।`
                      : `${confirmState.user.displayName || confirmState.user.email} will regain normal access to the app.`}
            </p>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(busyUid)}
                onClick={() => setConfirmState(null)}
                className="px-3.5 py-2 text-xs font-medium rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              >
                {bn ? 'বাতিল' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={Boolean(busyUid)}
                onClick={() => void executeConfirm()}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl text-white transition-colors disabled:opacity-50 cursor-pointer ${
                  confirmState.kind === 'delete' ||
                  (confirmState.kind === 'status' && confirmState.nextStatus === 'disabled')
                    ? 'bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500'
                    : confirmState.kind === 'role' && confirmState.nextRole === 'user'
                      ? 'bg-amber-600 hover:bg-amber-700 dark:bg-amber-600 dark:hover:bg-amber-500'
                      : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500'
                }`}
              >
                {busyUid
                  ? bn
                    ? 'অপেক্ষা করুন...'
                    : 'Working...'
                  : confirmState.kind === 'delete'
                    ? bn
                      ? 'মুছে ফেলুন'
                      : 'Remove'
                    : confirmState.kind === 'role'
                      ? confirmState.nextRole === 'admin'
                        ? bn
                          ? 'অ্যাডমিন বানান'
                          : 'Promote'
                        : bn
                          ? 'রোল সরান'
                          : 'Remove Role'
                      : confirmState.nextStatus === 'disabled'
                        ? bn
                          ? 'সাসপেন্ড করুন'
                          : 'Suspend'
                        : bn
                          ? 'সক্রিয় করুন'
                          : 'Activate'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
