/* ════════════════════════════════════════════════════════════════════════
   AI NOTE LAYOUT — real-DOM page packing for generated drafts.

   The server emits a conservatively paginated doc (no DOM available). This
   module refines it in the browser using the SAME renderer and A4 geometry
   as the editor:
     • each top-level TipTap node is projected by `docJsonToHtml` — the same
       extension schema + NodeView-to-HTML as the editor,
     • heights are measured in a hidden 730px framed-page content box with
       the NOTE's own design CSS (font, line-height, spacing, callouts),
     • blocks are packed into 1063px pages and separated by the existing
       `pageBreak` node (pid p2, p3, …) — no new page model, no new document
       format.

   Only safe boundaries are split: paragraphs at sentence/word boundaries,
   lists at items, tables at body rows (header repeated), and educational
   blocks at body paragraphs. Headings are kept with the following block.
   Oversized atomic blocks are placed alone and reported; nothing is dropped.
   ════════════════════════════════════════════════════════════════════════ */

import { CALLOUT_KINDS, type CalloutKind } from '@/editor/extensions/blocks';
import type { NoteDesign } from '@/types';
import { docJsonToHtml } from './staticSchema';
import { noteDesignCss, resolveNoteTypography } from './noteDesignCss';
import { pageContentBounds } from '@/editor/pageCapacity';
import { pageKindSupportsColumns, resolvePageGeometry } from './pageGeometry';

export interface LayoutNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: LayoutNode[];
  text?: string;
  marks?: Array<Record<string, unknown>>;
}

export interface LayoutWarning {
  code: 'oversized_block' | 'page_limit' | 'empty_page';
  message: string;
}

export interface LayoutResult {
  doc: Record<string, unknown>;
  pageCount: number;
  pageHeights: number[];
  warnings: LayoutWarning[];
}

export interface LayoutOptions {
  design?: NoteDesign | null;
  /** page kind — framed is the AI default and the only one generated */
  pageKind?: 'framed' | 'blank' | 'notebook';
  maxPages?: number;
}

const STYLE_ID = 'pn-ai-layout-style';
const MAX_PAGES = 200;

/** install/update the preview stylesheet without re-measuring the document
 *  (used by color-only studio changes) */
export function applyNoteDesignStyle(design?: NoteDesign | null): void {
  ensureDesignStyle(design);
}

function ensureDesignStyle(design?: NoteDesign | null): void {
  if (typeof document === 'undefined') return;
  let el = document.getElementById(STYLE_ID) as HTMLStyleElement | null;
  if (!el) {
    el = document.createElement('style');
    el.id = STYLE_ID;
    document.head.appendChild(el);
  }
  const css = noteDesignCss(design, { scope: '.pn-note-design', content: '.pn-note-design .ProseMirror' });
  if (el.textContent !== css) el.textContent = css;
}

function makeHost(design: NoteDesign | null | undefined, width: number): HTMLDivElement {
  // A dry run for another theme must never mutate the visible draft.
  const wrap = document.createElement('div');
  wrap.className = 'pn-layout-measure';
  const style = document.createElement('style');
  style.textContent = noteDesignCss(design, {scope:'.pn-layout-measure'});
  wrap.appendChild(style);
  wrap.setAttribute('aria-hidden', 'true');
  wrap.style.cssText = 'position:fixed;left:-100000px;top:0;visibility:hidden;pointer-events:none;z-index:-1;direction:rtl;';
  const host = document.createElement('div');
  host.className = 'ProseMirror';
  host.style.cssText = `display:flow-root;width:${width}px;min-height:0;box-sizing:border-box;`;
  wrap.appendChild(host);
  document.body.appendChild(wrap);
  return host;
}

function inlineText(nodes: LayoutNode[]): string {
  let out = '';
  for (const n of nodes) {
    if (n.type === 'text') out += n.text ?? '';
    else if (n.content) out += inlineText(n.content);
  }
  return out;
}

function sliceInline(nodes: LayoutNode[], start: number, end: number): LayoutNode[] {
  const out: LayoutNode[] = [];
  let offset = 0;
  for (const node of nodes) {
    const text = typeof node.text === 'string' ? node.text : '';
    const nodeStart = offset;
    const nodeEnd = offset + text.length;
    offset = nodeEnd;
    if (nodeEnd <= start || nodeStart >= end) continue;
    const from = Math.max(0, start - nodeStart);
    const to = Math.min(text.length, end - nodeStart);
    if (to <= from) continue;
    out.push({ ...node, text: text.slice(from, to) });
  }
  return out;
}

