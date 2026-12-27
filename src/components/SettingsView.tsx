import { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Upload,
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
  const walletBalanceMap = buildBalanceMap(walletBalances);
  const totalLiquid = walletBalances.reduce((s, w) => s + w.balance, 0);
  const money = (amount: number) =>
    privacyMode
      ? '•••••'
      : formatMoney(amount, settings.currency, {
          decimals: Math.abs(amount) % 1 === 0 ? 0 : 2,
        });
  const effectiveThemeMode: AppThemeMode = themeMode ?? settings.theme;
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [profileName, setProfileName] = useState(settings.profileName);
  const [basicAddress, setBasicAddress] = useState(settings.basicAddress ?? '');
  const [monthlyIncomeGoal, setMonthlyIncomeGoal] = useState(String(settings.monthlyIncomeGoal));

  useEffect(() => {
    setProfileName(settings.profileName);
    setBasicAddress(settings.basicAddress ?? '');
    setMonthlyIncomeGoal(String(settings.monthlyIncomeGoal));
  }, [settings.profileName, settings.basicAddress, settings.monthlyIncomeGoal]);
  const [newWallet, setNewWallet] = useState('');
  const [catTab, setCatTab] = useState<'expense' | 'income'>('expense');
  const [newCategory, setNewCategory] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState('');

  const flash = (msg: string) => {
    if (onToast) {
      onToast(msg);
      return;
    }
    setFeedback(msg);
    window.setTimeout(() => setFeedback(''), 3000);
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await onUpdateSettings({
        profileName: profileName.trim() || settings.profileName,
        basicAddress: basicAddress.trim().slice(0, 160),
        monthlyIncomeGoal: Math.max(0, Number(monthlyIncomeGoal) || 0),
      });
      flash(t.settingsSaved);
    } finally {
      setSaving(false);
    }
  };

  const handleAddWallet = async () => {
    const trimmed = newWallet.trim();
    if (!trimmed || settings.accounts.includes(trimmed)) return;
    await onUpdateSettings({ accounts: [...settings.accounts, trimmed] });
    setNewWallet('');
    flash(t.settingsSaved);
  };

  const handleRemoveWallet = async (name: string) => {
    if (settings.accounts.length <= 1) return;
    await onUpdateSettings({ accounts: settings.accounts.filter((a) => a !== name) });
  };

  const activeCategories =
    catTab === 'expense' ? settings.expenseCategories : settings.incomeCategories;

  const handleAddCategory = async () => {
    const trimmed = newCategory.trim();
    if (!trimmed || activeCategories.includes(trimmed)) return;
    const next = [...activeCategories, trimmed];
    await onUpdateSettings(
      catTab === 'expense' ? { expenseCategories: next } : { incomeCategories: next }
    );
    setNewCategory('');
    flash(t.settingsSaved);
  };

  const handleRemoveCategory = async (name: string) => {
    if (activeCategories.length <= 1) return;
    const next = activeCategories.filter((c) => c !== name);
    await onUpdateSettings(
      catTab === 'expense' ? { expenseCategories: next } : { incomeCategories: next }
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const res = await api.importSnapshot(parsed);
      await onDataChanged(`Imported ${res.importedTransactions} transactions`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Invalid backup file');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleExportCsv = async () => {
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
  };

  const handleExportJson = async () => {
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
  };

  const handleSeed = async () => {
    await api.seedData();
    await onDataChanged(settings.language === 'bn' ? 'ডেমো ডাটা লোড হয়েছে' : 'Sample data loaded');
  };

  const handleClear = async () => {
    await api.clearData();
    setConfirmClear(false);
    await onDataChanged(settings.language === 'bn' ? 'সব ডাটা মুছে ফেলা হয়েছে' : 'All records cleared');
  };

  return (
    <div className="space-y-6 w-full min-w-0">
      <p className="text-sm text-slate-500 dark:text-slate-400">{t.settingsSubtitle}</p>

      {feedback && (
        <div
          role="status"
          className="rounded-lg px-4 py-2.5 text-sm bg-teal-50 dark:bg-teal-950/50 border border-teal-200 dark:border-teal-800 text-teal-800 dark:text-teal-200"
        >
          {feedback}
        </div>
      )}

      <PWAInstallButton
        language={settings.language}
        variant="card"
        uid={googleUser?.uid}
      />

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

      {/* Preferences */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-6 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
            {t.preferencesTitle}
          </h2>
          {onOpenOnboarding && (
            <button
              type="button"
              onClick={onOpenOnboarding}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 text-xs font-semibold rounded-xl border border-emerald-200 dark:border-emerald-500/35 classic:border-[#f85606]/35 bg-emerald-50/70 dark:bg-emerald-950/35 classic:bg-[#fff5ef] text-emerald-800 dark:text-[#00ed64] classic:text-[#c43c00] hover:bg-emerald-100/80 dark:hover:bg-emerald-900/45 transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {bn ? 'সেটআপ গাইড' : 'Setup Guide'}
            </button>
          )}
        </div>

        <div className="space-y-2.5">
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

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 pt-2 border-t border-slate-200/70 dark:border-[#163948]">
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              {t.languageLabel}
            </label>
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-[#082b39]">
              {(['bn', 'en'] as Language[]).map((lang) => (
                <button
                  key={lang}
                  type="button"
                  onClick={() => onUpdateSettings({ language: lang })}
                  className={`py-2 px-3 text-xs font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    settings.language === lang
                      ? 'bg-white dark:bg-[#001e2b] text-slate-900 dark:text-slate-100 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {lang === 'bn' ? 'বাংলা' : 'English'}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="pref-currency" className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              {t.currencyLabel}
            </label>
            <select
              id="pref-currency"
              value={settings.currency}
              onChange={(e) => onUpdateSettings({ currency: e.target.value as CurrencyCode })}
              className="w-full px-3.5 py-2.5 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            >
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <form onSubmit={handleSaveProfile} className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label htmlFor="pref-profile-name" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {t.profileNameLabel}
            </label>
            <input
              id="pref-profile-name"
              type="text"
              value={profileName}
              onChange={(e) => setProfileName(e.target.value)}
              className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="pref-income-goal" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {t.monthlyIncomeGoalLabel}
            </label>
            <NumericInput
              id="pref-income-goal"
              language={settings.language}
              value={monthlyIncomeGoal}
              onValueChange={setMonthlyIncomeGoal}
              className="w-full min-h-[40px] px-3.5 py-2 text-sm font-mono tabular-nums rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="pref-basic-address" className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              {bn ? 'সাধারণ ঠিকানা (এলাকা / শহর)' : 'Basic Address (Area / City)'}
            </label>
            <input
              id="pref-basic-address"
              type="text"
              maxLength={160}
              value={basicAddress}
              onChange={(e) => setBasicAddress(e.target.value)}
              placeholder={bn ? 'যেমন: মিরপুর, ঢাকা, বাংলাদেশ' : 'e.g. Mirpur, Dhaka, Bangladesh'}
              className="w-full min-h-[40px] px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
            />
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
              {bn
                ? 'শুধু এলাকা, শহর বা দেশ লিখুন — এনআইডি, বাসার ঠিকানা বা কোনো গোপন তথ্য দেবেন না।'
                : 'Area, city, or country only — never enter NID, street address, or confidential details.'}
            </p>
          </div>
          <div className="sm:col-span-2 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-5 py-2 text-sm font-medium text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
            >
              {t.saveSettings}
            </button>
          </div>
        </form>
      </div>

      {/* Wallets & Live Balances */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2.5">
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">
                {t.walletsTitle}
              </h2>
              <span className="text-sm font-mono tabular-nums font-bold text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]">
                {money(totalLiquid)}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{t.walletsSub}</p>
          </div>
          {onManageWallets && (
            <button
              type="button"
              onClick={onManageWallets}
              className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-4 text-xs font-bold rounded-xl text-white dark:text-[#001118] classic:text-white bg-emerald-700 hover:bg-emerald-800 dark:bg-[#00ed64] dark:hover:bg-[#16f576] classic:bg-[#f85606] classic:hover:bg-[#e04800] transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
            >
              <SlidersHorizontal className="w-3.5 h-3.5" />
              {settings.language === 'bn' ? 'ব্যালেন্স সেট ও সোর্স যোগ' : 'Set Balances & Add Sources'}
            </button>
          )}
        </div>

        <div className="divide-y divide-slate-100 dark:divide-[#163948]">
          {settings.accounts.map((acc) => {
            const meta = getWalletMeta(acc);
            const Icon = meta.icon;
            const bal = walletBalanceMap.get(acc) ?? 0;
            return (
              <div key={acc} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${meta.bgSoft}`}
                  >
                    <Icon className={`w-3.5 h-3.5 ${meta.accent}`} />
                  </span>
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {translateAccount(acc, settings.language)}
                  </span>
                </div>
                <div className="flex items-center gap-2.5 shrink-0">
                  <span
                    className={`font-mono tabular-nums font-semibold ${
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
                      onClick={() => handleRemoveWallet(acc)}
                      className="p-1 text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
                      aria-label={t.delete}
                    >
                      <X className="w-4 h-4" />
                    </button>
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
            className="flex-1 min-w-0 px-3.5 py-2 text-sm rounded-xl bg-slate-50 dark:bg-[#001118]/75 border border-slate-200 dark:border-[#163948] text-slate-900 dark:text-slate-100 focus:border-emerald-600 dark:focus:border-emerald-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddWallet}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-emerald-800 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 rounded-xl hover:bg-emerald-100 dark:hover:bg-emerald-900/60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {t.addButton}
          </button>
        </div>
      </div>

      {/* Custom Categories */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.categoriesTitle}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {bn
                ? 'খরচের ক্যাটাগরি ও আয়ের উৎসগুলো এখান থেকে যেকোনো সময় যোগ বা পরিবর্তন করতে পারবেন।'
                : 'Manage expense categories and your sources of income anytime from here.'}
            </p>
          </div>
          <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800 self-start sm:self-auto">
            {(['expense', 'income'] as const).map((kind) => (
              <button
                key={kind}
                type="button"
                onClick={() => setCatTab(kind)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  catTab === kind
                    ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {kind === 'expense' ? t.expense : t.income}
              </button>
            ))}
          </div>
        </div>

        <div className="divide-y divide-slate-100 dark:divide-slate-800">
          {activeCategories.map((cat) => (
            <div key={cat} className="flex items-center justify-between py-2.5 text-sm">
              <span className="text-slate-800 dark:text-slate-200">
                {translateCategory(cat, settings.language)}
              </span>
              {activeCategories.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleRemoveCategory(cat)}
                  className="p-1 text-slate-400 hover:text-rose-700 dark:hover:text-rose-400 cursor-pointer"
                  aria-label={t.delete}
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          ))}
        </div>

        <div className="flex gap-2 pt-2">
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
            className="flex-1 min-w-0 px-3.5 py-2 text-sm rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 focus:border-teal-600 focus:outline-none"
          />
          <button
            type="button"
            onClick={handleAddCategory}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-sm font-medium text-teal-800 dark:text-teal-200 bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800 rounded-lg hover:bg-teal-100 dark:hover:bg-teal-900/60 cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            {t.addButton}
          </button>
        </div>
      </div>

      {/* Database & Backup */}
      <div className="rounded-2xl surface-card bg-white dark:bg-[#0D121D] border border-slate-200/80 dark:border-slate-800/85 p-6 space-y-4">
        <div className="flex items-start gap-3">
          <Database className="w-5 h-5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {t.databaseTitle}
            </h2>
            <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">
              {t.storageActive}:{' '}
              <strong>
                {health?.storage === 'firestore'
                  ? settings.language === 'bn'
                    ? 'Firebase Firestore (প্রতিটি Google অ্যাকাউন্টের জন্য আলাদা)'
                    : 'Firebase Firestore (Isolated per Google account)'
                  : health?.storage === 'mongodb'
                    ? t.storageMongo
                    : t.storageLocal}
              </strong>
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
              {health?.storage === 'firestore'
                ? settings.language === 'bn'
                  ? 'আপনার সব লেনদেন, বাজেট, লক্ষ্য, ধার ও ব্যাকআপ সরাসরি আপনার Google অ্যাকাউন্টের অধীনে Firebase Firestore-এ সংরক্ষিত থাকে। অন্য কেউ আপনার ডাটা দেখতে পারে না।'
                  : 'All transactions, budgets, goals, debts, and cloud backups are saved directly in Firebase Firestore under your Google UID. No one else can access your records.'
                : t.mongoHint}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {t.exportCsv}
          </button>
          <button
            type="button"
            onClick={() => void handleExportJson()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            {t.exportJson}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Upload className="w-3.5 h-3.5" />
            {t.importJson}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            className="hidden"
            onChange={handleImportFile}
          />
          <button
            type="button"
            onClick={handleSeed}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t.seedDemo}
          </button>
          <button
            type="button"
            onClick={() => setConfirmClear(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3.5 h-3.5" />
            {t.clearAll}
          </button>
        </div>

        {confirmClear && (
          <div className="rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <p className="text-xs text-rose-800 dark:text-rose-200">{t.clearConfirm}</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-1.5 text-xs font-medium rounded-md text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                {t.cancel}
              </button>
              <button
                type="button"
                onClick={handleClear}
                className="px-3 py-1.5 text-xs font-medium rounded-md text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
              >
                {t.delete}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
