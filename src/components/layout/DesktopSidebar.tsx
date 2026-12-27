'use client';

import Link from 'next/link';
import {
  ChevronLeft,
  Eye,
  EyeOff,
  LogOut,
  RefreshCw,
  Search,
  Wallet,
} from 'lucide-react';
import type { AppSettings } from '../../types';
import { COPY } from '../../lib/i18n';
import { TAB_PATHS, type AppThemeMode, type TabKey } from '../../lib/routes';
import type { GoogleUser } from '../../lib/googleAuth';
import { PWAInstallButton } from '../PWAInstallButton';
import { ThemeSwitcher } from '../ThemeSwitcher';
import type { NavGroup } from './types';

interface DesktopSidebarProps {
  settings: AppSettings;
  activeTab: TabKey;
  navGroups: NavGroup[];
  collapsed: boolean;
  themeMode: AppThemeMode;
  privacyMode: boolean;
  isRefreshing: boolean;
  googleUser: GoogleUser | null;
  profileAvatar: string;
  avatarFailed: boolean;
  onAvatarError: () => void;
  onToggleCollapse: () => void;
  onOpenCommand: () => void;
  onOpenWalletManager: () => void;
  onSelectThemeMode: (mode: AppThemeMode) => void;
  onToggleLanguage: () => void;
  onTogglePrivacy: () => void;
  onManualRefresh: () => void;
  onSignOut: () => void;
}

export function DesktopBrandTile({
  brand,
  brandTag,
  collapsed,
}: {
  brand: string;
  brandTag: string;
  collapsed: boolean;
}) {
  return (
    <div className="hidden lg:flex items-center justify-center rounded-2xl bg-white/88 dark:bg-[#001f2f]/86 classic:bg-white/90 backdrop-blur-xl border border-emerald-200/70 dark:border-[#164458] classic:border-[#ffd2b8] px-4 h-[60px] surface-card overflow-hidden z-30">
      <Link
        href="/"
        className={`flex items-center min-w-0 ${collapsed ? 'justify-center' : 'gap-2.5 w-full'}`}
        title={collapsed ? brand : undefined}
      >
        <div className="w-8.5 h-8.5 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-600 dark:from-[#00ff84] dark:to-[#00e5d1] classic:from-[#ff4d00] classic:to-[#ff8c00] text-white dark:text-[#000f18] classic:text-white flex items-center justify-center shrink-0 shadow-sm">
          <Wallet className="w-4 h-4 stroke-[2.2]" />
        </div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <span className="block text-[15px] font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-none whitespace-nowrap">
              {brand}
            </span>
            <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-1 truncate">
              {brandTag}
            </span>
          </div>
        )}
      </Link>
    </div>
  );
}