function flattenInline(nodes: LayoutNode[]): LayoutNode[] {
  const out: LayoutNode[] = [];
  for (const n of nodes) {
    if (n.type === 'text') out.push(n);
    else if (n.content) out.push(...flattenInline(n.content));
  }
  return out;
}

/** Open a safe word/sentence boundary close to `target`, never past the end. */
function firstChunkEnd(text: string, target: number): number {
  let end = Math.min(text.length, Math.max(20, target));
  if (end >= text.length) return text.length;
  const window = text.slice(0, end);
  const sentence = Math.max(
    window.lastIndexOf('. '), window.lastIndexOf('؟ '), window.lastIndexOf('! '),
    window.lastIndexOf('؛ '), window.lastIndexOf('\n'),
  );
  const word = window.lastIndexOf(' ');
  const boundary = sentence >= Math.max(16, target * 0.45) ? sentence + 1 : word;
  if (boundary >= Math.max(16, target * 0.35)) end = boundary + (boundary === word ? 0 : 1);
  return Math.max(1, Math.min(text.length, end));
}

function nodeText(node: LayoutNode): string {
  if (node.type === 'text') return node.text ?? '';
  return (node.content ?? []).map(nodeText).join(' ');
}

function cloneNode<T extends LayoutNode>(node: T): T {
  return {
    ...node,
    ...(node.attrs ? { attrs: { ...node.attrs } } : {}),
    ...(node.content ? { content: node.content.map(cloneNode) } : {}),
    ...(node.marks ? { marks: node.marks.map((m) => ({ ...m })) } : {}),
  } as T;
}

type Measurer = (node: LayoutNode) => number;

function htmlOf(node: LayoutNode): string {
  return docJsonToHtml({ type: 'doc', content: [node as unknown as Record<string, unknown>] });
}

function paragraphFrom(node: LayoutNode, start: number, end: number): LayoutNode {
  const inline = flattenInline(node.content ?? []);
  const content = sliceInline(inline, start, end);
  return {
    type: 'paragraph',
    ...(node.attrs ? { attrs: { ...node.attrs } } : {}),
    content: content.length ? content : [{ type: 'text', text: ' ' }],
  };
}

function splitParagraphNode(node: LayoutNode, maxHeight: number, measure: Measurer): LayoutNode[] {
  const text = inlineText(node.content ?? []);
  if (!text.trim()) return [node];
  const currentHeight = measure(node);
  const firstTarget = Math.max(
    20,
    Math.floor(text.length * (maxHeight / Math.max(1, currentHeight)) * 0.92),
  );
  const end = firstChunkEnd(text, firstTarget);
  if (end >= text.length) return [node];

  /* Take one safe fragment for the space we have and keep the rest together.
     Splitting every sentence into its own paragraph fragments the lesson and
     produces 8 one-line paragraphs where a single continuation should be. The
     packer recursively splits the remainder at full-page boundaries. */
  return [paragraphFrom(node, 0, end), paragraphFrom(node, end, text.length)];
}

function splitListNode(node: LayoutNode, maxHeight: number, measure: Measurer): LayoutNode[] {
  const items = node.content ?? [];
  if (items.length <= 1) {
    /* one giant item — split its paragraphs into separate list items */
    const item = items[0];
    if (!item) return [node];
    const out: LayoutNode[] = [];
    for (const child of item.content ?? []) {
      if (child.type === 'paragraph') {
        const pieces = splitParagraphNode(child, maxHeight - 8, measure);
        for (const p of pieces) out.push({ ...node, content: [{ type: 'listItem', content: [p] }] });
      } else {
        out.push({ ...node, content: [{ type: 'listItem', content: [child] }] });
      }
    }
    return out.length ? out : [node];
  }
  const parts: LayoutNode[] = [];
  let current: LayoutNode[] = [];
  const flush = () => {
    if (current.length) parts.push({ ...node, content: current });
    current = [];
  };
  for (const item of items) {
    const candidate = { ...node, content: [...current, item] };
    if (current.length && measure(candidate) > maxHeight) flush();
    /* a single item taller than a full page: split its paragraphs */
    if (!current.length && measure({ ...node, content: [item] }) > maxHeight) {
      const itemChildren = item.content ?? [];
      let piece: LayoutNode[] = [];
      for (const child of itemChildren) {
        const next = { ...item, content: [...piece, child] };
        if (piece.length && measure({ ...node, content: [next] }) > maxHeight) {
          parts.push({ ...node, content: [{ ...item, content: piece }] });
          piece = [];
        }
        piece.push(child);
      }
      if (piece.length) parts.push({ ...node, content: [{ ...item, content: piece }] });
      continue;
    }
    current.push(item);
  }
  flush();
  return parts.length ? parts : [node];
}

