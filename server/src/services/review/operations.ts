/* ═══════════════════════════════════════════════════════════════════════
   § Proposal operations — the typed change language of the review workflow.

   A proposal NEVER mutates the canonical note when it is created: it carries
   ONE typed operation plus enough anchor information to prove, at approval
   time, that it still points at the text it was written against.

   Anchoring model (the document model has no block ids):
     · `path`  — index walk from `doc.content` to the target node
                 ([3] a top-level block, [3,0] its first child, …)
     · `quote` — the EXACT text inside that node; the operation must still
                 find it verbatim or the proposal is STALE
     · `occurrence` — which match (0-based) when the quote repeats

   Everything here is pure: no database, no Yjs, no Express. The only writer
   is the approval service, so this file can never become a write path.
   ═══════════════════════════════════════════════════════════════════════ */
import { z } from 'zod';
import { createHash } from 'node:crypto';
import { validateNoteDocument } from '../../collab/validateDoc.js';

export type Json = Record<string, unknown>;

/* ── bounds: a hostile payload can never make approval expensive ───────── */
const MAX_DEPTH = 12;
const MAX_QUOTE = 4000;
const MAX_TEXT = 20000;
const MAX_ATTR_VALUE = 300;

const pathSchema = z.array(z.number().int().min(0).max(200_000)).min(1).max(MAX_DEPTH);

export const anchorSchema = z
  .object({
    path: pathSchema,
    quote: z.string().min(1, 'متن هدف مشخص نشده است.').max(MAX_QUOTE),
    occurrence: z.number().int().min(0).max(500).optional(),
  })
  .strict();

const blockAttrsSchema = z.record(
  z.string().min(1).max(40),
  z.union([z.string().max(MAX_ATTR_VALUE), z.number(), z.boolean(), z.null()])
);

const markSchema = z
  .object({
    type: z.string().min(1).max(40),
    attrs: blockAttrsSchema.optional(),
  })
  .strict();

/**
 * The supported operation set. Anything else is rejected at the schema
 * boundary — the UI can never submit a change the editor cannot persist.
 */
export const operationSchema = z.discriminatedUnion('kind', [
  /* content: text */
  z.object({ kind: z.literal('text.replace'), target: anchorSchema, text: z.string().max(MAX_TEXT) }).strict(),
  z
    .object({
      kind: z.literal('text.insert'),
      target: anchorSchema,
      side: z.enum(['before', 'after']),
      text: z.string().min(1).max(MAX_TEXT),
    })
    .strict(),
  z.object({ kind: z.literal('text.delete'), target: anchorSchema }).strict(),
  /* formatting marks (bold / italic / color / highlight / fontSize / …) */
  z.object({ kind: z.literal('mark.add'), target: anchorSchema, mark: markSchema }).strict(),
  z
    .object({
      kind: z.literal('mark.remove'),
      target: anchorSchema,
      markType: z.string().min(1).max(40),
    })
    .strict(),
  /* block-level design attributes (alignment, background, border, spacing…) */
  z
    .object({
      kind: z.literal('node.setAttrs'),
      path: pathSchema,
      attrs: blockAttrsSchema.refine((a) => Object.keys(a).length > 0, {
        message: 'ویژگی‌ای برای تغییر مشخص نشده است.',
      }),
    })
    .strict(),
]);

export type ProposalOperation = z.infer<typeof operationSchema>;

/** which family an operation belongs to — the review UI groups by this */
export function operationKind(op: ProposalOperation): 'content' | 'format' | 'design' {
  if (op.kind.startsWith('text.')) return 'content';
  if (op.kind.startsWith('mark.')) return 'format';
  return 'design';
}

/* ── fingerprinting ────────────────────────────────────────────────────── */

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  const obj = value as Json;
  const keys = Object.keys(obj).sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableStringify(obj[k])}`).join(',')}}`;
}

export function hashValue(value: unknown): string {
  return createHash('sha256').update(stableStringify(value)).digest('hex').slice(0, 32);
}

/**
 * Canonical form used ONLY for comparison/fingerprints: adjacent text nodes
 * with identical marks are merged and mark arrays are sorted. Without this a
 * "replace X with X" (or re-applying the same bold) would look like a change
 * just because the inline nodes were split differently.
 */
