/**
 * ══════════════════════════════════════════════════════════════════════════
 *  UI CUSTOMIZATION — the ONE source of truth for the site's feel.
 *
 *  Three per-user knobs, all rendered onto <html> by applyUiCustomization()
 *  (called live from useTheme, exactly like the palette + site font):
 *
 *    fontSize     → --pn-ui-font-size — the ROOT font-size. Tailwind's
 *                   rem-based type AND spacing scales with it, so the whole
 *                   chrome (menus, buttons, forms, dialogs) grows together.
 *                   The A4 sheet is a fixed 794×1123px box with its own
 *                   px font (--editor-font-size), so notes, pagination and
 *                   exports never change.
 *    borderStyle  → --pn-border-style — the style of every chrome border
 *                   (index.css base rule). Deliberate per-component dashed/
 *                   dotted borders (utilities) still win.
 *    radius       → --pn-radius-* — the borderRadius scale in
 *                   tailwind.config.ts. The DEFAULT 8 reproduces Tailwind's
 *                   stock values EXACTLY, so existing users see no change;
 *                   `rounded-full` (avatars/pills) deliberately stays round.
 *
 *  Values live in AppSettings.ui → the Settings model/route. Unknown legacy
 *  values resolve to the defaults on read, so old docs keep loading.
 * ══════════════════════════════════════════════════════════════════════════
 */

import type { UiBorderStyle } from '@/types';

export const DEFAULT_UI_FONT_SIZE = 16;
export const UI_FONT_SIZE_MIN = 12;
export const UI_FONT_SIZE_MAX = 20;
/** the quick-pick sizes shown in تنظیمات (16 = the app's original size) */
export const UI_FONT_SIZE_OPTIONS = [14, 16, 18, 20] as const;

export const DEFAULT_UI_BORDER_STYLE: UiBorderStyle = 'solid';
export const UI_BORDER_STYLES: { value: UiBorderStyle; label: string }[] = [
  { value: 'solid', label: 'یک‌دست' },
  { value: 'dashed', label: 'خط‌چین' },
  { value: 'dotted', label: 'نقطه‌چین' },
  { value: 'double', label: 'دوتایی' },
  { value: 'none', label: 'بدون قاب' },
];

/** Base corner radius (px). 2 = the shipped «کرنر تیز» look: the proportional
 *  scale becomes sm 0.5 · DEFAULT 1 · md 1.5 · lg 2 · xl 3 · 2xl 4 · 3xl 6.
 *  (The old default, 8, reproduced Tailwind's stock scale and read too round.) */
export const DEFAULT_UI_RADIUS = 2;
export const UI_RADIUS_MIN = 0;
export const UI_RADIUS_MAX = 20;

function clamp(n: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, n));
}

/** finite number → clamped value; anything else → the default */
export function resolveUiFontSize(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.round(clamp(n, UI_FONT_SIZE_MIN, UI_FONT_SIZE_MAX)) : DEFAULT_UI_FONT_SIZE;
}

export function resolveUiRadius(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) ? Math.round(clamp(n, UI_RADIUS_MIN, UI_RADIUS_MAX)) : DEFAULT_UI_RADIUS;
}

export function resolveUiBorderStyle(value: unknown): UiBorderStyle {
  return UI_BORDER_STYLES.some((s) => s.value === value)
    ? (value as UiBorderStyle)
    : DEFAULT_UI_BORDER_STYLE;
}

export interface UiCustomizationInput {
  fontSize?: number;
  borderStyle?: UiBorderStyle;
  radius?: number;
}

/** render the customization onto <html> (live, no reload) */
export function applyUiCustomization(ui: UiCustomizationInput | null | undefined): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  const fontSize = resolveUiFontSize(ui?.fontSize);
  const borderStyle = resolveUiBorderStyle(ui?.borderStyle);
  const radius = resolveUiRadius(ui?.radius);

  root.style.setProperty('--pn-ui-font-size', `${fontSize}px`);
  root.style.setProperty('--pn-border-style', borderStyle);

  /* Fixed corner scale (site spec, replaces the old 2px base ramp):
       inner boxes (inputs, chips, buttons) → 12px
       outer / mother boxes (cards, modals, panels) → 24px
     rounded-full intentionally stays round. The stored radius value is kept
     only as a QA hook, so old settings keep loading without changing it. */
  root.style.setProperty('--pn-radius-sm', '12px');
  root.style.setProperty('--pn-radius', '12px');
  root.style.setProperty('--pn-radius-md', '12px');
  root.style.setProperty('--pn-radius-lg', '12px');
  root.style.setProperty('--pn-radius-xl', '12px');
  root.style.setProperty('--pn-radius-2xl', '24px');
  root.style.setProperty('--pn-radius-3xl', '24px');

  /* QA + screenshot hooks (namespaced so they can never collide with the
     picker buttons' own data-ui-* attributes) */
  root.dataset.uiAppFontSize = String(fontSize);
  root.dataset.uiAppBorder = borderStyle;
  root.dataset.uiAppRadius = String(radius);
}