function splitTableNode(node: LayoutNode, maxHeight: number, measure: Measurer): LayoutNode[] {
  const rows = node.content ?? [];
  if (rows.length <= 1) return [node];
  const header = rows[0];
  const body = rows.slice(1);
  const parts: LayoutNode[] = [];
  let current: LayoutNode[] = [];
  const flush = () => {
    if (current.length) parts.push({ type: 'table', content: [{ ...header }, ...current] });
    current = [];
  };
  for (const row of body) {
    const candidate = { type: 'table', content: [{ ...header }, ...current, row] };
    if (current.length && measure(candidate) > maxHeight) flush();
    current.push(row);
  }
  flush();
  return parts.length ? parts : [node];
}

function splitEduNode(node: LayoutNode, maxHeight: number, measure: Measurer): LayoutNode[] {
  const body = node.content ?? [];
  if (!body.length) return [node];
  /* Measure the box with its body removed: the real padding/border/title
     chrome must be repeated on every fragment. A percentage estimate used to
     under-reserve it and could overflow the next page. */
  const chrome = measure({ ...node, content: [] });
  const bodyMax = maxHeight - chrome;
  if (bodyMax <= 24) return [node];
  const fragments: LayoutNode[] = [];
  for (const child of body) {
    if (child.type === 'paragraph') fragments.push(...splitParagraphNode(child, bodyMax, measure));
    else fragments.push(child);
  }
  if (fragments.length <= 1) return [node];
  const parts: LayoutNode[] = [];
  let current: LayoutNode[] = [];
  const flush = () => {
    if (current.length) parts.push({ ...node, content: current });
    current = [];
  };
  for (const fragment of fragments) {
    const candidate = { ...node, content: [...current, fragment] };
    if (current.length && measure(candidate) > maxHeight) flush();
    current.push(fragment);
  }
  flush();
  return parts.length ? parts : [node];
}

function splitNode(node: LayoutNode, maxHeight: number, measure: Measurer): LayoutNode[] {
  if (measure(node) <= maxHeight + 2) return [node];
  switch (node.type) {
    case 'paragraph':
      return splitParagraphNode(node, maxHeight, measure);
    case 'bulletList':
    case 'orderedList':
      return splitListNode(node, maxHeight, measure);
    case 'table':
      return splitTableNode(node, maxHeight, measure);
    case 'keyTermBlock':
    case 'calloutBlock':
    case 'exampleBlock':
    case 'questionBlock':
      return splitEduNode(node, maxHeight, measure);
    default:
      return [node];
  }
}

/** Smallest readable fragment the splitter can place on a partially filled
 *  page. Used only to avoid leaving a big gap when the remainder can actually
 *  take a safe fragment (for example one line of a paragraph or list item). */
function minFragmentHeight(node: LayoutNode, measure: Measurer, linePx: number): number {
  const h = measure(node);
  switch (node.type) {
    case 'paragraph':
      return Math.min(h, linePx);
    case 'bulletList':
    case 'orderedList':
      return Math.min(h, linePx + 12);
    case 'table': {
      const rows = node.content ?? [];
      if (rows.length <= 1) return h;
      return Math.min(h, measure({ type: 'table', content: [rows[0], rows[1]] }));
    }
    case 'keyTermBlock':
    case 'calloutBlock':
    case 'exampleBlock':
      return Math.min(h, measure({ ...node, content: [] }) + linePx);
    case 'questionBlock':
      return Math.min(h, measure({ ...node, content: [] }) + linePx);
    default:
      return h;
  }
}

