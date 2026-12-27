import { useEffect, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';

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
  const [pct, setPct] = useState(100);

  useEffect(() => {
    setPct(100);
    const start = Date.now();
    const timer = window.setInterval(() => {
      const elapsed = Date.now() - start;
      const next = Math.max(0, 100 - (elapsed / durationMs) * 100);
      setPct(next);
      if (elapsed >= durationMs) {
        window.clearInterval(timer);
        onDismiss();
      }
    }, 50);
    return () => window.clearInterval(timer);
  }, [message, durationMs, onDismiss]);

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 lg:bottom-6 left-4 right-4 sm:left-auto sm:right-6 sm:min-w-[300px] sm:max-w-sm z-50 rounded-xl bg-slate-900 dark:bg-slate-50 text-white dark:text-slate-950 surface-elevated border border-slate-800 dark:border-slate-200 overflow-hidden no-print animate-panel-in"
    >
      <div className="flex items-center justify-between gap-3 px-4 py-3">
        <span className="text-sm font-medium leading-snug break-words min-w-0">{message}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {onUndo && (
            <button
              type="button"
              onClick={onUndo}
              className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-lg bg-teal-500/20 text-teal-300 dark:bg-teal-600/15 dark:text-teal-700 hover:bg-teal-500/30 dark:hover:bg-teal-600/25 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              {undoLabel}
            </button>
          )}
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Dismiss"
            className="p-1 rounded-md text-slate-400 hover:text-white dark:text-slate-500 dark:hover:text-slate-900 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div className="h-0.5 w-full bg-white/10 dark:bg-black/10">
        <div
          className="h-full bg-teal-400 dark:bg-teal-600 transition-[width] duration-75 ease-linear"
          style={{ width: `${pct}%` }}
        />
      </div>
    </div>
  );
}
