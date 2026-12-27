'use client';

import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Cloud,
  Lock,
  Moon,
  ShieldCheck,
  Sun,
  Wallet,
} from 'lucide-react';
import type { Language, ThemeMode } from '../types';
import { GoogleSignInButton } from './GoogleSignInButton';

interface AuthGateProps {
  language: Language;
  theme: ThemeMode;
  isSigningIn: boolean;
  notice: string | null;
  onSignIn: () => void;
  onToggleLanguage: () => void;
  onToggleTheme: () => void;
}

export function AuthGate({
  language,
  theme,
  isSigningIn,
  notice,
  onSignIn,
  onToggleLanguage,
  onToggleTheme,
}: AuthGateProps) {
  const bn = language === 'bn';
  const numCls = bn ? 'font-sans tabular-nums' : 'font-mono tabular-nums';

  const previewRows = bn
    ? [
        { label: 'মাসিক বেতন', sub: 'ব্যাংক · আয়', amount: '+৳৭২,০০০', income: true },
        { label: 'মাসিক বাজার', sub: 'কার্ড · গ্রোসারিজ', amount: '−৳৩,৪৫০', income: false },
        { label: 'বিদ্যুৎ ও গ্যাস', sub: 'বিকাশ · বিল', amount: '−৳১,৮৯০', income: false },
      ]
    : [
        { label: 'Monthly salary', sub: 'Bank · Income', amount: '+৳72,000', income: true },
        { label: 'Groceries run', sub: 'Card · Groceries', amount: '−৳3,450', income: false },
        { label: 'Power & gas bill', sub: 'bKash · Utilities', amount: '−৳1,890', income: false },
      ];

  const trustItems = bn
    ? [
        {
          icon: Cloud,
          text: 'কোনো কার্ড ছাড়াই ফ্রি ক্লাউড ব্যাকআপ ও ডিভাইস সিঙ্ক।',
        },
        {
          icon: Lock,
          text: 'সব হিসাব কেবল আপনার Google অ্যাকাউন্টেই সুরক্ষিত থাকে।',
        },
        {
          icon: ShieldCheck,
          text: 'আলাদা পাসওয়ার্ড ছাড়াই দ্রুত ও নিরাপদ সাইন-ইন।',
        },
      ]
    : [
        {
          icon: Cloud,
          text: 'Free cloud backup and multi-device sync, no card needed.',
        },
        {
          icon: Lock,
          text: 'Records stay privately scoped to your verified Google account.',
        },
        {
          icon: ShieldCheck,
          text: 'One-tap sign-in with no separate password to remember.',
        },
      ];

  return (
    <div className="min-h-[100dvh] flex flex-col lg:flex-row bg-[#ebf3f0] dark:bg-[#001118] classic:bg-[#eff0f5] text-slate-900 dark:text-slate-100">
      {/* Desktop Left Editorial Architectural Panel */}
      <aside className="hidden lg:flex lg:w-[52%] xl:w-[54%] relative overflow-hidden bg-[#041016] text-white flex-col justify-between p-10 xl:p-14">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(145deg, #041016 0%, #082026 48%, #030b0f 100%)',
          }}
        />
        <img
          src="/images/wafir_auth_backdrop.jpg"
          alt=""
          referrerPolicy="no-referrer"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-left opacity-88 pointer-events-none select-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(3, 12, 16, 0.72) 0%, rgba(3, 12, 16, 0.48) 42%, rgba(3, 10, 14, 0.88) 100%)',
          }}
        />

        {/* Brand Lockup */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-400/15 border border-emerald-300/30 text-emerald-200 flex items-center justify-center shrink-0 backdrop-blur-sm">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[17px] font-bold tracking-tight leading-none text-white whitespace-nowrap">
              {bn ? 'ওয়াফির' : 'Wafir'}
            </p>
            <p className="text-[11px] font-medium text-emerald-100/75 mt-1 tracking-wide whitespace-nowrap">
              Expense Tracker
            </p>
          </div>
        </div>

        {/* Center Editorial Copy & Frosted Ledger Snapshot */}
        <div className="relative z-10 w-full max-w-[510px] space-y-8 my-auto py-8">
          <div className="space-y-3.5">
            <h2
              className="text-[32px] xl:text-[40px] font-semibold tracking-tight leading-[1.18] text-white"
              style={{ textWrap: 'balance' }}
            >
              {bn
                ? 'প্রতিদিনের হিসাব, বাজেট ও সঞ্চয়—একটি শান্ত ও গোছানো জায়গায়।'
                : 'Quiet clarity over every expense, budget, and savings goal.'}
            </h2>
            <p className="text-[14.5px] xl:text-[15px] text-slate-200/80 leading-relaxed max-w-md">
              {bn
                ? 'বাংলা বা ইংরেজিতে কয়েক সেকেন্ডে খরচ লিখুন, নিরাপদে খরচযোগ্য ব্যালেন্স জানুন এবং সব তথ্য ক্লাউডে সুরক্ষিত রাখুন।'
                : 'Log transactions in seconds, track your real safe-to-spend balance, and keep everything privately synced.'}
            </p>
          </div>

          {/* Single-elevation frosted financial summary preview */}
          <div className="rounded-2xl bg-[#041016]/72 backdrop-blur-xl border border-white/12 p-6 shadow-[0_28px_56px_-18px_rgba(0,0,0,0.68)]">
            <div className="flex items-end justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <p className="text-xs font-medium text-slate-300/85">
                  {bn ? 'এই মাসে নিরাপদে খরচযোগ্য' : 'Safe to spend this month'}
                </p>
                <p
                  className={`mt-1.5 text-[30px] font-semibold text-white tracking-tight leading-none ${numCls}`}
                >
                  {bn ? '৳৪২,৮৫০' : '৳42,850'}
                </p>
              </div>
              <div className="flex items-center gap-1 text-xs font-medium text-emerald-300 shrink-0 pb-0.5 whitespace-nowrap">
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span className={numCls}>{bn ? '৩৮.৪%' : '38.4%'}</span>
                <span>{bn ? 'সঞ্চয়' : 'saved'}</span>
              </div>
            </div>

            <div className="py-4 space-y-2.5 border-b border-white/10">
              <div className="h-2 w-full rounded-full bg-white/12 overflow-hidden flex">
                <div className="h-full w-[44%] bg-emerald-400" />
                <div className="h-full w-[16%] bg-amber-300" />
                <div className="h-full w-[40%] bg-white/15" />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-300/85">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  <span>{bn ? 'খরচ' : 'Spent'}</span>
                  <span className={numCls}>{bn ? '৪৪%' : '44%'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-300" aria-hidden="true" />
                  <span>{bn ? 'বিল' : 'Bills'}</span>
                  <span className={numCls}>{bn ? '১৬%' : '16%'}</span>
                </span>
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className="w-1.5 h-1.5 rounded-full bg-white/35" aria-hidden="true" />
                  <span>{bn ? 'বাকি' : 'Left'}</span>
                  <span className={numCls}>{bn ? '৪০%' : '40%'}</span>
                </span>
              </div>
            </div>

            <div className="pt-2 divide-y divide-white/[0.08]">
              {previewRows.map((row) => (
                <div
                  key={row.label}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        row.income
                          ? 'bg-emerald-400/15 text-emerald-300'
                          : 'bg-white/[0.08] text-slate-300'
                      }`}
                      aria-hidden="true"
                    >
                      {row.income ? (
                        <ArrowDownLeft className="w-3.5 h-3.5" />
                      ) : (
                        <ArrowUpRight className="w-3.5 h-3.5" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <p className="text-[13px] font-medium text-white truncate">
                        {row.label}
                      </p>
                      <p className="text-[11px] text-slate-300/70 truncate">
                        {row.sub}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`text-[13px] font-semibold whitespace-nowrap shrink-0 ${numCls} ${
                      row.income ? 'text-emerald-300' : 'text-slate-100'
                    }`}
                  >
                    {row.amount}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Quiet Metadata Line */}
        <div className="relative z-10 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300/80">
          <span>{bn ? 'বাজেট ও বিশ্লেষণ' : 'Budgets & analytics'}</span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span>{bn ? 'ফ্রি ক্লাউড সিঙ্ক' : 'Free cloud sync'}</span>
          <span aria-hidden="true" className="text-white/30">·</span>
          <span>{bn ? 'বাংলা ও ইংরেজি' : 'Bengali & English'}</span>
        </div>
      </aside>

      {/* Mobile & Tablet Atmospheric Header (< lg) */}
      <div className="relative lg:hidden overflow-hidden bg-[#041016] text-white shrink-0">
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(145deg, #041016 0%, #082026 55%, #030b0f 100%)',
          }}
        />
        <img
          src="/images/wafir_auth_backdrop.jpg"
          alt=""
          referrerPolicy="no-referrer"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-[22%_35%] opacity-85 pointer-events-none select-none"
        />
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(3, 12, 16, 0.72) 0%, rgba(3, 12, 16, 0.56) 50%, rgba(3, 10, 14, 0.88) 100%)',
          }}
        />

        <div className="relative z-10 px-5 pt-[max(1rem,env(safe-area-inset-top))] pb-11 sm:px-8 sm:pb-14">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-400/18 border border-emerald-300/30 text-emerald-200 flex items-center justify-center shrink-0 backdrop-blur-sm">
                <Wallet className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <p className="text-[16px] font-bold tracking-tight leading-none text-white whitespace-nowrap">
                  {bn ? 'ওয়াফির' : 'Wafir'}
                </p>
                <p className="text-[10.5px] font-medium text-emerald-100/80 mt-1 whitespace-nowrap">
                  Expense Tracker
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onToggleLanguage}
                className="min-h-[40px] px-3.5 text-xs font-medium rounded-xl border border-white/20 bg-white/12 hover:bg-white/20 text-white backdrop-blur-md transition-colors cursor-pointer whitespace-nowrap"
              >
                {bn ? 'English' : 'বাংলা'}
              </button>
              <button
                type="button"
                onClick={onToggleTheme}
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-white/20 bg-white/12 hover:bg-white/20 text-white backdrop-blur-md transition-colors cursor-pointer"
              >
                {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div className="mt-7 sm:mt-9 max-w-md space-y-1.5">
            <p className="text-[22px] sm:text-[26px] font-semibold tracking-tight leading-[1.24] text-white">
              {bn
                ? 'হিসাব, বাজেট ও সঞ্চয়—সব এক জায়গায়।'
                : 'Quiet clarity over every taka.'}
            </p>
            <p className="text-[12.5px] text-slate-200/80">
              {bn
                ? 'বাজেট · বিশ্লেষণ · ফ্রি ক্লাউড সিঙ্ক'
                : 'Budgets · Analytics · Free cloud sync'}
            </p>
          </div>
        </div>
      </div>

      {/* Sign-In Workspace (Responsive Sheet on Mobile, Floating Card on Tablet, Clean Split Pane on Desktop) */}
      <div className="flex-1 flex flex-col min-w-0 relative lg:bg-white dark:lg:bg-[#001118] classic:lg:bg-white lg:border-l lg:border-slate-200/80 dark:lg:border-[#163948] classic:lg:border-[#e5e7eb]">
        {/* Desktop subtle atmospheric glow */}
        <div
          className="hidden lg:block absolute inset-0 pointer-events-none surface-hero opacity-60"
          aria-hidden="true"
        />

        {/* Desktop Top Utility Bar */}
        <header className="hidden lg:flex relative z-10 items-center justify-end px-8 xl:px-10 h-18 shrink-0">
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="min-h-[38px] px-3.5 text-xs font-medium rounded-xl border border-slate-200/90 dark:border-[#163948] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#082b39] transition-colors cursor-pointer whitespace-nowrap"
            >
              {bn ? 'English' : 'বাংলা'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-[#163948] bg-white dark:bg-[#001e2b] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-[#082b39] transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Main Form Container */}
        <main className="relative z-10 flex-1 flex flex-col lg:items-center lg:justify-center sm:px-6 lg:px-12 -mt-6 sm:-mt-8 lg:mt-0 sm:pb-10 lg:pb-8">
          <div className="flex-1 sm:flex-none flex flex-col justify-between w-full sm:max-w-[440px] lg:max-w-[392px] sm:mx-auto rounded-t-[26px] sm:rounded-3xl lg:rounded-none bg-white dark:bg-[#001e2b] lg:bg-transparent dark:lg:bg-transparent classic:bg-white classic:lg:bg-transparent sm:border sm:border-slate-200/85 dark:sm:border-[#163948] lg:border-0 sm:shadow-[0_18px_40px_-16px_rgba(15,23,42,0.12)] dark:sm:shadow-[0_24px_48px_-16px_rgba(0,0,0,0.62)] lg:shadow-none px-6 pt-7 pb-[max(1.5rem,env(safe-area-inset-bottom))] sm:p-8 lg:p-0 animate-panel-in">
            <div className="space-y-6">
              <div className="space-y-2.5">
                <h1 className="text-[24px] sm:text-[26px] lg:text-[28px] font-semibold tracking-tight text-slate-900 dark:text-white leading-[1.24]">
                  {bn ? 'আপনার অ্যাকাউন্টে স্বাগতম' : 'Sign in to Wafir'}
                </h1>
                <p className="text-[14px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {bn
                    ? 'Google দিয়ে সাইন ইন করে দৈনন্দিন লেনদেন, বাজেট ও সঞ্চয়ের লক্ষ্য নিরাপদে পরিচালনা করুন।'
                    : 'Continue with your Google account to manage expenses, budgets, and savings privately.'}
                </p>
              </div>

              {notice && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-[13px] bg-rose-50 dark:bg-rose-950/45 border border-rose-200/90 dark:border-rose-900/70 text-rose-800 dark:text-rose-200 leading-relaxed"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600 dark:text-rose-400" />
                  <span>{notice}</span>
                </div>
              )}

              <GoogleSignInButton
                onClick={onSignIn}
                loading={isSigningIn}
                disabled={isSigningIn}
                fullWidth
                label={
                  isSigningIn
                    ? bn
                      ? 'সাইন-ইন হচ্ছে...'
                      : 'Signing in...'
                    : bn
                      ? 'Google দিয়ে চালিয়ে যান'
                      : 'Continue with Google'
                }
              />

              {/* Unboxed calm privacy & trust assurances */}
              <div className="pt-5 border-t border-slate-200/80 dark:border-[#163948] space-y-3.5 text-[13px] text-slate-600 dark:text-slate-400">
                {trustItems.map(({ icon: Icon, text }) => (
                  <div key={text} className="flex items-start gap-3">
                    <span className="mt-0.5 text-emerald-700 dark:text-emerald-400 shrink-0">
                      <Icon className="w-4 h-4" />
                    </span>
                    <span className="leading-snug">{text}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Mobile/Tablet bottom note inside sheet */}
            <p className="lg:hidden mt-8 pt-4 border-t border-slate-100 dark:border-[#0d2d3b] text-center text-xs text-slate-500 dark:text-slate-500">
              {bn
                ? 'সাইন-ইন করতে ব্রাউজারে পপ-আপ অনুমতি চালু রাখুন।'
                : 'Allow pop-ups in your browser to complete sign-in.'}
            </p>
          </div>
        </main>

        {/* Desktop Quiet Footer */}
        <footer className="hidden lg:flex relative z-10 items-center justify-center px-8 pb-7 pt-2">
          <p className="text-xs text-slate-500 dark:text-slate-500 text-center">
            {bn
              ? 'সাইন-ইন করতে ব্রাউজারে পপ-আপ অনুমতি চালু রাখুন।'
              : 'Allow pop-ups in your browser to complete sign-in.'}
          </p>
        </footer>
      </div>
    </div>
  );
}