/** How much of the block after a heading must fit on the same page. Only a
 *  readable fragment is required; the packer can split the rest. */
function headingKeepHeight(node: LayoutNode, measure: Measurer, linePx: number): number {
  const h = measure(node);
  switch (node.type) {
    case 'paragraph':
      return Math.min(h, linePx * 2.1);
    case 'bulletList':
    case 'orderedList':
      return Math.min(h, linePx * 2.1 + 4);
    case 'table':
      return Math.min(h, linePx * 2.1 + 40);
    case 'keyTermBlock':
    case 'calloutBlock':
    case 'exampleBlock':
      return Math.min(h, linePx * 2.1 + 80);
    case 'questionBlock':
      return Math.min(h, linePx * 2.1 + 110);
    default:
      return h;
  }
}

/** pack pre-measured nodes into pages at safe block boundaries */
export function packPages(
  nodes: LayoutNode[],
  measure: Measurer,
  usableHeight: number,
  maxPages = MAX_PAGES,
  linePx = 32,
): {
  pages: LayoutNode[][];
  warnings: LayoutWarning[];
} {
  const pages: LayoutNode[][] = [[]];
  const heights: number[] = [0];
  const warnings: LayoutWarning[] = [];
  let index = 0;
  const current = () => pages[index];
  const newPage = () => {
    if (!current().length) return;
    index += 1;
    pages.push([]);
    heights.push(0);
  };
  const add = (node: LayoutNode, h: number) => {
    current().push(node);
    heights[index] += h;
  };
  const addParts = (parts: LayoutNode[]) => {
    const addOne = (part: LayoutNode, depth = 0) => {
      const ph = measure(part);
      const remaining = usableHeight - heights[index];
      const needsFullSplit = ph > usableHeight + 2;
      const needsFillSplit =
        current().length > 0 &&
        heights[index] + ph > usableHeight + 2 &&
        remaining + 2 >= minFragmentHeight(part, measure, linePx);
      if ((needsFullSplit || needsFillSplit) && depth < 8) {
        const sub = splitNode(part, needsFullSplit ? usableHeight : remaining, measure);
        if (sub.length > 1) {
          for (const piece of sub) addOne(piece, depth + 1);
          return;
        }
      }
      if (ph > usableHeight + 2) {
        warnings.push({ code: 'oversized_block', message: 'یک بلوک بلندتر از یک صفحهٔ A4 است و در صفحهٔ مستقل قرار گرفت.' });
      }
      if (heights[index] + ph > usableHeight + 2 && current().length) newPage();
      add(part, ph);
    };
    for (const part of parts) addOne(part);
  };

  /* A page should end only when less than about one line of room remains (or
     the next block is atomic). The old fixed 32% reserve was the direct cause
     of the large empty bottoms. */
  const minSplit = Math.max(24, linePx * 1.15);

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type === 'pageBreak') {
      if (current().length) newPage();
      continue;
    }
    const h = measure(node);

    /* keep a heading with a readable fragment of the block that follows it */
    if (node.type === 'heading' && current().length) {
      const next = nodes.slice(i + 1).find((n) => n.type !== 'pageBreak');
      if (next) {
        const keep = headingKeepHeight(next, measure, linePx);
        if (heights[index] + h + keep > usableHeight + 2) newPage();
      }
    }

    if (heights[index] + h <= usableHeight + 2) {
      add(node, h);
      continue;
    }

    if (current().length) {
      const remaining = usableHeight - heights[index];
      if (remaining + 2 >= minSplit) {
        const parts = splitNode(node, remaining, measure);
        if (parts.length > 1) {
          const firstH = measure(parts[0]);
          if (firstH <= remaining + 2) {
            add(parts[0], firstH);
            addParts(parts.slice(1));
          } else {
            newPage();
            addParts(parts);
          }
          continue;
        }
      }
      newPage();
    }

    if (h <= usableHeight + 2) {
      add(node, h);
      continue;
    }

    const parts = splitNode(node, usableHeight, measure);
    if (parts.length <= 1) {
      add(node, h);
      warnings.push({ code: 'oversized_block', message: 'یک بلوک بلندتر از یک صفحهٔ A4 است و در صفحهٔ مستقل قرار گرفت.' });
    } else {
      addParts(parts);
    }
  }

  while (pages.length > 1 && !pages[pages.length - 1].length) pages.pop();

  if (pages.length > maxPages) {
    const hidden = pages.splice(maxPages);
    let count = 0;
    for (const p of hidden) count += p.length;
    warnings.push({
      code: 'page_limit',
      message: `تعداد صفحات از سقف ${maxPages} بیشتر شد (${count} بلوک باقی‌مانده). متن را کوتاه‌تر کنید یا اندازهٔ قلم را کم کنید.`,
    });
    pages[maxPages - 1].push({
      type: 'paragraph',
      content: [{ type: 'text', text: '… ادامهٔ محتوا به دلیل محدودیت تعداد صفحات نمایش داده نشد.' }],
    });
  }

  return { pages, warnings };
}

