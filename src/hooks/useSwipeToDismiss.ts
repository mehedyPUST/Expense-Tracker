'use client';

import { useCallback, useEffect, useRef, type TouchEvent as ReactTouchEvent } from 'react';

interface UseSwipeToDismissOptions {
  isOpen: boolean;
  onClose: () => void;
  disabled?: boolean;
  thresholdPx?: number;
  velocityThreshold?: number;
}

function findScrollableParent(target: EventTarget | null, boundary: HTMLElement | null): HTMLElement | null {
  let node = target instanceof HTMLElement ? target : null;
  while (node && node !== boundary) {
    const style = window.getComputedStyle(node);
    const canScrollY =
      (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
      node.scrollHeight > node.clientHeight + 1;
    if (canScrollY) return node;
    node = node.parentElement;
  }
  return null;
}

function isInteractiveInput(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  return (
    tag === 'INPUT' ||
    tag === 'TEXTAREA' ||
    tag === 'SELECT' ||
    target.isContentEditable
  );
}

/**
 * Enables native-feeling top-to-bottom swipe-to-dismiss on bottom-sheet modals
 * without re-rendering React on every touch frame.
 */
export function useSwipeToDismiss({
  isOpen,
  onClose,
  disabled = false,
  thresholdPx = 90,
  velocityThreshold = 0.55,
}: UseSwipeToDismissOptions) {
  const backdropRef = useRef<HTMLDivElement | null>(null);
  const sheetRef = useRef<HTMLDivElement | null>(null);

  const dragStateRef = useRef({
    tracking: false,
    dragging: false,
    fromHandle: false,
    startX: 0,
    startY: 0,
    startTime: 0,
    offsetY: 0,
    scrollEl: null as HTMLElement | null,
  });
  const closingRef = useRef(false);
  const closeTimerRef = useRef<number | null>(null);

  const resetStyles = useCallback(() => {
    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;
    if (sheet) {
      sheet.style.transform = '';
      sheet.style.transition = '';
      sheet.style.animation = '';
    }
    if (backdrop) {
      backdrop.style.opacity = '';
      backdrop.style.transition = '';
      backdrop.style.animation = '';
    }
  }, []);

  useEffect(() => {
    closingRef.current = false;
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
    if (isOpen) {
      resetStyles();
    }
    return () => {
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };
  }, [isOpen, resetStyles]);

  const startTouch = useCallback(
    (e: ReactTouchEvent<HTMLElement>, fromHandle: boolean) => {
      if (disabled || closingRef.current) return;
      if (e.touches.length !== 1) return;
      if (!fromHandle && isInteractiveInput(e.target)) return;

      const touch = e.touches[0];
      const scrollEl = fromHandle
        ? null
        : findScrollableParent(e.target, sheetRef.current);

      dragStateRef.current = {
        tracking: true,
        dragging: false,
        fromHandle,
        startX: touch.clientX,
        startY: touch.clientY,
        startTime: Date.now(),
        offsetY: 0,
        scrollEl,
      };
    },
    [disabled]
  );

  const onTouchStartHandle = useCallback(
    (e: ReactTouchEvent<HTMLElement>) => {
      startTouch(e, true);
    },
    [startTouch]
  );

  const onTouchStartSheet = useCallback(
    (e: ReactTouchEvent<HTMLDivElement>) => {
      // Handle touches already initiated tracking on the header/handle
      if (dragStateRef.current.tracking && dragStateRef.current.fromHandle) return;
      startTouch(e, false);
    },
    [startTouch]
  );

  const onTouchMoveSheet = useCallback(
    (e: ReactTouchEvent<HTMLDivElement>) => {
      const state = dragStateRef.current;
      if (!state.tracking || disabled || closingRef.current) return;
      if (e.touches.length !== 1) return;

      const touch = e.touches[0];
      const dx = touch.clientX - state.startX;
      const dy = touch.clientY - state.startY;

      if (!state.dragging) {
        if (Math.abs(dy) < 6 && Math.abs(dx) < 6) return;

        // Abort if horizontal gesture or upward swipe
        if (Math.abs(dx) > Math.abs(dy) || dy <= 0) {
          state.tracking = false;
          return;
        }

        // If dragging inside a scrollable child, only dismiss when already scrolled to top
        if (!state.fromHandle && state.scrollEl && state.scrollEl.scrollTop > 0) {
          state.tracking = false;
          return;
        }

        state.dragging = true;
        // Re-baseline so the sheet follows smoothly without jumping past the slop threshold
        state.startY = touch.clientY;
        state.startTime = Date.now();

        if (sheetRef.current) {
          sheetRef.current.style.animation = 'none';
          sheetRef.current.style.transition = 'none';
        }
        if (backdropRef.current) {
          backdropRef.current.style.animation = 'none';
          backdropRef.current.style.transition = 'none';
        }
        return;
      }

      const delta = Math.max(0, touch.clientY - state.startY);
      state.offsetY = delta;

      if (sheetRef.current) {
        sheetRef.current.style.transform = `translate3d(0, ${delta}px, 0)`;
      }
      if (backdropRef.current) {
        const progress = Math.min(1, delta / 260);
        backdropRef.current.style.opacity = String(1 - progress * 0.65);
      }
    },
    [disabled]
  );

  const finishDrag = useCallback(() => {
    const state = dragStateRef.current;
    if (!state.tracking) return;
    state.tracking = false;

    if (!state.dragging) return;
    state.dragging = false;

    const elapsed = Math.max(1, Date.now() - state.startTime);
    const velocity = state.offsetY / elapsed;
    const shouldClose =
      !disabled &&
      (state.offsetY >= thresholdPx ||
        (state.offsetY >= 32 && velocity >= velocityThreshold));

    const sheet = sheetRef.current;
    const backdrop = backdropRef.current;

    if (shouldClose) {
      closingRef.current = true;
      if (sheet) {
        sheet.style.transition = 'transform 180ms cubic-bezier(0.32, 0.72, 0, 1)';
        sheet.style.transform = 'translate3d(0, 100%, 0)';
      }
      if (backdrop) {
        backdrop.style.transition = 'opacity 180ms ease-out';
        backdrop.style.opacity = '0';
      }
      closeTimerRef.current = window.setTimeout(() => {
        closingRef.current = false;
        closeTimerRef.current = null;
        onClose();
      }, 170);
      return;
    }

    if (sheet) {
      sheet.style.transition = 'transform 200ms cubic-bezier(0.16, 1, 0.3, 1)';
      sheet.style.transform = 'translate3d(0, 0, 0)';
    }
    if (backdrop) {
      backdrop.style.transition = 'opacity 200ms ease-out';
      backdrop.style.opacity = '1';
    }
  }, [disabled, onClose, thresholdPx, velocityThreshold]);

  return {
    backdropRef,
    sheetRef,
    handleProps: {
      onTouchStart: onTouchStartHandle,
    },
    sheetProps: {
      onTouchStart: onTouchStartSheet,
      onTouchMove: onTouchMoveSheet,
      onTouchEnd: finishDrag,
      onTouchCancel: finishDrag,
    },
  };
}
