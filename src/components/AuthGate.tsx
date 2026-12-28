'use client';

import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Cloud,
  Languages,
  Lock,
  Moon,
  ShieldAlert,
  ShieldCheck,
  Sun,
  Wallet,
} from 'lucide-react';
import type { Language, ThemeMode } from '../types';
import { banglaToEnglishDigits } from '../lib/digits';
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

interface FormattedDateInfo {
  todayLabel: string;
  gregorian: string;
  hijri: string;
  bangla: string;
}

const BANGLA_MONTHS_BN = [
  'বৈশাখ',
  'জ্যৈষ্ঠ',
  'আষাঢ়',
  'শ্রাবণ',
  'ভাদ্র',
  'আশ্বিন',
  'কার্তিক',
  'অগ্রহায়ণ',
  'পৌষ',
  'মাঘ',
  'ফাল্গুন',
  'চৈত্র',
];

const BANGLA_MONTHS_EN = [
  'Boishakh',
  'Jyoishtho',
  'Asharh',
  'Srabon',
  'Bhadro',
  'Ashwin',
  'Kartik',
  'Agrahayan',
  'Poush',
  'Magh',
  'Falgun',
  'Chaitra',
];

function isGregorianLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
}

/**
 * Revised Bangla Academy (2019) solar calendar conversion.
 * Pohela Boishakh falls on 14 April every year; the first 6 months have
 * 31 days, Kartik-Agrahayan-Poush-Magh have 30, Falgun has 29 (30 in leap
 * years), and Chaitra has 30.
 */
function getBanglaDateString(date: Date, bn: boolean): string {
  const gYear = date.getFullYear();
  const startOfDay = new Date(gYear, date.getMonth(), date.getDate());
  const boishakhStart = new Date(gYear, 3, 14); // 14 April

  let banglaYear = gYear - 593;
  let refStart = boishakhStart;
  let leapYearForFalgun = gYear + 1;

  if (startOfDay < boishakhStart) {
    banglaYear = gYear - 594;
    refStart = new Date(gYear - 1, 3, 14);
    leapYearForFalgun = gYear;
  }

  const diffDays = Math.floor(
    (startOfDay.getTime() - refStart.getTime()) / (1000 * 60 * 60 * 24)
  );
  const falgunDays = isGregorianLeapYear(leapYearForFalgun) ? 30 : 29;
  const monthLengths = [31, 31, 31, 31, 31, 31, 30, 30, 30, 30, falgunDays, 30];

  let remaining = diffDays;
  let monthIdx = 0;
  while (monthIdx < 11 && remaining >= monthLengths[monthIdx]) {
    remaining -= monthLengths[monthIdx];
    monthIdx += 1;
  }

  const bDay = remaining + 1;
  const monthName = bn ? BANGLA_MONTHS_BN[monthIdx] : BANGLA_MONTHS_EN[monthIdx];
  return bn
    ? `${bDay} ${monthName} ${banglaYear} বঙ্গাব্দ`
    : `${bDay} ${monthName} ${banglaYear} BS`;
}

function getHijriDateString(date: Date, bn: boolean): string {
  const locales = bn
    ? ['bn-BD-u-ca-islamic-umalqura-nu-latn', 'bn-BD-u-ca-islamic-nu-latn']
    : ['en-GB-u-ca-islamic-umalqura-nu-latn', 'en-GB-u-ca-islamic-nu-latn'];

  for (const locale of locales) {
    try {
      const parts = new Intl.DateTimeFormat(locale, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).formatToParts(date);
      const day = banglaToEnglishDigits(
        parts.find((p) => p.type === 'day')?.value ?? ''
      );
      const month = parts.find((p) => p.type === 'month')?.value ?? '';
      const year = banglaToEnglishDigits(
        parts.find((p) => p.type === 'year')?.value ?? ''
      );
      if (day && month && year) {
        return bn ? `${day} ${month} ${year} হিজরি` : `${day} ${month} ${year} AH`;
      }
    } catch {
      // Try next locale fallback
    }
  }
  return '';
}