/**
 * Block-granular column packing (Phase 4.4). The generated doc is measured at
 * the REAL column width; blocks fill the right-most column first (CSS multicol
 * RTL order) and move whole to the next column, so a structured component is
 * never split across a column boundary. An oversized block is kept whole.
 */
function packColumns(
  nodes: LayoutNode[],
  measure: Measurer,
  columnHeight: number,
  columnCount: number,
  maxPages: number,
  linePx: number,
): { pages: LayoutNode[][]; warnings: LayoutWarning[] } {
  const pages: LayoutNode[][] = [[]];
  const warnings: LayoutWarning[] = [];
  let page = 0;
  let col = 0;
  let used = 0;
  let colItems = 0;

  const current = () => pages[page];
  const newPage = () => {
    page += 1;
    col = 0;
    used = 0;
    colItems = 0;
    pages.push([]);
  };
  const nextColumn = () => {
    if (col + 1 < columnCount) {
      col += 1;
    } else {
      newPage();
      return;
    }
    used = 0;
    colItems = 0;
  };

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type === 'pageBreak') {
      if (current().length) newPage();
      continue;
    }
    const h = measure(node);

    /* keep a heading with a readable fragment of the block that follows it */
    if (node.type === 'heading' && colItems > 0) {
      const next = nodes.slice(i + 1).find((n) => n.type !== 'pageBreak');
      if (next) {
        const keep = headingKeepHeight(next, measure, linePx);
        if (used + h + keep > columnHeight + 2) nextColumn();
      }
    }

    const oversized = h > columnHeight + 2;
    if ((used + h > columnHeight + 2 || oversized) && colItems > 0) nextColumn();
    if (oversized) {
      warnings.push({ code: 'oversized_block', message: 'یک بلوک بلندتر از یک ستون است و در ستون مستقل قرار گرفت.' });
    }

    current().push(node);
    colItems += 1;
    used = oversized ? columnHeight : used + h;
    if (used >= columnHeight - 2) {
      nextColumn();
    }
  }

  while (pages.length > 1 && !pages[pages.length - 1].length) pages.pop();

  if (pages.length > maxPages) {
    const hidden = pages.splice(maxPages);
    let count = 0;
    for (const p of hidden) count += p.length;
    warnings.push({
      code: 'page_limit',
      message: `تعداد صفحات از سقف ${maxPages} بیشتر شد (${count} بلوک باقی‌مانده). متن را کوتاه‌تر کنید یا اندازهٔ قلم را کم کنید.`,
    });
    pages[maxPages - 1].push({
      type: 'paragraph',
      content: [{ type: 'text', text: '… ادامهٔ محتوا به دلیل محدودیت تعداد صفحات نمایش داده نشد.' }],
    });
  }

  return { pages, warnings };
}

/**
 * Measure the generated doc with the note's real design and return the
 * paginated doc + page heights. Runs synchronously (the caller can await
 * `document.fonts.ready` first for exact metrics).
 */
