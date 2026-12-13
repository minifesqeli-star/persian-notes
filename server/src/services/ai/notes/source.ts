/* ════════════════════════════════════════════════════════════════════════
   SOURCE ANALYSIS — stage 1 of the generation pipeline.

   Everything here is deterministic and offline: it inspects the supplied
   lesson text and produces the structural plan (title, paragraphs,
   headings, sentences, numbers, Latin terms, uncertain passages). No content
   is created — the plan only describes what is already there, so later
   stages can be checked against it.
   ════════════════════════════════════════════════════════════════════════ */

import { normalizePersianText } from '../localProvider.js';
import { NOTE_GEN_LIMITS, type SourceSpan } from './types.js';

export interface Paragraph {
  text: string;
  start: number;
  end: number;
  /** a line that reads like a topic label (فصل/بخش/¹- …/short line) */
  headingLevel: 1 | 2 | null;
}

export interface SourceModel {
  /** normalized text everything else refers to */
  text: string;
  paragraphs: Paragraph[];
  sentences: Array<{ text: string; start: number; end: number }>;
  /** distinct numeric tokens of the source (Latin digits, order-independent) */
  numbers: string[];
  /** distinct Latin/technical terms of length ≥ 3 */
  latinTerms: string[];
  /** passages the instructor phrased with uncertainty — preserved, never fixed */
  ambiguous: Array<{ text: string; start: number }>;
  /** suggested lesson title (derived from the source, never invented) */
  title: string;
  charCount: number;
  wordCount: number;
}

/* `\b` never matches after a Persian word (Persian letters are not \w), so
   the label branch uses an explicit “no more Persian letters” lookahead. */
const HEADING_PREFIX = /^(?:#{1,4}\s*|(?:فصل|بخش|مبحث|درس|وحده|واحد|مقدمه|نتیجه‌گیری|خلاصه|جمع‌بندی)(?![\u0600-\u06FF])|[۰-۹\d]{1,3}[).\-ـ]\s+)/u;

/** collapse source whitespace only — never rewrites words or numbers */
export function tidySource(raw: string): string {
  return raw
    .replace(/\r\n?/g, '\n')
    .replace(/\u0000/g, '')
    .replace(/[ \t\u00A0]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .split('\n')
    .map((l) => l.replace(/\s+$/u, ''))
    .join('\n')
    .trim();
}

/** spoken → written Persian, punctuation and ZWNJ — the project's existing
 *  offline normalizer (reused, not re-implemented) */
export function normalizeForNotes(raw: string): string {
  const tidied = tidySource(raw);
  if (!tidied) return '';
  return normalizePersianText(tidied).output;
}

function looksLikeHeading(line: string): 1 | 2 | null {
  const t = line.trim().replace(/^#+\s*/, '');
  if (!t || t.length > 90) return null;
  if (/^#{1,4}\s+/.test(line.trim())) return 1;
  if (HEADING_PREFIX.test(line.trim())) return 1;
  if (/:$|：$/.test(t) && t.split(/\s+/).length <= 8) return 2;
  /* a short line with no terminal punctuation reads as a label, not a
     sentence — the safest heading signal in lecture transcripts */
  const words = t.split(/\s+/).filter(Boolean);
  if (words.length <= 6 && !/[.؛،,?؟!…]$/.test(t) && !/\d{4,}/.test(t)) return 2;
  return null;
}

export function splitParagraphs(text: string): Paragraph[] {
  const out: Paragraph[] = [];
  const lines = text.split('\n');
  let buf: string[] = [];
  let bufStart = 0;

  const flush = () => {
    /* lines are joined WITH their newlines: a pasted lesson keeps its list /
       table shape, which the block builder relies on. Prose blocks collapse
       the newlines again when they become paragraphs. */
    const joined = buf.join('\n').trim();
    buf = [];
    if (!joined) return;
    out.push({ text: joined, start: bufStart, end: bufStart + joined.length, headingLevel: null });
  };

  const pushHeading = (label: string, level: 1 | 2, start: number) => {
    const text = label.replace(/^#+\s*/, '').trim();
    out.push({ text, start, end: start + text.length, headingLevel: level });
  };

  let lineStart = 0;
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const trimmed = line.trim();
    const next = (lines[i + 1] ?? '').trim();
    if (!trimmed) {
      flush();
      lineStart += line.length + 1;
      continue;
    }
    const heading = looksLikeHeading(trimmed);
    /* A label only counts as a heading when it OPENS a block and is followed
       by content — otherwise it is just a short line inside a paragraph. */
    if (heading && (heading === 1 || (buf.length === 0 && (next || out.length === 0)))) {
      flush();
      pushHeading(trimmed, heading, lineStart + line.indexOf(trimmed));
      lineStart += line.length + 1;
      continue;
    }
    if (buf.length === 0) bufStart = lineStart + line.indexOf(trimmed);
    buf.push(trimmed);
    lineStart += line.length + 1;
  }
  flush();
  return out;
}

/** sentence segmentation — Persian terminals first, then the Latin ones.
 *  Offsets are recovered by searching forward from the previous sentence, so
 *  they stay valid for the normalized text callers hold. */
export function splitSentences(text: string): Array<{ text: string; start: number; end: number }> {
  const out: Array<{ text: string; start: number; end: number }> = [];
  const re = /[^.؟?!\n]+[.؟?!]+|[^.؟?!\n]+$/gu;
  let m: RegExpExecArray | null;
  let cursor = 0;
  while ((m = re.exec(text)) !== null) {
    const raw = m[0];
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const idx = text.indexOf(trimmed, cursor);
    const start = idx >= 0 ? idx : cursor;
    out.push({ text: trimmed, start, end: start + trimmed.length });
    cursor = start + trimmed.length;
  }
  return out;
}

const DIGIT_MAP: Record<string, string> = {
  '۰': '0', '۱': '1', '۲': '2', '۳': '3', '۴': '4', '۵': '5', '۶': '6', '۷': '7', '۸': '8', '۹': '9',
  '٠': '0', '١': '1', '٢': '2', '٣': '3', '٤': '4', '٥': '5', '٦': '6', '٧': '7', '٨': '8', '٩': '9',
};

export function asciiDigits(s: string): string {
  return s.replace(/[۰-۹٠-٩]/g, (d) => DIGIT_MAP[d] ?? d);
}

/** Comparison form of a numeric token: same value written with Persian or
 *  Latin digits, «٫» / «.» / «,» as the decimal separator. Only used to
 *  COMPARE — messages keep the token as the user wrote it. */
export function canonicalNumber(token: string): string {
  return asciiDigits(token).replace(/[.,٫،\s]/g, '');
}

/** every number the source states, as written (duplicates collapsed by
 *  comparison form) — the fidelity check compares these */
export function numericTokens(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const re = /[۰-۹٠-٩0-9]+(?:[.,٫/][۰-۹٠-٩0-9]+)*%?/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const canonical = canonicalNumber(m[0]);
    if (!canonical || seen.has(canonical)) continue;
    seen.add(canonical);
    out.push(m[0]);
  }
  return out;
}

/** Latin abbreviations / drug names / units / formulas — must survive */
export function latinTermsOf(text: string): string[] {
  const set = new Set<string>();
  const re = /[A-Za-z][A-Za-z0-9+\-_.%]{2,}/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text)) !== null) {
    const t = m[0].replace(/[.,]+$/, '');
    if (t.length >= 3) set.add(t);
  }
  return [...set];
}

