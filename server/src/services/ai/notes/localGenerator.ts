/* ════════════════════════════════════════════════════════════════════════
   LOCAL STRUCTURER — the offline generation engine.

   This is NOT a fake model. It is a deterministic structurer: it walks the
   supplied lesson, keeps every sentence it publishes VERBATIM, and only adds
   structure (titles, lists, definition boxes, exam callouts, question forms).
   It cannot add a scientific fact: the only non-source strings it may emit
   are the structural labels in STRUCTURAL_LABELS plus question forms built
   from a term that is already in the sentence.

   When an OpenAI-compatible provider is configured the LLM path in llm.ts
   replaces the prose decisions; this engine stays as the fallback and as the
   deterministic repair/QA baseline.
   ════════════════════════════════════════════════════════════════════════ */

import {
  STRUCTURAL_LABELS,
  NOTE_GEN_LIMITS,
  isWordingPreserving,
  type Block,
  type DraftSection,
  type DraftWarning,
  type EditIntensity,
  type NotePurpose,
  type NoteType,
} from './types.js';
import type { Paragraph, SourceModel } from './source.js';
import { splitSentences } from './source.js';
import { normalizePersianText } from '../localProvider.js';
import {
  asDefinition,
  asQuestionTarget,
  bulletsOf,
  isBulletLine,
  isExample,
  isExamHint,
  isWarning,
  stripMarkup,
  tableOf,
} from './structure.js';

interface LocalSection {
  title: string;
  level: 1 | 2 | 3;
  paragraphs: Paragraph[];
}

