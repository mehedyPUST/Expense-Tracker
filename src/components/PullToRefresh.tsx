import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { Language } from '../types';

interface PullToRefreshProps {
  language: Language;
  disabled?: boolean;
  onRefresh: () => Promise<void>;
}

const TRIGGER_THRESHOLD = 64;
const MAX_PULL = 104;

function isInsideScrollableOverlay(target: EventTarget | null): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body) {
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return true;
    const style = window.getComputedStyle(el);
    if (
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      el.scrollHeight > el.clientHeight &&
      el.scrollTop > 0
    ) {
      return true;
    }
    if (el.getAttribute('role') === 'dialog') return true;
    el = el.parentElement;
  }
  return false;
}

export function PullToRefresh({ language, disabled = false, onRefresh }: PullToRefreshProps) {
  const bn = language === 'bn';
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startYRef = useRef<number | null>(null);
  const pullingRef = useRef(false);
  const pullPxRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (disabled) {
      startYRef.current = null;
      pullingRef.current = false;
      pullPxRef.current = 0;
      setPullPx(0);
      return;
    }

    const onTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      if (window.scrollY > 2) return;
      if (isInsideScrollableOverlay(e.target)) return;
      startYRef.current = e.touches[0].clientY;
      pullingRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (startYRef.current === null || refreshingRef.current) return;
      if (window.scrollY > 2) {
        startYRef.current = null;
        if (pullingRef.current) {
          pullingRef.current = false;
          pullPxRef.current = 0;
          setPullPx(0);
        }
        return;
      }

      const deltaY = e.touches[0].clientY - startYRef.current;
      if (deltaY <= 8) {
        if (pullingRef.current) {
          pullPxRef.current = 0;
          setPullPx(0);
        }
        return;
      }

      pullingRef.current = true;
      const damped = Math.min(MAX_PULL, Math.round(deltaY * 0.48));
      pullPxRef.current = damped;
      setPullPx(damped);

      if (e.cancelable) {
        e.preventDefault();
      }
    };

    const resetOrTrigger = () => {
      if (startYRef.current === null) return;
      startYRef.current = null;

      const currentPull = pullPxRef.current;
      pullingRef.current = false;

      if (currentPull >= TRIGGER_THRESHOLD && !refreshingRef.current) {
        refreshingRef.current = true;
        setRefreshing(true);
        setPullPx(TRIGGER_THRESHOLD - 8);
        pullPxRef.current = TRIGGER_THRESHOLD - 8;

        void onRefreshRef
          .current()
          .catch(() => {
            // handled by caller
          })
          .finally(() => {
            window.setTimeout(() => {
              refreshingRef.current = false;
              setRefreshing(false);
              pullPxRef.current = 0;
              setPullPx(0);
            }, 220);
          });
      } else {
        pullPxRef.current = 0;
        setPullPx(0);
      }
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', resetOrTrigger, { passive: true });
    window.addEventListener('touchcancel', resetOrTrigger, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', resetOrTrigger);
      window.removeEventListener('touchcancel', resetOrTrigger);
    };
  }, [disabled]);

  const visible = pullPx > 4 || refreshing;
  const armed = pullPx >= TRIGGER_THRESHOLD;
  const progress = Math.min(1, pullPx / TRIGGER_THRESHOLD);
  const rotation = Math.round(progress * 270);

  if (!visible) return null;

  return (
    <div
      aria-live="polite"
      className="fixed top-16 lg:top-[72px] left-0 right-0 lg:left-[248px] z-40 flex justify-center pointer-events-none"
      style={{
        transform: `translate3d(0, ${Math.max(8, Math.round(pullPx * 0.65))}px, 0)`,
        opacity: refreshing ? 1 : Math.min(1, progress * 1.15),
        transition: refreshing ? 'transform 160ms ease-out, opacity 160ms ease-out' : undefined,
      }}
    >
      <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-full bg-white dark:bg-[#0D121D] border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 surface-elevated">
        <RefreshCw
          className={`w-3.5 h-3.5 text-teal-700 dark:text-teal-400 ${
            refreshing ? 'animate-spin' : ''
          }`}
          style={refreshing ? undefined : { transform: `rotate(${rotation}deg)` }}
        />
        <span>
          {refreshing
            ? bn
              ? 'রিফ্রেশ হচ্ছে...'
              : 'Refreshing...'
            : armed
              ? bn
                ? 'রিফ্রেশ করতে ছেড়ে দিন'
                : 'Release to refresh'
              : bn
                ? 'রিফ্রেশ করতে নিচে টানুন'
                : 'Pull down to refresh'}
        </span>
      </div>
    </div>
  );
}