function canonicalize(value: unknown): unknown {
  if (Array.isArray(value)) {
    const out: unknown[] = [];
    for (const item of value) {
      const next = canonicalize(item);
      const prev = out[out.length - 1];
      if (isTextLeaf(next) && isTextLeaf(prev) && sameMarks(prev, next)) {
        out[out.length - 1] = { ...prev, text: `${prev.text as string}${next.text as string}` };
      } else {
        out.push(next);
      }
    }
    return out;
  }
  if (isObject(value)) {
    const obj: Json = {};
    for (const key of Object.keys(value).sort()) obj[key] = canonicalize((value as Json)[key]);
    if (Array.isArray(obj.marks)) {
      obj.marks = [...(obj.marks as unknown[])].sort((a, b) => stableStringify(a).localeCompare(stableStringify(b)));
    }
    return obj;
  }
  return value;
}

function sameMarks(a: Json, b: Json): boolean {
  return stableStringify((a.marks as unknown[]) ?? []) === stableStringify((b.marks as unknown[]) ?? []);
}

/** whole-document fingerprint captured when the proposal was written */
export function docFingerprint(doc: unknown): string {
  return hashValue(canonicalize(doc));
}

/* ── document navigation ──────────────────────────────────────────────── */

const isObject = (n: unknown): n is Json =>
  !!n && typeof n === 'object' && !Array.isArray(n);

const isTextLeaf = (n: unknown): n is Json => isObject(n) && typeof n.text === 'string';

/** resolve `[3,0]` → the third top-level block's first child */
export function resolvePath(doc: unknown, path: number[]): Json | null {
  let node: unknown = doc;
  for (const step of path) {
    if (!isObject(node) || !Array.isArray(node.content)) return null;
    const child = (node.content as unknown[])[step];
    if (!isObject(child)) return null;
    node = child;
  }
  return isObject(node) ? node : null;
}

interface TextLeaf {
  /** the LIVE node object inside the content array being edited */
  node: Json;
  /** raw index of this node inside the content array */
  contentIndex: number;
  start: number;
  end: number;
}

/** inline projection + the spans a text edit may not cross */
interface InlineView {
  leaves: TextLeaf[];
  text: string;
  /** [start,end) spans of non-text inline nodes (hardBreak, icon, inline eq) */
  atoms: Array<[number, number]>;
}

/**
 * Project a node's inline content. Returns `null` for a container with
 * nested BLOCK content — anchoring into a callout/table-cell wrapper is
 * deliberately unsupported: the reviewer targets the real text block.
 */
function inlineView(node: Json): InlineView | null {
  const content = node.content;
  if (!Array.isArray(content)) return { leaves: [], text: '', atoms: [] };
  const leaves: TextLeaf[] = [];
  const atoms: Array<[number, number]> = [];
  let offset = 0;
  for (let i = 0; i < content.length; i++) {
    const child = content[i];
    if (isTextLeaf(child)) {
      const text = child.text as string;
      leaves.push({ node: child, contentIndex: i, start: offset, end: offset + text.length });
      offset += text.length;
      continue;
    }
    if (isObject(child) && Array.isArray(child.content)) return null;
    atoms.push([offset, offset + 1]);
    offset += 1;
  }
  return { leaves, text: projectText(leaves, atoms, offset), atoms };
}

function projectText(leaves: TextLeaf[], atoms: Array<[number, number]>, total: number): string {
  const chars: string[] = new Array(total).fill('\n');
  for (const [start, end] of atoms) for (let i = start; i < end; i++) chars[i] = '\uFFFC';
  for (const leaf of leaves) {
    const t = leaf.node.text as string;
    for (let i = 0; i < t.length; i++) chars[leaf.start + i] = t[i];
  }
  return chars.join('');
}

/** exact visible text of a node — stored on the proposal for staleness */
export function nodeText(doc: unknown, path: number[]): string | null {
  const node = resolvePath(doc, path);
  if (!node) return null;
  const view = inlineView(node);
  return view ? view.text : null;
}

