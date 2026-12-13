/* NOTE: `\b` is an ASCII word boundary — after a Persian word it never
   matches (Persian letters are not \w), so every label below ends with an
   explicit “no more Persian letters” lookahead instead. */
const NOT_PERSIAN = '(?![\\u0600-\\u06FF])';

/* ════════════════════════════════════════════════════════════════════════
   STRUCTURE HELPERS — the deterministic "understanding" of a passage.

   These predicates only look for shapes that are ALREADY in the text:
   «X یعنی Y», «مثال: …», a line the instructor flagged as مهم/امتحانی,
   pipe-separated rows that already form a table. They never supply content;
   they decide how an existing passage is rendered.
   ════════════════════════════════════════════════════════════════════════ */

import type { Block } from './types.js';

/** drop any markup an LLM may have wrapped around plain text; the document
 *  is built from TEXT, never from model-supplied HTML */
export function stripMarkup(input: string): string {
  return input
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/[*_`]{2,}/g, (m) => (m === '**' || m === '__' ? '' : m))
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

const DEFINITION_PATTERNS: RegExp[] = [
  /^(.{2,70}?)\s*(?:یعنی|یعنى|عبارت است از|به معنی|به معنای|تعریف می‌شود|تعریف می‌شود که|گویند)\s+(.{3,})$/u,
  /^(.{2,60}?)\s*(?:[:：])\s*(.{3,})$/u,
];

/** «عبارت است از» / «X: Y» → a key-term block. Only when the left side really
 *  reads like a term (no sentence punctuation inside it). */
/** a label that introduces a passage («نکته امتحانی: …», «مثال: …») is NOT
 *  the term being defined — treating it as one produced boxes titled
 *  «نکته امتحانی» instead of the actual concept */
const META_LABEL = new RegExp(`^(?:نکته|مثال|توجه|هشدار|دقت|فصل|بخش|مبحث|درس|سوال|سؤال|پرسش|پاسخ|جواب|خلاصه|هدف|منبع|تمرین|فهرست)${NOT_PERSIAN}`, 'u');

export function asDefinition(text: string): { term: string; body: string } | null {
  for (const re of DEFINITION_PATTERNS) {
    const m = text.match(re);
    if (!m) continue;
    const term = m[1].trim().replace(/^[-*•]\s*/, '');
    const body = m[2].trim();
    if (!term || !body) continue;
    if (term.split(/\s+/).length > 8) continue;
    if (/[.؟?!]/u.test(term)) continue;
    if (META_LABEL.test(term)) continue;
    /* a colon inside a normal sentence («او گفت: …») is not a definition */
    if (re.source.includes('[:：]') && body.split(/\s+/).length < 2) continue;
    return { term, body };
  }
  return null;
}

export function isExample(text: string): boolean {
  return new RegExp(`^(?:مثال|برای مثال|به عنوان مثال|نمونه)${NOT_PERSIAN}`, 'u').test(text.trim()) || new RegExp(`^(?:مثلاً|مثلا)${NOT_PERSIAN}`, 'u').test(text.trim());
}

const EXAM_MARKERS = /(امتحان|آزمون|تست|کنکور|نکتهٔ مهم|نکته مهم|مهم است|مهم‌ترین|توجه|دقت کنید|اشتباه رایج|اشتباه نکنید|حتماً حفظ)/u;

export function isExamHint(text: string): boolean {
  return EXAM_MARKERS.test(text);
}

export function isWarning(text: string): boolean {
  return new RegExp(`^(?:توجه|هشدار|دقت|احتیاط)${NOT_PERSIAN}`, 'u').test(text.trim()) || /(اشتباه رایج|اشتباه نکنید)/u.test(text);
}

export function isBulletLine(line: string): boolean {
  return /^\s*(?:[-*•▪◦]|[۰-۹\d]{1,2}[).\-ـ])\s+\S/u.test(line);
}

export function bulletsOf(text: string): string[] {
  return text
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => isBulletLine(l))
    .map((l) => l.replace(/^\s*(?:[-*•▪◦]|[۰-۹\d]{1,2}[).\-ـ])\s+/u, '').trim())
    .filter(Boolean);
}

/** pipe table already present in the source (markdown or pasted from Word) */
export function tableOf(text: string): { header: string[]; rows: string[][] } | null {
  const lines = text.split('\n').map((l) => l.trim()).filter((l) => l.startsWith('|') && l.endsWith('|'));
  if (lines.length < 2) return null;
  const rows = lines
    .filter((l) => !/^\|[\s:|-]+\|$/.test(l))
    .map((l) => l.slice(1, -1).split('|').map((c) => c.trim()));
  if (rows.length < 2) return null;
  const width = rows[0].length;
  if (width < 2 || rows.some((r) => r.length !== width)) return null;
  return { header: rows[0], rows: rows.slice(1) };
}

/** a compact quiz answer: «X است که …» → the question is about X */
export function asQuestionTarget(text: string): string | null {
  const m = text.match(/^([^،.:؛]{3,60}?)\s+(?:عبارت است از|است که|است\.|هستند|می‌باشد)/u);
  if (!m) return null;
  const term = m[1].trim();
  if (term.split(/\s+/).length > 7) return null;
  return term;
}

/** Persian ordinal count words used for structural list numbering */
export function clampText(text: string, max = 4000): string {
  const t = stripMarkup(text);
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

export function isBlock(value: unknown): value is Block {
  if (!value || typeof value !== 'object') return false;
  const kind = (value as { kind?: unknown }).kind;
  return typeof kind === 'string' && BLOCK_KINDS.has(kind as Block['kind']);
}

export const BLOCK_KINDS = new Set<Block['kind']>([
  'heading',
  'paragraph',
  'bullets',
  'numbers',
  'keyterm',
  'callout',
  'example',
  'table',
  'question',
  'formula',
]);

export const CALLOUT_VARIANTS = new Set(['definition', 'important', 'exam', 'warning', 'summary']);
