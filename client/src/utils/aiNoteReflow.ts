/* ════════════════════════════════════════════════════════════════════════
   AI NOTE REFLOW — real-DOM A4 packing for generated drafts (no studio).

   The server already paginates with a conservative metric model. This module
   is the FINAL layout judge in the browser: it renders every top-level block
   with the same TipTap HTML projection and page typography as the editor,
   measures its actual height in a 730px framed A4 content box, and re-packs
   the pages.

   Why a browser pass:
     · Persian word wrapping is font-dependent; a characters-per-line
       heuristic can be 20–30% wrong and leave every sheet at ~70% capacity.
     · Educational blocks have title/padding/border chrome that is easy to
       underestimate server-side.
     · Capability-aware splitting fills the remaining space of a page instead
       of moving a whole paragraph/list/table/box to the next page at a fixed
       "32% left" threshold.

   Only safe boundaries are split: paragraphs at sentence/word boundaries,
   lists at items, tables at body rows (header repeated), and educational
   blocks at body paragraphs. Headings stay with at least two readable lines
   of the following block. Nothing is dropped; an oversized atomic block is
   placed alone and reported.
   ════════════════════════════════════════════════════════════════════════ */

import { docJsonToHtml } from './staticSchema';
import { pageContentBounds } from '@/editor/pageCapacity';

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

export interface ReflowOptions {
  fontSize?: number;
  lineHeight?: number;
  pageKind?: 'framed' | 'blank' | 'notebook';
  maxPages?: number;
}

const MAX_PAGES = 200;
const EPSILON = 2;

