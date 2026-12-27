import { ArrowUpRight, Cloud, Lock, Moon, PieChart, Sparkles, Sun, Wallet } from 'lucide-react';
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

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-[#F6F7F9] dark:bg-[#070A11] text-slate-900 dark:text-slate-100">
      {/* Left Brand Showcase Panel (Desktop) */}
      <aside className="hidden lg:flex lg:w-[48%] xl:w-[50%] relative overflow-hidden bg-[#0B1220] text-white flex-col justify-between p-10 xl:p-14 border-r border-slate-800/80">
        {/* Ambient architectural grid & subtle emerald glow */}
        <div className="absolute inset-0 auth-grid-bg opacity-60 pointer-events-none" />
        <div
          className="absolute -top-24 -right-24 w-[420px] h-[420px] rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(20, 184, 166, 0.22) 0%, rgba(15, 118, 110, 0.05) 55%, transparent 72%)',
          }}
        />
        <div
          className="absolute -bottom-28 -left-20 w-[360px] h-[360px] rounded-full pointer-events-none"
          style={{
            background:
              'radial-gradient(circle, rgba(56, 189, 248, 0.14) 0%, transparent 68%)',
          }}
        />

        {/* Brand mark */}
        <div className="relative z-10 flex items-center gap-3">
          <div className="w-9 h-9 rounded-xl bg-teal-500/20 border border-teal-400/35 text-teal-300 flex items-center justify-center">
            <Wallet className="w-4.5 h-4.5" />
          </div>
          <div>
            <p className="text-base font-bold tracking-tight leading-none">
              {bn ? 'অর্থ' : 'Artho'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              {bn ? 'ব্যক্তিগত অর্থ ব্যবস্থাপনা' : 'Personal Finance Studio'}
            </p>
          </div>
        </div>

        {/* Center editorial statement + minimalist ledger preview */}
        <div className="relative z-10 max-w-lg space-y-8 my-auto py-8">
          <div className="space-y-4">
            <h2 className="text-3xl xl:text-[40px] font-semibold tracking-tight leading-[1.14] text-white">
              {bn
                ? 'প্রতিদিনের হিসাব, বাজেট ও সঞ্চয়—একটি শান্ত ও পরিষ্কার ড্যাশবোর্ডে।'
                : 'Clarity over every taka, budget, and savings goal.'}
            </h2>
            <p className="text-sm xl:text-[15px] text-slate-400 leading-relaxed max-w-md">
              {bn
                ? 'দ্রুত বাংলা বা ইংরেজিতে খরচ লিখুন, ক্যাশ ফ্লো বিশ্লেষণ দেখুন এবং আপনার Google অ্যাকাউন্টে নিরাপদে ব্যাকআপ রাখুন।'
                : 'Log expenses in seconds in Bengali or English, understand your monthly safe-to-spend pace, and keep encrypted account-bound backups.'}
            </p>
          </div>

          {/* Minimalist architectural product preview */}
          <div className="rounded-2xl bg-slate-900/95 border border-white/10 p-5 space-y-4 shadow-2xl">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-slate-400 font-medium">
                  {bn ? 'নিরাপদে খরচযোগ্য' : 'Safe to spend'}
                </p>
                <p className="mt-1 text-2xl font-mono tabular-nums font-semibold text-white">
                  ৳৪২,৮৫০
                </p>
              </div>
              <span className="inline-flex items-center gap-1 text-xs font-mono text-emerald-300">
                <ArrowUpRight className="w-3.5 h-3.5" />
                38.4%
              </span>
            </div>

            {/* Clean multi-segment track */}
            <div className="space-y-2">
              <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden flex">
                <div className="h-full w-[44%] bg-teal-400" />
                <div className="h-full w-[16%] bg-amber-400" />
                <div className="h-full w-[40%] bg-emerald-400/35" />
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>{bn ? 'খরচ ৪৪%' : 'Spent 44%'}</span>
                <span>{bn ? 'বিল ১৬%' : 'Bills 16%'}</span>
                <span>{bn ? 'বাকি ৪০%' : 'Left 40%'}</span>
              </div>
            </div>

            {/* Minimal SVG sparkline */}
            <svg
              viewBox="0 0 360 64"
              className="w-full h-14 overflow-visible"
              aria-hidden="true"
            >
              <defs>
                <linearGradient id="authSparkFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#14B8A6" stopOpacity="0.28" />
                  <stop offset="100%" stopColor="#14B8A6" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M0 48 C 40 44, 65 26, 105 32 C 145 38, 175 18, 220 22 C 265 26, 295 10, 360 12 L 360 64 L 0 64 Z"
                fill="url(#authSparkFill)"
              />
              <path
                d="M0 48 C 40 44, 65 26, 105 32 C 145 38, 175 18, 220 22 C 265 26, 295 10, 360 12"
                fill="none"
                stroke="#2DD4BF"
                strokeWidth="2"
                strokeLinecap="round"
              />
              <circle cx="360" cy="12" r="3.5" fill="#2DD4BF" />
            </svg>
          </div>
        </div>

        {/* Bottom concise capability line */}
        <div className="relative z-10 flex flex-wrap items-center gap-x-6 gap-y-2 text-xs text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <PieChart className="w-3.5 h-3.5 text-teal-400" />
            {bn ? 'স্মার্ট বাজেট ও ক্যাশ ফ্লো' : 'Budgets & cash flow'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Cloud className="w-3.5 h-3.5 text-teal-400" />
            {bn ? 'ফ্রি ক্লাউড ব্যাকআপ' : 'Free cloud backups'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-teal-400" />
            {bn ? 'বাংলা ও ইংরেজি' : 'Bengali & English'}
          </span>
        </div>
      </aside>

      {/* Right Sign-in Workspace */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top utility bar */}
        <header className="flex items-center justify-between lg:justify-end px-5 sm:px-8 h-16 shrink-0">
          <div className="flex lg:hidden items-center gap-2.5">
            <div className="w-8 h-8 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Wallet className="w-4 h-4" />
            </div>
            <span className="text-base font-bold tracking-tight">
              {bn ? 'অর্থ' : 'Artho'}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleLanguage}
              className="min-h-[38px] px-3 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D121D] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer whitespace-nowrap"
            >
              {bn ? 'English' : 'বাংলা'}
            </button>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D121D] text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </header>

        {/* Centered clean sign-in column */}
        <main className="flex-1 flex items-center justify-center px-5 pb-14 sm:pb-20">
          <div className="w-full max-w-[380px] space-y-7 animate-panel-in">
            <div className="space-y-2.5">
              <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-slate-900 dark:text-slate-50">
                {bn ? 'আপনার অ্যাকাউন্টে সাইন ইন করুন' : 'Welcome back to Artho'}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                {bn
                  ? 'Google দিয়ে সাইন ইন করে আপনার দৈনন্দিন লেনদেন, বাজেট ও সঞ্চয়ের লক্ষ্য নিরাপদে পরিচালনা করুন।'
                  : 'Sign in with Google to manage your transactions, monthly budgets, and account-linked cloud backups.'}
              </p>
            </div>

            {notice && (
              <div
                role="alert"
                className="rounded-xl px-4 py-3 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900/70 text-rose-800 dark:text-rose-200 leading-relaxed"
              >
                {notice}
              </div>
            )}

            <div className="space-y-4">
              <GoogleSignInButton
                onClick={onSignIn}
                disabled={isSigningIn}
                fullWidth
                label={
                  isSigningIn
                    ? bn
                      ? 'সাইন-ইন হচ্ছে...'
                      : 'Signing in...'
                    : bn
                      ? 'Google দিয়ে সাইন ইন করুন'
                      : 'Continue with Google'
                }
              />

              <div className="pt-4 border-t border-slate-200/80 dark:border-slate-800/80 space-y-2.5 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex items-start gap-2.5">
                  <Cloud className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <span>
                    {bn
                      ? 'কোনো কার্ড বা অতিরিক্ত সেটআপ ছাড়াই সম্পূর্ণ ফ্রি ক্লাউড ব্যাকআপ।'
                      : 'Free cloud backup and restore linked directly to your account.'}
                  </span>
                </div>
                <div className="flex items-start gap-2.5">
                  <Lock className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
                  <span>
                    {bn
                      ? 'আপনার প্রতিটি ব্যাকআপ কেবল আপনার যাচাইকৃত Google অ্যাকাউন্টেই সুরক্ষিত থাকে।'
                      : 'Every backup stays strictly locked to your verified Google UID.'}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {bn
                ? 'সাইন-ইন করতে ব্রাউজারে পপ-আপ চালু রাখুন।'
                : 'Make sure browser pop-ups are allowed when signing in.'}
            </p>
          </div>
        </main>
      </div>
    </div>
  );
}
