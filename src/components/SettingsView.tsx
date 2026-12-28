'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Cloud,
  Database,
  Download,
  FileJson,
  FileSpreadsheet,
  LogOut,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  User,
  Wallet,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  CurrencyCode,
  HealthStatus,
  Language,
  WalletBalance,
} from '../types';
import { COPY, translateAccount, translateCategory } from '../lib/i18n';
import { api } from '../lib/api';
import { formatMoney } from '../lib/format';
import { buildBalanceMap, getWalletMeta } from '../lib/wallets';
import type { GoogleUser } from '../lib/googleAuth';
import type { AppThemeMode } from '../lib/routes';
import { GoogleDriveBackupCard } from './GoogleDriveBackupCard';
import { NumericInput } from './NumericInput';
import { PWAInstallButton } from './PWAInstallButton';
import { ThemeSwitcher } from './ThemeSwitcher';
import { CategoryIcon } from './CategoryIcon';
import { SmartCategoryRulesCard } from './SmartCategoryRulesCard';

interface SettingsViewProps {
  settings: AppSettings;
  walletBalances?: WalletBalance[];
  privacyMode?: boolean;
  themeMode?: AppThemeMode;
  onChangeThemeMode?: (next: AppThemeMode) => void;
  health: HealthStatus | null;
  googleUser?: GoogleUser | null;
  onRequireReauth?: () => void;
  onSignOut?: () => void;
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onManageWallets?: () => void;
  onOpenOnboarding?: () => void;
  onDataChanged: (message: string) => Promise<void>;
  onToast?: (message: string) => void;
}

type SettingsTab = 'general' | 'organize' | 'backup';

const CURRENCIES: Array<{ code: CurrencyCode; label: string }> = [
  { code: 'BDT', label: 'BDT (৳)' },
  { code: 'USD', label: 'USD ($)' },
  { code: 'EUR', label: 'EUR (€)' },
  { code: 'GBP', label: 'GBP (£)' },
  { code: 'INR', label: 'INR (₹)' },
];

