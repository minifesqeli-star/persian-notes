/* ════════════════════════════════════════════════════════════════════════
   SMART NOTE INSERTION — pure helpers (no React, no editor imports).

   The AI generator already returns a paginated TipTap document using the
   editor's own `pageBreak` separators. These functions turn that document
   into the SAME page descriptors the editor keeps in state, plan where the
   new sheets go, and produce a cheap content signature used to detect that
   the note changed while generation was running.

   Being pure is deliberate: the editor uses them unchanged, and the tests
   exercise the real insertion/conflict logic without a browser.
   ════════════════════════════════════════════════════════════════════════ */

export type SmartNotePageKind = 'framed' | 'blank' | 'notebook' | 'cover' | 'toc' | 'booklet';

const PAGE_KINDS: SmartNotePageKind[] = ['framed', 'blank', 'notebook', 'cover', 'toc', 'booklet'];

function isPageKind(value: unknown): value is SmartNotePageKind {
  return typeof value === 'string' && (PAGE_KINDS as string[]).includes(value);
}

function emptyDoc(): Record<string, unknown> {
  return { type: 'doc', content: [{ type: 'paragraph' }] };
}

export interface SmartNotePage {
  content: Record<string, unknown>;
  kind: SmartNotePageKind;
}

export interface SmartNotePagePlan extends SmartNotePage {
  /** a NEW, collision-free id for the editor's page model */
  id: string;
}

interface JsonNode {
  type?: string;
  attrs?: Record<string, unknown>;
  content?: JsonNode[];
  text?: string;
}

function isDoc(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && (value as { type?: unknown }).type === 'doc';
}

/** Split the generated document into the editor's page units. The first
 *  page takes the doc-level `pageKind`; every `pageBreak` starts the next
 *  page and may carry its own `kind` (the same attrs the editor stores). */
export function splitSmartNotePages(doc: Record<string, unknown> | null | undefined): SmartNotePage[] {
  if (!isDoc(doc)) return [];
  const nodes = Array.isArray(doc.content) ? (doc.content as JsonNode[]) : [];
  const docKindRaw = (doc.attrs as Record<string, unknown> | undefined)?.pageKind;
  let kind: SmartNotePageKind = isPageKind(docKindRaw) ? docKindRaw : 'framed';
  let current: JsonNode[] = [];
  const pages: SmartNotePage[] = [];

  const flush = () => {
    /* a page with only empty paragraphs carries no content — it must never
       be appended as a blank sheet */
    const hasContent = current.some((node) => {
      if (node.type !== 'paragraph') return true;
      const inner = node.content ?? [];
      return inner.some((n) => (n.text ?? '').trim().length > 0);
    });
    if (hasContent) {
      pages.push({
        content: { type: 'doc', content: current.length ? current : [{ type: 'paragraph' }] },
        kind,
      });
    }
    current = [];
  };

  for (const node of nodes) {
    if (!node || typeof node !== 'object') continue;
    if (node.type === 'pageBreak') {
      flush();
      const nextKind = node.attrs?.kind;
      if (isPageKind(nextKind)) kind = nextKind;
      continue;
    }
    if (!node.type) continue;
    current.push(node);
  }
  flush();

  return pages;
}

/** stable, cheap content signature: pages + node count + characters + hash.
 *  Used to notice that the note changed while the AI was working. */
export function docSignature(doc: Record<string, unknown> | null | undefined): string {
  const pages = splitSmartNotePages(doc).length;
  let nodes = 0;
  let chars = 0;
  let hash = 5381;
  const walk = (value: unknown) => {
    if (!value || typeof value !== 'object') return;
    const node = value as JsonNode;
    nodes += 1;
    if (typeof node.text === 'string') {
      chars += node.text.length;
      for (let i = 0; i < node.text.length; i += 1) {
        hash = ((hash << 5) + hash + node.text.charCodeAt(i)) >>> 0;
      }
    }
    const attrs = node.attrs;
    if (attrs) {
      for (const key of ['term', 'question', 'title']) {
        const v = attrs[key];
        if (typeof v === 'string' && v) {
          chars += v.length;
          for (let i = 0; i < v.length; i += 1) hash = ((hash << 5) + hash + v.charCodeAt(i)) >>> 0;
        }
      }
    }
    for (const child of node.content ?? []) walk(child);
  };
  walk(doc);
  return `${pages}:${nodes}:${chars}:${hash.toString(36)}`;
}

/** Did the note change while the AI was working? A proposal generated from an
 *  older state must never be applied silently on top of newer content — the
 *  caller asks the user to review first. An empty start signature means the
 *  flow never recorded a baseline, so there is nothing to compare against. */
export function proposalIsStale(startSignature: string, currentSignature: string): boolean {
  return Boolean(startSignature) && Boolean(currentSignature) && startSignature !== currentSignature;
}

export type SmartNoteInsertMode = 'append' | 'replace';

export interface InsertPlanInput {
  existing: Array<{ id: string; content: Record<string, unknown>; kind: string }>;
  generated: SmartNotePage[];
  mode: SmartNoteInsertMode;
  /** caller-supplied unique id generator (the editor's own id scheme) */
  makeId: () => string;
  /** append after this page; omitted → after the last existing page */
  afterPageId?: string | null;
}

export interface InsertPlanResult {
  /** the complete new page list (ids are always fresh for generated pages) */
  pages: SmartNotePagePlan[];
  /** ids of the sheets this insertion created (for collaboration + revert) */
  createdIds: string[];
  /** the page new sheets were inserted after (null for a replacement) */
  anchorId: string | null;
  /** pages removed by a replacement */
  removedIds: string[];
}

export function planSmartNoteInsert(input: InsertPlanInput): InsertPlanResult {
  const existing = input.existing ?? [];
  const generated = (input.generated ?? []).filter((page) => Boolean(page?.content));
  const used = new Set(existing.map((page) => page.id));
  const nextId = (): string => {
    let id = input.makeId();
    let guard = 0;
    while (!id || used.has(id)) {
      id = input.makeId();
      guard += 1;
      if (guard > 50) id = `smart-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    }
    used.add(id);
    return id;
  };

  if (input.mode === 'replace') {
    const pages: SmartNotePagePlan[] = generated.map((page) => ({
      id: nextId(),
      content: page.content,
      kind: page.kind,
    }));
    return {
      pages: pages.length ? pages : existing.map((page) => ({ ...page, kind: page.kind as SmartNotePageKind })),
      createdIds: pages.map((page) => page.id),
      anchorId: null,
      removedIds: pages.length ? existing.map((page) => page.id) : [],
    };
  }

  if (!generated.length) {
    return {
      pages: existing.map((page) => ({ ...page, kind: page.kind as SmartNotePageKind })),
      createdIds: [],
      anchorId: null,
      removedIds: [],
    };
  }

  const anchorIndex = input.afterPageId
    ? existing.findIndex((page) => page.id === input.afterPageId)
    : -1;
  const insertAt = anchorIndex >= 0 ? anchorIndex + 1 : existing.length;
  const created = generated.map((page) => ({ id: nextId(), content: page.content, kind: page.kind }));
  const pages: SmartNotePagePlan[] = [
    ...existing.slice(0, insertAt).map((page) => ({ ...page, kind: page.kind as SmartNotePageKind })),
    ...created,
    ...existing.slice(insertAt).map((page) => ({ ...page, kind: page.kind as SmartNotePageKind })),
  ];

  return {
    pages,
    createdIds: created.map((page) => page.id),
    anchorId: insertAt > 0 ? pages[insertAt - 1].id : null,
    removedIds: [],
  };
}
