import { Dropdown } from '@/components/Dropdown';
import { useEffect, useLayoutEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
/* from icons/core, not the catalogue: the toaster must not pull ~400 glyphs
   into the entry chunk just to draw one X */
import { CloseIcon } from '@/components/icons/core';
import { useApp } from '@/store/AppProvider';

/* =============================================================
   Vercel-inspired design system primitives for the Persian notes app.
   RTL + Vazirmatn kept. Animations, glass morphism, and improved spacing.
   ============================================================= */

const BTN =
  'inline-flex min-h-9 items-center justify-center gap-2 rounded-lg px-4 text-sm font-medium ' +
  'transition-[box-shadow,opacity,transform] duration-100 focus-visible:shadow-focus disabled:cursor-not-allowed disabled:opacity-40 active:scale-[0.98]';

export function Button({
  variant = 'primary',
  size = 'md',
  className = '',
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger';
  size?: 'sm' | 'md';
}) {
  const sizes: Record<string, string> = {
    sm: 'px-2.5 h-8 text-xs',
    md: 'px-4 h-9 text-sm',
  };
  const variants: Record<string, string> = {
    primary:
      'bg-ink-900 text-white pn-shadow-border hover:bg-ink-700 dark:bg-white dark:text-ink-900 dark:hover:bg-surface-3',
    secondary:
      'pn-glass-panel text-ink-900 pn-shadow-border hover:bg-white/70 dark:text-ink-100 dark:hover:bg-white/10',
    ghost:
      'text-ink-600 hover:bg-surface-3 hover:text-ink-900 dark:text-gray-400',
    danger:
      'bg-white text-red-600 pn-shadow-border hover:bg-red-50 dark:bg-surface-2 dark:text-red-400 dark:hover:bg-red-950',
  };
  return <button type="button" className={`${BTN} ${sizes[size]} ${variants[variant]} ${className}`} {...props} />;
}

export function Spinner({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <span
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${className}`}
      role="status"
      aria-label="در حال بارگذاری"
    />
  );
}

export function ButtonWithSpinner({ loading, children, ...props }: { loading: boolean; children: ReactNode } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <Button disabled={props.disabled || loading} {...props}>
      {loading && <Spinner />}
      {children}
    </Button>
  );
}

export const FIELD =
  'w-full min-h-10 rounded-lg px-3 text-sm bg-white pn-shadow-input ' +
  'transition-[box-shadow] duration-100 focus-visible:pn-shadow-input-focus focus-visible:bg-white ' +
  'placeholder:text-gray-400 ' +
  'dark:bg-surface-1 dark:text-gray-200 dark:placeholder:text-gray-600';

export function Input(
  props: React.InputHTMLAttributes<HTMLInputElement> & {
    label?: string;
    /** an optional field says so with weight and colour, not with
     *  «(اختیاری)» bolted onto the label — one channel, not two. */
    labelMuted?: boolean;
  },
) {
  const { label, labelMuted = false, className = '', ...rest } = props;
  return (
    <label className="block">
      {label && (
        <span
          className={`mb-1.5 block text-sm ${labelMuted ? 'font-normal text-ink-500 dark:text-ink-500' : 'font-medium text-ink-700 dark:text-ink-300'}`}
        >
          {label}
        </span>
      )}
      <input className={`${FIELD} ${className}`} autoComplete="off" {...rest} />
    </label>
  );
}

export function Select(props: React.SelectHTMLAttributes<HTMLSelectElement> & { label?: string }) {
  const { label, className = '', ...rest } = props;
  return (
    <label className="block">
      {label && <span className="mb-1.5 block text-sm font-medium text-ink-700 dark:text-ink-300">{label}</span>}
      <Dropdown className={`${FIELD} cursor-pointer ${className}`} {...rest} />
    </label>
  );
}

export function Field({ label, hint, error, children, labelMuted = false }: { label: string; hint?: string; error?: string; children: ReactNode; labelMuted?: boolean }) {
  return (
    <label className="block">
      <span className={`mb-1.5 block text-sm ${labelMuted ? 'font-normal text-ink-500 dark:text-ink-500' : 'font-medium text-ink-700 dark:text-ink-300'}`}>{label}</span>
      {children}
      {hint && !error && <span className="mt-1 block text-xs text-ink-500 dark:text-ink-400">{hint}</span>}
      {error && <span role="alert" className="mt-1 block text-xs text-red-600 dark:text-red-400">{error}</span>}
    </label>
  );
}

export function Badge({ children, tone = 'neutral' }: { children: ReactNode; tone?: 'neutral' | 'ship' | 'develop' | 'preview' }) {
  const tones: Record<string, string> = {
    neutral: 'bg-surface-2 text-gray-600 dark:bg-surface-3 dark:text-gray-400',
    ship: 'bg-red-50 text-red-500 dark:bg-red-950 dark:text-red-400',
    /* the palette owns the accent badge (was a hardcoded blue) */
    develop: 'bg-accent-600/10 text-accent-700 dark:bg-accent-600/20 dark:text-accent-200',
    preview: 'bg-pink-50 text-pink-500 dark:bg-pink-950 dark:text-pink-400',
  };
  return <span      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold ${tones[tone]}`}>{children}</span>;
}

export function Card({ children, className = '', interactive = false, padded = true }: { children: ReactNode; className?: string; interactive?: boolean; padded?: boolean }) {
  return (
    <div
      className={`rounded-xl pn-shadow-card ${interactive ? 'transition-[box-shadow,transform] duration-150 hover:translate-y-[-1px]' : ''} ${padded ? 'p-4' : ''} ${className}`}
    >
      {children}
    </div>
  );
}

export function Skeleton({ className = 'h-4' }: { className?: string }) {
  return <div className={`animate-pulse rounded-lg bg-surface-3 ${className}`} aria-hidden="true" />;
}

export function PageTitle({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="min-w-0 grow">
        <h1 className="text-xl font-extrabold tracking-tight text-ink-900 dark:text-ink-100">{title}</h1>
        {description && <p className="mt-0.5 text-sm text-ink-500 dark:text-ink-400">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}
export function Modal({ open, onClose, title, children, wide, docked = false }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; wide?: boolean; /** Stage 06 — render the SAME body inside the editor's docked left column instead of a floating dialog: the host owns the frame, header and Escape. */ docked?: boolean }) {
  const dialog = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const node = dialog.current;
    if (!node || !open || docked) return;
    const previous = document.activeElement;
    if (!node.contains(previous)) node.focus({ preventScroll: true });
    return () => {
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus({ preventScroll: true });
    };
  }, [open, docked]);

  useEffect(() => {
    if (!open || docked) return;
    const onKey = (e: KeyboardEvent) => {
      const node = dialog.current;
      if (!node || e.defaultPrevented || (e.key !== 'Tab' && e.key !== 'Escape')) return;
      const stack = document.querySelectorAll('.pn-modal');
      if (stack[stack.length - 1] !== node) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
      if (e.key !== 'Tab') return;
      const controls = Array.from(node.querySelectorAll<HTMLElement>(
        'button, a[href], input, select, textarea, [tabindex], [contenteditable="true"]',
      )).filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length);
      const first = controls[0];
      const last = controls[controls.length - 1];
      if (!first || !last) return;
      if (!node.contains(document.activeElement) || document.activeElement === node ||
          document.activeElement === (e.shiftKey ? first : last)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, docked]);

  if (!open) return null;
  if (docked) return <div className="pn-dock">{children}</div>;
  /* PORTAL to document.body — WITHOUT it a parent with `backdrop-filter`
     (the ribbon's pn-glass-panel, sidebars, cards…) becomes the containing
     block for position:fixed children, trapping the dialog inside that
     parent's box (the "modal opens squashed inside the ribbon" bug).
     Portalling skips every such ancestor; z-500 tops the ribbon panels. */
  return createPortal(
    <div
      ref={dialog}
      tabIndex={-1}
      className="pn-modal fixed inset-0 z-[500] flex items-center justify-center bg-black/30 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label={typeof title === 'string' ? title : undefined}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      style={{ animation: 'pn-fade-in 0.15s cubic-bezier(0.23, 1, 0.32, 1)' }}
    >
      <div
        dir="rtl"
        className={`pn-modal-panel flex max-h-[88vh] w-full flex-col overflow-hidden rounded-2xl border border-ink-200/85 bg-white shadow-[0_24px_60px_-12px_rgba(0,0,0,0.24),0_4px_16px_-4px_rgba(0,0,0,0.08)] dark:border-ink-700 dark:bg-surface-2 ${wide ? 'max-w-4xl' : 'max-w-lg'}`}
        style={{ animation: 'pn-scale-in 0.16s cubic-bezier(0.23, 1, 0.32, 1)' }}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-ink-200/70 bg-surface-1 px-5 py-3 dark:border-ink-700 dark:bg-surface-3">
          <h2 className="text-[0.9375rem] font-bold tracking-[-0.01em] text-ink-900 dark:text-ink-100">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 active:scale-95 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100"
            aria-label="بستن"
          >
            ✕
          </button>
        </div>
        <div className="grow overflow-y-auto overscroll-behavior-contain p-5">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** ── SidePanel — Non-blocking Floating Studio Left Sheet ──
 *  Shares the EXACT same surface, border, radius, shadow, and header grammar as
 *  all downward Studio Popovers, while floating cleanly on the left below the
 *  toolbar so both the live A4 page and the top toolbar remain visible & usable. */
export function SidePanel({ open, onClose, title, children, docked = false }: { open: boolean; onClose: () => void; title: ReactNode; children: ReactNode; /** Stage 06 — docked: the editor's left column owns the frame, the header and the scroll surface, so the panel renders its BODY only (no portal, no backdrop, no second header, no Escape handler). */ docked?: boolean }) {
  useEffect(() => {
    if (!open || docked) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && !document.querySelector('.pn-modal')) { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose, docked]);

  if (!open) return null;
  if (docked) return <div className="pn-dock">{children}</div>;
  return createPortal(
    <aside
      dir="rtl"
      role="complementary"
      aria-label={typeof title === 'string' ? title : undefined}
      className="pn-sidepanel fixed bottom-3 left-3 top-[98px] z-[480] flex w-[min(700px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-ink-200 bg-white shadow-[0_18px_48px_-12px_rgba(0,0,0,0.2),0_4px_14px_-2px_rgba(0,0,0,0.08)] dark:border-ink-700 dark:bg-surface-2"
      style={{ animation: 'pn-side-in 0.18s cubic-bezier(0.23, 1, 0.32, 1)' }}
    >
      <div className="flex shrink-0 items-center justify-between border-b border-ink-200/70 bg-surface-1 px-4 py-2.5 dark:border-ink-700 dark:bg-surface-3">
        <div className="flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-accent-600/80 dark:bg-accent-400" aria-hidden="true" />
          <h2 className="text-[0.875rem] font-bold tracking-[-0.01em] text-ink-900 dark:text-ink-100">{title}</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="بستن"
          className="flex h-7 w-7 items-center justify-center rounded-lg text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 active:scale-95 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100"
        >
          ✕
        </button>
      </div>
      <div className="flex min-h-0 grow flex-col overflow-y-auto overscroll-behavior-contain p-3.5">{children}</div>
    </aside>,
    document.body,
  );
}

export function ErrorText({ children }: { children: ReactNode }) {
  return <p className="mt-1 text-xs text-red-600 dark:text-red-400">{children}</p>;
}

export function Toaster() {
  const { toasts, dismissToast, settings } = useApp();
  /* position comes from the user's ACCOUNT settings — no hardcoded corner */
  const pos = settings?.notifications?.position ?? 'bottom-left';
  const posCls =
    pos === 'top-right' ? 'top-4 right-4'
    : pos === 'top-left' ? 'top-4 left-4'
    : pos === 'bottom-right' ? 'bottom-4 right-4'
    : 'bottom-4 left-4';
  return (
    <div
      aria-live="polite"
      role="region"
      aria-label="اعلان‌ها"
      data-notification-layer=""
      className={`fixed ${posCls} z-[70] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2`}
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          /* آیتم ۱۱ — flat, solid surface: no glass/blur/vibe — one quiet
             panel + a single status dot that carries the kind. Same language
             as the app's popovers (solid bg + shadow-popover). */
          className="pointer-events-auto flex items-start gap-2.5 rounded-lg bg-white px-3.5 py-2.5 text-sm font-medium text-gray-900 pn-shadow-popover dark:bg-surface-2 dark:text-gray-100"
          style={{ animation: 'pn-slide-up 0.1s ease-out' }}
        >
          <span
            aria-hidden="true"
            className={`mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full ${
              t.kind === 'error'
                ? 'bg-red-500'
                : t.kind === 'warning'
                ? 'bg-amber-500'
                : t.kind === 'success'
                ? 'bg-emerald-500'
                : 'bg-accent-600'
            }`}
          />
          <span className="min-w-0 grow break-words leading-5">{t.message}</span>
          <button
            type="button"
            onClick={() => dismissToast(t.id)}
            aria-label="بستن اعلان"
            className="-m-1 shrink-0 rounded-md p-1 text-current opacity-40 transition hover:opacity-100"
          >
            <CloseIcon size={14} aria-hidden="true" />
          </button>
        </div>
      ))}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon: ReactNode; title: ReactNode; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-4 py-16 text-center" role="status">
      <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-surface-2 text-3xl dark:bg-surface-3">{icon}</span>
      <div>
        <h3 className="font-bold text-ink-900 dark:text-ink-100">{title}</h3>
        {description && <p className="mt-1 max-w-sm text-sm text-ink-500 dark:text-ink-400">{description}</p>}
      </div>
      {action}
    </div>
  );
}