export function paginateAiDoc(
  doc: Record<string, unknown>,
  options: LayoutOptions = {},
): LayoutResult {
  if (typeof document === 'undefined') {
    const nodes = Array.isArray(doc.content) ? (doc.content as LayoutNode[]) : [];
    return {
      doc: { ...doc, type: 'doc', content: nodes },
      pageCount: 1,
      pageHeights: [0],
      warnings: [{ code: 'oversized_block', message: 'اندازه‌گیری چیدمان در این محیط پشتیبانی نمی‌شود.' }],
    };
  }

  /* Server/studio page breaks are LAYOUT, not content: `auto` marks them so a
     new font size/page kind can re-pack the whole lesson instead of being
     stuck with the previous pagination. An explicit user break (no auto)
     remains a hard page boundary. */
  const nodes = (Array.isArray(doc.content) ? (doc.content as LayoutNode[]) : []).filter((n) => {
    if (!n?.type) return false;
    const auto = n.type === 'pageBreak' && (n.attrs as Record<string, unknown> | undefined)?.auto === true;
    return !auto;
  }).map(n => {
    // Static renderHTML supplies the label. Persist it so the editable title
    // has exactly the same text and height even after the first save.
    if (n.type !== 'calloutBlock' || n.attrs?.title) return n;
    const label = CALLOUT_KINDS[(n.attrs?.kind ?? 'important') as CalloutKind]?.label;
    return label ? { ...n, attrs: { ...n.attrs, title: label } } : n;
  });
  const kind = options.pageKind ?? 'framed';
  const bounds = pageContentBounds(kind);
  /* Phase 4.4 — honour the selected PageLayout. With no layout we keep the
     legacy A4 box byte-for-byte; with a layout we measure at the resolved
     writable width and use the real writable height (or the column height). */
  const geom = resolvePageGeometry(options.design, kind);
  const hasLayout = Boolean(options.design?.layout);
  const columnCount = hasLayout && pageKindSupportsColumns(kind) ? geom.columns.count : 1;
  const contentWidth = hasLayout
    ? Math.max(80, columnCount > 1 ? geom.columns.columnWidthPx : geom.writable.width)
    : bounds.width;
  const contentHeight = hasLayout ? Math.max(80, geom.writable.height) : bounds.height;
  const host = makeHost(options.design, contentWidth);
  const typography = resolveNoteTypography(options.design);
  const linePx = typography.fontSize * typography.lineHeight;
  const cache = new Map<string, number>();
  const measure: Measurer = (node) => {
    const key = JSON.stringify(node);
    const cached = cache.get(key);
    if (cached !== undefined) return cached;
    const html = htmlOf(node);
    let h: number;
    if (!html) {
      h = linePx + 10;
    } else {
      host.innerHTML = html;
      /* the host is `display:flow-root`, so its height CONTAINS the child's
         real top/bottom margins (they cannot collapse through the host).
         Measuring the host — not the child's border box — is what makes the
         design's paragraph/heading spacing part of the page budget. */
      h = host.getBoundingClientRect().height;
    }
    host.innerHTML = '';
    cache.set(key, h);
    return h;
  };

  try {
    const { pages, warnings } =
      columnCount > 1
        ? packColumns(nodes, measure, contentHeight, columnCount, options.maxPages ?? MAX_PAGES, linePx)
        : packPages(nodes, measure, contentHeight, options.maxPages ?? MAX_PAGES, linePx);

    /* re-measure each completed page to prove it fits (a page is never
       silently clipped in the preview) */
    const pageHeights: number[] = [];
    pages.forEach((page, idx) => {
      let h = 0;
      for (const node of page) h += measure(node);
      pageHeights.push(Math.round(h));
      if (h > contentHeight * columnCount + 2) {
        warnings.push({ code: 'oversized_block', message: `صفحهٔ ${idx + 1} از محدودهٔ چاپی بلندتر است.` });
      }
    });

    const content: LayoutNode[] = [];
    pages.forEach((page, idx) => {
      if (idx > 0) {
        content.push({
          type: 'pageBreak',
          /* the same page model the editor stores: a pid plus the kind of
             the page that starts after the break (blank/notebook must not
             silently revert to a framed sheet) */
          attrs: { pid: `p${idx + 1}`, auto: true, kind: options.pageKind ?? 'framed' },
        });
      }
      content.push(...page);
    });
    if (!content.length) content.push({ type: 'paragraph' });

    return {
      doc: { ...doc, type: 'doc', content },
      pageCount: pages.length,
      pageHeights,
      warnings,
    };
  } finally {
    host.parentElement?.remove();
  }
}