function buildTodayInfo(date: Date, bn: boolean): FormattedDateInfo {
  let gregorian = '';
  try {
    const parts = new Intl.DateTimeFormat(bn ? 'bn-BD' : 'en-GB', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      numberingSystem: 'latn',
    }).formatToParts(date);
    const weekday = parts.find((p) => p.type === 'weekday')?.value ?? '';
    const day = banglaToEnglishDigits(
      parts.find((p) => p.type === 'day')?.value ?? ''
    );
    const month = parts.find((p) => p.type === 'month')?.value ?? '';
    const year = banglaToEnglishDigits(
      parts.find((p) => p.type === 'year')?.value ?? ''
    );
    gregorian =
      weekday && day && month && year
        ? `${weekday}, ${day} ${month} ${year}`
        : banglaToEnglishDigits(date.toDateString());
  } catch {
    gregorian = banglaToEnglishDigits(date.toDateString());
  }

  return {
    todayLabel: bn ? 'আজকের তারিখ' : 'Today',
    gregorian,
    hijri: getHijriDateString(date, bn),
    bangla: getBanglaDateString(date, bn),
  };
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
  const [dateInfo, setDateInfo] = useState<FormattedDateInfo | null>(null);

  useEffect(() => {
    setDateInfo(buildTodayInfo(new Date(), bn));
  }, [bn]);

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

  const safetyNotice = (
    <div
      role="note"
      className="w-full rounded-xl px-4 py-3 border border-amber-200/85 dark:border-amber-800/55 bg-amber-50/85 dark:bg-amber-950/30 text-amber-950 dark:text-amber-100 text-center"
    >
      <div className="flex flex-col items-center gap-1">
        <div className="inline-flex items-center justify-center gap-1.5 text-amber-900 dark:text-amber-200">
          <ShieldAlert
            className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400"
            aria-hidden="true"
          />
          <p className="text-xs font-semibold">
            {bn ? 'নিরাপত্তা সতর্কতা' : 'Safety Notice'}
          </p>
        </div>
        <p className="text-[12px] leading-relaxed text-amber-900/85 dark:text-amber-100/85 text-balance">
          {bn
            ? 'এই অ্যাপে আপনার ব্যাংক অ্যাকাউন্ট নম্বর, MFS (বিকাশ/নগদ/রকেট) নম্বর, পিন, পাসওয়ার্ড বা NID নম্বরের কোনো প্রয়োজন নেই। অনুগ্রহ করে এসব ব্যক্তিগত ও সংবেদনশীল তথ্য কখনোই এখানে লিখবেন না।'
            : 'This app never requires your bank account number, MFS (bKash/Nagad/Rocket) number, PIN, password, or NID number. Please never enter these sensitive details anywhere here.'}
        </p>
      </div>
    </div>
  );

  const utilityBar = (embedded = false) => (
    <div
      className={`inline-flex items-center gap-1 p-1 rounded-2xl border transition-colors border-slate-200/85 dark:border-[#163948] classic:border-[#e5e7eb] ${
        embedded
          ? 'bg-white/80 dark:bg-[#00151f]/75 classic:bg-white/90'
          : 'bg-white/88 dark:bg-[#001e2b]/90 classic:bg-white/95 shadow-[0_8px_24px_-12px_rgba(15,23,42,0.16)] dark:shadow-[0_12px_30px_-12px_rgba(0,0,0,0.6)]'
      } backdrop-blur-xl`}
    >
      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
        title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
        className="w-10 h-10 rounded-xl inline-flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-emerald-50/80 dark:hover:bg-[#082b39] classic:hover:bg-[#fff3eb] hover:text-emerald-700 dark:hover:text-[#00ed64] classic:hover:text-[#f85606] active:scale-95 transition-all cursor-pointer shrink-0"
      >
        {theme === 'dark' ? (
          <Sun className="w-[18px] h-[18px] text-amber-400" />
        ) : (
          <Moon className="w-[18px] h-[18px]" />
        )}
      </button>
      <span
        className="w-px h-4 bg-slate-200/85 dark:bg-[#163948] classic:bg-[#e5e7eb] shrink-0"
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={onToggleLanguage}
        aria-label={bn ? 'ভাষা পরিবর্তন করুন (English)' : 'Switch language (বাংলা)'}
        title={bn ? 'English' : 'বাংলা'}
        className="h-10 px-3 rounded-xl inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-emerald-50/80 dark:hover:bg-[#082b39] classic:hover:bg-[#fff3eb] hover:text-emerald-700 dark:hover:text-[#00ed64] classic:hover:text-[#f85606] active:scale-95 transition-all cursor-pointer shrink-0 whitespace-nowrap"
      >
        <Languages className="w-[17px] h-[17px] text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]" />
        <span>{bn ? 'English' : 'বাংলা'}</span>
      </button>
    </div>
  );

  return (
    <div className="relative min-h-[100dvh] w-full overflow-x-clip bg-[#ebf3f0] dark:bg-[#001118] classic:bg-[#eff0f5] text-slate-900 dark:text-slate-100 app-canvas">
      {/* Subtle Ambient Architectural Horizon Backdrop */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 overflow-hidden select-none"
      >
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 70% 45% at 50% 0%, rgba(5,150,105,0.09), transparent 70%)',
          }}
        />
        <svg
          className="hidden sm:block absolute bottom-0 inset-x-0 w-full h-[180px] opacity-[0.075] dark:opacity-[0.11] classic:opacity-[0.06] text-emerald-900 dark:text-[#00ed64] classic:text-[#f85606]"
          viewBox="0 0 1200 220"
          preserveAspectRatio="xMidYMax slice"
          fill="currentColor"
        >
          <path d="M0 220 L0 190 L120 190 L120 162 C136 146 154 134 166 124 C178 134 196 146 212 162 L212 190 L260 190 L260 150 C268 128 282 114 294 106 C306 114 320 128 328 150 L328 144 L344 144 L344 150 C340 108 378 72 412 48 C446 72 484 108 480 150 L480 144 L496 144 L496 150 C504 128 518 114 530 106 C542 114 556 128 564 150 L564 188 L740 188 L740 164 L786 164 C792 130 822 110 838 96 C854 110 884 130 890 164 L960 164 L960 98 L972 72 L984 98 L984 188 L1045 188 C1050 154 1074 138 1088 128 C1102 138 1126 154 1131 188 L1200 188 L1200 220 Z" />
        </svg>
        <svg
          className="hidden sm:block absolute bottom-0 inset-x-0 w-full h-[14px] opacity-[0.12] dark:opacity-[0.16] classic:opacity-[0.1] text-emerald-700 dark:text-[#71f6a8] classic:text-[#d9480f]"
          xmlns="http://www.w3.org/2000/svg"
        >
          <defs>
            <pattern
              id="wafirAuthBorderTrim"
              width="28"
              height="14"
              patternUnits="userSpaceOnUse"
            >
              <path
                d="M0 14 L14 2 L28 14"
                stroke="currentColor"
                strokeWidth="0.9"
                fill="none"
              />
              <path
                d="M14 5 L17 9 L14 13 L11 9 Z"
                fill="currentColor"
                opacity="0.65"
              />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#wafirAuthBorderTrim)" />
        </svg>
      </div>

      {/* Main Responsive Shell */}
      <div className="relative z-10 min-h-[100dvh] w-full max-w-[1120px] mx-auto px-[max(0.875rem,env(safe-area-inset-left))] sm:px-6 lg:px-8 pt-[max(1rem,env(safe-area-inset-top))] pb-[max(1rem,env(safe-area-inset-bottom))] flex flex-col">
        <main className="w-full min-w-0 flex-1 flex flex-col justify-center py-2 sm:py-4">
          {/* Mobile & Tablet Compact Amanah Card (< lg) */}
          <div className="lg:hidden w-full max-w-sm sm:max-w-[420px] mx-auto rounded-3xl bg-white/96 dark:bg-[#001e2b]/96 classic:bg-white/98 backdrop-blur-xl border border-slate-200/85 dark:border-[#163948] classic:border-[#e5e7eb] shadow-[0_16px_44px_-16px_rgba(15,23,42,0.14)] dark:shadow-[0_22px_52px_-16px_rgba(0,10,15,0.68)] overflow-hidden animate-panel-in">
            {/* Vibrant Gradient Header Band with Salam & Brand */}
            <div className="bg-gradient-to-br from-emerald-700 via-emerald-800 to-emerald-900 dark:from-[#023b2c] dark:via-[#004d38] dark:to-[#001e2b] classic:bg-none classic:bg-[#f85606] text-white px-5 py-4 flex items-center gap-3.5">
              <div className="relative inline-flex items-center justify-center shrink-0">
                <div className="relative inline-flex items-center justify-center overflow-hidden p-[2px] rounded-2xl bg-white/15 ring-1 ring-white/25">
                  <span
                    aria-hidden="true"
                    className="absolute inset-[-70%] amanah-logo-orbit-sweep pointer-events-none"
                  />
                  <span className="relative w-11 h-11 rounded-[14px] bg-[#047857] dark:bg-[#00281f] classic:bg-[#e04800] text-white flex items-center justify-center">
                    <Wallet className="w-5 h-5" />
                  </span>
                </div>
              </div>
              <div className="min-w-0">
                <p className="text-[11px] font-medium text-emerald-100/90 classic:text-white/90 truncate">
                  {bn ? 'আসসালামু আলাইকুম' : 'Assalamu Alaikum'}
                </p>
                <h1 className="font-display text-lg font-bold tracking-tight leading-tight truncate text-white">
                  {bn ? 'ওয়াফির' : 'Wafir'}
                </h1>
              </div>
            </div>

            {/* Card Form Body */}
            <div className="p-5 sm:p-6 space-y-4">
              {/* Compact Day / Hijri / Bangla Date Strip */}
              {dateInfo && (
                <div className="text-center pb-3.5 border-b border-slate-200/75 dark:border-[#163948] classic:border-[#e5e7eb] space-y-0.5 tabular-nums">
                  <p className="text-[13.5px] font-semibold font-mono text-slate-800 dark:text-slate-100">
                    {dateInfo.gregorian}
                  </p>
                  {dateInfo.hijri && (
                    <p className="text-xs font-medium font-mono text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]">
                      {dateInfo.hijri}
                    </p>
                  )}
                  <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    {dateInfo.bangla}
                  </p>
                </div>
              )}

              <div className="space-y-1">
                <h2 className="font-display text-[19px] font-bold tracking-tight text-slate-900 dark:text-white leading-snug">
                  {bn ? 'স্বাগতম' : 'Welcome'}
                </h2>
                <p className="text-[13px] text-slate-600 dark:text-slate-400 leading-relaxed">
                  {bn
                    ? 'Google দিয়ে সাইন ইন করে দৈনন্দিন হিসাব, বাজেট ও সঞ্চয় নিরাপদে পরিচালনা করুন।'
                    : 'Continue with your Google account to track expenses, budgets, and savings privately.'}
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

              {/* Compact Unboxed Trust Lines */}
              <div className="pt-3.5 border-t border-slate-200/75 dark:border-[#163948] space-y-2.5 text-[12.5px] text-slate-600 dark:text-slate-400">
                {trustItems.map(({ icon: Icon, text }) => (
                  <div key={text} className="flex items-start gap-2.5">
                    <Icon className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]" />
                    <span className="leading-snug">{text}</span>
                  </div>
                ))}
              </div>

              {safetyNotice}

              <p className="pt-2.5 border-t border-slate-100 dark:border-[#082b39] text-center text-[11.5px] text-slate-500 dark:text-slate-400">
                {bn
                  ? 'সাইন-ইন করতে ব্রাউজারে পপ-আপ অনুমতি চালু রাখুন।'
                  : 'Allow pop-ups in your browser to complete sign-in.'}
              </p>
            </div>
          </div>

          {/* Desktop Centered Amanah Split Glass Card (>= lg) */}
          <div className="hidden lg:grid amanah-card-emerald backdrop-blur-xl border rounded-2xl p-9 xl:p-11 grid-cols-12 gap-10 xl:gap-12 items-center animate-panel-in">
            {/* Left Column: Orbiting Emblem, Salam, Brand, Day/Date (Gregorian + Hijri + Bangla) & Embedded Utility Bar */}
            <div className="lg:col-span-6 self-stretch flex flex-col items-center justify-between text-center pt-5 pb-1 px-4">
              <div className="my-auto flex flex-col items-center space-y-5">
                {/* Orbiting Emblem */}
                <div className="relative inline-flex items-center justify-center">
                  <span
                    aria-hidden="true"
                    className="absolute -inset-3 rounded-[30px] bg-gradient-to-tr from-emerald-600/15 via-emerald-500/10 to-teal-400/15 dark:from-emerald-500/18 dark:via-emerald-400/10 dark:to-[#00ed64]/16 classic:from-[#f85606]/18 classic:via-[#ff8c42]/10 classic:to-[#f85606]/16 blur-xl pointer-events-none"
                  />
                  <div className="relative inline-flex items-center justify-center overflow-hidden bg-emerald-600/12 dark:bg-emerald-400/14 classic:bg-[#f85606]/12 ring-1 ring-emerald-700/15 dark:ring-white/12 classic:ring-[#f85606]/20 shadow-[0_18px_38px_-18px_rgba(4,120,87,0.42)] dark:shadow-[0_18px_40px_-16px_rgba(0,0,0,0.65)] classic:shadow-[0_18px_38px_-18px_rgba(248,86,6,0.38)] p-[2.5px] rounded-[24px]">
                    <span
                      aria-hidden="true"
                      className="absolute inset-[-65%] amanah-logo-orbit-sweep pointer-events-none"
                    />
                    <span className="relative inline-flex items-center justify-center w-[74px] h-[74px] rounded-[21.5px] bg-[#047857] dark:bg-gradient-to-br dark:from-[#065f46] dark:to-[#042f2e] classic:bg-[#f85606] text-white">
                      <Wallet className="w-8 h-8" />
                    </span>
                  </div>
                </div>

                {/* Salam & Brand Title */}
                <div className="space-y-2 max-w-md">
                  <p className="text-[13px] font-semibold tracking-wide text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]">
                    {bn ? 'আসসালামু আলাইকুম' : 'Assalamu Alaikum'}
                  </p>
                  <h2
                    className="font-display text-3xl xl:text-[34px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.2]"
                    style={{ textWrap: 'balance' }}
                  >
                    {bn ? 'ওয়াফির' : 'Wafir'}
                  </h2>
                </div>

                <div
                  className="w-12 h-px bg-emerald-600/35 dark:bg-[#00ed64]/35 classic:bg-[#f85606]/35"
                  aria-hidden="true"
                />

                <p
                  className="text-[15px] text-slate-600 dark:text-slate-300 leading-relaxed max-w-md"
                  style={{ textWrap: 'balance' }}
                >
                  {bn
                    ? 'প্রতিদিনের হিসাব, বাজেট ও সঞ্চয়—একটি শান্ত ও গোছানো জায়গায়।'
                    : 'Quiet clarity over every expense, budget, and savings goal.'}
                </p>

                {/* Day, Gregorian, Hijri & Bangla Date Block */}
                <div className="pt-4 mt-1 border-t border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] w-full max-w-sm flex flex-col items-center space-y-2.5 min-h-[112px]">
                  {dateInfo && (
                    <>
                      <h3 className="font-display text-xl font-bold tracking-tight text-slate-900 dark:text-white border-b-2 border-emerald-600/75 dark:border-[#00ed64]/75 classic:border-[#f85606]/75 pb-0.5 px-2">
                        {dateInfo.todayLabel}
                      </h3>
                      <div className="space-y-0.5 text-center tabular-nums font-mono">
                        <p className="text-[15px] font-semibold text-slate-800 dark:text-slate-100">
                          {dateInfo.gregorian}
                        </p>
                        {dateInfo.hijri && (
                          <p className="text-[13px] font-medium text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]">
                            {dateInfo.hijri}
                          </p>
                        )}
                        <p className="text-[13px] text-slate-500 dark:text-slate-400">
                          {dateInfo.bangla}
                        </p>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {/* Embedded Language & Theme Utility Dock */}
              <div className="pt-6">{utilityBar(true)}</div>
            </div>

            {/* Right Column: Centered Sign-In Workspace */}
            <div className="lg:col-span-6 self-stretch flex flex-col items-center justify-center text-center lg:border-l lg:border-slate-200/80 dark:lg:border-[#163948] classic:lg:border-[#e5e7eb] lg:pl-10 xl:pl-12 py-4">
              <div className="w-full max-w-[380px] mx-auto flex flex-col items-center space-y-6">
                <div className="space-y-2 text-center">
                  <p className="text-xs font-semibold text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]">
                    {bn ? 'ব্যক্তিগত হিসাব খাতা' : 'Personal Expense Tracker'}
                  </p>
                  <h1 className="font-display text-[28px] xl:text-[30px] font-bold tracking-tight text-slate-900 dark:text-white leading-[1.22] text-balance">
                    {bn ? 'স্বাগতম' : 'Welcome'}
                  </h1>
                  <p className="text-[14px] text-slate-600 dark:text-slate-300 leading-relaxed text-balance">
                    {bn
                      ? 'Google দিয়ে সাইন ইন করে দৈনন্দিন লেনদেন, বাজেট ও সঞ্চয়ের লক্ষ্য নিরাপদে পরিচালনা করুন।'
                      : 'Continue with your Google account to manage expenses, budgets, and savings privately.'}
                  </p>
                </div>

                {notice && (
                  <div
                    role="alert"
                    className="w-full flex items-center justify-center gap-2.5 rounded-xl px-3.5 py-3 text-[13px] bg-rose-50 dark:bg-rose-950/45 border border-rose-200/90 dark:border-rose-900/70 text-rose-800 dark:text-rose-200 leading-relaxed text-left"
                  >
                    <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 dark:text-rose-400" />
                    <span>{notice}</span>
                  </div>
                )}

                <div className="w-full">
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
                </div>

                <div className="w-full pt-5 border-t border-slate-200/80 dark:border-[#163948] classic:border-[#e5e7eb] flex flex-col items-center">
                  <div className="space-y-3 text-[13px] text-slate-600 dark:text-slate-300 text-left max-w-[330px]">
                    {trustItems.map(({ icon: Icon, text }) => (
                      <div key={text} className="flex items-start gap-2.5">
                        <Icon className="w-4 h-4 mt-0.5 shrink-0 text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]" />
                        <span className="leading-snug">{text}</span>
                      </div>
                    ))}
                  </div>
                </div>

                {safetyNotice}

                <p className="w-full pt-4 border-t border-slate-200/60 dark:border-[#082b39] text-xs text-slate-500 dark:text-slate-400 text-center">
                  {bn
                    ? 'সাইন-ইন করতে ব্রাউজারে পপ-আপ অনুমতি চালু রাখুন।'
                    : 'Allow pop-ups in your browser to complete sign-in.'}
                </p>
              </div>
            </div>
          </div>
        </main>

        {/* Mobile & Tablet Floating Utility Dock */}
        <footer
          aria-label="Login utility actions"
          className="mt-auto pt-4 sm:pt-6 shrink-0 flex items-center justify-center lg:hidden"
        >
          {utilityBar(false)}
        </footer>
      </div>
    </div>
  );
}