/** group the analyzed paragraphs under their headings (source order kept) */
function groupSections(model: SourceModel): LocalSection[] {
  const sections: LocalSection[] = [];
  let current: LocalSection | null = null;
  for (const p of model.paragraphs) {
    const heading = p.headingLevel;
    if (heading && p.text.length <= 120) {
      current = {
        title: p.text.replace(/^#+\s*/, '').replace(/[:：]\s*$/u, '').trim(),
        level: 1,
        paragraphs: [],
      };
      sections.push(current);
      continue;
    }
    if (!current) {
      current = { title: derivedTitle(p.text), level: 1, paragraphs: [] };
      sections.push(current);
    }
    current.paragraphs.push(p);
  }
  return sections.filter((s) => s.title.length > 0);
}

/** a heading derived from the first words of a passage — a quotation of the
 *  source, marked with an ellipsis when shortened (never a new claim) */
function derivedTitle(text: string): string {
  const words = stripMarkup(text).split(/\s+/).filter(Boolean);
  const head = words.slice(0, 7).join(' ');
  return head.length < text.length ? `${head}…` : head;
}

function shortSentences(text: string, max = 6): string[] {
  return splitSentences(text)
    .map((s) => s.text)
    .filter((s) => s.length >= 12)
    .slice(0, max);
}

/** long prose is broken into readable paragraph blocks at sentence borders —
 *  formatting only, the wording is untouched */
function proseBlocks(text: string, maxChars = 700): Block[] {
  const clean = stripMarkup(text).replace(/\s*\n\s*/g, ' ');
  if (clean.length <= maxChars) return clean ? [{ kind: 'paragraph', text: clean }] : [];
  const out: Block[] = [];
  let buf = '';
  for (const sentence of splitSentences(clean)) {
    if (buf && buf.length + sentence.text.length > maxChars) {
      out.push({ kind: 'paragraph', text: buf.trim() });
      buf = '';
    }
    buf += (buf ? ' ' : '') + sentence.text;
  }
  if (buf.trim()) out.push({ kind: 'paragraph', text: buf.trim() });
  return out;
}

function highValueSentence(text: string): boolean {
  return /\d|[۰-۹]/.test(text) || isExamHint(text) || /(تفاوت|انواع|مراحل|علائم|علت|نتیجه|در مقابل|برخلاف|به ترتیب)/u.test(text);
}

/** A pasted transcript often puts a note and an example in ONE paragraph.
 *  Splitting at a sentence that starts with a meta label lets each get its
 *  own box — the wording itself is never touched. */
const META_SEGMENT = /(?<=[.؟!])\s+(?=(?:مثال|نکته|توجه|هشدار|دقت|برای مثال|به عنوان مثال|اشتباه رایج)\s*[:：]?)/u;

function splitMetaSegments(text: string): string[] {
  const parts = text.split(META_SEGMENT).map((p) => p.trim()).filter(Boolean);
  return parts.length > 1 ? parts : [text];
}

/** one paragraph → blocks for the «کامل» mode */
function fullBlocks(text: string, depth = 0): Block[] {
  if (depth < 2) {
    const segments = splitMetaSegments(text);
    if (segments.length > 1) return segments.flatMap((s) => fullBlocks(s, depth + 1));
  }

  /* a paragraph that still carries several distinct lines is processed run by
     run: a table or a list keeps its own lines, and every remaining line is
     analysed on its own so a definition on line 1 cannot swallow the list on
     line 3 — and nothing between them is dropped */
  if (depth < 3) {
    const runs = lineRuns(text);
    if (runs.length > 1 || (runs.length === 1 && runs[0].kind !== 'prose')) {
      return runs.flatMap((run) =>
        run.kind === 'prose'
          ? run.lines.flatMap((line) => fullBlocks(line, depth + 1))
          : runBlocks(run, proseBlocks),
      );
    }
  }

  const table = tableOf(text);
  if (table) return [{ kind: 'table', header: table.header, rows: table.rows }];

  const bullets = bulletsOf(text);
  if (bullets.length >= 2 && text.split('\n').filter((l) => isBulletLine(l)).length >= 2) {
    const intro = text
      .split('\n')
      .filter((l) => l.trim() && !isBulletLine(l))
      .join(' ')
      .trim();
    const blocks: Block[] = [];
    if (intro) blocks.push(...proseBlocks(intro));
    blocks.push({ kind: 'numbers', items: bullets });
    return blocks;
  }

  if (isExample(text)) {
    return [{ kind: 'example', title: STRUCTURAL_LABELS.exampleTitle, text: stripMarkup(text) }];
  }
  /* emphasis statements first: «نکته امتحانی: …» is a callout, never a
     definition whose term happens to be «نکته امتحانی» */
  if (isExamHint(text) && text.length < 900) {
    return [{ kind: 'callout', variant: isWarning(text) ? 'warning' : 'exam', text: stripMarkup(text) }];
  }

  const def = asDefinition(text);
  if (def) return [{ kind: 'keyterm', term: def.term, text: def.body }];

  return proseBlocks(text);
}

/** «امتحانی و نکته‌محور»: keep the whole content as readable prose (context
 *  is never dropped) and lift the source-emphasized points to the top. */
function examBlocks(text: string): Block[] {
  const base = fullBlocks(text);
  const points = shortSentences(text, 4).filter(highValueSentence);
  if (!points.length) return base;
  return [{ kind: 'callout', variant: 'exam', title: 'نکات کلیدی همین بخش', text: points.join(' ') }, ...base];
}

/** «خلاصه مرور سریع»: definitions + numeric/emphasized points only */
function summaryBlocks(text: string): Block[] {
  const def = asDefinition(text);
  if (def) return [{ kind: 'keyterm', term: def.term, text: def.body }];
  const table = tableOf(text);
  if (table) return [{ kind: 'table', header: table.header, rows: table.rows }];
  const points = shortSentences(text, 5).filter(highValueSentence);
  if (!points.length) {
    const first = shortSentences(text, 1);
    return first.map((s) => ({ kind: 'paragraph', text: s }));
  }
  return [{ kind: 'bullets', items: points.map((p) => p.replace(/\s+/g, ' ')) }];
}

/** «فلش‌کارت و پرسش‌وپاسخ»: question forms derived from the passage. Only
 *  passages that already read as a statement about a term become a card —
 *  no filler questions are invented to fill a section. */
function flashcardBlocks(text: string, seen: Set<string>): Block[] {
  const out: Block[] = [];
  const push = (term: string, answer: string) => {
    const key = term.replace(/\s+/g, ' ').trim();
    if (!key || seen.has(key)) return;
    seen.add(key);
    out.push({ kind: 'question', question: `${key} چیست؟`, answer });
  };

  const def = asDefinition(text);
  if (def) push(def.term, def.body);
  for (const sentence of splitSentences(text).map((s) => s.text)) {
    const term = asQuestionTarget(sentence);
    if (term) push(term, sentence);
  }
  return out;
}

/** «نمودار درختی»: the same material as an outline of verbatim items. The
 *  hierarchy comes from the section headings; items stay verbatim. */
function treeBlocks(text: string): Block[] {
  const sentences = splitSentences(text)
    .map((s) => s.text.replace(/\s+/g, ' '))
    .filter((s) => s.length >= 12);
  if (!sentences.length) return proseBlocks(text);
  return [{ kind: 'bullets', items: sentences.slice(0, 6) }];
}

export interface LocalDraftResult {
  title: string;
  sections: DraftSection[];
  warnings: DraftWarning[];
  partial: boolean;
}

export interface LocalGenerationOptions {
  purpose?: NotePurpose;
  intensity?: EditIntensity;
}

/* ── line runs ────────────────────────────────────────────────────────────
   A pasted passage is rarely homogeneous: prose, a pipe table and a bullet
   list can sit in the SAME paragraph. Detecting a table and returning it
   alone (or a list and returning only its intro) silently drops the rest of
   the passage — and with it the numbers, which the QA gate then reports as
   lost content. These helpers keep the ORIGINAL line order and only decide
   which neighbouring lines belong to the same structure. */

interface LineRun {
  kind: 'table' | 'list' | 'prose';
  lines: string[];
}

function lineRuns(text: string): LineRun[] {
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const runs: LineRun[] = [];
  for (const line of lines) {
    const kind: LineRun['kind'] = /^\|.*\|$/u.test(line) ? 'table' : isBulletLine(line) ? 'list' : 'prose';
    const last = runs[runs.length - 1];
    if (last && last.kind === kind) last.lines.push(line);
    else runs.push({ kind, lines: [line] });
  }
  return runs;
}

/** one homogeneous run → the structural blocks the editor already supports;
 *  a pipe run that is not a valid table is kept as text, never dropped */
function runBlocks(run: LineRun, prose: (text: string) => Block[]): Block[] {
  const text = run.lines.join('\n');
  if (run.kind === 'table') {
    const table = tableOf(text);
    return table ? [{ kind: 'table', header: table.header, rows: table.rows }] : prose(text);
  }
  if (run.kind === 'list') {
    const items = bulletsOf(text);
    if (!items.length) return prose(text);
    const numbered = run.lines.every((l) => /^\s*[۰-۹\d]{1,2}[).\-ـ]/u.test(l));
    return [{ kind: numbered ? 'numbers' : 'bullets', items }];
  }
  return prose(text);
}

