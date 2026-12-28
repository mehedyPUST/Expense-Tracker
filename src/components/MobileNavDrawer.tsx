'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';

interface MobileNavDrawerProps {
  open: boolean;
  disabled?: boolean;
  onOpen: () => void;
  onClose: () => void;
  children: ReactNode;
}

const MAX_DRAWER_WIDTH = 300;
const LOCK_DISTANCE_PX = 12;
const OPEN_COMMIT_RATIO = 0.28;
const CLOSE_COMMIT_RATIO = 0.25;
const FLICK_VELOCITY_PX_PER_MS = 0.35;
const FLICK_MIN_DISTANCE_PX = 36;
const TRANSITION_DURATION_MS = 240;

function getDrawerWidth(): number {
  if (typeof window === 'undefined') return MAX_DRAWER_WIDTH;
  return Math.min(MAX_DRAWER_WIDTH, Math.round(window.innerWidth * 0.86));
}

function shouldIgnoreSwipeStart(target: EventTarget | null, isOpen: boolean): boolean {
  let el = target instanceof HTMLElement ? target : null;
  while (el && el !== document.body) {
    const tag = el.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable) {
      return true;
    }
    if (el.getAttribute('role') === 'dialog') {
      return true;
    }
    if (!isOpen) {
      if (tag === 'ASIDE') return true;
      const style = window.getComputedStyle(el);
      const hasScrollableX =
        (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
        el.scrollWidth > el.clientWidth + 2;
      if (hasScrollableX) return true;
    }
    el = el.parentElement;
  }
  return false;
}

