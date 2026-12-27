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

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F6F7F9] dark:bg-[#070A11] text-slate-900 dark:text-slate-100">
      {/* Left Editorial Brand Panel (Desktop) */}
      <aside className="hidden lg:flex lg:w-[50%] xl:w-[52%] relative overflow-hidden bg-[#071118] text-white flex-col justify-between p-10 xl:p-14">
        {/* Generated architectural backdrop with resilient CSS gradient fallback underneath */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(145deg, #071319 0%, #0A1E24 45%, #061016 100%)',
          }}
        />
        <img
          src="/images/wafir_auth_backdrop.jpg"
          alt=""
          referrerPolicy="no-referrer"
          aria-hidden="true"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-85 pointer-events-none select-none"
        />
        {/* Measured scrim ensuring crisp >7:1 text contrast over photo */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            background:
              'linear-gradient(180deg, rgba(6, 14, 20, 0.72) 0%, rgba(6, 14, 20, 0.56) 44%, rgba(6, 12, 18, 0.90) 100%)',
          }}
        />

        {/* Brand Lockup */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-teal-500/20 border border-teal-300/35 text-teal-200 flex items-center justify-center shrink-0 backdrop-blur-sm">
            <Wallet className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[17px] font-bold tracking-tight leading-none text-white whitespace-nowrap">
              {bn ? 'ওয়াফির' : 'Wafir'}
            </p>
            <p className="text-[11px] font-medium text-teal-100/75 mt-1 tracking-wide whitespace-nowrap">
              Expense Tracker
            </p>
          </div>
        </div>

        {/* Center Editorial Headline + Frosted Preview Ledger */}
        <div className="relative z-10 max-w-lg space-y-8 my-auto py-8">
          <div className="space-y-3.5">
            <h2
              className="text-3xl xl:text-[40px] font-semibold tracking-tight leading-[1.16] text-white"
              style={{ textWrap: 'balance' }}
            >
              {bn
                ? 'প্রতিদিনের হিসাব, বাজেট ও সঞ্চয়—সবকিছু একটি শান্ত ও গোছানো জায়গায়।'
                : 'Quiet clarity over every expense, budget, and savings goal.'}
            </h2>
            <p className="text-sm xl:text-[15px] text-slate-200/80 leading-relaxed max-w-md">
              {bn
                ? 'বাংলা বা ইংরেজিতে কয়েক সেকেন্ডে খরচ লিখুন, মাসের খরচযোগ্য সীমা জানুন এবং Google অ্যাকাউন্টে নিরাপদে রাখুন।'
                : 'Log entries in seconds in Bengali or English, see your real safe-to-spend balance, and keep every record privately backed up.'}
            </p>
          </div>

          {/* Single-elevation frosted ledger preview */}
          <div className="rounded-2xl bg-[#09131C]/72 backdrop-blur-md border border-white/14 p-5 sm:p-6 shadow-[0_24px_48px_-16px_rgba(0,0,0,0.65)]">
            <div className="flex items-end justify-between gap-4 pb-4 border-b border-white/10">
              <div>
                <p className="text-xs text-slate-300/80 font-medium">
                  {bn ? 'এই মাসে নিরাপদে খরচযোগ্য' : 'Safe to spend this month'}
                </p>
                <p className="mt-1.5 text-[28px] font-mono tabular-nums font-semibold text-white tracking-tight leading-none">
                  {bn ? '৳৪২,৮৫০' : '৳42,850'}
                </p>
              </div>
              <div className="flex items-center gap-1 text-xs font-mono tabular-nums text-teal-300 shrink-0 pb-0.5">
                <ArrowUpRight className="w-3.5 h-3.5" />
                <span>{bn ? '৩৮.৪% সঞ্চয়' : '38.4% saved'}</span>
              </div>
            </div>

            {/* Clean multi-segment budget progress track */}
            <div className="py-4 space-y-2 border-b border-white/10">
              <div className="h-2 w-full rounded-full bg-white/12 overflow-hidden flex">
                <div className="h-full w-[44%] bg-teal-400" />
                <div className="h-full w-[16%] bg-amber-300" />
                <div className="h-full w-[40%] bg-emerald-300/30" />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-300/80 font-mono tabular-nums">
                <span>{bn ? 'খরচ ৪৪%' : 'Spent 44%'}</span>
                <span>{bn ? 'নিয়মিত বিল ১৬%' : 'Bills 16%'}</span>
                <span>{bn ? 'বাকি ৪০%' : 'Remaining 40%'}</span>
              </div>
            </div>

            {/* Clean unboxed hairline sample rows */}
            <div className="pt-2 divide-y divide-white/8">
              {previewRows.map((row) => (
                <div
                  key={row.label}
                  className="py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${
                        row.income
                          ? 'bg-emerald-400/15 text-emerald-300'
                          : 'bg-white/8 text-slate-300'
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
                    className={`text-[13px] font-mono tabular-nums font-semibold whitespace-nowrap shrink-0 ${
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

        {/* Quiet unboxed metadata line */}
        <div className="relative z-10 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-300/80">
          <span>{bn ? 'বাজেট ও বিশ্লেষণ' : 'Budgets & analytics'}</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span>{bn ? 'ফ্রি ক্লাউড ব্যাকআপ' : 'Free cloud backup'}</span>
          <span aria-hidden="true" className="text-slate-500">·</span>
          <span>{bn ? 'বাংলা ও ইংরেজি' : 'Bengali & English'}</span>
        </div>
      </aside>

      {/* Right Sign-In Workspace */}
      <div className="flex-1 flex flex-col min-w-0 relative overflow-hidden">
        {/* Subtle calm surface tint matching app theme */}
        <div
          className="absolute inset-0 pointer-events-none surface-hero opacity-90"
          aria-hidden="true"
        />

        {/* Top Utility Bar */}
        <header className="relative z-10 flex items-center justify-between lg:justify-end px-5 sm:px-8 h-16 shrink-0">
          <div className="flex lg:hidden items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-teal-600 to-teal-800 dark:from-teal-500 dark:to-teal-700 text-white flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <span className="block text-[15px] font-bold tracking-tight leading-none text-slate-900 dark:text-slate-50 whitespace-nowrap">
                {bn ? 'ওয়াফির' : 'Wafir'}
              </span>
              <span className="block text-[10px] font-medium text-slate-500 dark:text-slate-400 mt-0.5 whitespace-nowrap">
                Expense Tracker
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="min-h-[40px] px-3.5 text-xs font-medium rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D121D] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              {bn ? 'English' : 'বাংলা'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#0D121D] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Centered Single-Elevation Sign-In Card */}
        <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 pb-12 pt-4 sm:pb-16">
          <div className="w-full max-w-[420px] space-y-5 animate-panel-in">
            <div className="rounded-2xl bg-white dark:bg-[#0D121D] border border-slate-200/85 dark:border-slate-800/90 surface-card p-6 sm:p-8 space-y-6">
              {/* Mobile-visible / desktop refined brand emblem */}
              <div className="space-y-4">
                <div className="w-11 h-11 rounded-2xl bg-teal-600/10 dark:bg-teal-400/12 border border-teal-700/15 dark:border-teal-400/20 text-teal-700 dark:text-teal-300 flex items-center justify-center">
                  <Wallet className="w-5 h-5" />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-medium text-teal-700 dark:text-teal-400">
                    {bn ? 'ওয়াফির' : 'Wafir'}
                    <span aria-hidden="true" className="mx-1.5 text-slate-300 dark:text-slate-700">·</span>
                    <span className="text-slate-500 dark:text-slate-400 font-normal">
                      Expense Tracker
                    </span>
                  </p>
                  <h1 className="text-[24px] sm:text-[26px] font-semibold tracking-tight text-slate-900 dark:text-slate-50 leading-tight">
                    {bn ? 'আপনার অ্যাকাউন্টে স্বাগতম' : 'Sign in to Wafir'}
                  </h1>
                  <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                    {bn
                      ? 'Google দিয়ে সাইন ইন করে দৈনন্দিন লেনদেন, বাজেট ও সঞ্চয়ের লক্ষ্য নিরাপদে পরিচালনা করুন।'
                      : 'Continue with your Google account to manage daily expenses, budgets, and cloud backups.'}
                  </p>
                </div>
              </div>

              {notice && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl px-3.5 py-3 text-xs bg-rose-50 dark:bg-rose-950/45 border border-rose-200/90 dark:border-rose-900/70 text-rose-800 dark:text-rose-200 leading-relaxed"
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

              {/* Clean unboxed trust assurances */}
              <div className="pt-5 border-t border-slate-200/75 dark:border-slate-800/80 space-y-3 text-xs text-slate-600 dark:text-slate-400">
                <div className="flex items-start gap-2.5">
                  <Cloud className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <span>
                    {bn
                      ? 'কোনো কার্ড ছাড়াই সম্পূর্ণ ফ্রি ক্লাউড ব্যাকআপ ও সিঙ্ক।'
                      : 'Free automatic cloud backup and restore—no card needed.'}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Lock className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <span>
                    {bn
                      ? 'প্রতিটি হিসাব কেবল আপনার যাচাইকৃত Google অ্যাকাউন্টেই সুরক্ষিত থাকে।'
                      : 'Every record stays privately scoped to your verified Google account.'}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <span>
                    {bn
                      ? 'অতিরিক্ত কোনো পাসওয়ার্ড মনে রাখার ঝামেলা নেই।'
                      : 'One-tap Google sign-in with no separate password to remember.'}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-center text-xs text-slate-500 dark:text-slate-500">
              {bn
                ? 'সাইন-ইন করতে ব্রাউজারে পপ-আপ অনুমতি চালু রাখুন।'
                : 'Allow pop-ups in your browser to complete sign-in.'}
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
