'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, X } from 'lucide-react';
import { useViewportInset } from '../hooks/useViewportInset';

interface UndoToastProps {
  message: string;
  undoLabel?: string;
  durationMs?: number;
  onUndo?: () => void;
  onDismiss: () => void;
}

export function UndoToast({
  message,
  undoLabel = 'Undo',
  durationMs = 5000,
  onUndo,
  onDismiss,
}: UndoToastProps) {
  const [mounted, setMounted] = useState(false);
  const [pct, setPct] = useState(100);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useViewportInset(true);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    setPct(100);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const next = Math.max(0, 100 - (elapsed / durationMs) * 100);
      setPct(next);
      if (elapsed >= durationMs) {
        window.clearInterval(timer);
        onDismissRef.current();
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [message, durationMs]);

  if (!mounted) return null;

  return createPortal(
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px)+var(--wafir-offline-offset,0px)+var(--wafir-kb-inset,0px))] lg:bottom-[calc(1.5rem+env(safe-area-inset-bottom,0px)+var(--wafir-offline-offset,0px)+var(--wafir-kb-inset,0px))] left-[max(1rem,env(safe-area-inset-left,0px))] right-[max(1rem,env(safe-area-inset-right,0px))] sm:left-auto sm:right-[max(1.5rem,env(safe-area-inset-right,0px))] sm:min-w-[300px] sm:max-w-sm max-h-[calc(100dvh-2rem)] overflow-y-auto z-[90] rounded-xl bg-slate-900 dark:bg-[#eff1f2] classic:bg-[#212121] text-white dark:text-[#0e1318] classic:text-white surface-elevated border border-slate-800 dark:border-[#b2bcc6] classic:border-[#38332d] no-print animate-panel-in"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-sm font-medium leading-snug break-words min-w-0">{message}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-emerald-500/20 text-emerald-300 dark:bg-[#13503c]/15 dark:text-[#13503c] classic:bg-[#b4532a]/25 classic:text-[#c99276] hover:bg-emerald-500/30 dark:hover:bg-[#13503c]/25 classic:hover:bg-[#b4532a]/35 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {undoLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="p-1 rounded-md text-slate-400 hover:text-white dark:text-slate-600 dark:hover:text-[#0e1318] classic:text-slate-300 classic:hover:text-white cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="h-0.5 w-full bg-white/10 dark:bg-black/10 overflow-hidden rounded-b-xl">
        <div
          className="h-full bg-emerald-400 dark:bg-[#13503c] classic:bg-[#b4532a] transition-[width] duration-75 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>,
    document.body
  );
}