/** «فقط قالب‌بندی»: only the structure that ALREADY exists in the passage —
 *  a real table, a real bullet list, and prose split at sentence borders.
 *  Wording is never touched, nothing is dropped, and no box/definition/
 *  question is derived. */
function formatBlocks(text: string): Block[] {
  const runs = lineRuns(text);
  if (!runs.length) return proseBlocks(text);
  if (runs.length === 1 && runs[0].kind === 'prose') return proseBlocks(text);
  return runs.flatMap((run) => runBlocks(run, proseBlocks));
}

/** «اصلاح نگارشی»: the same structure, with the project's own offline
 *  spelling/spacing/ZWNJ normalizer applied to each text. Numbers, Latin
 *  terms and technical words are left exactly as they were. */
function normalizeBlockLanguage(block: Block): Block {
  switch (block.kind) {
    case 'heading':
      return { ...block, text: normalizePersianText(block.text).output };
    case 'paragraph':
      return { ...block, text: normalizePersianText(block.text).output };
    case 'bullets':
    case 'numbers':
      return { ...block, items: block.items.map((item) => normalizePersianText(item).output) };
    case 'keyterm':
      return { ...block, term: normalizePersianText(block.term).output, text: normalizePersianText(block.text).output };
    case 'callout':
    case 'example':
      return { ...block, text: normalizePersianText(block.text).output };
    case 'table':
      return {
        ...block,
        header: block.header.map((c) => normalizePersianText(c).output),
        rows: block.rows.map((row) => row.map((c) => normalizePersianText(c).output)),
      };
    case 'question':
      return {
        ...block,
        question: normalizePersianText(block.question).output,
        answer: normalizePersianText(block.answer).output,
      };
    case 'formula':
      return block;
    default:
      return block;
  }
}

