/* ════════════════════════════════════════════════════════════════════════
   NOTE DESIGN CSS — the single projection from content.noteDesign to the
   styles consumed by the editor, the AI design-studio preview and print/PDF.

   It deliberately reuses:
     • ``eduBlocksCss`` for the registered educational blocks
     • the existing `.page-paper` / `.ProseMirror` / print `.pn-sheet-content`
       typography contracts
   and only ADDS variables/rules the editor schema already supports. No new
   node types, no second theme engine, no arbitrary user CSS.
   ════════════════════════════════════════════════════════════════════════ */

import type { EduBlocksSettings, NoteDesign, NoteTypographySettings } from '@/types';
import { DEFAULT_EDU_BLOCKS, eduBlocksCss, resolveEduBlocks } from './eduBlocks';
import { elementOverridesCss } from './elementOverrides';
import { componentSelectorsCss } from './componentSelectors';

export const DEFAULT_NOTE_TYPOGRAPHY: NoteTypographySettings = {
  accentColor: '#1e3a5f',
  headingColor: '#1e3a5f',
  textColor: '#1f2937',
  mutedColor: '#6b7280',
  fontFamily: 'Vazirmatn',
  fontSize: 16,
  lineHeight: 1.95,
  paragraphSpacing: 10,
  headingSpacing: 10,
  density: 'balanced',
  h1Scale: 1.55,
  h2Scale: 1.3,
  h3Scale: 1.12,
};

const COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const FONT = /^[A-Za-z][A-Za-z0-9 -]{0,59}$/;

function color(v: unknown, fallback: string): string {
  return typeof v === 'string' && COLOR.test(v.trim()) ? v.trim() : fallback;
}

