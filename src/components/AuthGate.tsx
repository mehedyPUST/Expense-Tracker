import { Cloud, Moon, ShieldCheck, Sun, Wallet } from 'lucide-react';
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
    <div className="min-h-screen flex flex-col bg-[#F8FAFC] dark:bg-[#090D16] text-slate-900 dark:text-slate-100">
      {/* Top utility bar */}
      <div className="flex items-center justify-between px-5 sm:px-8 h-16">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Wallet className="w-4 h-4" />
          </div>
          <span className="text-lg font-bold tracking-tight">
            {bn ? 'অর্থ' : 'Artho'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleLanguage}
            className="px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {bn ? 'English' : 'বাংলা'}
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Centered sign-in card */}
      <main className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md rounded-2xl surface-card bg-white dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800/80 p-7 sm:p-9 space-y-7">
          <div className="space-y-2.5 text-center">
            <div className="mx-auto w-12 h-12 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/70 dark:border-teal-800/60 text-teal-700 dark:text-teal-400 flex items-center justify-center">
              <Wallet className="w-6 h-6" />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
              {bn ? 'আপনার Google অ্যাকাউন্ট দিয়ে শুরু করুন' : 'Sign in to Artho'}
            </h1>
            <p className="text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
              {bn
                ? 'আপনার দৈনন্দিন আয়-ব্যয় ট্র্যাক করুন এবং সম্পূর্ণ ফ্রিতে আপনার Google অ্যাকাউন্টে ব্যাকআপ রাখুন।'
                : 'Track your daily finances and keep free cloud backups linked to your Google account.'}
            </p>
          </div>

          <div className="space-y-3 rounded-xl bg-slate-50 dark:bg-slate-950/70 border border-slate-200/70 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300">
            <div className="flex items-start gap-2.5">
              <Cloud className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                {bn
                  ? 'কোনো কার্ড বা Google Drive API ছাড়াই আপনার সব লেনদেন, বাজেট ও লক্ষ্য নিরাপদে ব্যাকআপ ও রিস্টোর করুন।'
                  : 'Back up and restore your transactions, budgets, and goals—no card or Google Drive setup required.'}
              </span>
            </div>
            <div className="flex items-start gap-2.5">
              <ShieldCheck className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0 mt-0.5" />
              <span>
                {bn
                  ? 'প্রতিটি ব্যাকআপ শুধু আপনার যাচাইকৃত Google অ্যাকাউন্ট থেকেই দেখা বা রিস্টোর করা যাবে।'
                  : 'Every backup is strictly locked to your verified Google account.'}
              </span>
            </div>
          </div>

          {notice && (
            <div
              role="alert"
              className="rounded-lg px-3.5 py-2.5 text-xs bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-rose-800 dark:text-rose-200"
            >
              {notice}
            </div>
          )}

          <div className="space-y-3">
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
                    : 'Sign in with Google'
              }
            />
            <p className="text-[11px] text-center text-slate-400 dark:text-slate-500">
              {bn
                ? 'সাইন-ইন করতে ব্রাউজারে পপ-আপ চালু রাখুন।'
                : 'Make sure pop-ups are allowed in your browser to sign in.'}
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
