import { useEffect, useRef, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import type { Language } from '../types';

interface PullToRefreshProps {
  language: Language;
  disabled?: boolean;
  onRefresh: () => Promise<void>;
}

const DEAD_ZONE_PX = 18;
const TRIGGER_THRESHOLD = 72;
const MAX_PULL = 108;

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
      tag === 'NAV'
    ) {
      return true;
    }
    if (el.getAttribute('role') === 'dialog') return true;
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

export function PullToRefresh({ language, disabled = false, onRefresh }: PullToRefreshProps) {
  const bn = language === 'bn';
  const [pullPx, setPullPx] = useState(0);
  const [refreshing, setRefreshing] = useState(false);

  const startXRef = useRef<number | null>(null);
  const startYRef = useRef<number | null>(null);
  const cancelledRef = useRef(false);
  const pullPxRef = useRef(0);
  const refreshingRef = useRef(false);
  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;

  useEffect(() => {
    if (disabled) {
      startXRef.current = null;
      startYRef.current = null;
      cancelledRef.current = true;
      pullPxRef.current = 0;
      setPullPx(0);
      return;
    }

    const cancelGesture = () => {
      startXRef.current = null;
      startYRef.current = null;
      cancelledRef.current = true;
      if (pullPxRef.current !== 0) {
        pullPxRef.current = 0;
        setPullPx(0);
      }
    };

    const onTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      if (!isAtPageTop() || shouldIgnoreTouchTarget(e.target)) {
        startXRef.current = null;
        startYRef.current = null;
        cancelledRef.current = true;
        return;
      }
      startXRef.current = e.touches[0].clientX;
      startYRef.current = e.touches[0].clientY;
      cancelledRef.current = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (cancelledRef.current || startYRef.current === null || startXRef.current === null) return;
      if (refreshingRef.current || !isAtPageTop()) {
        cancelGesture();
        return;
      }

      const deltaY = e.touches[0].clientY - startYRef.current;
      const deltaX = e.touches[0].clientX - startXRef.current;

      // Immediately yield to horizontal swipes or upward scrolling
      if (deltaY < 0 || Math.abs(deltaX) > Math.abs(deltaY) * 0.8) {
        cancelGesture();
        return;
      }

      if (deltaY <= DEAD_ZONE_PX) {
        return;
      }

      const damped = Math.min(MAX_PULL, Math.round((deltaY - DEAD_ZONE_PX) * 0.45));
      if (damped !== pullPxRef.current) {
        pullPxRef.current = damped;
        setPullPx(damped);
      }
    };

    const onTouchEnd = () => {
      if (cancelledRef.current || startYRef.current === null) {
        startXRef.current = null;
        startYRef.current = null;
        return;
      }
      startXRef.current = null;
      startYRef.current = null;

      const currentPull = pullPxRef.current;
      if (currentPull >= TRIGGER_THRESHOLD && !refreshingRef.current) {
        refreshingRef.current = true;
        setRefreshing(true);
        pullPxRef.current = TRIGGER_THRESHOLD - 12;
        setPullPx(TRIGGER_THRESHOLD - 12);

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
      } else if (pullPxRef.current !== 0) {
        pullPxRef.current = 0;
        setPullPx(0);
      }
    };

    // Strictly passive listeners so native scrolling is never blocked or janky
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
        transform: `translate3d(0, ${Math.max(8, Math.round(pullPx * 0.6))}px, 0)`,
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
