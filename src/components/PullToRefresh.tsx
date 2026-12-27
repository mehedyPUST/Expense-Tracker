'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Check, RefreshCw } from 'lucide-react';
import type { Language } from '../types';

interface PullToRefreshProps {
  language: Language;
  disabled?: boolean;
  onRefresh: () => Promise<void>;
}

type PullPhase = 'idle' | 'pulling' | 'armed' | 'refreshing' | 'success' | 'error' | 'exiting';

const DEAD_ZONE_PX = 16;
const TRIGGER_THRESHOLD = 68;
const MAX_PULL = 110;
const MIN_REFRESH_MS = 850;
const SUCCESS_HOLD_MS = 700;
const ERROR_HOLD_MS = 1150;
const EXIT_DURATION_MS = 320;
const RING_RADIUS = 10;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

function isAtPageTop(): boolean {
  return (
    window.scrollY <= 0 &&
    document.documentElement.scrollTop <= 0 &&
    document.body.scrollTop <= 0
  );
}

function shouldIgnoreTouchTarget(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body) {
    const tag = el.tagName;
    if (
      tag === 'INPUT' ||
      tag === 'TEXTAREA' ||
      tag === 'SELECT' ||
      tag === 'ASIDE' ||
      tag === 'HEADER' ||
      tag === 'NAV' ||
      el.isContentEditable
    ) {
      return true;
    }
    if (el.getAttribute('role') === 'dialog' || el.getAttribute('role') === 'alertdialog') {
      return true;
    }
    const style = window.getComputedStyle(el);
    const hasScrollableY =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight + 2;
    const hasScrollableX =
      (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
      el.scrollWidth > el.clientWidth + 2;
    if (hasScrollableY || hasScrollableX) {
      return true;
    }
    el = el.parentElement;
  }
  return false;
}

function applyRubberBand(rawDelta: number): number {
  const effective = Math.max(0, rawDelta - DEAD_ZONE_PX);
  // Smooth asymptotic iOS-style resistance curve
  return Math.round(MAX_PULL * (1 - Math.exp(-effective / 128)));
}