/** split text leaves that straddle `pos` so a boundary exists exactly there */
function splitAt(content: unknown[], pos: number): unknown[] {
  let offset = 0;
  const out: unknown[] = [];
  for (const child of content) {
    if (isTextLeaf(child)) {
      const text = child.text as string;
      const start = offset;
      const end = start + text.length;
      offset = end;
      if (start < pos && pos < end) {
        const cut = pos - start;
        out.push({ ...child, text: text.slice(0, cut) });
        out.push({ ...child, text: text.slice(cut) });
      } else {
        out.push(child);
      }
      continue;
    }
    if (isObject(child)) offset += 1;
    out.push(child);
  }
  return out;
}

function leavesOf(content: unknown[]): TextLeaf[] {
  const leaves: TextLeaf[] = [];
  let offset = 0;
  for (let i = 0; i < content.length; i++) {
    const child = content[i];
    if (isTextLeaf(child)) {
      const len = (child.text as string).length;
      leaves.push({ node: child, contentIndex: i, start: offset, end: offset + len });
      offset += len;
      continue;
    }
    if (isObject(child)) offset += 1;
  }
  return leaves;
}

function findQuote(text: string, quote: string, occurrence = 0): number {
  if (!quote) return -1;
  let idx = -1;
  let from = 0;
  for (let i = 0; i <= occurrence; i++) {
    idx = text.indexOf(quote, from);
    if (idx === -1) return -1;
    from = idx + Math.max(1, quote.length);
  }
  return idx;
}

function marksOf(node: Json | undefined): unknown[] {
  return node && Array.isArray(node.marks) ? [...(node.marks as unknown[])] : [];
}

function makeText(value: string, marks: unknown[]): Json {
  const node: Json = { type: 'text', text: value };
  if (marks.length) node.marks = marks;
  return node;
}

function withMark(marks: unknown[], mark: { type: string; attrs?: Record<string, unknown> }): unknown[] {
  const rest = (marks as Json[]).filter((m) => isObject(m) && m.type !== mark.type);
  const next: Json = { type: mark.type };
  if (mark.attrs && Object.keys(mark.attrs).length) next.attrs = mark.attrs;
  return [...rest, next];
}

function withoutMark(marks: unknown[], type: string): unknown[] {
  return (marks as Json[]).filter((m) => !(isObject(m) && m.type === type));
}

/** the quoted range must not swallow an atom/hardBreak (cannot be split) */
function rangeCrossesAtom(view: InlineView, start: number, end: number): boolean {
  return view.atoms.some(([a, b]) => a < end && b > start);
}

export type ApplyResult =
  | { ok: true; doc: Json }
  | { ok: false; reason: string; stale?: boolean };

/** does the target still contain the quoted text where it was written? */
export function targetStillValid(doc: unknown, op: ProposalOperation): boolean {
  const path = op.kind === 'node.setAttrs' ? op.path : op.target.path;
  const node = resolvePath(doc, path);
  if (!node) return false;
  if (op.kind === 'node.setAttrs') return true;
  const view = inlineView(node);
  if (!view) return false;
  return findQuote(view.text, op.target.quote, op.target.occurrence ?? 0) !== -1;
}

/**
 * Apply one operation to a COPY of the document. Pure: the caller owns
 * persistence and broadcasts. A stale anchor is a returned reason, never a
 * throw, so the proposal is marked `stale` instead of failing the request.
 */
