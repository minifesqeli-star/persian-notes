import { useEffect, useState } from 'react';
import { AltArrowDownIcon, CheckIcon, CloseIcon, StarsIcon } from '@/components/icons';
import { Spinner } from '@/components/ui';
import type { AIResult } from '@/types';

interface Props {
  open: boolean;
  result: AIResult | null;
  running: boolean;
  originalText: string;
  actionLabel: string;
  detail?: string;
  error?: string;
  onAccept: (output: string, mode: 'replace' | 'insert') => void;
  onClose: () => void;
}

/**
 * Compact Studio AI Result Sheet — floats gently at the bottom-left without
 * taking over the workspace. Keeps original comparison collapsible so the
 * proposed content gets maximum clarity in minimal space.
 */
export function AIDiffModal({
  open,
  result,
  running,
  originalText,
  actionLabel,
  detail,
  error,
  onAccept,
  onClose,
}: Props) {
  const [mode, setMode] = useState<'replace' | 'insert'>('replace');
  const [showOriginal, setShowOriginal] = useState(false);

  useEffect(() => {
    if (!open && !running) {
      setShowOriginal(false);
    }
  }, [open, running]);

  useEffect(() => {
    if (!open && !running) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, running, onClose]);

  if (!open && !running) return null;

  /* Compact non-intrusive status pill while AI is generating */
  if (running && !result && !error) {
    return (
      <div
        dir="rtl"
        role="status"
        aria-live="polite"
        className="fixed bottom-11 left-3 z-50 flex items-center gap-2.5 rounded-xl border border-ink-200/80 bg-surface-1/95 px-3.5 py-2.5 text-[0.78125rem] font-medium text-ink-800 shadow-[0_8px_28px_rgba(0,0,0,0.12)] backdrop-blur-md dark:border-ink-700 dark:text-ink-100"
        style={{ animation: 'pn-scale-in 150ms var(--pn-ease-out)' }}
      >
        <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-accent-600/12 text-accent-700 dark:text-accent-300">
          <Spinner className="h-3.5 w-3.5" />
        </span>
        <span>در حال اجرای «{actionLabel || 'دستیار'}»…</span>
      </div>
    );
  }

  return (
    <section
      dir="rtl"
      role="dialog"
      aria-label={`نتیجه دستیار — ${actionLabel}`}
      className="fixed bottom-11 left-3 z-50 flex max-h-[min(540px,calc(100vh-120px))] w-[min(410px,calc(100vw-24px))] flex-col overflow-hidden rounded-2xl border border-ink-200/85 bg-surface-1/95 shadow-[0_14px_40px_rgba(0,0,0,0.13)] backdrop-blur-md dark:border-ink-700/80 dark:shadow-[0_14px_40px_rgba(0,0,0,0.45)]"
      style={{ animation: 'pn-scale-in 160ms var(--pn-ease-out)' }}
    >
      {/* Compact Studio Header */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-ink-200/70 px-3.5 py-2.5 dark:border-ink-800">
        <div className="flex min-w-0 items-center gap-2">
          <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-accent-600/12 text-accent-700 dark:bg-accent-500/20 dark:text-accent-300">
            <StarsIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <h2 className="truncate text-[0.8125rem] font-bold text-ink-900 dark:text-ink-100">
            {actionLabel ? `پیشنهاد دستیار: ${actionLabel}` : 'پیشنهاد دستیار'}
          </h2>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          {!error && result && originalText && (
            <button
              type="button"
              onClick={() => setShowOriginal((v) => !v)}
              aria-expanded={showOriginal}
              className="inline-flex h-7 items-center gap-1 rounded-lg px-2 text-[0.6875rem] font-medium text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100"
            >
              <span>متن اصلی</span>
              <AltArrowDownIcon className={`h-3.5 w-3.5 transition-transform duration-150 ${showOriginal ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="بستن"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-400 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:hover:bg-surface-3 dark:hover:text-ink-100"
          >
            <CloseIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Body */}
      <div className="grow overflow-y-auto overscroll-behavior-contain px-3.5 py-3">
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2.5 text-[0.78125rem] leading-6 text-red-700 dark:bg-red-950/60 dark:text-red-300">
            {error}
          </p>
        )}

        {!error && result && (
          <div className="space-y-2.5">
            {detail && (
              <p className="rounded-lg bg-surface-2 px-2.5 py-1.5 text-[0.71875rem] leading-5 text-ink-600 dark:text-ink-300">
                {detail}
              </p>
            )}

            {showOriginal && (
              <section aria-label="متن اصلی" className="rounded-xl border border-ink-200/70 bg-surface-2/60 p-2.5 dark:border-ink-700/70">
                <div className="mb-1 text-[0.65rem] font-semibold text-ink-400">متن اصلی</div>
                <div className="max-h-32 overflow-y-auto whitespace-pre-wrap text-[0.75rem] leading-6 text-ink-600 dark:text-ink-300">
                  {originalText || '—'}
                </div>
              </section>
            )}

            <section aria-label="پیشنهاد دستیار">
              <div className="max-h-64 overflow-y-auto whitespace-pre-wrap rounded-xl bg-surface-2/50 p-3 text-[0.8125rem] leading-7 text-ink-900 ring-1 ring-ink-200/70 dark:bg-surface-2/40 dark:text-ink-100 dark:ring-ink-700/70">
                {result.output}
              </div>
            </section>
          </div>
        )}
      </div>

      {/* Compact Footer: Segmented Apply Mode + Reject / Accept */}
      {!error && result && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-t border-ink-200/70 bg-surface-1 px-3.5 py-2.5 dark:border-ink-800">
          <div className="flex items-center rounded-lg bg-ink-100/80 p-0.5 text-[0.6875rem] dark:bg-surface-2" role="radiogroup" aria-label="نحوه اعمال">
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'replace'}
              onClick={() => setMode('replace')}
              className={`rounded-md px-2 py-1 transition-colors ${
                mode === 'replace'
                  ? 'bg-surface-1 font-bold text-ink-900 shadow-xs dark:bg-surface-3 dark:text-ink-100'
                  : 'font-medium text-ink-500 hover:text-ink-800 dark:text-ink-400'
              }`}
            >
              جایگزینی
            </button>
            <button
              type="button"
              role="radio"
              aria-checked={mode === 'insert'}
              onClick={() => setMode('insert')}
              className={`rounded-md px-2 py-1 transition-colors ${
                mode === 'insert'
                  ? 'bg-surface-1 font-bold text-ink-900 shadow-xs dark:bg-surface-3 dark:text-ink-100'
                  : 'font-medium text-ink-500 hover:text-ink-800 dark:text-ink-400'
              }`}
            >
              درج در ادامه
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={onClose}
              className="h-8 rounded-lg px-2.5 text-[0.75rem] font-medium text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3"
            >
              رد کردن
            </button>
            <button
              type="button"
              onClick={() => onAccept(result.output, mode)}
              className="inline-flex h-8 items-center gap-1 rounded-lg bg-accent-700 px-3 text-[0.75rem] font-semibold text-white shadow-xs transition-[background-color,transform] duration-150 hover:bg-accent-800 active:scale-[0.97] dark:bg-accent-600 dark:hover:bg-accent-500"
            >
              <CheckIcon className="h-4 w-4" aria-hidden="true" />
              <span>اعمال</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function AIRunningOverlay() {
  return (
    <div className="flex items-center gap-2 text-ink-500">
      <Spinner /> در حال پردازش…
    </div>
  );
}