function blocksFor(type: NoteType, text: string, seen: Set<string>, intensity: EditIntensity): Block[] {
  if (isWordingPreserving(intensity)) {
    const blocks = formatBlocks(text);
    return intensity === 'language' ? blocks.map(normalizeBlockLanguage) : blocks;
  }
  switch (type) {
    case 'full':
      return fullBlocks(text);
    case 'exam':
      return examBlocks(text);
    case 'summary':
      return summaryBlocks(text);
    case 'flashcards':
      return flashcardBlocks(text, seen);
    case 'tree':
    default:
      return treeBlocks(text);
  }
}

function buildSections(
  model: SourceModel,
  type: NoteType,
  seen: Set<string>,
  intensity: EditIntensity = 'reorganize',
): { sections: DraftSection[]; truncated: boolean } {
  const sections: DraftSection[] = [];
  let truncated = false;

  for (const group of groupSections(model)) {
    if (sections.length >= NOTE_GEN_LIMITS.maxSections) {
      truncated = true;
      break;
    }
    let blocks: Block[] = [];
    for (const p of group.paragraphs) blocks = blocks.concat(blocksFor(type, p.text, seen, intensity));

    /* de-duplicate identical consecutive blocks (repeated lecture filler) */
    blocks = blocks.filter((b, idx) => idx === 0 || JSON.stringify(blocks[idx - 1]) !== JSON.stringify(b));
    if (blocks.length === 0) continue;
    if (blocks.length > NOTE_GEN_LIMITS.maxBlocksPerSection) {
      blocks = blocks.slice(0, NOTE_GEN_LIMITS.maxBlocksPerSection);
      truncated = true;
    }

    sections.push({
      id: `s${sections.length + 1}`,
      title: group.title,
      level: group.level,
      blocks: [
        { kind: 'heading', level: group.level, text: group.title },
        ...blocks.filter((b) => !(b.kind === 'heading' && b.text === group.title)),
      ],
      sourceSpan: {
        start: group.paragraphs[0]?.start ?? 0,
        end: group.paragraphs[group.paragraphs.length - 1]?.end ?? 0,
      },
    });
  }
  return { sections, truncated };
}

function blockKey(block: Block): string {
  let text = '';
  switch (block.kind) {
    case 'heading':
    case 'paragraph':
    case 'callout':
    case 'example':
      text = block.text;
      break;
    case 'bullets':
    case 'numbers':
      text = block.items.join(' ');
      break;
    case 'keyterm':
      text = `${block.term} ${block.text}`;
      break;
    case 'table':
      text = [block.header, ...block.rows].map((r) => r.join(' ')).join(' ');
      break;
    case 'question':
      text = `${block.question} ${block.answer}`;
      break;
    case 'formula':
      text = block.latex;
      break;
    default:
      text = '';
  }
  return text.replace(/[\s\u200C]+/g, ' ').replace(/[.،؛:!?؟]/g, '').trim();
}

/** «آماده‌سازی کامل»: repeated passages of a transcript are kept ONCE, in
 *  their first meaningful place. Nothing else is removed and no content is
 *  rewritten. */
export function dedupeAcrossSections(sections: DraftSection[]): { sections: DraftSection[]; removed: number } {
  const seen = new Set<string>();
  let removed = 0;
  const out: DraftSection[] = [];
  for (const section of sections) {
    const blocks: Block[] = [];
    for (const block of section.blocks) {
      if (block.kind === 'heading') {
        blocks.push(block);
        continue;
      }
      const key = blockKey(block);
      if (key.length > 60 && seen.has(key)) {
        removed += 1;
        continue;
      }
      if (key) seen.add(key);
      blocks.push(block);
    }
    if (blocks.filter((b) => b.kind !== 'heading').length) out.push({ ...section, blocks });
  }
  return { sections: out, removed };
}

