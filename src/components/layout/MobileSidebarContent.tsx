'use client';

import Link from 'next/link';
import {
  ChevronRight,
  Eye,
  EyeOff,
  LogOut,
  Moon,
  Palette,
  RefreshCw,
  Sun,
  Wallet,
  X,
} from 'lucide-react';
import type { AppSettings } from '../../types';
import { COPY } from '../../lib/i18n';
import { TAB_PATHS, type AppThemeMode, type TabKey } from '../../lib/routes';
import type { GoogleUser } from '../../lib/googleAuth';
import { PWAInstallButton } from '../PWAInstallButton';
import type { NavGroup } from './types';

interface MobileSidebarContentProps {
  settings: AppSettings;
  activeTab: TabKey;
  navGroups: NavGroup[];
  themeMode: AppThemeMode;
  privacyMode: boolean;
  isRefreshing: boolean;
  googleUser: GoogleUser | null;
  profileAvatar: string;
  avatarFailed: boolean;
  onAvatarError: () => void;
  onClose: () => void;
  onOpenWalletManager: () => void;
  onSelectThemeMode: (mode: AppThemeMode) => void;
  onToggleLanguage: () => void;
  onTogglePrivacy: () => void;
  onManualRefresh: () => void;
  onSignOut: () => void;
}

const MOBILE_BOTTOM_NAV_KEYS = new Set<TabKey>([
  'overview',
  'transactions',
  'budgets',
  'analytics',
]);

