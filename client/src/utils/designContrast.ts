/* ════════════════════════════════════════════════════════════════════════
   DESIGN CONTRAST — WCAG 2.1 contrast as a warning, never a hard error.

   A low ratio is reported with the measured value; it never blocks a change.
   Invalid, translucent or unresolved colours return `available: false`, so
   the UI never claims compliance it did not measure.
   ════════════════════════════════════════════════════════════════════════ */

import type { NoteDesign } from '../types';

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** parse #rgb, #rgba, #rrggbb, #rrggbbaa, rgb() and rgba() */
export function parseColor(input: string | undefined | null): Rgba | null {
  if (typeof input !== 'string') return null;
  const value = input.trim().toLowerCase();
  if (value.startsWith('#')) {
    let hex = value.slice(1);
    if (hex.length === 3 || hex.length === 4) hex = hex.split('').map((c) => c + c).join('');
    if (hex.length !== 6 && hex.length !== 8) return null;
    if (!/^[0-9a-f]+$/.test(hex)) return null;
    const n = Number.parseInt(hex.slice(0, 6), 16);
    const a = hex.length === 8 ? Number.parseInt(hex.slice(6, 8), 16) / 255 : 1;
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a };
  }
  const rgb = value.match(/^rgba?\(([^)]+)\)$/);
  if (!rgb) return null;
  const parts = rgb[1].split(',').map((p) => Number(p.trim()));
  if (parts.length < 3 || parts.some((n, i) => !Number.isFinite(n) || (i < 3 && (n < 0 || n > 255)))) return null;
  const a = parts.length >= 4 ? Math.min(1, Math.max(0, parts[3])) : 1;
  return { r: parts[0], g: parts[1], b: parts[2], a };
}

function channel(value: number): number {
  const c = value / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(color: Rgba): number {
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

/** WCAG 2.1 contrast ratio; 1..21 */
export function contrastRatio(foreground: string, background: string): number | null {
  const fg = parseColor(foreground);
  const bg = parseColor(background);
  if (!fg || !bg || fg.a < 1 || bg.a < 1) return null;
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

/** 4.5:1 for normal text, 3:1 for large text (18.66px bold or 24px) */
export function requiredRatio(fontSize: number | undefined, bold: boolean | undefined): number {
  const size = typeof fontSize === 'number' ? fontSize : 16;
  const isLarge = size >= 24 || (size >= 18.66 && Boolean(bold));
  return isLarge ? 3 : 4.5;
}

export interface ContrastResult {
  available: boolean;
  ratio: number | null;
  required: number;
  passes: boolean;
  foreground: string;
  background: string;
}

export function checkContrast(
  foreground: string | undefined | null,
  background: string | undefined | null,
  options: { fontSize?: number; bold?: boolean } = {},
): ContrastResult {
  const required = requiredRatio(options.fontSize, options.bold);
  if (!foreground || !background) {
    return { available: false, ratio: null, required, passes: true, foreground: foreground ?? '', background: background ?? '' };
  }
  const ratio = contrastRatio(foreground, background);
  if (ratio === null) {
    return { available: false, ratio: null, required, passes: true, foreground, background };
  }
  return { available: true, ratio, required, passes: ratio >= required, foreground, background };
}

export interface ContrastWarning {
  code: 'LOW_CONTRAST';
  message: string;
  foreground: string;
  background: string;
  ratio: number;
  required: number;
}

function warning(label: string, fg: string | undefined, bg: string | undefined, fontSize?: number, bold?: boolean): ContrastWarning | null {
  const result = checkContrast(fg, bg, { fontSize, bold });
  if (!result.available || result.passes) return null;
  const ratio = Math.round((result.ratio ?? 0) * 10) / 10;
  return {
    code: 'LOW_CONTRAST',
    message: `${label}: نسبت ${ratio}:۱ کمتر از ${result.required}:۱ است.`,
    foreground: result.foreground,
    background: result.background,
    ratio: result.ratio ?? 0,
    required: result.required,
  };
}

/** note-level warnings from the resolved document colours */
export function noteContrastWarnings(design: NoteDesign | null | undefined): ContrastWarning[] {
  const t = design?.typography ?? {};
  const colors = design?.colors ?? {};
  const background = colors.background ?? '#ffffff';
  const text = colors.text ?? t.textColor ?? '#1f2937';
  const heading = t.headingColor ?? text;
  const muted = colors.mutedText ?? t.mutedColor ?? text;
  const size = typeof t.fontSize === 'number' ? t.fontSize : 16;
  const out: ContrastWarning[] = [];
  const textWarning = warning('متن', text, background, size, false);
  if (textWarning) out.push(textWarning);
  const headingWarning = warning('تیتر', heading, background, Math.round(size * 1.55), true);
  if (headingWarning) out.push(headingWarning);
  const mutedWarning = warning('متن کم‌رنگ', muted, background, size, false);
  if (mutedWarning) out.push(mutedWarning);
  return out;
}

/** one element pair, used by the element design card */
export function elementContrastWarning(options: {
  textColor?: string | number;
  backgroundColor?: string | number;
  fontSize?: string | number;
  fontWeight?: string | number;
}): ContrastWarning | null {
  const fg = typeof options.textColor === 'string' ? options.textColor : undefined;
  const bg = typeof options.backgroundColor === 'string' ? options.backgroundColor : undefined;
  const size = typeof options.fontSize === 'number' ? options.fontSize : Number(options.fontSize) || undefined;
  const weight = typeof options.fontWeight === 'number' ? options.fontWeight : Number(options.fontWeight) || undefined;
  return warning('متن این بلوک', fg, bg, size, typeof weight === 'number' && weight >= 600);
}