export function PullToRefresh({ language, disabled = false, onRefresh }: PullToRefreshProps) {
  const bn = language === 'bn';
  const [pullPx, setPullPx] = useState(0);
  const [phase, setPhase] = useState<PullPhase>('idle');

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const pullPxRef = useRef(0);
  const phaseRef = useRef<PullPhase>('idle');
  const hapticFiredRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  const setPhaseSafe = (next: PullPhase) => {
    phaseRef.current = next;
    setPhase(next);
  };

  const clearTimers = () => {
    for (const id of timersRef.current) {
      window.clearTimeout(id);
    }
    timersRef.current = [];
  };

  const scheduleExit = (delayMs: number) => {
    clearTimers();
    const t1 = window.setTimeout(() => {
      setPhaseSafe('exiting');
      pullPxRef.current = 0;
      setPullPx(0);
      const t2 = window.setTimeout(() => {
        setPhaseSafe('idle');
      }, EXIT_DURATION_MS + 20);
      timersRef.current.push(t2);
    }, delayMs);
    timersRef.current.push(t1);
  };

  useEffect(() => {
    return clearTimers;
  }, []);

  useEffect(() => {
    if (disabled) {
      startXRef.current = null;
      startYRef.current = null;
      cancelledRef.current = true;
      hapticFiredRef.current = false;
      if (phaseRef.current === 'pulling' || phaseRef.current === 'armed') {
        pullPxRef.current = 0;
        setPullPx(0);
        setPhaseSafe('idle');
      }
      return;
    }

    const cancelGesture = () => {
      startXRef.current = null;
      startYRef.current = null;
      cancelledRef.current = true;
      hapticFiredRef.current = false;
      if (phaseRef.current === 'pulling' || phaseRef.current === 'armed') {
        setPhaseSafe('exiting');
        pullPxRef.current = 0;
        setPullPx(0);
        clearTimers();
        const tid = window.setTimeout(() => {
          if (phaseRef.current === 'exiting') setPhaseSafe('idle');
        }, EXIT_DURATION_MS);
        timersRef.current.push(tid);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (
        phaseRef.current === 'refreshing' ||
        phaseRef.current === 'success' ||
        phaseRef.current === 'error' ||
        e.touches.length !== 1
      ) {
        return;
      }
      if (!isAtPageTop() || shouldIgnoreTouchTarget(e.target)) {
        startXRef.current = null;
        startYRef.current = null;
        cancelledRef.current = true;
        return;
      }
      clearTimers();
      startXRef.current = e.touches[0].clientX;
      startYRef.current = e.touches[0].clientY;
      cancelledRef.current = false;
      hapticFiredRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (cancelledRef.current || startYRef.current === null || startXRef.current === null) return;
      if (
        phaseRef.current === 'refreshing' ||
        phaseRef.current === 'success' ||
        phaseRef.current === 'error' ||
        !isAtPageTop()
      ) {
        cancelGesture();
        return;
      }

      const deltaY = e.touches[0].clientY - startYRef.current;
      const deltaX = e.touches[0].clientX - startXRef.current;

      // Immediately yield to horizontal drawer swipes or upward scrolling
      if (deltaY < 0 || Math.abs(deltaX) > Math.abs(deltaY) * 0.78) {
        cancelGesture();
        return;
      }

      if (deltaY <= DEAD_ZONE_PX) {
        return;
      }

      const damped = applyRubberBand(deltaY);
      if (damped !== pullPxRef.current) {
        pullPxRef.current = damped;
        setPullPx(damped);
      }

      const nextPhase: PullPhase = damped >= TRIGGER_THRESHOLD ? 'armed' : 'pulling';
      if (nextPhase !== phaseRef.current) {
        setPhaseSafe(nextPhase);
        if (nextPhase === 'armed' && !hapticFiredRef.current) {
          hapticFiredRef.current = true;
          try {
            if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
              navigator.vibrate(10);
            }
          } catch {
            // ignore unsupported haptic environments
          }
        }
      }
    };

    const onTouchEnd = async () => {
      if (cancelledRef.current || startYRef.current === null) {
        startXRef.current = null;
        startYRef.current = null;
        return;
      }
      startXRef.current = null;
      startYRef.current = null;
      hapticFiredRef.current = false;

      if (phaseRef.current === 'armed') {
        const startedAt = Date.now();
        setPhaseSafe('refreshing');
        pullPxRef.current = 54;
        setPullPx(54);

        let failed = false;
        try {
          await onRefreshRef.current();
        } catch {
          failed = true;
        }

        const elapsed = Date.now() - startedAt;
        const remaining = Math.max(0, MIN_REFRESH_MS - elapsed);
        if (remaining > 0) {
          await new Promise<void>((resolve) => {
            const waitId = window.setTimeout(resolve, remaining);
            timersRef.current.push(waitId);
          });
        }

        if (failed) {
          setPhaseSafe('error');
          scheduleExit(ERROR_HOLD_MS);
        } else {
          setPhaseSafe('success');
          scheduleExit(SUCCESS_HOLD_MS);
        }
      } else {
        cancelGesture();
      }
    };

    // Passive listeners keep native scrolling silky-smooth
    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd, { passive: true });
    window.addEventListener('touchcancel', cancelGesture, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', cancelGesture);
    };
  }, [disabled]);

  if (phase === 'idle') return null;

  const progress = Math.min(1, pullPx / TRIGGER_THRESHOLD);
  const strokeOffset = RING_CIRCUMFERENCE * (1 - progress);
  const isSettled = phase === 'refreshing' || phase === 'success' || phase === 'error';
  const isExiting = phase === 'exiting';
  const isArmed = phase === 'armed';

  const translateY = isExiting
    ? -16
    : isSettled
      ? 14
      : Math.round(Math.min(54, pullPx * 0.64)) - 10;

  const scale = isExiting ? 0.92 : isArmed ? 1.04 : isSettled ? 1 : 0.92 + progress * 0.08;
  const opacity = isExiting ? 0 : isSettled ? 1 : Math.min(1, progress * 1.25);

  const label =
    phase === 'refreshing'
      ? bn
        ? 'আপডেট হচ্ছে...'
        : 'Refreshing...'
      : phase === 'success'
        ? bn
          ? 'সব তথ্য আপডেট হয়েছে'
          : 'Up to date'
        : phase === 'error'
          ? bn
            ? 'রিফ্রেশ করা যায়নি'
            : 'Couldn’t refresh'
          : phase === 'armed'
            ? bn
              ? 'ছেড়ে দিলেই রিফ্রেশ হবে'
              : 'Release to refresh'
            : bn
              ? 'রিফ্রেশ করতে নিচে টানুন'
              : 'Pull down to refresh';

  return (
    <div
      aria-live="polite"
      className="fixed top-[62px] lg:top-[76px] left-0 right-0 z-40 flex justify-center pointer-events-none px-4"
      style={{
        transform: `translate3d(0, ${translateY}px, 0) scale(${scale})`,
        opacity,
        transition:
          phase === 'pulling'
            ? 'none'
            : `transform ${isExiting ? EXIT_DURATION_MS : 260}ms cubic-bezier(0.22, 1, 0.36, 1), opacity ${isExiting ? 240 : 200}ms ease-out`,
      }}
    >
      <div
        className={`inline-flex items-center gap-2.5 pl-2 pr-4 py-1.5 rounded-full backdrop-blur-md border shadow-[0_12px_32px_-10px_rgba(15,23,42,0.22)] dark:shadow-[0_16px_38px_-10px_rgba(0,0,0,0.7)] transition-colors duration-200 ${
          phase === 'error'
            ? 'bg-rose-50/95 dark:bg-[#2a1218]/95 border-rose-200 dark:border-rose-800/80 text-rose-800 dark:text-rose-200'
            : phase === 'success'
              ? 'bg-emerald-50/95 dark:bg-[#05291f]/95 classic:bg-[#fff5ef]/95 border-emerald-200 dark:border-emerald-500/40 classic:border-[#f85606]/40 text-emerald-900 dark:text-[#71f6a8] classic:text-[#c43c00]'
              : 'bg-white/95 dark:bg-[#001e2b]/95 classic:bg-white/95 border-slate-200/90 dark:border-[#1c4657] classic:border-[#e5e7eb] text-slate-800 dark:text-slate-100'
        }`}
      >
        <div className="relative w-7 h-7 flex items-center justify-center shrink-0">
          {(phase === 'pulling' || phase === 'armed') && (
            <svg
              viewBox="0 0 28 28"
              className="absolute inset-0 w-7 h-7 -rotate-90"
              aria-hidden="true"
            >
              <circle
                cx="14"
                cy="14"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="2.2"
                className="stroke-slate-200 dark:stroke-[#163948]"
              />
              <circle
                cx="14"
                cy="14"
                r={RING_RADIUS}
                fill="none"
                strokeWidth="2.4"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeOffset}
                className={`transition-colors duration-150 ${
                  isArmed
                    ? 'stroke-emerald-600 dark:stroke-[#00ed64] classic:stroke-[#f85606]'
                    : 'stroke-emerald-500/75 dark:stroke-[#00ed64]/70 classic:stroke-[#f85606]/75'
                }`}
              />
            </svg>
          )}

          {phase === 'success' ? (
            <span className="w-6 h-6 rounded-full bg-emerald-600 dark:bg-[#00ed64] classic:bg-[#f85606] text-white dark:text-[#001118] classic:text-white flex items-center justify-center shadow-xs">
              <Check className="w-3.5 h-3.5" strokeWidth={2.8} />
            </span>
          ) : phase === 'error' ? (
            <span className="w-6 h-6 rounded-full bg-rose-600 text-white flex items-center justify-center">
              <AlertCircle className="w-3.5 h-3.5" strokeWidth={2.4} />
            </span>
          ) : phase === 'refreshing' ? (
            <RefreshCw className="w-4 h-4 text-emerald-600 dark:text-[#00ed64] classic:text-[#f85606] animate-spin" />
          ) : (
            <RefreshCw
              className={`w-3.5 h-3.5 transition-colors duration-150 ${
                isArmed
                  ? 'text-emerald-700 dark:text-[#00ed64] classic:text-[#f85606]'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              style={{ transform: `rotate(${Math.round(progress * 260)}deg)` }}
            />
          )}
        </div>

        <span className="text-[12.5px] font-semibold whitespace-nowrap leading-none">
          {label}
        </span>
      </div>
    </div>
  );
}