export function applyOperation(doc: unknown, op: ProposalOperation): ApplyResult {
  const root = doc as Json | null;
  if (!isObject(root) || root.type !== 'doc' || !Array.isArray(root.content)) {
    return { ok: false, reason: 'invalid-document' };
  }

  /* deep copy — the canonical object stays untouched on any failure */
  const copy = JSON.parse(JSON.stringify(root)) as Json;

  if (op.kind === 'node.setAttrs') {
    const node = resolvePath(copy, op.path);
    if (!node) return { ok: false, reason: 'target-missing', stale: true };
    if (typeof node.type !== 'string' || !node.type) return { ok: false, reason: 'invalid-node' };
    for (const key of Object.keys(op.attrs)) {
      if (key === 'content' || key === 'type') return { ok: false, reason: 'forbidden-attribute' };
    }
    const merged: Json = { ...((node.attrs as Json | undefined) ?? {}) };
    for (const [k, v] of Object.entries(op.attrs)) {
      if (v === null) delete merged[k];
      else merged[k] = v;
    }
    node.attrs = merged;
    return validateResult(copy);
  }

  const node = resolvePath(copy, op.target.path);
  if (!node) return { ok: false, reason: 'target-missing', stale: true };
  const view = inlineView(node);
  if (!view) return { ok: false, reason: 'unsupported-container' };
  const index = findQuote(view.text, op.target.quote, op.target.occurrence ?? 0);
  if (index === -1) return { ok: false, reason: 'target-missing', stale: true };

  const start = index;
  const end = index + op.target.quote.length;

  if (op.kind === 'text.replace' || op.kind === 'text.delete') {
    if (rangeCrossesAtom(view, start, end)) return { ok: false, reason: 'unsupported-range' };
    const replacement = op.kind === 'text.replace' ? op.text : '';
    const parts = splitAt(splitAt(node.content as unknown[], start), end);
    const leaves = leavesOf(parts);
    const covered = leaves.filter((l) => l.end > start && l.start < end);
    if (!covered.length) {
      /* the quote sat in an atom-free gap: pure insertion at `start` */
      const idx = leaves.find((l) => l.start >= start)?.contentIndex ?? parts.length;
      const neighbour =
        leaves.filter((l) => l.end <= start).slice(-1)[0] ?? leaves.find((l) => l.start >= start);
      node.content = replacement
        ? [...parts.slice(0, idx), makeText(replacement, marksOf(neighbour?.node)), ...parts.slice(idx)]
        : parts;
      return validateResult(copy);
    }
    const firstIdx = covered[0].contentIndex;
    const lastIdx = covered[covered.length - 1].contentIndex + 1;
    const markSource = covered.find((l) => l.start === start) ?? covered[0];
    node.content = replacement
      ? [...parts.slice(0, firstIdx), makeText(replacement, marksOf(markSource.node)), ...parts.slice(lastIdx)]
      : [...parts.slice(0, firstIdx), ...parts.slice(lastIdx)];
    return validateResult(copy);
  }

  if (op.kind === 'text.insert') {
    const at = op.side === 'before' ? start : end;
    const parts = splitAt(node.content as unknown[], at);
    const leaves = leavesOf(parts);
    const neighbour =
      leaves.filter((l) => l.end <= at).slice(-1)[0] ?? leaves.find((l) => l.start >= at);
    const idx = leaves.find((l) => l.start >= at)?.contentIndex ?? parts.length;
    node.content = [
      ...parts.slice(0, idx),
      makeText(op.text, marksOf(neighbour?.node)),
      ...parts.slice(idx),
    ];
    return validateResult(copy);
  }

  /* mark.add / mark.remove */
  const parts = splitAt(splitAt(node.content as unknown[], start), end);
  const leaves = leavesOf(parts);
  const inside = leaves.filter((l) => l.start >= start && l.end <= end && l.end > l.start);
  if (!inside.length) return { ok: false, reason: 'target-empty' };
  for (const leaf of inside) {
    if (op.kind === 'mark.add') {
      leaf.node.marks = withMark(marksOf(leaf.node), op.mark);
    } else {
      const next = withoutMark(marksOf(leaf.node), op.markType);
      if (next.length) leaf.node.marks = next;
      else delete leaf.node.marks;
    }
  }
  node.content = parts;
  return validateResult(copy);
}

function validateResult(doc: Json): ApplyResult {
  const check = validateNoteDocument(doc);
  if (!check.ok) return { ok: false, reason: `invalid-result:${check.reason}` };
  return { ok: true, doc };
}

/** human-readable summary of an operation — audit rows + review UI */
export function describeOperation(op: ProposalOperation): string {
  switch (op.kind) {
    case 'text.replace':
      return 'جایگزینی متن';
    case 'text.insert':
      return op.side === 'before' ? 'افزودن متن پیش از عبارت' : 'افزودن متن پس از عبارت';
    case 'text.delete':
      return 'حذف متن';
    case 'mark.add':
      return 'افزودن قالب‌بندی';
    case 'mark.remove':
      return 'حذف قالب‌بندی';
    case 'node.setAttrs':
      return 'تغییر طراحی بلوک';
    default:
      return 'تغییر';
  }
}