function inlineText(nodes: LayoutNode[]): string {
  let out = '';
  for (const n of nodes) {
    if (n.type === 'text') out += n.text ?? '';
    else if (n.content) out += inlineText(n.content);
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

function paragraphFrom(node: LayoutNode, start: number, end: number): LayoutNode {
  const inline = flattenInline(node.content ?? []);
  const content = sliceInline(inline, start, end);
  return {
    type: 'paragraph',
    ...(node.attrs ? { attrs: { ...node.attrs } } : {}),
    content: content.length ? content : [{ type: 'text', text: ' ' }],
  };
}

type Measurer = (node: LayoutNode) => number;

function htmlOf(node: LayoutNode): string {
  return docJsonToHtml({ type: 'doc', content: [node as unknown as Record<string, unknown>] });
}

function splitParagraphNode(node: LayoutNode, maxHeight: number, measure: Measurer): LayoutNode[] {
  const text = inlineText(node.content ?? []);
  if (!text.trim()) return [node];
  const currentHeight = measure(node);
  const firstTarget = Math.max(20, Math.floor(text.length * (maxHeight / Math.max(1, currentHeight)) * 0.92));
  const end = firstChunkEnd(text, firstTarget);
  if (end >= text.length) return [node];

  /* One safe fragment for the room we have, then keep the rest together. The
     packer recursively splits the remainder at full-page boundaries; emitting
     every sentence as its own paragraph made a single 650-character paragraph
     look like eight one-line paragraphs. */
  return [paragraphFrom(node, 0, end), paragraphFrom(node, end, text.length)];
}

function splitListNode(node: LayoutNode, maxHeight: number, measure: Measurer): LayoutNode[] {
  const items = node.content ?? [];
  if (items.length <= 1) {
    const item = items[0];
    if (!item) return [node];
    const out: LayoutNode[] = [];
    for (const child of item.content ?? []) {
      if (child.type === 'paragraph') {
        for (const p of splitParagraphNode(child, Math.max(28, maxHeight - 12), measure)) {
          out.push({ ...node, content: [{ ...item, content: [p] }] });
        }
      } else {
        out.push({ ...node, content: [{ ...item, content: [child] }] });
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
  if (!body.length) return [node];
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
  /* Measure the box with its body removed: this is the exact chrome (padding,
     border, title) that every fragment must repeat. The old estimate (28% of
     the block height) under-reserved it and could overflow the page. */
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
  if (measure(node) <= maxHeight + EPSILON) return [node];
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

/** Smallest readable fragment the splitter can put on a partly filled page. */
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
    case 'questionBlock':
      return Math.min(h, measure({ ...node, content: [] }) + linePx);
    default:
      return h;
  }
}

/** How much of the block after a heading must fit on the same page. We only
 *  need a readable fragment, not the whole block; the packer can split the
 *  fragment further. */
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

interface PackResult {
  pages: LayoutNode[][];
  warnings: LayoutWarning[];
  boundaries: Array<LayoutNode | undefined>;
}

/** Pack pre-measured nodes into pages at safe block boundaries. */
export function packPages(
  nodes: LayoutNode[],
  measure: Measurer,
  usableHeight: number,
  linePx: number,
  maxPages = MAX_PAGES,
): PackResult {
  const pages: LayoutNode[][] = [[]];
  const heights: number[] = [0];
  const boundaries: Array<LayoutNode | undefined> = [undefined];
  const warnings: LayoutWarning[] = [];
  let index = 0;
  const current = () => pages[index];
  const newPage = (explicitBreak?: LayoutNode) => {
    if (!current().length) return;
    index += 1;
    pages.push([]);
    heights.push(0);
    boundaries.push(explicitBreak);
  };
  const add = (node: LayoutNode, h: number) => {
    current().push(node);
    heights[index] += h;
  };
  const addParts = (parts: LayoutNode[]) => {
    const addOne = (part: LayoutNode, depth = 0) => {
      const ph = measure(part);
      const remaining = usableHeight - heights[index];
      const needsFullSplit = ph > usableHeight + EPSILON;
      const needsFillSplit =
        current().length > 0 &&
        heights[index] + ph > usableHeight + EPSILON &&
        remaining + EPSILON >= minFragmentHeight(part, measure, linePx);
      if ((needsFullSplit || needsFillSplit) && depth < 8) {
        const sub = splitNode(part, needsFullSplit ? usableHeight : remaining, measure);
        if (sub.length > 1) {
          for (const piece of sub) addOne(piece, depth + 1);
          return;
        }
      }
      if (ph > usableHeight + EPSILON) {
        warnings.push({ code: 'oversized_block', message: 'یک بلوک بلندتر از یک صفحهٔ A4 است و در صفحهٔ مستقل قرار گرفت.' });
      }
      if (heights[index] + ph > usableHeight + EPSILON && current().length) newPage();
      add(part, ph);
    };
    for (const part of parts) addOne(part);
  };

  /* A page should end only when less than ~one line of usable room remains
     (or the next block is atomic). The old fixed 32% reserve was the direct
     cause of the large empty bottoms. */
  const minSplit = Math.max(24, linePx * 1.15);

  for (let i = 0; i < nodes.length; i += 1) {
    const node = nodes[i];
    if (node.type === 'pageBreak') {
      if (current().length) newPage(node);
      continue;
    }
    const h = measure(node);

    if (node.type === 'heading' && current().length) {
      const next = nodes.slice(i + 1).find((n) => n.type !== 'pageBreak');
      if (next) {
        const keep = headingKeepHeight(next, measure, linePx);
        if (heights[index] + h + keep > usableHeight + EPSILON) newPage();
      }
    }

    if (heights[index] + h <= usableHeight + EPSILON) {
      add(node, h);
      continue;
    }

    if (current().length) {
      const remaining = usableHeight - heights[index];
      if (remaining + EPSILON >= minSplit) {
        const parts = splitNode(node, remaining, measure);
        if (parts.length > 1) {
          const firstH = measure(parts[0]);
          if (firstH <= remaining + EPSILON) {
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

    if (h <= usableHeight + EPSILON) {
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

  while (pages.length > 1 && !pages[pages.length - 1].length) {
    pages.pop();
    heights.pop();
    boundaries.pop();
  }

  if (pages.length > maxPages) {
    const hidden = pages.splice(maxPages);
    boundaries.splice(maxPages);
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

  return { pages, warnings, boundaries };
}

function makeHost(width: number, fontSize: number, lineHeight: number): HTMLDivElement {
  const host = document.createElement('div');
  host.className = 'ProseMirror';
  host.setAttribute('aria-hidden', 'true');
  host.style.cssText = [
    'position:fixed',
    'left:-100000px',
    'top:0',
    'visibility:hidden',
    'pointer-events:none',
    'z-index:-1',
    'direction:rtl',
    'display:flow-root',
    `width:${width}px`,
    'min-height:0',
    'box-sizing:border-box',
    `font-size:${fontSize}px`,
    `line-height:${lineHeight}`,
    'margin:0',
    'padding:0',
  ].join(';');
  document.body.appendChild(host);
  return host;
}

/**
 * Measure the generated doc with the note's real typography and return a
 * re-paginated doc + page heights. The caller should await
 * `document.fonts.ready` before calling so the first pass is exact.
 */
export function paginateAiDoc(
  doc: Record<string, unknown>,
  options: ReflowOptions = {},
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

  const fontSize = options.fontSize ?? 16;
  const lineHeight = options.lineHeight ?? 2;
  const linePx = fontSize * lineHeight;
  const nodes = (Array.isArray(doc.content) ? (doc.content as LayoutNode[]) : []).filter((n) => {
    if (!n?.type) return false;
    const auto = n.type === 'pageBreak' && (n.attrs as Record<string, unknown> | undefined)?.auto === true;
    return !auto;
  });
  const bounds = pageContentBounds(options.pageKind ?? 'framed');
  const host = makeHost(bounds.width, fontSize, lineHeight);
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
      h = host.getBoundingClientRect().height;
    }
    host.innerHTML = '';
    cache.set(key, h);
    return h;
  };

  try {
    const { pages, warnings, boundaries } = packPages(
      nodes,
      measure,
      bounds.height,
      linePx,
      options.maxPages ?? MAX_PAGES,
    );

    const pageHeights: number[] = [];
    pages.forEach((page, idx) => {
      let h = 0;
      for (const node of page) h += measure(node);
      pageHeights.push(Math.round(h));
      if (h > bounds.height + EPSILON) {
        warnings.push({ code: 'oversized_block', message: `صفحهٔ ${idx + 1} از محدودهٔ چاپی A4 بلندتر است.` });
      }
    });

    const content: LayoutNode[] = [];
    const usedPids = new Set<string>(['p1']);
    const explicitPids = new Set<string>();
    for (const boundary of boundaries) {
      const pid = boundary?.attrs?.pid;
      if (typeof pid === 'string' && pid) explicitPids.add(pid);
    }
    let autoPid = 1;
    const nextPid = () => {
      while (true) {
        autoPid += 1;
        const candidate = `p${autoPid}`;
        if (!usedPids.has(candidate) && !explicitPids.has(candidate)) {
          usedPids.add(candidate);
          return candidate;
        }
      }
    };

    pages.forEach((page, idx) => {
      if (idx > 0) {
        const sourceBreak = boundaries[idx];
        const sourceAttrs = (sourceBreak?.attrs ?? {}) as Record<string, unknown>;
        let pid = typeof sourceAttrs.pid === 'string' && sourceAttrs.pid ? sourceAttrs.pid : '';
        if (!pid || usedPids.has(pid)) pid = nextPid();
        else usedPids.add(pid);
        content.push({
          type: 'pageBreak',
          attrs: {
            ...sourceAttrs,
            pid,
            kind: typeof sourceAttrs.kind === 'string' ? sourceAttrs.kind : (options.pageKind ?? 'framed'),
            ...(sourceBreak ? {} : { auto: true }),
          },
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
    host.remove();
  }
}