export function buildLocalDraft(
  model: SourceModel,
  noteType: NoteType,
  requestedTitle?: string,
  options: LocalGenerationOptions = {},
): LocalDraftResult {
  const intensity = options.intensity ?? 'reorganize';
  const warnings: DraftWarning[] = [];
  const seenQuestions = new Set<string>();

  const groups = groupSections(model);
  if (!groups.length) {
    return { title: requestedTitle?.trim() || model.title, sections: [], warnings: [], partial: false };
  }

  let built = buildSections(model, noteType, seenQuestions, intensity);
  let sections = built.sections;
  let partial = built.truncated;

  if (intensity === 'comprehensive') {
    const deduped = dedupeAcrossSections(sections);
    sections = deduped.sections;
    if (deduped.removed) {
      warnings.push({
        code: 'unsupported_structure',
        message: `${deduped.removed} پاراگراف تکراری از متن ورودی فقط یک بار در جزوه آمده است.`,
      });
    }
  }

  /* flashcards: a text with no question-shaped statement gets NO invented
     questions — it falls back to the study-note form and says so */
  if (noteType === 'flashcards' && !sections.some((s) => s.blocks.some((b) => b.kind === 'question'))) {
    built = buildSections(model, 'exam', new Set(), intensity);
    sections = built.sections;
    partial = partial || built.truncated;
    warnings.push({
      code: 'unsupported_structure',
      message:
        'متن شما جملهٔ پرسش‌پذیر (تعریف یا «X است که …») نداشت؛ برای ساختن پرسش ساختگی، محتوای هر بخش به‌صورت نکته‌های مطالعه آمده است. با افزودن تعریف‌ها و جمله‌های صریح، فلش‌کارت‌ها ساخته می‌شوند.',
    });
  }

  if (groups.length > sections.length) {
    partial = true;
    warnings.push({
      code: 'incomplete',
      message: `متن ورودی به ${groups.length} بخش تقسیم شد و فقط ${sections.length} بخش اول در این پیش‌نویس آمده است.`,
    });
  }

  /* ── the source's own uncertainties are preserved, never "fixed" ── */
  for (const passage of model.ambiguous.slice(0, 5)) {
    warnings.push({
      code: 'ambiguous_source',
      message: `این عبارت در متن مبدأ با تردید یا پرسش بیان شده؛ بدون تغییر حفظ شده است: «${passage.text.slice(0, 120)}»`,
    });
  }
  if (model.ambiguous.length > 5) {
    warnings.push({
      code: 'ambiguous_source',
      message: `${model.ambiguous.length - 5} عبارت مشکوک/مبهم دیگر هم بدون تغییر در پیش‌نویس حفظ شده است.`,
    });
  }

  if (noteType === 'summary') {
    warnings.push({ code: 'summary_document', message: STRUCTURAL_LABELS.summaryNote });
  }
  if (noteType === 'flashcards') {
    warnings.push({
      code: 'unsupported_structure',
      message: 'فلش‌کارت‌ها فقط از جمله‌های خودِ متن ساخته شده‌اند؛ اگر جمله‌ای شکل پرسش‌پذیر نداشته باشد، پرسشی برای آن ساخته نشده است.',
    });
  }
  if (noteType === 'tree') {
    warnings.push({
      code: 'unsupported_structure',
      message: 'درخت موضوعی از ترتیب و اصطلاحات خودِ متن ساخته شده است؛ شاخه‌ای خارج از متن اضافه نشده.',
    });
  }
  if (intensity === 'format') {
    warnings.push({
      code: 'intensity',
      message: 'در حالت «فقط قالب‌بندی»، جمله‌ها و واژه‌ها عیناً از متن شما آمده‌اند و هیچ بازنویسی انجام نشده است.',
    });
  }
  if (intensity === 'language') {
    warnings.push({
      code: 'intensity',
      message: 'در حالت «اصلاح نگارشی»، فقط املا، فاصله و نیم‌فاصله اصلاح شده و ساختار جمله‌ها دست‌نخورده مانده است.',
    });
  }
  if (options.purpose === 'exam' && noteType === 'full') {
    warnings.push({
      code: 'intensity',
      message: 'هدف «مرور امتحانی» انتخاب شده است؛ نکته‌های امتحانی که خود متن علامت زده بود برجسته شده‌اند و حدس تازه‌ای دربارهٔ سؤال اضافه نشده است.',
    });
  }
  warnings.push({
    code: 'local_engine',
    message:
      'این پیش‌نویس با موتور ساختاری داخلی (بدون مدل زبانی) ساخته شد: فقط ساختار، تیتر و جداسازی مطالب انجام شده و متن جمله‌ها دست‌نخورده مانده است. برای بازنویسی روان‌تر، سرویس هوش مصنوعی را در تنظیمات سرور فعال کنید.',
  });

  return {
    title: requestedTitle?.trim() || model.title,
    sections,
    warnings,
    partial,
  };
}