export function SettingsView({
  settings,
  walletBalances = [],
  privacyMode = false,
  themeMode,
  onChangeThemeMode,
  health,
  googleUser = null,
  onRequireReauth,
  onSignOut,
  onUpdateSettings,
  onManageWallets,
  onOpenOnboarding,
  onDataChanged,
  onToast,
}: SettingsViewProps) {
  const effectiveThemeMode: AppThemeMode = themeMode ?? settings.theme;
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const numCls = bn ? 'font-sans tabular-nums' : 'font-mono tabular-nums';
  const fileRef = useRef<HTMLInputElement | null>(null);

  const walletBalanceMap = useMemo(() => buildBalanceMap(walletBalances), [walletBalances]);
  const totalLiquid = useMemo(
    () => walletBalances.reduce((s, w) => s + w.balance, 0),
    [walletBalances]
  );

  const money = (amount: number) =>
    privacyMode
      ? '•••••'
      : formatMoney(amount, settings.currency, {
          decimals: Math.abs(amount) % 1 === 0 ? 0 : 2,
        });

  const [activeTab, setActiveTab] = useState<SettingsTab>('general');
  const [profileName, setProfileName] = useState(settings.profileName);
  const [basicAddress, setBasicAddress] = useState(settings.basicAddress ?? '');
  const [monthlyIncomeGoal, setMonthlyIncomeGoal] = useState(String(settings.monthlyIncomeGoal));
  const [avatarFailed, setAvatarFailed] = useState(false);

  const [newWallet, setNewWallet] = useState('');
  const [confirmRemoveWallet, setConfirmRemoveWallet] = useState<string | null>(null);
  const [catTab, setCatTab] = useState<'expense' | 'income'>('expense');
  const [newCategory, setNewCategory] = useState('');
  const [confirmRemoveCat, setConfirmRemoveCat] = useState<string | null>(null);

  const [confirmClear, setConfirmClear] = useState(false);
  const [confirmSeed, setConfirmSeed] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setProfileName(settings.profileName);
    setBasicAddress(settings.basicAddress ?? '');
    setMonthlyIncomeGoal(String(settings.monthlyIncomeGoal));
  }, [settings.profileName, settings.basicAddress, settings.monthlyIncomeGoal]);

  const profileDirty =
    profileName.trim() !== settings.profileName.trim() ||
    basicAddress.trim() !== (settings.basicAddress ?? '').trim() ||
    Number(monthlyIncomeGoal || 0) !== Number(settings.monthlyIncomeGoal || 0);

  const flash = (msg: string) => {
    setErrorMsg('');
    if (onToast) {
      onToast(msg);
      return;
    }
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const showError = (err: unknown, fallback: string) => {
    const msg = err instanceof Error ? err.message : fallback;
    setErrorMsg(msg);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setErrorMsg('');
    try {
      await onUpdateSettings({
        profileName: profileName.trim() || settings.profileName,
        basicAddress: basicAddress.trim().slice(0, 160),
        monthlyIncomeGoal: Math.max(0, Number(monthlyIncomeGoal) || 0),
      });
      flash(t.settingsSaved);
    } catch (err) {
      showError(err, bn ? 'সেটিংস সংরক্ষণ করা যায়নি।' : 'Could not save settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleAddWallet = async () => {
    const trimmed = newWallet.trim();
    if (!trimmed) return;
    if (settings.accounts.some((a) => a.toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg(bn ? 'এই ওয়ালেটটি আগে থেকেই আছে।' : 'This wallet already exists.');
      return;
    }
    setBusyAction('add-wallet');
    setErrorMsg('');
    try {
      await onUpdateSettings({ accounts: [...settings.accounts, trimmed] });
      setNewWallet('');
      flash(bn ? 'নতুন ওয়ালেট যোগ হয়েছে।' : 'Wallet added.');
    } catch (err) {
      showError(err, bn ? 'ওয়ালেট যোগ করা যায়নি।' : 'Could not add wallet.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveWallet = async (name: string) => {
    if (settings.accounts.length <= 1) return;
    setBusyAction(`rm-wallet-${name}`);
    setErrorMsg('');
    try {
      await onUpdateSettings({ accounts: settings.accounts.filter((a) => a !== name) });
      setConfirmRemoveWallet(null);
      flash(bn ? 'ওয়ালেট সরানো হয়েছে।' : 'Wallet removed.');
    } catch (err) {
      showError(err, bn ? 'ওয়ালেট সরানো যায়নি।' : 'Could not remove wallet.');
    } finally {
      setBusyAction(null);
    }
  };

  const activeCategories =
    catTab === 'expense' ? settings.expenseCategories : settings.incomeCategories;

  const handleAddCategory = async () => {
    const trimmed = newCategory.trim();
    if (!trimmed) return;
    if (activeCategories.some((c) => c.toLowerCase() === trimmed.toLowerCase())) {
      setErrorMsg(bn ? 'এই ক্যাটাগরিটি আগে থেকেই আছে।' : 'This category already exists.');
      return;
    }
    setBusyAction('add-cat');
    setErrorMsg('');
    try {
      const next = [...activeCategories, trimmed];
      await onUpdateSettings(
        catTab === 'expense' ? { expenseCategories: next } : { incomeCategories: next }
      );
      setNewCategory('');
      flash(bn ? 'নতুন ক্যাটাগরি যোগ হয়েছে।' : 'Category added.');
    } catch (err) {
      showError(err, bn ? 'ক্যাটাগরি যোগ করা যায়নি।' : 'Could not add category.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveCategory = async (name: string) => {
    if (activeCategories.length <= 1) return;
    setBusyAction(`rm-cat-${name}`);
    setErrorMsg('');
    try {
      const next = activeCategories.filter((c) => c !== name);
      await onUpdateSettings(
        catTab === 'expense' ? { expenseCategories: next } : { incomeCategories: next }
      );
      setConfirmRemoveCat(null);
      flash(bn ? 'ক্যাটাগরি সরানো হয়েছে।' : 'Category removed.');
    } catch (err) {
      showError(err, bn ? 'ক্যাটাগরি সরানো যায়নি।' : 'Could not remove category.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusyAction('import');
    setErrorMsg('');
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.importSnapshot(parsed);
      await onDataChanged(
        bn
          ? `${res.importedTransactions}টি লেনদেন সফলভাবে রিস্টোর হয়েছে।`
          : `Imported ${res.importedTransactions} transactions.`
      );
    } catch (err) {
      showError(err, bn ? 'সঠিক JSON ব্যাকআপ ফাইল নির্বাচন করুন।' : 'Invalid backup file.');
    } finally {
      setBusyAction(null);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleExportCsv = async () => {
    setBusyAction('csv');
    setErrorMsg('');
    try {
      const csv = await api.exportCsv();
      const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wafir-expenses.csv';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flash(bn ? 'CSV ফাইল ডাউনলোড হয়েছে।' : 'CSV file downloaded.');
    } catch (err) {
      showError(err, bn ? 'CSV তৈরি করা যায়নি।' : 'Could not export CSV.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleExportJson = async () => {
    setBusyAction('json');
    setErrorMsg('');
    try {
      const snap = await api.exportSnapshot();
      const blob = new Blob([JSON.stringify(snap, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'wafir-backup.json';
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      flash(bn ? 'ব্যাকআপ ফাইল ডাউনলোড হয়েছে।' : 'JSON backup downloaded.');
    } catch (err) {
      showError(err, bn ? 'ব্যাকআপ তৈরি করা যায়নি।' : 'Could not export backup.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSeed = async () => {
    setBusyAction('seed');
    setErrorMsg('');
    try {
      await api.seedData();
      setConfirmSeed(false);
      await onDataChanged(bn ? 'ডেমো ডাটা লোড হয়েছে।' : 'Sample data loaded.');
    } catch (err) {
      showError(err, bn ? 'ডেমো ডাটা লোড করা যায়নি।' : 'Could not load sample data.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleClear = async () => {
    setBusyAction('clear');
    setErrorMsg('');
    try {
      await api.clearData();
      setConfirmClear(false);
      await onDataChanged(bn ? 'সব ডাটা মুছে ফেলা হয়েছে।' : 'All records cleared.');
    } catch (err) {
      showError(err, bn ? 'ডাটা মুছে ফেলা যায়নি।' : 'Could not clear data.');
    } finally {
      setBusyAction(null);
    }
  };

  const tabs: Array<{ key: SettingsTab; label: string; icon: typeof User }> = [
    { key: 'general', label: bn ? 'সাধারণ' : 'General', icon: User },
    {
      key: 'organize',
      label: bn ? 'ওয়ালেট ও ক্যাটাগরি' : 'Wallets & Categories',
      icon: Wallet,
    },
    { key: 'backup', label: bn ? 'ব্যাকআপ ও ডাটা' : 'Backup & Data', icon: Cloud },
  ];

  const userDisplayName = googleUser?.displayName || settings.profileName;

  return (
    <div className="space-y-5 w-full min-w-0">
      {/* Header + Segmented Tabs */}
      <div className="flex flex-col gap-3">
        <p className="text-sm text-slate-600 dark:text-slate-400">{t.settingsSubtitle}</p>

        <div
          role="tablist"
          aria-label={bn ? 'সেটিংস বিভাগ' : 'Settings sections'}
          className="flex items-center gap-1 p-1 rounded-2xl bg-slate-200/65 dark:bg-[#17202a] classic:bg-[#eff1f2] overflow-x-auto no-scrollbar w-full sm:w-fit"
        >
          {tabs.map(({ key, label, icon: Icon }) => {
            const active = activeTab === key;
            return (
              <button
                key={key}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => {
                  setActiveTab(key);
                  setErrorMsg('');
                }}
                className={`inline-flex items-center justify-center gap-2 min-h-[40px] px-4 py-2 rounded-xl text-[13px] font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-white dark:bg-[#151c24] classic:bg-white text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    active ? 'text-emerald-600 dark:text-[#58b594] classic:text-[#b4532a]' : ''
                  }`}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {feedback && (
        <div
          role="status"
          className="rounded-xl px-4 py-2.5 text-xs font-medium bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 flex items-center gap-2"
        >
          <Check className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-xl px-4 py-2.5 text-xs font-medium bg-rose-50 dark:bg-rose-950/45 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3"
        >
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={() => setErrorMsg('')}
            className="underline cursor-pointer shrink-0"
          >
            {t.close}
          </button>
        </div>
      )}

      {/* TAB 1: GENERAL */}
      {activeTab === 'general' && (
        <div className="space-y-5 animate-panel-in">
          <PWAInstallButton
            language={settings.language}
            variant="card"
            uid={googleUser?.uid}
          />

          {/* Account & Profile Card */}
          <div className="rounded-2xl surface-card bg-white dark:bg-[#151c24] border border-slate-200/80 dark:border-[#283442] overflow-hidden">
            <div className="p-5 sm:p-6 surface-hero border-b border-slate-100 dark:border-[#283442] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3.5 min-w-0">
                {googleUser?.photoURL && !avatarFailed ? (
                  <img
                    src={googleUser.photoURL}
                    alt={userDisplayName}
                    referrerPolicy="no-referrer"
                    onError={() => setAvatarFailed(true)}
                    className="w-12 h-12 rounded-full object-cover ring-2 ring-emerald-500/20 dark:ring-[#58b594]/25 classic:ring-[#b4532a]/25 shrink-0"
                  />
                ) : (
                  <div className="w-12 h-12 rounded-full bg-emerald-700 dark:bg-[#58b594] classic:bg-[#b4532a] text-white dark:text-[#0e1318] classic:text-white text-base font-bold flex items-center justify-center shrink-0">
                    {userDisplayName.slice(0, 1).toUpperCase()}
                  </div>
                )}
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-slate-900 dark:text-white truncate">
                    {userDisplayName}
                  </h2>
                  <p className="text-xs text-slate-600 dark:text-slate-400 truncate mt-0.5">
                    {googleUser?.email || (bn ? 'সংযুক্ত অ্যাকাউন্ট' : 'Connected Account')}
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                {onOpenOnboarding && (
                  <button
                    type="button"
                    onClick={onOpenOnboarding}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold rounded-xl border border-emerald-200 dark:border-emerald-500/35 classic:border-[#b4532a]/35 bg-white/90 dark:bg-[#172029] text-emerald-800 dark:text-[#58b594] classic:text-[#8c4020] hover:bg-emerald-50 dark:hover:bg-[#1c2630] transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {bn ? 'সেটআপ গাইড' : 'Setup Guide'}
                  </button>
                )}
                {onSignOut && (
                  <button
                    type="button"
                    onClick={onSignOut}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold rounded-xl border border-rose-200/90 dark:border-rose-900/60 bg-rose-50/75 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 hover:bg-rose-100/80 dark:hover:bg-rose-950/60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    {bn ? 'সাইন আউট' : 'Sign Out'}
                  </button>
                )}
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="p-5 sm:p-6 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="pref-profile-name"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    {t.profileNameLabel}
                  </label>
                  <input
                    id="pref-profile-name"
                    type="text"
                    value={profileName}
                    onChange={(e) => setProfileName(e.target.value)}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="pref-income-goal"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    {t.monthlyIncomeGoalLabel}
                  </label>
                  <NumericInput
                    id="pref-income-goal"
                    language={settings.language}
                    value={monthlyIncomeGoal}
                    onValueChange={setMonthlyIncomeGoal}
                    className={`w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none ${numCls}`}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="pref-basic-address"
                    className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5"
                  >
                    {bn ? 'সাধারণ ঠিকানা (এলাকা / শহর)' : 'Area / City (Optional)'}
                  </label>
                  <input
                    id="pref-basic-address"
                    type="text"
                    maxLength={160}
                    value={basicAddress}
                    onChange={(e) => setBasicAddress(e.target.value)}
                    placeholder={bn ? 'যেমন: মিরপুর, ঢাকা' : 'e.g. Mirpur, Dhaka'}
                    className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                  />
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    {bn
                      ? 'শুধু এলাকা বা শহর লিখুন — এনআইডি বা গোপন তথ্য দেবেন না।'
                      : 'City or neighborhood only — avoid sensitive personal info.'}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-slate-100 dark:border-[#283442]">
                <span className="text-xs text-slate-500 dark:text-slate-400">
                  {profileDirty
                    ? bn
                      ? 'অসংরক্ষিত পরিবর্তন আছে'
                      : 'You have unsaved changes'
                    : bn
                      ? 'সব পরিবর্তন সংরক্ষিত'
                      : 'All changes saved'}
                </span>
                <button
                  type="submit"
                  disabled={saving || !profileDirty}
                  className="inline-flex items-center gap-1.5 min-h-[40px] px-5 py-2 text-sm font-semibold text-white dark:text-[#0e1318] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#58b594] dark:hover:bg-[#64be9e] classic:bg-[#b4532a] classic:hover:bg-[#9e4621] rounded-xl transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                >
                  <Check className="w-4 h-4" />
                  {saving
                    ? bn
                      ? 'সংরক্ষণ হচ্ছে...'
                      : 'Saving...'
                    : t.saveSettings}
                </button>
              </div>
            </form>
          </div>

          {/* Appearance, Language & Currency Card */}
          <div className="rounded-2xl surface-card bg-white dark:bg-[#151c24] border border-slate-200/80 dark:border-[#283442] p-5 sm:p-6 space-y-5">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {bn ? 'থিম, ভাষা ও মুদ্রা' : 'Appearance, Language & Currency'}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                {bn
                  ? 'পরিবর্তন করার সাথে সাথেই স্বয়ংক্রিয়ভাবে সেভ হয়ে যাবে।'
                  : 'Changes apply and save instantly.'}
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400">
                {t.themeLabel}
              </label>
              <ThemeSwitcher
                mode={effectiveThemeMode}
                language={settings.language}
                variant="selector"
                onChange={(next) => {
                  if (onChangeThemeMode) {
                    onChangeThemeMode(next);
                  } else {
                    void onUpdateSettings({ theme: next === 'dark' ? 'dark' : 'light' });
                  }
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-[#283442]">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
                  {t.languageLabel}
                </label>
                <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#1c2630]">
                  {(['bn', 'en'] as Language[]).map((lang) => (
                    <button
                      key={lang}
                      type="button"
                      onClick={() => void onUpdateSettings({ language: lang })}
                      className={`min-h-[38px] py-1.5 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                        settings.language === lang
                          ? 'bg-white dark:bg-[#151c24] text-slate-900 dark:text-slate-100 shadow-xs'
                          : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {lang === 'bn' ? 'বাংলা' : 'English'}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label
                  htmlFor="pref-currency"
                  className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2"
                >
                  {t.currencyLabel}
                </label>
                <select
                  id="pref-currency"
                  value={settings.currency}
                  onChange={(e) => void onUpdateSettings({ currency: e.target.value as CurrencyCode })}
                  className="w-full min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
                >
                  {CURRENCIES.map((c) => (
                    <option key={c.code} value={c.code}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: WALLETS & CATEGORIES */}
      {activeTab === 'organize' && (
        <div className="space-y-5 animate-panel-in">
          {/* Wallets & Live Balances */}
          <div className="rounded-2xl surface-card bg-white dark:bg-[#151c24] border border-slate-200/80 dark:border-[#283442] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t.walletsTitle}
                  </h2>
                  <span
                    className={`text-sm font-bold text-emerald-700 dark:text-[#58b594] classic:text-[#b4532a] ${numCls}`}
                  >
                    {money(totalLiquid)}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.walletsSub}</p>
              </div>
              {onManageWallets && (
                <button
                  type="button"
                  onClick={onManageWallets}
                  className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 text-xs font-bold rounded-xl text-white dark:text-[#0e1318] classic:text-white bg-emerald-600 hover:bg-emerald-700 dark:bg-[#58b594] dark:hover:bg-[#64be9e] classic:bg-[#b4532a] classic:hover:bg-[#9e4621] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  {bn ? 'ব্যালেন্স সমন্বয় করুন' : 'Adjust Balances'}
                </button>
              )}
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#283442]">
              {settings.accounts.map((acc) => {
                const meta = getWalletMeta(acc);
                const Icon = meta.icon;
                const bal = walletBalanceMap.get(acc) ?? 0;
                const confirming = confirmRemoveWallet === acc;

                return (
                  <div
                    key={acc}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-9 h-9 rounded-xl border flex items-center justify-center shrink-0 ${meta.bgSoft}`}
                      >
                        <Icon className={`w-4 h-4 ${meta.accent}`} />
                      </span>
                      <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                        {translateAccount(acc, settings.language)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {confirming ? (
                        <>
                          <button
                            type="button"
                            disabled={busyAction === `rm-wallet-${acc}`}
                            onClick={() => void handleRemoveWallet(acc)}
                            className="min-h-[32px] px-2.5 text-xs font-semibold rounded-lg bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
                          >
                            {bn ? 'সরান' : 'Remove'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmRemoveWallet(null)}
                            className="min-h-[32px] px-2.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-[#283442] text-slate-600 dark:text-slate-300 cursor-pointer"
                          >
                            {t.cancel}
                          </button>
                        </>
                      ) : (
                        <>
                          <span
                            className={`font-bold ${numCls} ${
                              bal < 0
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-slate-900 dark:text-slate-100'
                            }`}
                          >
                            {money(bal)}
                          </span>
                          {settings.accounts.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setConfirmRemoveWallet(acc)}
                              className="min-h-[34px] min-w-[34px] flex items-center justify-center rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                              aria-label={t.delete}
                              title={t.delete}
                            >
                              <X className="w-4 h-4" />
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2 pt-2">
              <input
                type="text"
                maxLength={64}
                value={newWallet}
                onChange={(e) => setNewWallet(e.target.value)}
                placeholder={t.addWalletPlaceholder}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddWallet();
                  }
                }}
                className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={busyAction === 'add-wallet' || !newWallet.trim()}
                onClick={() => void handleAddWallet()}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-sm font-semibold text-emerald-800 dark:text-[#89cbb3] bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
              >
                <Plus className="w-4 h-4" />
                {t.addButton}
              </button>
            </div>
          </div>

          {/* Categories as Clean Visual Chips */}
          <div className="rounded-2xl surface-card bg-white dark:bg-[#151c24] border border-slate-200/80 dark:border-[#283442] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <Tag className="w-4 h-4 text-emerald-700 dark:text-[#58b594] shrink-0 mt-1" />
                <div>
                  <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                    {t.categoriesTitle}
                  </h2>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {bn
                      ? 'লেনদেনের জন্য খরচের খাত ও আয়ের উৎস নিজের মতো সাজিয়ে নিন।'
                      : 'Customize your expense categories and income sources.'}
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#1c2630] self-start sm:self-auto shrink-0">
                {(['expense', 'income'] as const).map((kind) => (
                  <button
                    key={kind}
                    type="button"
                    onClick={() => {
                      setCatTab(kind);
                      setConfirmRemoveCat(null);
                    }}
                    className={`min-h-[34px] px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                      catTab === kind
                        ? 'bg-white dark:bg-[#151c24] text-slate-900 dark:text-slate-100 shadow-xs'
                        : 'text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {kind === 'expense' ? t.expense : t.income}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap gap-2 py-1">
              {activeCategories.map((cat) => {
                const confirming = confirmRemoveCat === cat;
                if (confirming) {
                  return (
                    <div
                      key={cat}
                      className="inline-flex items-center gap-1.5 pl-3 pr-1.5 py-1 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs"
                    >
                      <span className="font-semibold text-rose-800 dark:text-rose-200">
                        {translateCategory(cat, settings.language)}
                      </span>
                      <button
                        type="button"
                        disabled={busyAction === `rm-cat-${cat}`}
                        onClick={() => void handleRemoveCategory(cat)}
                        className="px-2 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-semibold cursor-pointer"
                      >
                        {bn ? 'মুছুন' : 'Yes'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveCat(null)}
                        className="px-1.5 py-1 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-white/70 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {bn ? 'না' : 'No'}
                      </button>
                    </div>
                  );
                }

                return (
                  <div
                    key={cat}
                    className="inline-flex items-center gap-2 pl-2 pr-2 py-1.5 rounded-xl bg-slate-50 dark:bg-[#1c2630]/70 border border-slate-200/80 dark:border-[#283442] text-xs font-medium text-slate-800 dark:text-slate-200"
                  >
                    <CategoryIcon category={cat} size="sm" />
                    <span>{translateCategory(cat, settings.language)}</span>
                    {activeCategories.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setConfirmRemoveCat(cat)}
                        className="p-0.5 rounded-md text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 cursor-pointer"
                        aria-label={t.delete}
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="flex gap-2 pt-2 border-t border-slate-100 dark:border-[#283442]">
              <input
                type="text"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder={t.addCategoryPlaceholder}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void handleAddCategory();
                  }
                }}
                className="flex-1 min-w-0 min-h-[42px] px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#0e1318]/75 border border-slate-200 dark:border-[#283442] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
              />
              <button
                type="button"
                disabled={busyAction === 'add-cat' || !newCategory.trim()}
                onClick={() => void handleAddCategory()}
                className="inline-flex items-center gap-1.5 min-h-[42px] px-4 py-2 text-sm font-semibold text-emerald-800 dark:text-[#89cbb3] bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-45"
              >
                <Plus className="w-4 h-4" />
                {t.addButton}
              </button>
            </div>
          </div>

          <SmartCategoryRulesCard settings={settings} />
        </div>
      )}

      {/* TAB 3: BACKUP & DATA */}
      {activeTab === 'backup' && (
        <div className="space-y-5 animate-panel-in">
          {googleUser && onRequireReauth && onSignOut && (
            <GoogleDriveBackupCard
              language={settings.language}
              user={googleUser}
              onRequireReauth={onRequireReauth}
              onSignOut={onSignOut}
              onRestored={onDataChanged}
              onFeedback={flash}
            />
          )}

          {/* Local Export & Restore — Clear Action Cards */}
          <div className="rounded-2xl surface-card bg-white dark:bg-[#151c24] border border-slate-200/80 dark:border-[#283442] p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-3">
              <Database className="w-5 h-5 text-emerald-700 dark:text-[#58b594] shrink-0 mt-0.5" />
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                  {bn ? 'ফাইল এক্সপোর্ট ও রিস্টোর' : 'Export & Restore Files'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                  {health?.storage === 'firestore'
                    ? bn
                      ? 'আপনার সব হিসাব নিরাপদভাবে আপনার Google অ্যাকাউন্টেই ক্লাউডে সেভ থাকে। চাইলে যেকোনো সময় নিচের অপশন থেকে নিজের কাছে ফাইল নামিয়ে রাখতে পারেন।'
                      : 'Your data is safely stored under your Google account. Download a personal copy anytime below.'
                    : t.mongoHint}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <button
                type="button"
                disabled={busyAction === 'csv'}
                onClick={() => void handleExportCsv()}
                className="text-left p-4 rounded-xl border border-slate-200/90 dark:border-[#283442] bg-slate-50/70 dark:bg-[#0e1318]/55 hover:border-emerald-400/60 dark:hover:border-emerald-400/40 hover:bg-emerald-50/35 dark:hover:bg-[#1c2630]/70 transition-colors cursor-pointer space-y-2 disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-700 dark:text-[#58b594]" />
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.exportCsv}
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {bn ? 'Excel বা Google Sheets-এ দেখার জন্য' : 'Open in Excel or Google Sheets'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={busyAction === 'json'}
                onClick={() => void handleExportJson()}
                className="text-left p-4 rounded-xl border border-slate-200/90 dark:border-[#283442] bg-slate-50/70 dark:bg-[#0e1318]/55 hover:border-emerald-400/60 dark:hover:border-emerald-400/40 hover:bg-emerald-50/35 dark:hover:bg-[#1c2630]/70 transition-colors cursor-pointer space-y-2 disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <FileJson className="w-5 h-5 text-sky-600 dark:text-sky-400" />
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.exportJson}
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {bn ? 'সম্পূর্ণ ব্যাকআপ কপি (রিস্টোরের জন্য)' : 'Full backup copy for restoring'}
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={busyAction === 'import'}
                onClick={() => fileRef.current?.click()}
                className="text-left p-4 rounded-xl border border-slate-200/90 dark:border-[#283442] bg-slate-50/70 dark:bg-[#0e1318]/55 hover:border-emerald-400/60 dark:hover:border-emerald-400/40 hover:bg-emerald-50/35 dark:hover:bg-[#1c2630]/70 transition-colors cursor-pointer space-y-2 disabled:opacity-50"
              >
                <div className="flex items-center justify-between gap-2">
                  <Upload className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.importJson}
                  </p>
                  <p className="text-[11.5px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {bn ? 'আগের JSON ব্যাকআপ ফিরিয়ে আনুন' : 'Restore from a saved JSON file'}
                  </p>
                </div>
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json"
                className="hidden"
                onChange={handleImportFile}
              />
            </div>
          </div>

          {/* Separated Danger / Testing Zone */}
          <div className="rounded-2xl surface-card bg-white dark:bg-[#151c24] border border-rose-200/75 dark:border-rose-900/55 p-5 sm:p-6 space-y-4">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                  {bn ? 'সতর্ক বিভাগ (ডেমো ও রিসেট)' : 'Danger Zone'}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  {bn
                    ? 'এই অপশনগুলো আপনার বর্তমান হিসাবে বড় পরিবর্তন আনতে পারে।'
                    : 'These actions modify or permanently remove your saved records.'}
                </p>
              </div>
            </div>

            <div className="divide-y divide-slate-100 dark:divide-[#283442]">
              {/* Demo Data Row */}
              <div className="py-3 first:pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                    {t.seedDemo}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {bn
                      ? 'অ্যাপ পরীক্ষা করার জন্য কিছু নমুনা আয়-ব্যয় যোগ হবে।'
                      : 'Adds sample transactions and budgets for testing.'}
                  </p>
                </div>
                {confirmSeed ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyAction === 'seed'}
                      onClick={() => void handleSeed()}
                      className="min-h-[36px] px-3.5 text-xs font-semibold rounded-xl bg-amber-600 hover:bg-amber-700 text-white cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === 'seed' ? '...' : bn ? 'হ্যাঁ, লোড করুন' : 'Yes, load'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmSeed(false)}
                      className="min-h-[36px] px-3 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#283442] text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmSeed(true)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#283442] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#1c2630] cursor-pointer whitespace-nowrap self-start sm:self-auto"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    {t.seedDemo}
                  </button>
                )}
              </div>

              {/* Clear All Row */}
              <div className="py-3 last:pb-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-rose-700 dark:text-rose-400">
                    {t.clearAll}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {bn
                      ? 'সব লেনদেন, বাজেট, লক্ষ্য ও নিয়মিত বিল স্থায়ীভাবে মুছে যাবে।'
                      : 'Permanently deletes all entries, budgets, goals, and rules.'}
                  </p>
                </div>
                {confirmClear ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busyAction === 'clear'}
                      onClick={() => void handleClear()}
                      className="min-h-[36px] px-3.5 text-xs font-semibold rounded-xl bg-rose-600 hover:bg-rose-700 text-white cursor-pointer disabled:opacity-50"
                    >
                      {busyAction === 'clear' ? '...' : bn ? 'হ্যাঁ, সব মুছুন' : 'Delete all'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="min-h-[36px] px-3 text-xs font-medium rounded-xl border border-slate-200 dark:border-[#283442] text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {t.cancel}
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmClear(true)}
                    className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold rounded-xl border border-rose-200 dark:border-rose-900/70 bg-rose-50/75 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 hover:bg-rose-100 dark:hover:bg-rose-950/70 cursor-pointer whitespace-nowrap self-start sm:self-auto"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {t.clearAll}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
