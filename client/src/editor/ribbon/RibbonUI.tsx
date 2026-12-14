import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent as ReactKeyboardEvent, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';
import { CheckIcon, PanelRightCloseIcon, UserRoundedIcon } from '@/components/icons';
import { ColorPalette } from '@/components/editor/ColorPalette';
import { SelectPopover, type SelectPopoverOption } from '@/components/editor/SelectPopover';
import { AccountPanel } from './AccountPanel';
import { BotAvatar } from '@/components/BotAvatar';

/* ────────────────────────────────────────────────────────────────────────
   Ribbon presentational primitives.
   Pure UI: no editor logic lives here — commands come from ribbonCommands
   and are executed by the parent. Designed for Persian RTL, compact heights
   (tab bar ~36px + tool row ~64px) and the app's neutral ink visual system.
   ──────────────────────────────────────────────────────────────────────── */

/** horizontal tab strip — RTL order comes from the tabs array itself */
export function RibbonTabs({
  tabs, active, onChange, trailing, variant = 'default',
}: {
  tabs: Array<{ id: string; label: string; icon?: ReactNode; badge?: boolean }>;
  active: string;
  onChange: (id: string) => void;
  trailing?: ReactNode;
  /** 'segmented' = the primary toolbar's quiet section switcher (Stage 02):
   *  a pill group that reads as ONE more control inside the toolbar card
   *  instead of a second, underlined tab strip. */
  variant?: 'default' | 'segmented';
}) {
  const segmented = variant === 'segmented';
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  /* Narrow widths (phones) make this strip itself scrollable — keep the
     ACTIVE tab in view when the view switches under the user's feet (a
     contextual tab appearing, a selection changing the tab, …).
     `block: 'nearest'` leaves the vertical page position alone. */
  useEffect(() => {
    tabRefs.current[tabs.findIndex((t) => t.id === active)]
      ?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  const move = (index: number) => {
    const next = tabs[index];
    if (!next) return;
    onChange(next.id);
    requestAnimationFrame(() => tabRefs.current[index]?.focus());
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const n = tabs.length;
    if (!n) return;
    const i = tabs.findIndex((t) => t.id === active);
    /* RTL: ArrowLeft advances, ArrowRight goes back (WAI-ARIA tabs pattern) */
    if (e.key === 'ArrowLeft') { e.preventDefault(); move((i + 1) % n); }
    else if (e.key === 'ArrowRight') { e.preventDefault(); move((i - 1 + n) % n); }
    else if (e.key === 'Home') { e.preventDefault(); move(0); }
    else if (e.key === 'End') { e.preventDefault(); move(n - 1); }
  };
  return (
    <div
      className={
        segmented
          ? 'pn-hscroll flex shrink-0 items-center gap-0.5 rounded-full bg-surface-2/70 p-[3px]'
          : 'pn-hscroll flex items-end gap-0.5 px-3 pt-1.5'
      }
      role="tablist"
      onKeyDown={onKeyDown}
    >
      {tabs.map((t, index) => {
        const isActive = t.id === active;
        return (
          <button
            key={t.id}
            ref={(el) => { tabRefs.current[index] = el; }}
            type="button"
            role="tab"
            aria-selected={isActive}
            tabIndex={isActive ? 0 : -1}
            onClick={() => onChange(t.id)}
            className={
              segmented
                ? `relative flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-1 text-[0.75rem] transition-[color,background-color,box-shadow] duration-150 [transition-timing-function:var(--pn-ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                    isActive
                      ? 'bg-surface-1 font-bold text-ink-900 shadow-ring dark:text-ink-100'
                      : 'font-medium text-ink-500 hover:text-ink-800 dark:text-ink-400 dark:hover:text-ink-200'
                  }`
                : `relative flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-t-lg px-3.5 pb-2 pt-1.5 text-[0.78125rem] transition-[color,background-color] duration-150 [transition-timing-function:var(--pn-ease-out)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                    isActive
                      ? 'font-bold text-ink-900 dark:text-ink-100'
                      : 'font-medium text-ink-500 hover:bg-ink-100 hover:text-ink-800 dark:text-ink-400 dark:hover:bg-surface-3/70 dark:hover:text-ink-200'
                  }`
            }
          >
            {t.icon}
            {t.label}
            {t.badge && <span className="h-1.5 w-1.5 rounded-full bg-accent-500" aria-hidden="true" />}
            {isActive && !segmented && (
              <span
                className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent-500"
                aria-hidden="true"
              />
            )}
          </button>
        );
      })}
      {trailing && <div className="mr-auto flex items-center pb-1.5 ltr:ml-auto">{trailing}</div>}
    </div>
  );
}

/** compact tool group — thin separators between groups, subtle label at the bottom */
export function RibbonGroup({ label, children }: { label?: string; children: ReactNode }) {
  return (
    <div className="pn-ribbon-group flex shrink-0 flex-col items-stretch gap-0.5 px-2 py-0.5 md:flex-row md:items-center md:gap-0.5 md:px-1 md:py-0">
      <div className="pn-ribbon-group-items flex flex-1 flex-wrap items-center justify-center gap-1 md:flex-nowrap">{children}</div>
      {label && (
        <span className="pn-ribbon-group-label select-none text-center text-[0.5625rem] leading-3 text-ink-400 md:hidden dark:text-ink-600">
          {label}
        </span>
      )}
    </div>
  );
}

/** thin vertical separator between groups */
export function RibbonSeparator() {
  return <div className="mx-0.5 my-auto h-5 w-px shrink-0 bg-ink-200/80 dark:bg-ink-700/80" aria-hidden="true" />;
}

const BTN_BASE =
  'flex h-[30px] min-w-[30px] select-none items-center justify-center gap-1 rounded-lg px-1.5 text-[0.75rem] font-medium transition-[background-color,color,transform,box-shadow] duration-150 [transition-timing-function:var(--pn-ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100';

/* ── Stage 02 tool tile — the primary toolbar's button shape ──────────────
   A tall, quiet tile: icon over a small label, square-ish silhouette, a
   single restrained accent wash for the CURRENT tool. Only SAMPA tokens
   (accent/ink/surface/line) and the shared UI font are used — the shape,
   proportions and states are the new art direction from the reference. */
const TOOL_BASE =
  'flex h-[46px] shrink-0 select-none flex-col items-center justify-center gap-[3px] rounded-[10px] px-1.5 lg:px-2 text-[0.625rem] font-medium transition-[background-color,color,box-shadow,transform] duration-150 [transition-timing-function:var(--pn-ease-out)] outline-none active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-accent-500/45 disabled:cursor-not-allowed disabled:opacity-40 disabled:active:scale-100';
const TOOL_ON =
  'bg-accent-600/[0.10] text-accent-800 ring-[0.5px] ring-inset ring-accent-600/25 dark:bg-accent-500/[0.16] dark:text-accent-200 dark:ring-accent-400/25';
const TOOL_OFF =
  'text-ink-500 hover:bg-surface-2 hover:text-ink-900 dark:text-ink-400 dark:hover:bg-surface-3/70 dark:hover:text-ink-100';

/** compact icon button (32px) with active state + tooltip.
 *  `variant="tool"` renders the Stage-02 primary-toolbar tile instead. */
export function RibbonButton({
  icon, label, title, active, disabled, onClick, variant = 'default',
}: {
  icon?: ReactNode;
  /** a plain string for every existing row; the toolbar's tiles may pass a
   *  fragment (e.g. label + chevron) so a menu reads as a menu */
  label?: ReactNode;
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  variant?: 'default' | 'tool';
}) {
  const isTool = variant === 'tool';
  if (isTool) {
    return (
      <button
        type="button"
        title={title}
        aria-label={typeof label === 'string' ? label : title}
        aria-pressed={active}
        disabled={disabled}
        onMouseDown={(e) => e.preventDefault()}
        onClick={onClick}
        className={`${TOOL_BASE} ${active ? TOOL_ON : TOOL_OFF} ${label ? '' : 'w-9 px-0'}`}
      >
        {icon && (
          <span className="grid h-[18px] w-[18px] place-items-center [&>svg]:h-[18px] [&>svg]:w-[18px]">
            {icon}
          </span>
        )}
        {label && <span className="whitespace-nowrap leading-none">{label}</span>}
      </button>
    );
  }
  return (
    <button
      type="button"
      title={title}
      aria-label={typeof label === 'string' ? label : title}
      aria-pressed={active}
      disabled={disabled}
      /* The editor keeps FOCUS and SELECTION while a tool is tapped: without
         this, the pointer's default focus shift blurs the contenteditable,
         which on a phone dismisses the virtual keyboard and on desktop drops
         the visible selection highlight for the duration of the command
         (the command itself re-focuses with chain().focus(), so text was
         never lost — it just flickered). Keyboard activation is unaffected
         (no mousedown is dispatched). */
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={`${BTN_BASE} ${
        active
          ? 'bg-accent-100/90 text-accent-800 ring-1 ring-accent-500/20 dark:bg-accent-900/40 dark:text-accent-200 dark:ring-accent-400/25'
          : 'text-ink-600 hover:bg-ink-100/90 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-surface-3 dark:hover:text-ink-100'
      }`}
    >
      {icon}
      {label && <span className="pn-btn-label whitespace-nowrap">{label}</span>}
    </button>
  );
}

/**
 * Word-style color control: opens the shared in-app palette dropdown
 * (recent colors first — last-used at the top — then theme swatches, then
 * the custom picker pre-set to the last-used color) instead of the bare OS
 * color dialog. The «اخیر» memory is shared with every other color picker
 * in the app via utils/recentColors.
 */

/** Compact circular color swatches for inline contextual toolbars */
export function RibbonInlineSwatches({
  label,
  colors,
  value,
  onPick,
}: {
  label?: string;
  colors: string[];
  value: string;
  onPick: (color: string) => void;
}) {
  return (
    <div className="flex shrink-0 items-center gap-1.5" role="group" aria-label={label ?? 'انتخاب رنگ'}>
      {label && (
        <span className="hidden text-[0.71875rem] font-medium text-ink-500 lg:inline dark:text-ink-400">
          {label}
        </span>
      )}
      <div className="flex items-center gap-1.5">
        {colors.map((c) => {
          const active = value.toLowerCase() === c.toLowerCase();
          return (
            <button
              key={c}
              type="button"
              title={c}
              aria-label={`رنگ ${c}`}
              aria-pressed={active}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => onPick(c)}
              className={`h-[18px] w-[18px] shrink-0 rounded-full transition-[transform,box-shadow] duration-150 [transition-timing-function:var(--pn-ease-out)] hover:scale-110 active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/50 ${
                active
                  ? 'ring-2 ring-accent-700 ring-offset-2 ring-offset-surface-1 dark:ring-accent-400'
                  : 'ring-1 ring-black/15 dark:ring-white/20'
              }`}
              style={{ background: c }}
            />
          );
        })}
      </div>
    </div>
  );
}

/** Compact inline horizontal slider with tabular readout for contextual toolbars */
export function RibbonInlineSlider({
  label,
  display,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  display: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="flex shrink-0 items-center gap-2 text-[0.71875rem] text-ink-600 dark:text-ink-300">
      <span className="font-medium whitespace-nowrap">{label}:</span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        aria-label={label}
        onChange={(e) => onChange(Number(e.target.value))}
        className="h-1.5 w-[56px] cursor-pointer appearance-none rounded-full bg-ink-200 accent-accent-700 lg:w-[78px] dark:bg-ink-700 dark:accent-accent-400"
      />
      <span className="min-w-[1.75rem] text-center font-semibold tabular-nums text-ink-700 dark:text-ink-200">
        {display}
      </span>
    </label>
  );
}

export function RibbonColorButton({
  title, icon, value, previewColor, onChange,
}: {
  title: string;
  icon: ReactNode;
  /** persisted value — also the swatch selected in the palette */
  value: string;
  /** optional visual override for the little current-colour bar (theme
   *  tokens, e.g. the palette-aware default marker) */
  previewColor?: string;
  onChange: (v: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  return (
    <div ref={ref} className="relative">
      <RibbonButton
        title={title}
        active={open}
        icon={
          <span className="flex items-center gap-1.5 leading-none">
            {icon}
            <span
              className="h-3 w-3 shrink-0 rounded-full ring-1 ring-black/15 dark:ring-white/20"
              style={{ background: previewColor ?? value }}
            />
          </span>
        }
        onClick={() => setOpen((v) => !v)}
      />
      <ColorPalette
        anchorRef={ref}
        open={open}
        onClose={() => setOpen(false)}
        value={value}
        onPick={onChange}
        onClear={() => { onChange(''); setOpen(false); }}
      />
    </div>
  );
}

/** compact dropdown select (font family / size / border style / …).
 *  Rendered as the familiar bordered box + chevron, but the popup itself is
 *  an IN-APP panel (SelectPopover) instead of a native <select> — OS-drawn
 *  native popups repeatedly failed to open in this app and cannot be
 *  styled, positioned or clamped. The in-app panel behaves exactly like the
 *  color palettes: stays open after picking so several values can be tried,
 *  closes via Escape / click-outside / re-clicking the control. */
export function RibbonSelect({
  title, value, onChange, options, width, buttonWidth,
}: {
  title: string;
  value: string | number;
  onChange: (v: string) => void;
  options: SelectPopoverOption[];
  /** trigger width; the panel is at least this wide */
  width?: number;
  /** trigger width override (defaults to `width`) */
  buttonWidth?: number;
}) {
  return (
    <SelectPopover
      title={title}
      value={value}
      options={options}
      onChange={onChange}
      width={Math.max(width ?? 140, 120)}
      buttonWidth={buttonWidth ?? width}
    />
  );
}

/**
 * Font-size combo input: an editable field that also opens a dropdown
 * with preset sizes. The user can type any value and press Enter/blur,
 * or pick from the dropdown list.
 */
export function FontSizeCombo({
  title, value, onChange, options, width = 46, phone = false,
}: {
  phone?: boolean;
  title: string;
  value: number;
  onChange: (v: number) => void;
  options: Array<{ value: string; label: string }>;
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(String(value));
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const [style, setStyle] = useState<CSSProperties>(() => ({ position: 'fixed', width, top: -9999, right: -9999 }));

  /* sync draft when the editor selection changes externally */
  useEffect(() => { setDraft(String(value)); }, [value]);

  /* click-outside + Escape */
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (ref.current?.contains(t) || panelRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  /* fixed positioning for the dropdown panel */
  useLayoutEffect(() => {
    if (!open) return;
    const compute = () => {
      const anchor = ref.current;
      if (!anchor) return;
      const rect = anchor.getBoundingClientRect();
      const margin = 8;
      const left = Math.max(margin, Math.min(rect.right - width, window.innerWidth - width - margin));
      const panelH = panelRef.current?.offsetHeight ?? 0;
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      let above = spaceBelow < panelH + margin && spaceAbove > spaceBelow;
      if (above && spaceAbove < panelH + margin && spaceBelow >= panelH + margin) above = false;
      else if (!above && spaceBelow < panelH + margin && spaceAbove >= panelH + margin) above = true;
      setStyle(above
        ? { position: 'fixed', width, left, bottom: Math.max(margin, window.innerHeight - rect.top + 6) }
        : { position: 'fixed', width, left, top: Math.max(margin, Math.min(rect.bottom + 6, window.innerHeight - panelH - margin)) },
      );
    };
    compute();
    window.addEventListener('resize', compute);
    document.addEventListener('scroll', compute, true);
    return () => {
      window.removeEventListener('resize', compute);
      document.removeEventListener('scroll', compute, true);
    };
  }, [open, width]);

  const commit = () => {
    const n = parseInt(draft, 10);
    if (Number.isFinite(n) && n >= 6 && n <= 96) {
      onChange(n);
    } else {
      setDraft(String(value)); // revert to last valid
    }
  };

  return (
    <div ref={ref} className="pn-size relative inline-flex">
      <input
        ref={inputRef}
        type="text"
        title={title}
        aria-label={title}
        value={draft}
        onChange={(e) => {
          /* allow only digits — strip non-numeric chars */
          const digits = phone ? e.target.value.replace(/[۰-۹٠-٩]/g, d => String(d.charCodeAt(0) & 15)) : e.target.value;
          const raw = digits.replace(/[^0-9]/g, '');
          setDraft(raw);
        }}
        inputMode={phone ? 'numeric' : undefined}
        onFocus={e => { if (phone) e.target.select(); setOpen(true); }}
        onClick={() => setOpen(v => phone || !v)}
        onBlur={commit}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            commit();
            inputRef.current?.blur();
          }
        }}
        className={`flex h-[30px] cursor-text items-center rounded-lg border border-transparent bg-transparent px-1.5 text-center text-[0.75rem] font-medium tabular-nums text-ink-700 outline-none transition-[background-color,border-color] duration-150 hover:border-ink-200/80 hover:bg-surface-2/80 dark:text-ink-200 dark:hover:border-ink-700 dark:hover:bg-surface-3/70 ${open ? 'border-accent-500/40 bg-surface-2 ring-2 ring-accent-500/20' : ''}`}
        style={{ width, direction: 'ltr', textAlign: 'center' }}
      />
      {open && createPortal(
        <div
          ref={panelRef}
          data-select-popover
          dir="rtl"
          role="listbox"
          aria-label={title}
          className="z-[500] max-h-[240px] overflow-y-auto rounded-xl border border-ink-200 pn-glass-panel p-1 shadow-popover dark:border-ink-700 dark:bg-surface-2"
          style={{ ...style, animation: 'pn-scale-in 0.14s cubic-bezier(0.23, 1, 0.32, 1)' }}
        >
          {options.map((o) => {
            const selected = o.value === String(value);
            return (
              <button
                key={o.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  onChange(Number(o.value));
                  setDraft(o.value);
                  setOpen(false);
                }}
                className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-right text-[0.78125rem] transition-colors ${
                  selected
                    ? 'bg-accent-50 font-bold text-accent-800 dark:bg-accent-900/40 dark:text-accent-200'
                    : 'font-medium text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-surface-3'
                }`}
              >
                <span className="grow truncate text-center" dir="ltr">{o.label}</span>
                {selected && <CheckIcon className="h-4 w-4 shrink-0" aria-hidden="true" />}
              </button>
            );
          })}
        </div>,
        document.body,
      )}
    </div>
  );
}

interface PanelGeometry {
  top: number;
  right: number | null;
  left: number | null;
}

/**
 * Compute a fixed-position geometry for a dropdown panel anchored to
 * `anchor`: aligned to the anchor's right edge (RTL), then CLAMPED so the
 * panel is always fully inside the viewport — even when the anchor button is
 * half-scrolled out of the tool row (the row is overflow-x-auto, and a
 * clipped anchor used to produce panels rendering off-screen).
 */
function computePanelGeometry(anchor: HTMLElement, width: number): PanelGeometry {
  const rect = anchor.getBoundingClientRect();
  const viewportW = window.innerWidth;
  const margin = 8;
  // desired: panel's right edge == anchor's right edge
  let left = rect.right - width;
  // clamp both edges
  left = Math.max(margin, Math.min(left, viewportW - width - margin));
  return { top: Math.max(margin, rect.bottom + 6), right: viewportW - left - width, left: null };
}

/**
 * Shared panel geometry hook: measures on open and KEEPS the panel anchored
 * while the tool row scrolls or the window resizes (previously a scrolled
 * ribbon left the panel floating in the wrong place, or off-screen).
 */
function usePanelGeometry(ref: RefObject<HTMLElement | null>, open: boolean, width: number) {
  const [geom, setGeom] = useState<PanelGeometry | null>(null);

  useLayoutEffect(() => {
    if (!open) {
      setGeom(null);
      return;
    }
    if (ref.current) setGeom(computePanelGeometry(ref.current, width));
    const reposition = () => { if (ref.current) setGeom(computePanelGeometry(ref.current, width)); };
    window.addEventListener('resize', reposition);
    // capture: catches horizontal scrolls of the tool row too
    document.addEventListener('scroll', reposition, true);
    return () => {
      window.removeEventListener('resize', reposition);
      document.removeEventListener('scroll', reposition, true);
    };
  }, [open, width, ref]);

  return geom;
}

/* ── open-panel registry ───────────────────────────────────────────────
   The contextual-ribbon resolver auto-switches the active tab when the
   selection's object family changes. That is correct for plain clicks but
   fatal for open modals: editing a symbol inside the equation surface (or
   any toolbar interaction that moves the selection) must NEVER unmount an
   open panel. Any host with an open panel registers itself here; the
   Ribbon defers context auto-switching while the set is non-empty. Panels
   close via their own toggle button, Escape, or a direct click on a
   different ribbon tab — as Word behaves. */
const openPanels = new Map<symbol, { live: boolean }>();
const panelListeners = new Set<() => void>();

/** true while ANY ribbon/contextual panel is open (anywhere in the app) */
export function anyPanelOpen(): boolean {
  return openPanels.size > 0;
}

/** true while at least one LIVE panel is open — and (equivalently) no panel
 *  NEEDS the context freeze: live panels (object formatting) re-render from
 *  the current selection on every change, so an open set containing only
 *  live panels must NOT freeze the resolved context. The registry tracks the
 *  panel kinds so the resolver can distinguish them. */
export function livePanelOpen(): boolean {
  for (const p of openPanels.values()) if (p.live) return true;
  return false;
}

/** a non-live panel is open → the context freeze the resolver applies stays
 *  active (equation pickers etc. — the original reason the freeze exists) */
export function nonLivePanelOpen(): boolean {
  for (const p of openPanels.values()) if (!p.live) return true;
  return false;
}

/** subscribe to open/close transitions (used to re-run deferral effects) */
export function subscribePanels(listener: () => void): () => void {
  panelListeners.add(listener);
  return () => { panelListeners.delete(listener); };
}

function registerPanel(live: boolean): symbol {
  const token = Symbol('panel');
  openPanels.set(token, { live });
  panelListeners.forEach((l) => l());
  return token;
}

function unregisterPanel(token: symbol) {
  if (openPanels.delete(token)) panelListeners.forEach((l) => l());
}

/** register/unregister an open panel in the shared registry (see above).
 *  `live` marks formatting panels that always render fresh selection state —
 *  see livePanelOpen(). */
export function usePanelOpenToken(open: boolean, live = false) {
  const tokenRef = useRef<symbol | null>(null);
  const liveRef = useRef(live);
  liveRef.current = live;
  useEffect(() => {
    if (open) {
      if (!tokenRef.current) tokenRef.current = registerPanel(liveRef.current);
    } else if (tokenRef.current) {
      unregisterPanel(tokenRef.current);
      tokenRef.current = null;
    }
    return () => {
      if (tokenRef.current) {
        unregisterPanel(tokenRef.current);
        tokenRef.current = null;
      }
    };
  }, [open]);
}

/** generic click-outside dropdown host with fixed positioning (clip-proof) */
function DropdownHost({ button, children, width = 220 }: { button: RibbonButtonProps; children: ReactNode; width?: number }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const geom = usePanelGeometry(ref, open, width);
  usePanelOpenToken(open);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !panelRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const panelStyle: CSSProperties | undefined = open
    ? geom
      ? { top: geom.top, position: 'fixed', width, ...(geom.right !== null ? { right: geom.right } : { left: geom.left ?? 8 }) }
      : { top: -9999, right: -9999, position: 'fixed', width } // first paint before geometry is measured
    : undefined;

  return (
    <div ref={ref} className="relative">
      <RibbonButton {...button} active={button.active || open} onClick={() => setOpen((v) => !v)} />
      {open && createPortal(
        <div ref={panelRef} data-phone-picker={ref.current?.closest('.pn-phone-writing') ? 'true' : undefined} dir="rtl" className="z-[500] rounded-2xl border border-ink-200 bg-white shadow-[0_16px_40px_-10px_rgba(0,0,0,0.18),0_4px_12px_-2px_rgba(0,0,0,0.08)] dark:border-ink-700 dark:bg-surface-2 max-h-[70vh] overflow-y-auto p-1.5"
          style={{ ...panelStyle, animation: 'pn-scale-in 0.14s cubic-bezier(0.23, 1, 0.32, 1)' }}
          onClick={(e) => {
            /* sections marked data-keep-open (e.g. color palettes) survive
               clicks so the user can try several colors without reopening */
            if (!(e.target as HTMLElement).closest('[data-keep-open]')) setOpen(false);
          }}
        >
          {children}
        </div>,
        document.body,
      )}
    </div>
  );
}

interface RibbonButtonProps {
  icon?: ReactNode;
  label?: ReactNode;
  title: string;
  active?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  /** forwarded to RibbonButton — 'tool' is the primary toolbar's tile */
  variant?: 'default' | 'tool';
}

/** dropdown wrapper: renders a RibbonButton that opens a small panel */
export function RibbonDropdown({ button, children, width }: { button: RibbonButtonProps; children: ReactNode; width?: number }) {
  /* width must be forwarded — it used to be dropped, so every dropdown
     rendered at the 220px default and cramped pickers (آیکون، نوع صفحه) */
  return <DropdownHost button={button} width={width}>{children}</DropdownHost>;
}

/** generic open-state host for custom dropdown panels (e.g. جستجو و جایگزینی) */
export function RibbonPanel({
  button, children, width, open, onOpen, onClose,
}: {
  button: RibbonButtonProps;
  children: ReactNode;
  width?: number;
  open: boolean;
  onOpen: () => void;
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const w = width ?? 220;
  const panelRef = useRef<HTMLDivElement>(null);
  const geom = usePanelGeometry(ref, open, w);
  usePanelOpenToken(open);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !panelRef.current?.contains(e.target as Node)) onClose();
    };
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('mousedown', onDown); };
  }, [open, onClose]);

  const panelStyle: CSSProperties | undefined = open
    ? geom
      ? { top: geom.top, position: 'fixed', width: w, ...(geom.right !== null ? { right: geom.right } : { left: geom.left ?? 8 }) }
      : { top: -9999, right: -9999, position: 'fixed', width: w } // first paint before geometry is measured
    : undefined;

  return (
    <div ref={ref} className="relative">
      <RibbonButton {...button} active={button.active || open} onClick={() => (open ? onClose() : onOpen())} />
      {open && createPortal(
        <div ref={panelRef} data-phone-picker={ref.current?.closest('.pn-phone-writing') ? 'true' : undefined} dir="rtl"
          className="z-[300] rounded-xl border border-ink-200 pn-glass-panel p-1.5 shadow-popover dark:border-ink-700 dark:bg-surface-2"
          style={{ ...panelStyle, animation: 'pn-scale-in 0.14s cubic-bezier(0.23, 1, 0.32, 1)' }}
        >
          {children}
        </div>,
        document.body,
      )}
    </div>
  );
}

export function RibbonMenuSection({ label }: { label: string }) {
  return <div className="px-2.5 pb-1 pt-2 text-[0.6875rem] font-bold text-ink-400 dark:text-ink-500">{label}</div>;
}

export function RibbonMenuItem({ icon, label, hint, active, disabled, onClick }: { icon?: ReactNode; label: string; hint?: string; active?: boolean; disabled?: boolean; onClick?: () => void }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`group flex w-full items-center gap-2.5 rounded-xl px-2 py-1.5 text-right text-[0.78125rem] transition-[background-color,color,transform] duration-150 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-40 ${
        active
          ? 'bg-accent-500/10 font-bold text-accent-800 dark:bg-accent-500/15 dark:text-accent-200'
          : 'text-ink-700 hover:bg-surface-2/90 dark:text-ink-200 dark:hover:bg-surface-3'
      }`}
    >
      {icon && (
        <span
          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg transition-colors ${
            active
              ? 'bg-accent-500/15 text-accent-700 dark:text-accent-300'
              : 'bg-surface-2/85 text-ink-600 group-hover:bg-surface-1 group-hover:text-ink-900 dark:bg-surface-3 dark:text-ink-300'
          }`}
        >
          {icon}
        </span>
      )}
      <span className="grow font-medium">{label}</span>
      {hint && <span className="shrink-0 rounded-md bg-surface-2/80 px-1.5 py-0.5 text-[0.625rem] tabular-nums text-ink-400 dark:bg-surface-3">{hint}</span>}
      {active && <CheckIcon className="h-4 w-4 shrink-0 text-accent-600 dark:text-accent-400" />}
    </button>
  );
}

export function RibbonMenuDivider() {
  return <div className="my-1.5 h-px bg-ink-200/70 dark:bg-ink-700/70" aria-hidden="true" />;
}

/**
 * «بیشتر» (…) menu — hosts rarely-used commands so they never consume
 * permanent ribbon space.
 */
export function RibbonMoreMenu({ items }: { items: RibbonButtonProps[] }) {
  return (
    <RibbonDropdown
      button={{ icon: <span className="tracking-widest">⋯</span>, title: 'بیشتر' }}
      width={200}
    >
      {items.map((it) => (
        <RibbonMenuItem key={it.title} label={it.title} icon={it.icon} onClick={it.onClick} />
      ))}
    </RibbonDropdown>
  );
}

/**
 * فایل menu — opens downward from its tab-like button; a document menu,
 * not a formatting tool row.
 */
export function FileMenu({ icon, items, open, onToggle, onClose, variant = 'default' }: {
  icon?: ReactNode;
  items: ReactNode;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  /** 'tool' = the Stage-02 tile shape used by the primary toolbar */
  variant?: 'default' | 'tool';
}) {
  const isTool = variant === 'tool';
  const ref = useRef<HTMLDivElement>(null);
  const FILE_W = 240;
  const panelRef = useRef<HTMLDivElement>(null);
  const geom = usePanelGeometry(ref, open, FILE_W);
  usePanelOpenToken(open);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !panelRef.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        ref.current?.querySelector('button')?.focus({ preventScroll: true });
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, onClose]);

  const panelStyle: CSSProperties | undefined = open
    ? geom
      ? { top: geom.top, position: 'fixed', width: FILE_W, ...(geom.right !== null ? { right: geom.right } : { left: geom.left ?? 8 }) }
      : { top: -9999, right: -9999, position: 'fixed', width: FILE_W } // first paint before geometry is measured
    : undefined;

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-expanded={open}
        onKeyDown={event => {
          if (event.key === 'ArrowDown') {
            event.preventDefault();
            if (!open) onToggle();
            requestAnimationFrame(() => panelRef.current?.querySelector('button')?.focus());
          }
        }}
        onMouseDown={isTool ? (e) => e.preventDefault() : undefined}
        onClick={event => {
          onToggle();
          if (!open && event.detail === 0) requestAnimationFrame(() => panelRef.current?.querySelector('button')?.focus());
        }}
        className={isTool
          ? `flex h-[46px] shrink-0 flex-col items-center justify-center gap-[3px] rounded-[10px] px-2 text-[0.625rem] font-medium outline-none transition-[background-color,color,box-shadow,transform] duration-150 [transition-timing-function:var(--pn-ease-out)] active:scale-[0.97] focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
              open ? TOOL_ON : TOOL_OFF
            }`
          : `flex h-[30px] items-center gap-1.5 rounded-lg px-2 text-[0.75rem] font-semibold transition-colors ${
              open
                ? 'bg-accent-100/90 text-accent-800 dark:bg-accent-900/40 dark:text-accent-200'
                : 'text-ink-700 hover:bg-surface-2/80 hover:text-ink-900 dark:text-ink-200 dark:hover:bg-surface-3/70'
            }`}
      >
        {icon ?? <svg
          width={isTool ? 18 : 13}
          height={isTool ? 18 : 13}
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth={isTool ? 1.7 : 2.2}
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <path d="M14 2v6h6" />
        </svg>}
        <span className={isTool ? 'leading-none' : undefined}>فایل</span>
      </button>
      {open && createPortal(
        <div ref={panelRef} data-phone-picker={ref.current?.closest('.pn-phone-writing') ? 'file' : undefined} dir="rtl" className="z-[500] rounded-2xl border border-ink-200 bg-white shadow-[0_16px_40px_-10px_rgba(0,0,0,0.18),0_4px_12px_-2px_rgba(0,0,0,0.08)] dark:border-ink-700 dark:bg-surface-2 max-h-[70vh] overflow-y-auto p-1.5"
          style={{ ...panelStyle, animation: 'pn-scale-in 0.14s cubic-bezier(0.23, 1, 0.32, 1)' }}
          onClick={onClose}
        >
          {items}
        </div>,
        document.body,
      )}
    </div>
  );
}

/** contextual tab chip (ابزار جدول / ابزار تصویر / ابزار لینک) — clickable */
export function RibbonContextualTab({ label, icon, onClick }: { label: string; icon?: ReactNode; onClick?: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="رفتن به ابزارها"
      className="relative flex h-8 shrink-0 items-center gap-1 whitespace-nowrap rounded-lg bg-accent-100/80 px-2 text-[0.71875rem] font-bold text-accent-800 ring-1 ring-accent-500/20 dark:bg-accent-900/35 dark:text-accent-200"
    >
      {icon}
      {label}
      <span className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent-500" aria-hidden="true" />
    </button>
  );
}

/**
 * AccountChip — the signed-in user's avatar, circular, sitting beside the
 * فایل menu in the editor. Monochrome ring states (documented in the Wiki):
 *  - default:   hairline ring (0 0 0 1px @ 8% black)
 *  - hover:     2px neutral ring + opens the account menu
 *  - focus:     the app's standard focus ring (accent, keyboard only)
 *  - online:    a small petrol dot; offline turns red (same indicator the
 *               sidebar uses) — no color beyond the existing system
 */
export function AccountChip({
  name, email, avatar, online, onOpen, avatarPreset,
}: {
  name?: string | null;
  email?: string | null;
  avatar?: string | null;
  online: boolean;
  onOpen: () => void;
  /** the user's chosen fallback-avatar preset (settings.avatarPreset) */
  avatarPreset?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  /* matches AccountPanel's own w-64 — a narrower wrapper here clipped the
     identity header and menu rows (content spilled out of the box) */
  const W = 264;
  const geom = usePanelGeometry(ref, open, W);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node) && !panelRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const panelStyle: CSSProperties | undefined = open
    ? geom
      ? { top: geom.top, position: 'fixed', width: W, ...(geom.right !== null ? { right: geom.right } : { left: geom.left ?? 8 }) }
      : { top: -9999, right: -9999, position: 'fixed', width: W }
    : undefined;

  return (
    <div ref={ref} className="relative shrink-0">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`حساب کاربری: ${name ?? ''}`}
        title={name ?? ''}
        onClick={() => setOpen((v) => !v)}
        className="group relative flex h-7 w-7 items-center justify-center rounded-full p-[2px] transition-[box-shadow] duration-100 focus-visible:shadow-focus hover:shadow-ring-strong"
      >
        <span
          className="flex h-full w-full items-center justify-center overflow-hidden rounded-full"
          aria-hidden="true"
        >
          {avatar ? <img src={avatar} alt="" className="h-full w-full object-cover" /> : <BotAvatar name={name} preset={avatarPreset} className="h-full w-full" />}
        </span>
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -left-0.5 h-2 w-2 rounded-full ring-2 ring-white dark:ring-surface-2 ${online ? 'bg-accent-600' : 'bg-[#ff5b4f]'}`}
        />
      </button>
      {open && createPortal(
        <div
          ref={panelRef}
          dir="rtl"
          role="menu"
          aria-label="منوی حساب"
          className="z-[300] overflow-hidden rounded-xl border border-ink-200 pn-glass-panel shadow-popover dark:border-ink-700 dark:bg-surface-2"
          style={{ ...panelStyle, animation: 'pn-scale-in 0.14s cubic-bezier(0.23, 1, 0.32, 1)' }}
          onClick={() => setOpen(false)}
        >
          <AccountPanel onNavigate={() => { setOpen(false); onOpen(); }} />
        </div>,
        document.body,
      )}
    </div>
  );
}

/** collapse/expand toggle for the right sidebar — sits at the far-left of the tab strip */
export function SidebarToggle({ open, onToggle }: { open: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title={open ? 'بستن پنل کناری' : 'باز کردن پنل کناری'}
      aria-label={open ? 'بستن پنل کناری' : 'باز کردن پنل کناری'}
      aria-expanded={open}
      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-ink-500 transition-[background,color] duration-100 hover:bg-ink-100 hover:text-ink-800 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-200"
    >
      <PanelRightCloseIcon className={`h-4 w-4 transition-transform duration-150 ${open ? '' : 'rotate-180'}`} />
    </button>
  );
}