const UNCERTAINTY = /(شاید|احتمالاً|احتمالا|ممکن است|به نظر می‌رسد|گویا|نامشخص|مشکوک|؟)/u;

export function ambiguousPassages(text: string): Array<{ text: string; start: number }> {
  return splitSentences(text)
    .filter((s) => UNCERTAINTY.test(s.text))
    .map((s) => ({ text: s.text, start: s.start }));
}

export function suggestTitle(text: string, paragraphs: Paragraph[]): string {
  const firstHeading = paragraphs.find((p) => p.headingLevel === 1);
  if (firstHeading) return firstHeading.text.replace(/^#+\s*/, '').replace(/[.:：]$/, '').slice(0, 80);
  const firstSentence = splitSentences(text)[0]?.text ?? '';
  const words = firstSentence.split(/\s+/).filter(Boolean).slice(0, 8).join(' ');
  const cleaned = words.replace(/[.؟?!؛،,]+$/u, '').trim();
  return cleaned ? cleaned.slice(0, 80) : 'جزوه بدون عنوان';
}

export function analyzeSource(raw: string): SourceModel {
  const text = normalizeForNotes(raw);
  const paragraphs = splitParagraphs(text);
  return {
    text,
    paragraphs,
    sentences: splitSentences(text),
    numbers: numericTokens(text),
    latinTerms: latinTermsOf(text),
    ambiguous: ambiguousPassages(text),
    title: suggestTitle(text, paragraphs),
    charCount: text.length,
    wordCount: text.split(/\s+/).filter(Boolean).length,
  };
}

/** Split the source into model-sized chunks on TOPIC boundaries (a heading
 *  always starts a new chunk) — never on an arbitrary character index that
 *  could cut a sentence in half. Order is preserved. */
export function chunkSource(paragraphs: Paragraph[], maxChars: number = NOTE_GEN_LIMITS.chunkChars): Array<{ paragraphs: Paragraph[]; span: SourceSpan }> {
  const chunks: Array<{ paragraphs: Paragraph[]; span: SourceSpan }> = [];
  let current: Paragraph[] = [];
  let size = 0;
  const push = () => {
    if (!current.length) return;
    chunks.push({
      paragraphs: current,
      span: { start: current[0].start, end: current[current.length - 1].end },
    });
    current = [];
    size = 0;
  };
  for (const p of paragraphs) {
    if (current.length && (size + p.text.length > maxChars || p.headingLevel === 1)) push();
    current.push(p);
    size += p.text.length + 1;
  }
  push();
  return chunks;
}