function num(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

/** resolve a design object to the exact values the CSS will use — exported so
 *  the studio's controls, the layout measurer and print use one source */
export function resolveNoteTypography(design?: NoteDesign | null): NoteTypographySettings {
  const d = DEFAULT_NOTE_TYPOGRAPHY;
  const t = design?.typography ?? {};
  const borderAccent = design?.border?.primaryColor;
  return {
    accentColor: color(t.accentColor, color(borderAccent, d.accentColor)),
    headingColor: color(t.headingColor, color(borderAccent, d.headingColor)),
    textColor: color(t.textColor, d.textColor),
    mutedColor: color(t.mutedColor, d.mutedColor),
    fontFamily: typeof t.fontFamily === 'string' && FONT.test(t.fontFamily) ? t.fontFamily : d.fontFamily,
    fontSize: num(t.fontSize, 12, 22, d.fontSize),
    lineHeight: num(t.lineHeight, 1.4, 2.6, d.lineHeight),
    paragraphSpacing: num(t.paragraphSpacing, 0, 28, d.paragraphSpacing),
    headingSpacing: num(t.headingSpacing, 0, 36, d.headingSpacing),
    density: t.density === 'compact' || t.density === 'spacious' ? t.density : d.density,
    h1Scale: num(t.h1Scale, 1.15, 2.4, d.h1Scale),
    h2Scale: num(t.h2Scale, 1.05, 2, d.h2Scale),
    h3Scale: num(t.h3Scale, 1, 1.7, d.h3Scale),
  };
}

export function resolveNoteEduBlocks(design?: NoteDesign | null): EduBlocksSettings {
  return resolveEduBlocks(design?.eduBlocks) ?? DEFAULT_EDU_BLOCKS;
}

/** document ink token set by palettes.ts for whichever paper is active */
const DARK_PAPER_INK = 'var(--pn-paper-ink, #f2efe7)';

/** A designed colour is authored for light paper. On the dark sheet, mix it
 *  toward the paper ink so the hue survives but the contrast stays readable. */
function liftOnDark(hex: string, percent: number): string {
  return `color-mix(in srgb, ${hex} ${percent}%, ${DARK_PAPER_INK})`;
}

/** accents (links, markers, rules) need a brighter mix than body text */
function accentOnDark(hex: string): string {
  return `color-mix(in srgb, ${hex} 62%, #ffffff)`;
}

/** 6-digit hex with alpha; returns rgba() for any valid hex input */
function alpha(hex: string, a: number): string {
  let h = hex.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  if (h.length === 8) h = h.slice(0, 6);
  if (h.length !== 6) return `rgba(30,58,95,${a})`;
  const n = Number.parseInt(h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

export interface NoteDesignCssOptions {
  /** root selector of the rendered document (preview/editor wrapper) */
  scope?: string;
  /** selector carrying the body typography inside that root */
  content?: string;
  /** also emit dark-mode edu-block colors (editor/preview in dark theme) */
  dark?: boolean;
}

/**
 * Full scoped stylesheet for one note.
 *
 * `scope` defaults to `.pn-note-design`; `content` defaults to
 * `${scope} .ProseMirror`. Print passes
 * `{ scope: '.pn-sheet-content', content: '.pn-sheet-content', dark: false }`.
 */
export function noteDesignCss(design?: NoteDesign | null, options: NoteDesignCssOptions = {}): string {
  const scope = options.scope ?? '.pn-note-design';
  const content = options.content ?? `${scope} .ProseMirror`;
  const dark = options.dark !== false;
  const t = resolveNoteTypography(design);
  const edu = resolveNoteEduBlocks(design);
  /* A note that predates the design studio has noteDesign.border/eduBlocks
     but NO typography. Emitting default typography for it would restyle
     existing documents — so typography rules exist only when the note
     actually carries typography values. */
  const hasTypography = Boolean(design?.typography);

  const density =
    t.density === 'compact'
      ? { edu: 6, li: 0.1, blockGap: 0.35 }
      : t.density === 'spacious'
        ? { edu: 16, li: 0.35, blockGap: 0.8 }
        : { edu: 10, li: 0.2, blockGap: 0.5 };

  const headingTop = (extra: number) => Math.round(t.headingSpacing + extra);
  const font = t.fontFamily.replace(/'/g, '');

  const rules: string[] = [];

  if (hasTypography) {
    rules.push(
      `${scope} { --pn-note-accent: ${t.accentColor}; --pn-note-heading: ${t.headingColor}; --pn-note-text: ${t.textColor}; --pn-note-muted: ${t.mutedColor}; --pn-note-font: '${font}'; }`,
      `${content} { font-family: '${font}', var(--pn-doc-font, 'Sahel'), Tahoma, sans-serif; font-size: ${t.fontSize}px; line-height: ${t.lineHeight}; color: ${t.textColor}; }`,
      `${content} p { margin: 0 0 ${t.paragraphSpacing}px; text-align: justify; text-justify: inter-word; }`,
      `${content} h1 { font-size: ${t.h1Scale}em; color: ${t.headingColor}; margin: ${headingTop(14)}px 0 ${t.headingSpacing}px; line-height: 1.18; }`,
      `${content} h2 { font-size: ${t.h2Scale}em; color: ${t.headingColor}; margin: ${headingTop(10)}px 0 ${t.headingSpacing}px; line-height: 1.3; padding-bottom: 0.25em; box-shadow: inset 0 -1px 0 0 ${alpha(t.accentColor, 0.22)}; }`,
      `${content} h3 { font-size: ${t.h3Scale}em; color: ${t.headingColor}; margin: ${headingTop(8)}px 0 ${Math.round(t.headingSpacing * 0.7)}px; line-height: 1.35; }`,
      `${content} h4 { color: ${t.mutedColor}; }`,
      `${content} strong { color: ${t.headingColor}; }`,
      `${content} a { color: ${t.accentColor}; text-decoration-color: ${alpha(t.accentColor, 0.4)}; }`,
      `${content} ul li::marker { color: ${t.accentColor}; }`,
      `${content} ol li::marker { color: ${t.headingColor}; }`,
      `${content} li { margin-bottom: ${density.li}em; }`,
      `${content} blockquote { border-inline-start-color: ${t.accentColor}; }`,
      `${content} table th { background: ${alpha(t.accentColor, 0.09)}; color: ${t.headingColor}; }`,
      `${content} table td, ${content} table th { border-color: ${alpha(t.headingColor, 0.16)}; }`,
      `${content} .edu-block { margin: ${density.edu}px 0; }`,
      `${content} .edu-title { color: ${t.headingColor}; }`,
      `${content} .edu-body { color: ${t.textColor}; }`,
      `${content} .katex, ${content} .pn-formula { color: ${t.textColor}; }`,
    );
  }

  /* educational-box customization — the existing generator */
  rules.push(eduBlocksCss(edu, { prefix: scope }));
  if (dark) {
    if (hasTypography) {
      const text = liftOnDark(t.textColor, 28);
      const heading = liftOnDark(t.headingColor, 34);
      const muted = liftOnDark(t.mutedColor, 62);
      const accent = accentOnDark(t.accentColor);
      rules.push(
        `.dark ${content} { color: ${text}; }`,
        `.dark ${content} h1, .dark ${content} h2, .dark ${content} h3 { color: ${heading}; }`,
        `.dark ${content} h4 { color: ${muted}; }`,
        `.dark ${content} h2 { box-shadow: inset 0 -1px 0 0 var(--pn-paper-line, rgba(255, 255, 255, 0.15)); }`,
        `.dark ${content} strong { color: ${heading}; }`,
        `.dark ${content} a { color: ${accent}; text-decoration-color: currentColor; }`,
        `.dark ${content} ul li::marker { color: ${accent}; }`,
        `.dark ${content} ol li::marker { color: ${heading}; }`,
        `.dark ${content} blockquote { border-inline-start-color: ${accent}; }`,
        `.dark ${content} table th { background: color-mix(in srgb, ${t.accentColor} 26%, transparent); color: ${heading}; }`,
        `.dark ${content} table td, .dark ${content} table th { border-color: var(--pn-paper-line, rgba(255, 255, 255, 0.15)); }`,
        `.dark ${content} .edu-title { color: ${heading}; }`,
        `.dark ${content} .edu-body { color: ${text}; }`,
        `.dark ${content} .katex, .dark ${content} .pn-formula { color: ${text}; }`,
      );
    }
    rules.push(eduBlocksCss(edu, { prefix: `.dark ${scope}`, dark: true }));
  }

  /* component-level styles — only for kinds with a real markup hook, and
     only validated catalog values (componentSelectors) */
  const componentRules = componentSelectorsCss(design, { scope: content });
  if (componentRules) rules.push(componentRules);

  /* per-element overrides — the SAME rules reach the editor, the preview and
     print, so a customized element looks identical everywhere */
  const elementRules = elementOverridesCss(design, { scope: content });
  if (elementRules) rules.push(elementRules);

  return rules.filter(Boolean).join('\n');
}

/** the accent used by the preview chrome / swatches for one design */
export function noteDesignAccent(design?: NoteDesign | null): string {
  return resolveNoteTypography(design).accentColor;
}