export function MobileSidebarContent({
  settings,
  activeTab,
  navGroups,
  themeMode,
  privacyMode,
  isRefreshing,
  googleUser,
  profileAvatar,
  avatarFailed,
  onAvatarError,
  onClose,
  onOpenWalletManager,
  onSelectThemeMode,
  onToggleLanguage,
  onTogglePrivacy,
  onManualRefresh,
  onSignOut,
}: MobileSidebarContentProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';
  const userName = googleUser?.displayName || settings.profileName;
  const userSub = googleUser?.email || t.brandTag;
  const drawerGroups = navGroups
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !MOBILE_BOTTOM_NAV_KEYS.has(item.key)),
    }))
    .filter((group) => group.items.length > 0);
  const themeOptions: Array<{ key: AppThemeMode; label: string; icon: typeof Sun }> = [
    { key: 'light', label: bn ? 'হালকা' : 'Light', icon: Sun },
    { key: 'dark', label: bn ? 'ডার্ক' : 'Dark', icon: Moon },
    { key: 'classic', label: bn ? 'ক্লাসিক' : 'Classic', icon: Palette },
  ];

  return (
    <div className="flex flex-col h-full min-h-0 bg-white dark:bg-[#001a24] classic:bg-white">
      {/* Atmospheric Brand & Profile Header */}
      <div className="relative px-4 pt-[max(1rem,env(safe-area-inset-top))] pb-4 shrink-0 surface-hero border-b border-slate-200/70 dark:border-[#163948]/80 classic:border-[#e5e7eb]">
        <div className="flex items-center justify-between gap-3">
          <Link href="/" onClick={onClose} className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-emerald-600 to-teal-700 dark:from-emerald-500 dark:to-teal-600 classic:from-[#f85606] classic:to-[#c43c00] text-white flex items-center justify-center shrink-0 shadow-xs">
              <Wallet className="w-[18px] h-[18px]" />
            </div>
            <div className="min-w-0">
              <span className="block text-[16px] font-bold tracking-tight text-slate-900 dark:text-white leading-none whitespace-nowrap">
                {t.brand}
              </span>
              <span className="block text-[11px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                {t.brandTag}
              </span>
            </div>
          </Link>
          <button
            type="button"
            onClick={onClose}
            className="w-9 h-9 rounded-full flex items-center justify-center bg-white/80 dark:bg-[#082b39]/90 classic:bg-[#f5f5f5] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] text-slate-600 dark:text-slate-300 active:scale-95 transition-transform cursor-pointer shrink-0"
            aria-label={t.close}
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <Link
          href={TAB_PATHS.settings}
          onClick={onClose}
          className="mt-4 flex items-center gap-3 p-2.5 -mx-1 rounded-2xl bg-white/85 dark:bg-[#002330]/90 classic:bg-[#fafafa] border border-slate-200/70 dark:border-[#163948]/90 classic:border-[#e5e7eb] shadow-[0_1px_2px_rgba(15,23,42,0.03)] active:scale-[0.99] transition-transform"
        >
          {(googleUser?.photoURL || profileAvatar) && !avatarFailed ? (
            <img
              src={googleUser?.photoURL || profileAvatar}
              alt={userName}
              referrerPolicy="no-referrer"
              onError={onAvatarError}
              className="w-10 h-10 rounded-full object-cover ring-2 ring-emerald-500/20 dark:ring-emerald-400/25 classic:ring-[#f85606]/25 shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-emerald-700 dark:bg-emerald-500 classic:bg-[#f85606] text-white dark:text-[#001118] text-sm font-bold flex items-center justify-center shrink-0">
              {userName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="text-[13.5px] font-bold text-slate-900 dark:text-white truncate leading-tight">
              {userName}
            </p>
            <p className="text-[11.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
              {userSub}
            </p>
          </div>
          <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
        </Link>
      </div>

      {/* Touch-Friendly Grouped Navigation */}
      <nav
        className="flex-1 px-3 pt-3 pb-2 space-y-4 overflow-y-auto scrollbar-subtle"
        aria-label="Mobile drawer navigation"
      >
        {drawerGroups.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-2.5 pb-0.5 text-[10.5px] font-semibold uppercase tracking-[0.07em] text-slate-400 dark:text-slate-500">
              {group.label}
            </p>
            {group.items.map(({ key, label, icon: Icon }) => {
              const active = activeTab === key;
              return (
                <Link
                  key={key}
                  href={TAB_PATHS[key]}
                  onClick={onClose}
                  aria-current={active ? 'page' : undefined}
                  className={`relative w-full min-h-[44px] flex items-center gap-3 px-2.5 py-2 rounded-2xl text-[14px] active:scale-[0.985] transition-all whitespace-nowrap ${
                    active
                      ? 'bg-emerald-600/12 dark:bg-[#00ed64]/12 classic:bg-[#fff5ef] text-emerald-900 dark:text-[#71f6a8] classic:text-[#c43c00] font-semibold'
                      : 'text-slate-700 dark:text-slate-300 font-medium hover:bg-slate-100/80 dark:hover:bg-[#082b39]/65 classic:hover:bg-[#f5f5f5]'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute left-0 top-1/2 -translate-y-1/2 w-[3px] h-5 rounded-r-full bg-emerald-600 dark:bg-[#00ed64] classic:bg-[#f85606]"
                    />
                  )}
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                      active
                        ? 'bg-emerald-600 text-white dark:bg-[#00ed64] dark:text-[#001118] classic:bg-[#f85606] classic:text-white shadow-xs'
                        : 'bg-slate-100/90 dark:bg-[#082b39] classic:bg-[#f3f4f6] text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>
                  <span className="truncate flex-1">{label}</span>
                  {active && (
                    <ChevronRight className="w-4 h-4 text-emerald-600/70 dark:text-[#00ed64]/70 classic:text-[#f85606]/70 shrink-0" />
                  )}
                </Link>
              );
            })}
          </div>
        ))}

        <div className="pt-2 border-t border-slate-200/70 dark:border-[#163948]/80 classic:border-[#e5e7eb]/80">
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenWalletManager();
            }}
            className="w-full min-h-[44px] flex items-center gap-3 px-2.5 py-2 rounded-2xl text-[14px] font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-[#082b39]/65 classic:hover:bg-[#f5f5f5] active:scale-[0.985] transition-all cursor-pointer"
          >
            <span className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0 bg-emerald-50 dark:bg-emerald-950/50 classic:bg-[#fff5ef] text-emerald-700 dark:text-emerald-400 classic:text-[#f85606]">
              <Wallet className="w-4 h-4" />
            </span>
            <span className="truncate flex-1 text-left">
              {bn ? 'ওয়ালেট ম্যানেজ' : 'Manage Wallets'}
            </span>
            <ChevronRight className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
          </button>
        </div>
      </nav>

      {/* Clean Safe-Area Footer Utility Dock */}
      <div className="px-3.5 pt-3 pb-[max(0.875rem,env(safe-area-inset-bottom))] border-t border-slate-200/70 dark:border-[#163948]/80 classic:border-[#e5e7eb] bg-slate-50/75 dark:bg-[#00141c]/90 classic:bg-[#fafafa] space-y-2.5 shrink-0">
        <PWAInstallButton
          language={settings.language}
          variant="sidebar"
          collapsed={false}
          uid={googleUser?.uid}
        />

        {/* One-Tap 3-Theme Segmented Switcher */}
        <div
          role="group"
          aria-label={bn ? 'থিম নির্বাচন' : 'Theme selector'}
          className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-200/65 dark:bg-[#082b39]/80 classic:bg-[#eceef2]"
        >
          {themeOptions.map(({ key, label, icon: ThemeIcon }) => {
            const active = themeMode === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => onSelectThemeMode(key)}
                aria-pressed={active}
                className={`min-h-[34px] flex items-center justify-center gap-1.5 px-2 rounded-lg text-[11.5px] font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-white dark:bg-[#001a24] classic:bg-white text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <ThemeIcon
                  className={`w-3.5 h-3.5 shrink-0 ${
                    active
                      ? key === 'dark'
                        ? 'text-[#00ed64]'
                        : key === 'classic'
                          ? 'text-[#f85606]'
                          : 'text-emerald-600'
                      : ''
                  }`}
                />
                <span>{label}</span>
              </button>
            );
          })}
        </div>

        {/* Quick Action Controls Row */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="flex-1 min-h-[38px] px-3 text-xs font-semibold rounded-xl border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-transform whitespace-nowrap cursor-pointer"
          >
            {bn ? 'English' : 'বাংলা'}
          </button>
          <button
            type="button"
            onClick={onTogglePrivacy}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 active:scale-[0.98] transition-transform shrink-0 cursor-pointer"
            aria-label={privacyMode ? t.privacyShow : t.privacyHide}
            title={privacyMode ? t.privacyShow : t.privacyHide}
          >
            {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onManualRefresh}
            disabled={isRefreshing}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-[#163948] classic:border-[#e5e7eb] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 disabled:opacity-50 active:scale-[0.98] transition-transform shrink-0 cursor-pointer"
            aria-label={bn ? 'রিফ্রেশ করুন' : 'Refresh'}
            title={bn ? 'রিফ্রেশ করুন' : 'Refresh'}
          >
            <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
          </button>
          <button
            type="button"
            onClick={onSignOut}
            aria-label={bn ? 'সাইন আউট' : 'Sign out'}
            title={bn ? 'সাইন আউট' : 'Sign out'}
            className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-rose-200/80 dark:border-rose-900/60 bg-rose-50/75 dark:bg-rose-950/35 text-rose-600 dark:text-rose-400 active:scale-[0.98] transition-transform shrink-0 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