export function MobileNavDrawer({
  open,
  disabled = false,
  onOpen,
  onClose,
  children,
}: MobileNavDrawerProps) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);
  const [rendered, setRendered] = useState(open);

  const openRef = useRef(open);
  openRef.current = open;
  const disabledRef = useRef(disabled);
  disabledRef.current = disabled;
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const suppressBackdropClickRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);
  const hasMountedRef = useRef(false);

  const clearCloseTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const applyVisualProgress = (progress: number, animate: boolean) => {
    const clamped = Math.max(0, Math.min(1, progress));
    const backdrop = backdropRef.current;
    const aside = asideRef.current;
    const transition = animate
      ? `transform ${TRANSITION_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
      : 'none';
    const bgTransition = animate
      ? `opacity ${TRANSITION_DURATION_MS}ms cubic-bezier(0.22, 1, 0.36, 1)`
      : 'none';

    if (backdrop) {
      backdrop.style.visibility = 'visible';
      backdrop.style.pointerEvents = clamped > 0.02 ? 'auto' : 'none';
      backdrop.style.transition = bgTransition;
      backdrop.style.opacity = String(clamped);
    }
    if (aside) {
      aside.style.transition = transition;
      aside.style.transform = `translate3d(${(clamped - 1) * 100}%, 0, 0)`;
    }
  };

  const hideDrawerDom = () => {
    const backdrop = backdropRef.current;
    const aside = asideRef.current;
    if (backdrop) {
      backdrop.style.transition = 'none';
      backdrop.style.opacity = '0';
      backdrop.style.pointerEvents = 'none';
      backdrop.style.visibility = 'hidden';
    }
    if (aside) {
      aside.style.transition = 'none';
      aside.style.transform = 'translate3d(-100%, 0, 0)';
    }
  };

  // Sync visual state when `open` prop changes via buttons, links, backdrop, or Escape
  useEffect(() => {
    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      if (open) {
        applyVisualProgress(1, false);
      } else {
        hideDrawerDom();
      }
      return;
    }

    clearCloseTimer();
    if (open) {
      setRendered(true);
      const raf = window.requestAnimationFrame(() => {
        applyVisualProgress(1, true);
      });
      return () => window.cancelAnimationFrame(raf);
    }

    applyVisualProgress(0, true);
    closeTimerRef.current = window.setTimeout(() => {
      if (!openRef.current) {
        hideDrawerDom();
        setRendered(false);
      }
    }, TRANSITION_DURATION_MS + 20);

    return clearCloseTimer;
  }, [open]);

  // Escape key closes drawer
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onCloseRef.current();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  // Touch swipe gesture: left-to-right opens, right-to-left closes
  useEffect(() => {
    let startX = 0;
    let startY = 0;
    let startTime = 0;
    let lastX = 0;
    let lastTime = 0;
    let active = false;
    let locked: 'open' | 'close' | null = null;
    let cancelled = false;
    let drawerWidth = MAX_DRAWER_WIDTH;
    let currentProgress = 0;

    const reset = () => {
      active = false;
      locked = null;
      cancelled = false;
    };

    const onTouchStart = (e: TouchEvent) => {
      if (typeof window === 'undefined' || window.innerWidth >= 1024) return;
      if (e.touches.length !== 1) {
        cancelled = true;
        return;
      }
      const isOpen = openRef.current;
      if (!isOpen && disabledRef.current) return;
      if (shouldIgnoreSwipeStart(e.target, isOpen)) return;

      const touch = e.touches[0];
      startX = touch.clientX;
      startY = touch.clientY;
      lastX = touch.clientX;
      startTime = e.timeStamp || performance.now();
      lastTime = startTime;
      drawerWidth = getDrawerWidth();
      currentProgress = isOpen ? 1 : 0;
      active = true;
      locked = null;
      cancelled = false;
    };

    const onTouchMove = (e: TouchEvent) => {
      if (!active || cancelled || e.touches.length !== 1) return;
      const touch = e.touches[0];
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      const absDx = Math.abs(dx);
      const absDy = Math.abs(dy);
      const isOpen = openRef.current;

      if (!locked) {
        if (absDx < LOCK_DISTANCE_PX && absDy < LOCK_DISTANCE_PX) return;

        // Yield immediately to vertical scrolling
        if (absDy >= absDx * 0.9) {
          cancelled = true;
          return;
        }

        if (!isOpen && dx > 0 && absDx > absDy * 1.3) {
          locked = 'open';
          clearCloseTimer();
          setRendered(true);
        } else if (isOpen && dx < 0 && absDx > absDy * 1.3) {
          locked = 'close';
        } else {
          cancelled = true;
          return;
        }
      }

      const now = e.timeStamp || performance.now();
      lastX = touch.clientX;
      lastTime = now;

      if (locked === 'open') {
        currentProgress = Math.max(0, Math.min(1, dx / drawerWidth));
      } else {
        currentProgress = Math.max(0, Math.min(1, 1 + dx / drawerWidth));
      }
      applyVisualProgress(currentProgress, false);
    };

    const finishGesture = () => {
      if (!active || !locked) {
        reset();
        return;
      }

      const dt = Math.max(16, lastTime - startTime);
      const totalDx = lastX - startX;
      const velocity = totalDx / dt;
      const gesture = locked;

      suppressBackdropClickRef.current = true;
      window.setTimeout(() => {
        suppressBackdropClickRef.current = false;
      }, 120);

      if (gesture === 'open') {
        const shouldOpen =
          currentProgress >= OPEN_COMMIT_RATIO ||
          (velocity >= FLICK_VELOCITY_PX_PER_MS && totalDx >= FLICK_MIN_DISTANCE_PX);
        if (shouldOpen) {
          applyVisualProgress(1, true);
          if (!openRef.current) onOpenRef.current();
        } else {
          applyVisualProgress(0, true);
          clearCloseTimer();
          closeTimerRef.current = window.setTimeout(() => {
            if (!openRef.current) {
              hideDrawerDom();
              setRendered(false);
            }
          }, TRANSITION_DURATION_MS + 20);
        }
      } else {
        const shouldClose =
          1 - currentProgress >= CLOSE_COMMIT_RATIO ||
          (velocity <= -FLICK_VELOCITY_PX_PER_MS && totalDx <= -FLICK_MIN_DISTANCE_PX);
        if (shouldClose) {
          applyVisualProgress(0, true);
          if (openRef.current) onCloseRef.current();
        } else {
          applyVisualProgress(1, true);
        }
      }

      reset();
    };

    window.addEventListener('touchstart', onTouchStart, { passive: true });
    window.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', finishGesture, { passive: true });
    window.addEventListener('touchcancel', finishGesture, { passive: true });

    return () => {
      window.removeEventListener('touchstart', onTouchStart);
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', finishGesture);
      window.removeEventListener('touchcancel', finishGesture);
      clearCloseTimer();
    };
  }, []);

  return (
    <div
      ref={backdropRef}
      aria-hidden={!open && !rendered}
      style={{
        opacity: 0,
        visibility: 'hidden',
        pointerEvents: 'none',
      }}
      onClick={(e) => {
        if (suppressBackdropClickRef.current) return;
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 lg:hidden flex bg-slate-950/50 backdrop-blur-[2px] will-change-[opacity]"
    >
      <aside
        ref={asideRef}
        style={{
          transform: 'translate3d(-100%, 0, 0)',
        }}
        className="w-[300px] max-w-[86vw] h-full rounded-r-[26px] overflow-hidden bg-white dark:bg-[#121921] classic:bg-white border-r border-slate-200/80 dark:border-[#283442] shadow-[0_24px_60px_-14px_rgba(0,0,0,0.45)] dark:shadow-[0_28px_64px_-12px_rgba(0,0,0,0.78)] touch-pan-y will-change-transform"
      >
        {children}
      </aside>
    </div>
  );
}