export function DesktopSidebar({
  settings,
  activeTab,
  navGroups,
  collapsed,
  themeMode,
  privacyMode,
  isRefreshing,
  googleUser,
  profileAvatar,
  avatarFailed,
  onAvatarError,
  onToggleCollapse,
  onOpenCommand,
  onOpenWalletManager,
  onSelectThemeMode,
  onToggleLanguage,
  onTogglePrivacy,
  onManualRefresh,
  onSignOut,
}: DesktopSidebarProps) {
  const t = COPY[settings.language];
  const bn = settings.language === 'bn';

  return (
    <div className="hidden lg:block lg:col-start-1 lg:row-start-2 relative min-h-0 group/sidebar">
      <aside
        id="dashboard-desktop-sidebar"
        className="flex flex-col h-full rounded-3xl bg-white/88 dark:bg-[#001f2f]/86 classic:bg-white/90 backdrop-blur-xl border border-emerald-200/70 dark:border-[#164458] classic:border-[#ffd2b8] overflow-hidden min-h-0 surface-card"
      >
        <div className="flex flex-col h-full min-h-0">
          {/* Compact Command Trigger */}
          <div className={`px-3 pt-3 pb-2 shrink-0 ${collapsed ? 'flex justify-center' : ''}`}>
            <button
              type="button"
              onClick={onOpenCommand}
              title={bn ? 'দ্রুত খুঁজুন (Ctrl+K)' : 'Quick jump (Ctrl+K)'}
              className={`flex items-center rounded-xl bg-slate-100/90 dark:bg-[#082b39]/80 classic:bg-[#f5f5f5] border border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:border-emerald-500/40 dark:hover:border-emerald-400/40 transition-colors cursor-pointer ${
                collapsed ? 'w-10 h-10 justify-center p-0' : 'w-full justify-between gap-2 px-3 py-2'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Search className="w-3.5 h-3.5 shrink-0" />
                {!collapsed && (
                  <span className="truncate">
                    {bn ? 'দ্রুত খুঁজুন...' : 'Quick jump...'}
                  </span>
                )}
              </span>
              {!collapsed && (
                <kbd className="hidden lg:inline-flex items-center px-1.5 py-0.5 text-[10px] font-mono rounded bg-white dark:bg-[#001e2b] border border-slate-200/80 dark:border-[#163948] text-slate-500 dark:text-slate-400 shrink-0">
                  ⌘K
                </kbd>
              )}
            </button>
          </div>

          {/* Grouped Navigation */}
          <nav
            className="flex-1 px-2.5 py-1.5 space-y-4 overflow-y-auto scrollbar-subtle"
            aria-label="Primary"
          >
            {navGroups.map((group) => (
              <div key={group.label} className="space-y-0.5">
                {!collapsed && (
                  <p className="px-3 pb-1 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                    {group.label}
                  </p>
                )}
                {group.items.map(({ key, label, icon: Icon }) => {
                  const active = activeTab === key;
                  return (
                    <Link
                      key={key}
                      href={TAB_PATHS[key]}
                      title={collapsed ? label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={`relative w-full flex items-center rounded-xl text-[13.5px] transition-all whitespace-nowrap ${
                        collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
                      } ${
                        active
                          ? 'bg-gradient-to-r from-emerald-500/18 to-teal-500/12 dark:from-[#00ff84]/18 dark:to-[#00f5e0]/10 classic:from-[#ff4d00]/16 classic:to-[#ff9500]/10 text-emerald-800 dark:text-[#00ff84] classic:text-[#d93b00] font-bold'
                          : 'text-slate-600 dark:text-slate-400 font-medium hover:text-slate-900 dark:hover:text-slate-100 hover:bg-emerald-50/70 dark:hover:bg-[#082f42]/80 classic:hover:bg-[#fff2e8]'
                      }`}
                    >
                      <Icon
                        className={`w-4 h-4 shrink-0 ${
                          active
                            ? 'text-emerald-700 dark:text-[#00ff84] classic:text-[#ff4d00]'
                            : 'text-slate-400 dark:text-slate-500'
                        }`}
                      />
                      {!collapsed && <span className="truncate">{label}</span>}
                    </Link>
                  );
                })}
              </div>
            ))}

            <div className="pt-1 border-t border-slate-100 dark:border-[#163948]/80 classic:border-[#e5e7eb]/80">
              <button
                type="button"
                onClick={onOpenWalletManager}
                title={bn ? 'ওয়ালেট ম্যানেজ' : 'Manage Wallets'}
                className={`w-full flex items-center rounded-xl text-[13.5px] font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100/80 dark:hover:bg-[#082b39]/75 classic:hover:bg-[#f5f5f5] transition-colors whitespace-nowrap cursor-pointer ${
                  collapsed ? 'justify-center p-2.5' : 'gap-2.5 px-3 py-2'
                }`}
              >
                <Wallet className="w-4 h-4 shrink-0 text-slate-400 dark:text-slate-500" />
                {!collapsed && (
                  <span className="truncate">
                    {bn ? 'ওয়ালেট ম্যানেজ' : 'Manage Wallets'}
                  </span>
                )}
              </button>
            </div>
          </nav>

          {/* Bottom Controls & Profile */}
          <div className="p-3 border-t border-slate-200/70 dark:border-[#163948] classic:border-[#e5e7eb] space-y-2 shrink-0">
            <PWAInstallButton
              language={settings.language}
              variant="sidebar"
              collapsed={collapsed}
              uid={googleUser?.uid}
            />

            {collapsed ? (
              <div className="flex flex-col items-center gap-1.5">
                <ThemeSwitcher
                  mode={themeMode}
                  language={settings.language}
                  variant="icon"
                  onChange={onSelectThemeMode}
                />
              </div>
            ) : (
              <>
                <ThemeSwitcher
                  mode={themeMode}
                  language={settings.language}
                  variant="labeled"
                  fullWidth
                  showDots
                  onChange={onSelectThemeMode}
                />
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={onToggleLanguage}
                    className="flex-1 min-w-0 py-1.5 px-2 text-xs font-semibold rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors whitespace-nowrap truncate cursor-pointer"
                  >
                    {bn ? 'English' : 'বাংলা'}
                  </button>
                  <button
                    type="button"
                    onClick={onTogglePrivacy}
                    className="p-1.5 rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] transition-colors shrink-0 cursor-pointer"
                    aria-label={privacyMode ? t.privacyShow : t.privacyHide}
                    title={privacyMode ? t.privacyShow : t.privacyHide}
                  >
                    {privacyMode ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={onManualRefresh}
                    disabled={isRefreshing}
                    className="p-1.5 rounded-xl border border-slate-200 dark:border-[#163948] text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-[#082b39] disabled:opacity-50 transition-colors shrink-0 cursor-pointer"
                    aria-label={bn ? 'রিফ্রেশ করুন' : 'Refresh'}
                    title={bn ? 'রিফ্রেশ করুন' : 'Refresh'}
                  >
                    <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </>
            )}

            <div className={`flex items-center ${collapsed ? 'flex-col gap-1.5' : 'gap-1.5'}`}>
              <Link
                href={TAB_PATHS.settings}
                title={googleUser?.displayName || settings.profileName}
                className={`min-w-0 flex items-center rounded-xl hover:bg-slate-100 dark:hover:bg-[#082b39]/80 transition-colors ${
                  collapsed ? 'p-1 justify-center' : 'flex-1 gap-2.5 p-1.5'
                }`}
              >
                {(googleUser?.photoURL || profileAvatar) && !avatarFailed ? (
                  <img
                    src={googleUser?.photoURL || profileAvatar}
                    alt={googleUser?.displayName || settings.profileName}
                    referrerPolicy="no-referrer"
                    onError={onAvatarError}
                    className="w-8 h-8 rounded-full object-cover border border-slate-200 dark:border-[#163948] shrink-0"
                  />
                ) : (
                  <div className="w-8 h-8 rounded-full bg-gradient-to-br from-emerald-600 to-teal-600 dark:from-[#00ff84] dark:to-[#00e5d1] classic:from-[#ff4d00] classic:to-[#ff8c00] text-white dark:text-[#000f18] classic:text-white text-xs font-bold flex items-center justify-center shrink-0">
                    {(googleUser?.displayName || settings.profileName).slice(0, 1).toUpperCase()}
                  </div>
                )}
                {!collapsed && (
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                      {googleUser?.displayName || settings.profileName}
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                      {googleUser?.email || t.brandTag}
                    </p>
                  </div>
                )}
              </Link>
              <button
                type="button"
                onClick={onSignOut}
                aria-label={bn ? 'সাইন আউট' : 'Sign out'}
                title={bn ? 'সাইন আউট' : 'Sign out'}
                className="p-2 rounded-xl text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer shrink-0"
              >
                <LogOut className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </aside>

      {/* Seam Guide & Collapse/Expand Handle */}
      <div className="group/seam absolute -right-3.5 inset-y-4 w-7 z-30 flex items-center justify-center pointer-events-none">
        <div
          aria-hidden="true"
          className="w-[1.5px] h-20 rounded-full bg-gradient-to-b from-transparent via-emerald-500/45 to-transparent dark:via-emerald-400/40 classic:via-[#f85606]/45 opacity-0 group-hover/seam:opacity-100 group-hover/sidebar:opacity-100 transition-opacity duration-200"
        />
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-expanded={!collapsed}
          aria-controls="dashboard-desktop-sidebar"
          aria-label={
            collapsed
              ? bn
                ? 'সাইডবার প্রসারিত করুন'
                : 'Expand sidebar'
              : bn
                ? 'সাইডবার সংকুচিত করুন (শুধু আইকন)'
                : 'Collapse sidebar (icons only)'
          }
          className="peer pointer-events-auto opacity-85 group-hover/sidebar:opacity-100 focus-visible:opacity-100 absolute top-1/2 -translate-y-1/2 w-7 h-7 rounded-full border border-slate-200/95 dark:border-[#1c4657] classic:border-[#e5e7eb] bg-white dark:bg-[#02232d] classic:bg-white ring-1 ring-inset ring-white/80 dark:ring-white/5 text-slate-500 dark:text-slate-300 hover:text-emerald-700 dark:hover:text-[#00ed64] classic:hover:text-[#f85606] hover:border-emerald-400/75 dark:hover:border-emerald-400/50 classic:hover:border-[#f85606]/60 hover:bg-emerald-50/95 dark:hover:bg-[#03323e] classic:hover:bg-[#fff5ef] hover:scale-105 active:scale-95 transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)] flex items-center justify-center cursor-pointer shadow-[0_2px_8px_-2px_rgba(15,23,42,0.14),0_1px_2px_rgba(15,23,42,0.06)] dark:shadow-[0_4px_12px_-2px_rgba(0,0,0,0.65)]"
        >
          <ChevronLeft
            strokeWidth={2.1}
            className={`w-3.5 h-3.5 transition-transform duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] ${
              collapsed ? 'rotate-180' : 'rotate-0'
            }`}
            aria-hidden="true"
          />
        </button>
        <span
          role="tooltip"
          className="pointer-events-none invisible opacity-0 peer-hover:visible peer-hover:opacity-100 -translate-x-1.5 peer-hover:translate-x-0 absolute left-full ml-1.5 top-1/2 -translate-y-1/2 z-50 px-2.5 py-1 rounded-lg bg-slate-900/95 dark:bg-[#041f2a]/95 classic:bg-[#212121]/95 text-white text-xs font-medium tracking-tight whitespace-nowrap shadow-lg shadow-slate-950/25 border border-slate-700/80 dark:border-[#1b4658] transition-all duration-150 ease-[cubic-bezier(0.16,1,0.3,1)]"
        >
          {collapsed
            ? bn
              ? 'সাইডবার প্রসারিত করুন'
              : 'Expand sidebar'
            : bn
              ? 'সাইডবার সংকুচিত করুন'
              : 'Collapse sidebar'}
        </span>
      </div>
    </div>
  );
}
