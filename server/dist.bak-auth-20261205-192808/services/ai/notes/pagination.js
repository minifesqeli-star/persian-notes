/* ════════════════════════════════════════════════════════════════════════
   AI NOTE PAGINATION — A4 layout planning for generated documents.

   WHY THIS EXISTS
   The generator used to emit ONE flowing TipTap doc. The editor runs in
   `manualFixedPage` mode, where a page exists only between `pageBreak`
   nodes. A flowing doc therefore became exactly one A4 sheet and every
   block after the first ~1000px was clipped. This module keeps the existing
   page model (the SAME `pageBreak` separators, page ids and A4 geometry as
   `client/src/utils/docPages.ts` + `client/src/editor/pageCapacity.ts`) but
   inserts the separators before the document is handed to the editor.

   Two layers of measurement exist on purpose:
     • this server-side planner is a CONSERVATIVE fallback (no DOM/font
       metrics available in Node), and
     • the client re-runs the same pack with real rendered heights
       (`client/src/utils/aiNoteLayout.ts`) before preview + approval.

   The planner is bounded (maxPages) and never deletes scientific content:
   an unsplittable block that is taller than a page is placed on its own
   page and reported as a warning instead of being silently clipped.
   ════════════════════════════════════════════════════════════════════════ */
/** A4 @96dpi — identical to the editor/PDF geometry */
export const A4_W_PX = 794;
import { estimateTreeDiagramHeight, normalizeTreeDiagram } from '../../treeDiagram/model.js';
export const A4_H_PX = 1123;
/** framed sheet padding (.page-paper) — client FRAMED_PADDING */
export const FRAMED_PADDING = { top: 30, right: 32, bottom: 30, left: 32 };
/** writable area of a framed A4 sheet */
export const USABLE = {
    width: A4_W_PX - FRAMED_PADDING.left - FRAMED_PADDING.right,
    height: A4_H_PX - FRAMED_PADDING.top - FRAMED_PADDING.bottom,
};
const DEFAULT_FONT_SIZE = 16;
/* The editor defaults to line-height 2 (Settings → editor). 1.95 was the old
 * design-studio default and made every text line 0.8px shorter than the sheet
 * the server is planning for. */
const DEFAULT_LINE_HEIGHT = 2;
const EPSILON = 2;
/** One A4 text line at the configured size. Used by the fill policy. */
function lineHeightPx(opts) {
    return opts.fontSize * opts.lineHeight;
}
/* ── text metrics ─────────────────────────────────────────────────────── */
/* Measured against real Vazirmatn/Sahel rendering (16px, 730px column):
 * a normal Persian character averages ≈0.46em, a space ≈0.26em. The old
 * model assumed 0.58em AND ignored word wrapping, so a 320px paragraph was
 * estimated as 5 lines where the browser renders 4 and the packer left more
 * than a quarter of every sheet empty. Widths stay deliberately a little
 * generous (0.48em) so this server pass remains a safe fallback. */
const AVG_PERSIAN_EM = 0.48;
const SPACE_EM = 0.26;
const MIN_WORD_EM = 0.34;
/** Zero-width marks and Persian diacritics do not consume horizontal space. */
function stripZeroWidth(text) {
    return text
        .replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')
        .replace(/[\u064B-\u065F\u0670]/g, '');
}
function charEm(ch) {
    if (/\s/u.test(ch))
        return SPACE_EM;
    /* Persian/Arabic letters */
    if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/u.test(ch))
        return AVG_PERSIAN_EM;
    /* digits and Latin words are slightly wider, punctuation is narrower */
    if (/[0-9\u06F0-\u06F9]/u.test(ch))
        return 0.53;
    if (/[A-Za-z]/u.test(ch))
        return 0.52;
    if (/[.,:;!?()\[\]{}\-–—…«»"'،؛؟]/u.test(ch))
        return 0.30;
    return 0.50;
}
function wordWidth(word, fontSize) {
    let em = 0;
    for (const ch of stripZeroWidth(word))
        em += charEm(ch);
    return Math.max(fontSize * MIN_WORD_EM, em * fontSize);
}
/** Word-aware line count. This mirrors how the browser breaks Persian text
 *  (at spaces) far better than `ceil(chars / fixedCapacity)`: short paragraphs
 *  stay one line and long ones do not get an extra phantom line. */
function textLines(text, width, fontSize) {
    if (!text.trim())
        return 1;
    const space = fontSize * SPACE_EM;
    let total = 0;
    for (const paragraph of text.split(/\n+/)) {
        const words = paragraph.trim().split(/\s+/u).filter(Boolean);
        if (!words.length) {
            total += 1;
            continue;
        }
        let used = 0;
        let lines = 1;
        for (const word of words) {
            const w = wordWidth(word, fontSize);
            if (used > 0 && used + space + w <= width + 0.01) {
                used += space + w;
                continue;
            }
            if (used > 0) {
                lines += 1;
                used = 0;
            }
            if (w <= width + 0.01) {
                used = w;
                continue;
            }
            /* a single unbroken token wider than the column still consumes lines */
            lines += Math.ceil(w / width) - 1;
            used = w % width;
            if (used < fontSize * MIN_WORD_EM)
                used = 0;
        }
        total += lines;
    }
    return Math.max(1, total);
}
/** Conservative character budget for one line — used only to pick safe split
 *  chunks, never to estimate rendered height. */
function charsPerLine(width, fontSize) {
    return Math.max(14, Math.floor(width / (fontSize * 0.50)));
}
function textOf(node) {
    const parts = [];
    const walk = (n) => {
        if (n.type === 'text' && typeof n.text === 'string')
            parts.push(n.text);
        for (const child of n.content ?? [])
            walk(child);
    };
    walk(node);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}
function attrText(node, keys) {
    const out = [];
    for (const key of keys) {
        const v = node.attrs?.[key];
        if (typeof v === 'string' && v.trim())
            out.push(v.trim());
    }
    return out.join(' ');
}
/* ── block height model ───────────────────────────────────────────────── */
/** CSS metrics from `.ProseMirror h1/h2/h3` in index.css, expressed in em of
 *  the heading's own font size so custom text sizes scale correctly. */
function headingMetrics(level) {
    if (level <= 1)
        return { sizeEm: 1.8, lineEm: 1.15, beforeEm: 1, afterEm: 0.4, paddingEm: 0 };
    if (level === 2)
        return { sizeEm: 1.35, lineEm: 1.25, beforeEm: 1, afterEm: 0.4, paddingEm: 0.3 };
    return { sizeEm: 1.15, lineEm: 0, beforeEm: 1, afterEm: 0.4, paddingEm: 0 };
}
/** estimated rendered height of a top-level node, including CSS margins */
export function estimateNodeHeight(node, options = {}) {
    const fontSize = options.fontSize ?? DEFAULT_FONT_SIZE;
    const lineHeight = options.lineHeight ?? DEFAULT_LINE_HEIGHT;
    const width = options.usableWidth ?? USABLE.width;
    const line = fontSize * lineHeight;
    switch (node.type) {
        case 'heading': {
            const level = Number(node.attrs?.level ?? 1);
            const m = headingMetrics(level);
            const size = fontSize * m.sizeEm;
            const headingLine = size * (m.lineEm || lineHeight);
            return (textLines(textOf(node), width, size) * headingLine +
                size * m.beforeEm +
                size * m.afterEm +
                size * m.paddingEm);
        }
        case 'paragraph':
            return textLines(textOf(node), width, fontSize) * line + 10;
        case 'bulletList':
        case 'orderedList': {
            const items = node.content ?? [];
            let h = 8;
            for (const item of items) {
                h += textLines(textOf(item), width - 28, fontSize) * line + 4;
            }
            return h + 4;
        }
        case 'table': {
            const rows = node.content ?? [];
            if (!rows.length)
                return line;
            const cols = Math.max(1, (rows[0].content ?? []).length);
            const cellWidth = Math.max(60, (width - cols * 12) / cols);
            let h = 8;
            rows.forEach((row, index) => {
                const cells = row.content ?? [];
                const rowLines = Math.max(1, ...cells.map((cell) => textLines(textOf(cell), cellWidth, (index === 0 ? fontSize * 0.9 : fontSize) - 1)));
                /* 8px cell padding on both sides + the cell's own paragraph line */
                h += rowLines * line + 16 + (index === 0 ? 2 : 0);
            });
            return h;
        }
        case 'keyTermBlock':
        case 'calloutBlock':
        case 'exampleBlock': {
            const body = textOf(node);
            /* keyTerm/callout/example chrome: 0.6em block margins + 0.6em padding
               + 0.9em title line + 0.3em title gap + 3px border ≈ 105px at 16px;
               76px is the non-body part of that measurement. */
            const chrome = 76;
            return chrome + textLines(body, width - 38, fontSize) * line;
        }
        case 'questionBlock': {
            const q = attrText(node, ['question']);
            const a = textOf(node);
            /* question title + question text + body (same chrome, one extra title) */
            return 106 + textLines(q, width - 38, fontSize) * line + textLines(a, width - 38, fontSize) * line;
        }
        case 'formulaBlock':
            return Math.max(58, line * 2 + 24);
        case 'treeDiagram':
            return estimateTreeDiagramHeight(normalizeTreeDiagram(node.attrs?.data), width);
        case 'pageBreak':
            return 0;
        default:
            /* unknown blocks are rejected by validateGeneratedDoc before this
               point; treating them as text is the least destructive fallback */
            return textLines(textOf(node), width, fontSize) * line + 8;
    }
}
/* ── safe splitting ───────────────────────────────────────────────────── */
function sliceInline(nodes, start, end) {
    const out = [];
    let offset = 0;
    for (const node of nodes) {
        const text = typeof node.text === 'string' ? node.text : '';
        const nodeStart = offset;
        const nodeEnd = offset + text.length;
        offset = nodeEnd;
        if (nodeEnd <= start || nodeStart >= end)
            continue;
        const from = Math.max(0, start - nodeStart);
        const to = Math.min(text.length, end - nodeStart);
        if (to <= from)
            continue;
        const copy = { ...node, text: text.slice(from, to) };
        if (!copy.text)
            delete copy.text;
        out.push(copy);
    }
    return out;
}
function inlineText(nodes) {
    let out = '';
    for (const n of nodes) {
        if (n.type === 'text')
            out += n.text ?? '';
        else if (n.content)
            out += inlineText(n.content);
    }
    return out;
}
function rebuildInline(source, chunk, cursor) {
    const plain = inlineText(source);
    if (plain === chunk)
        return source.map((n) => ({ ...n }));
    let index = plain.indexOf(chunk, Math.max(0, cursor.value - 24));
    if (index < 0)
        index = plain.indexOf(chunk);
    if (index < 0)
        return chunk ? [{ type: 'text', text: chunk }] : [];
    cursor.value = index + chunk.length;
    const inline = source.flatMap((n) => (n.type === 'text' ? [n] : n.content ?? []));
    const sliced = sliceInline(inline, index, index + chunk.length);
    return sliced.length ? sliced : [{ type: 'text', text: chunk }];
}
function paragraphParts(node, maxHeight, o) {
    const text = textOf(node);
    const line = lineHeightPx(o);
    const linesThatFit = Math.max(1, Math.floor((maxHeight - 10) / line));
    /* 0.92 leaves room for word-wrap waste and a changed font metric */
    const maxChars = Math.max(24, Math.floor(linesThatFit * charsPerLine(o.usableWidth, o.fontSize) * 0.92));
    if (text.length <= maxChars)
        return [node];
    /* Take only ONE safe chunk for the remaining space, then keep the rest as a
       single paragraph. The packer will split that remainder at full-page
       boundaries if needed. Returning every sentence as its own paragraph here
       used to fragment a 650-character paragraph into eight one-line paragraphs
       and destroy the reading flow. */
    let end = Math.min(text.length, maxChars);
    if (end < text.length) {
        const window = text.slice(0, end);
        const sentence = Math.max(window.lastIndexOf('. '), window.lastIndexOf('؟ '), window.lastIndexOf('! '), window.lastIndexOf('؛ '), window.lastIndexOf('\n'));
        const word = window.lastIndexOf(' ');
        const boundary = sentence >= Math.max(16, maxChars * 0.45) ? sentence + 1 : word;
        if (boundary >= Math.max(16, maxChars * 0.35))
            end = boundary + (boundary === word ? 0 : 1);
    }
    if (end <= 0)
        end = Math.min(text.length, maxChars);
    const first = text.slice(0, end);
    const rest = text.slice(end);
    if (!rest)
        return [node];
    const firstContent = rebuildInline(node.content ?? [], first, { value: 0 });
    const restContent = rebuildInline(node.content ?? [], rest, { value: first.length });
    return [
        { type: 'paragraph', ...(node.attrs ? { attrs: { ...node.attrs } } : {}), content: firstContent },
        { type: 'paragraph', ...(node.attrs ? { attrs: { ...node.attrs } } : {}), content: restContent },
    ];
}
function listParts(node, maxHeight, o) {
    const items = node.content ?? [];
    if (!items.length)
        return [node];
    const line = lineHeightPx(o);
    const fullMax = Math.max(maxHeight, o.usableHeight);
    let limit = maxHeight;
    const queue = [...items];
    const parts = [];
    let current = [];
    let height = 12;
    const flush = () => {
        if (current.length) {
            parts.push({ ...node, content: current });
            /* only the FIRST part is constrained by the space left on the current
               page; later parts may use a whole page */
            limit = fullMax;
        }
        current = [];
        height = 12;
    };
    while (queue.length) {
        const item = queue.shift();
        const itemH = textLines(textOf(item), o.usableWidth - 28, o.fontSize) * line + 4;
        if (current.length && height + itemH > limit) {
            flush();
            queue.unshift(item);
            continue;
        }
        if (height + itemH <= limit) {
            current.push(item);
            height += itemH;
            continue;
        }
        /* The item does not fit in the remaining part. If a previous item is
           already queued for this part, close the part first and retry on a fresh
           one. If the part is empty, the item itself is taller than the space we
           have — split its paragraphs at a safe word boundary and put the first
           readable fragment here; the remainder goes back to the front of the
           queue for the next page. This is what lets a list follow a heading on
           the same sheet instead of pushing the heading to the next page. */
        if (current.length) {
            flush();
            queue.unshift(item);
            continue;
        }
        let split = false;
        const children = item.content ?? [];
        for (let ci = 0; ci < children.length; ci += 1) {
            const child = children[ci];
            if (child.type !== 'paragraph')
                continue;
            const pieces = paragraphParts(child, Math.max(24, limit - 12), o);
            if (pieces.length <= 1)
                continue;
            parts.push({ ...node, content: [{ ...item, content: [pieces[0]] }] });
            const remainderItem = { ...item, content: [pieces[1], ...children.slice(ci + 1)] };
            queue.unshift(remainderItem);
            limit = fullMax;
            split = true;
            break;
        }
        if (split)
            continue;
        /* atomic item (nested list, table, …): keep it intact and let the packer
           report if it exceeds a whole page */
        parts.push({ ...node, content: [item] });
    }
    flush();
    return parts.length ? parts : [node];
}
function tableParts(node, maxHeight, o) {
    const rows = node.content ?? [];
    if (rows.length <= 2)
        return [node];
    const header = rows[0];
    const body = rows.slice(1);
    if (!body.length)
        return [node];
    const cols = Math.max(1, (header.content ?? []).length);
    const cellWidth = Math.max(60, (o.usableWidth - cols * 12) / cols);
    const line = lineHeightPx(o);
    const rowHeight = (row) => Math.max(1, ...(row.content ?? []).map((cell) => textLines(textOf(cell), cellWidth, o.fontSize - 1))) * line + 16;
    const fullMax = Math.max(maxHeight, o.usableHeight);
    let limit = maxHeight;
    const parts = [];
    let current = [];
    let height = 8 + rowHeight(header);
    const flush = () => {
        if (!current.length)
            return;
        parts.push({ type: 'table', content: [{ ...header }, ...current] });
        current = [];
        height = 8 + rowHeight(header);
        limit = fullMax;
    };
    for (const row of body) {
        const rh = rowHeight(row);
        if (current.length && height + rh > limit)
            flush();
        current.push(row);
        height += rh;
    }
    flush();
    return parts.length ? parts : [node];
}
function eduParts(node, maxHeight, o) {
    if (node.type === 'formulaBlock')
        return [node];
    const bodyNodes = node.content ?? [];
    if (!bodyNodes.length)
        return [node];
    const chrome = node.type === 'questionBlock' ? 106 : 76;
    const bodyHeight = maxHeight - chrome;
    if (bodyHeight <= lineHeightPx(o))
        return [node];
    const flat = bodyNodes.flatMap((n) => n.type === 'paragraph' ? paragraphParts(n, bodyHeight, o) : [n]);
    if (flat.length <= 1)
        return [node];
    /* group fragments into blocks that fit one page (chrome reserved); only
       the first group is limited by the space left on the current page */
    const fullMax = Math.max(maxHeight, o.usableHeight);
    let limit = maxHeight;
    const parts = [];
    let current = [];
    let h = 0;
    const bodyTextHeight = (n) => estimateNodeHeight(n, o);
    for (const n of flat) {
        const nh = bodyTextHeight(n);
        if (current.length && h + nh + chrome > limit) {
            parts.push({ ...node, content: current });
            current = [];
            h = 0;
            limit = fullMax;
        }
        current.push(n);
        h += nh;
    }
    if (current.length)
        parts.push({ ...node, content: current });
    return parts.length ? parts : [node];
}
function splitNode(node, maxHeight, o) {
    switch (node.type) {
        case 'paragraph':
            return paragraphParts(node, maxHeight, o);
        case 'bulletList':
        case 'orderedList':
            return listParts(node, maxHeight, o);
        case 'table':
            return tableParts(node, maxHeight, o);
        case 'keyTermBlock':
        case 'calloutBlock':
        case 'exampleBlock':
        case 'questionBlock':
            return eduParts(node, maxHeight, o);
        default:
            return [node];
    }
}
/** The smallest fragment worth putting on a page. If the remaining space is
 *  smaller than this, leaving it blank is better than an unreadable sliver. */
function minFragmentHeight(node, o) {
    const line = lineHeightPx(o);
    switch (node.type) {
        case 'paragraph':
            return line;
        case 'bulletList':
        case 'orderedList': {
            /* one readable line of an item (plus list chrome) is enough to start
               filling the current page; the rest continues on the next page */
            return Math.min(estimateNodeHeight(node, o), 12 + line);
        }
        case 'table': {
            const rows = node.content ?? [];
            if (rows.length <= 1)
                return estimateNodeHeight(node, o);
            const cols = Math.max(1, (rows[0].content ?? []).length);
            const cellWidth = Math.max(60, (o.usableWidth - cols * 12) / cols);
            const header = Math.max(1, ...(rows[0].content ?? []).map((c) => textLines(textOf(c), cellWidth, o.fontSize - 1))) * line + 16;
            const row = Math.max(1, ...(rows[1].content ?? []).map((c) => textLines(textOf(c), cellWidth, o.fontSize - 1))) * line + 16;
            return 8 + header + row;
        }
        case 'keyTermBlock':
        case 'calloutBlock':
        case 'exampleBlock':
            return 76 + line;
        case 'questionBlock':
            return 106 + line;
        default:
            return estimateNodeHeight(node, o);
    }
}
/** For a heading, reserve enough room for the first readable fragment of the
 *  block that follows, not for the whole (possibly huge) block. */
function headingKeepHeight(node, o) {
    const line = lineHeightPx(o);
    switch (node.type) {
        case 'paragraph':
            return Math.min(estimateNodeHeight(node, o), line * 2);
        case 'bulletList':
        case 'orderedList': {
            /* a heading + two lines of the first item is readable; do not reserve
               the whole (possibly 7-line) item and strand the heading */
            return Math.min(estimateNodeHeight(node, o), 12 + line * 2.1);
        }
        case 'table':
            return Math.min(estimateNodeHeight(node, o), minFragmentHeight(node, o));
        case 'keyTermBlock':
        case 'calloutBlock':
        case 'exampleBlock':
            return Math.min(estimateNodeHeight(node, o), 76 + line * 2);
        case 'questionBlock':
            return Math.min(estimateNodeHeight(node, o), 106 + line * 2);
        default:
            return estimateNodeHeight(node, o);
    }
}
/* ── the bounded packer ───────────────────────────────────────────────── */
export function paginateDoc(input, options = {}) {
    const opts = {
        fontSize: options.fontSize ?? DEFAULT_FONT_SIZE,
        lineHeight: options.lineHeight ?? DEFAULT_LINE_HEIGHT,
        usableWidth: options.usableWidth ?? USABLE.width,
        usableHeight: options.usableHeight ?? USABLE.height,
    };
    const usableHeight = opts.usableHeight;
    const maxPages = Math.max(1, Math.min(200, options.maxPages ?? 200));
    const source = Array.isArray(input.content) ? input.content : [];
    const warnings = [];
    const pages = [[]];
    const heights = [0];
    /* the source pageBreak that declared the boundary BEFORE each page, if any.
       Keeping it is what makes an explicit break stay hard instead of looking
       like a fresh auto break after re-packing. */
    const boundaries = [undefined];
    let pageIndex = 0;
    const current = () => pages[pageIndex];
    const add = (node, h) => {
        current().push(node);
        heights[pageIndex] += h;
    };
    const newPage = (explicitBreak) => {
        if (!current().length)
            return;
        pageIndex += 1;
        pages.push([]);
        heights.push(0);
        boundaries.push(explicitBreak);
    };
    /** Add part fragments. A fragment that is still taller than a page (the
     *  remainder of a split paragraph) is split again at full-page boundaries
     *  before it is placed, so the editor can never receive an oversized chunk. */
    const placeParts = (parts) => {
        const addOne = (part, depth = 0) => {
            const ph = estimateNodeHeight(part, opts);
            const remaining = usableHeight - heights[pageIndex];
            const needsFullSplit = ph > usableHeight + EPSILON;
            const needsFillSplit = current().length > 0 &&
                heights[pageIndex] + ph > usableHeight + EPSILON &&
                remaining + EPSILON >= minFragmentHeight(part, opts);
            if ((needsFullSplit || needsFillSplit) && depth < 8) {
                const sub = splitNode(part, needsFullSplit ? usableHeight : remaining, opts);
                if (sub.length > 1) {
                    for (const piece of sub)
                        addOne(piece, depth + 1);
                    return;
                }
            }
            if (ph > usableHeight + EPSILON) {
                warnings.push({
                    code: 'oversized_block',
                    message: 'یک بلوک بلندتر از یک صفحهٔ A4 است و بدون شکستن در صفحهٔ مستقل قرار گرفت.',
                });
            }
            if (heights[pageIndex] + ph > usableHeight + EPSILON && current().length)
                newPage();
            add(part, ph);
        };
        for (const part of parts)
            addOne(part);
    };
    for (let i = 0; i < source.length; i += 1) {
        const node = source[i];
        if (node.type === 'pageBreak') {
            /* preserve an explicit break — but never create an empty page */
            if (current().length)
                newPage(node);
            continue;
        }
        const h = estimateNodeHeight(node, opts);
        /* Keep a heading with a READABLE fragment of the following block, not
           necessarily with the whole block. The old lookahead reserved up to 45%
           of a page and pushed headings — and often the next 300px of text — onto
           the next sheet even though the heading plus two lines fitted here. */
        if (node.type === 'heading' && current().length) {
            const next = source.slice(i + 1).find((n) => n.type !== 'pageBreak');
            if (next) {
                const keep = headingKeepHeight(next, opts);
                if (heights[pageIndex] + h + keep > usableHeight + EPSILON)
                    newPage();
            }
        }
        if (heights[pageIndex] + h <= usableHeight + EPSILON) {
            add(node, h);
            continue;
        }
        /* The node does not fit. Give the current page every safe fragment the
           node can contribute before considering a new page. */
        if (current().length) {
            const remaining = usableHeight - heights[pageIndex];
            if (remaining + EPSILON >= minFragmentHeight(node, opts)) {
                const parts = splitNode(node, remaining, opts);
                if (parts.length > 1) {
                    const first = parts[0];
                    const firstH = estimateNodeHeight(first, opts);
                    if (firstH <= remaining + EPSILON) {
                        add(first, firstH);
                        placeParts(parts.slice(1));
                    }
                    else {
                        /* the splitter could not honour this small remainder: put the
                           whole sequence on a fresh page rather than clipping it */
                        newPage();
                        placeParts(parts);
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
        /* taller than a page — split only at safe boundaries */
        const parts = splitNode(node, usableHeight, opts);
        if (parts.length <= 1) {
            add(node, h);
            warnings.push({
                code: 'oversized_block',
                message: 'یک بلوک بلندتر از یک صفحهٔ A4 است و بدون شکستن در صفحهٔ مستقل قرار گرفت.',
            });
        }
        else {
            placeParts(parts);
        }
    }
    /* drop trailing empty pages and bound the result */
    while (pages.length > 1 && !pages[pages.length - 1].length) {
        pages.pop();
        heights.pop();
        boundaries.pop();
    }
    if (pages.length > maxPages) {
        const dropped = pages.splice(maxPages);
        heights.splice(maxPages);
        boundaries.splice(maxPages);
        let droppedNodes = 0;
        for (const page of dropped)
            droppedNodes += page.length;
        warnings.push({
            code: 'page_limit',
            message: `تعداد صفحات از سقف ${maxPages} بیشتر شد؛ ${droppedNodes} بلوک باقی‌مانده گزارش شد و باید متن کوتاه‌تر شود.`,
        });
        pages[maxPages - 1].push({
            type: 'paragraph',
            content: [{ type: 'text', text: '… ادامهٔ محتوا به دلیل محدودیت تعداد صفحات نمایش داده نشد.' }],
        });
    }
    const out = [];
    const pageKind = typeof input.attrs?.pageKind === 'string' ? input.attrs.pageKind : null;
    /* Page ids must stay unique after re-packing. Explicit break ids are kept
       where possible; a clash falls back to the next free pN. */
    const explicitPids = new Set();
    for (const boundary of boundaries) {
        const pid = boundary?.attrs?.pid;
        if (typeof pid === 'string' && pid)
            explicitPids.add(pid);
    }
    const usedPids = new Set(['p1']);
    let autoPid = 1;
    const nextAutoPid = () => {
        while (true) {
            autoPid += 1;
            const candidate = `p${autoPid}`;
            if (!usedPids.has(candidate) && !explicitPids.has(candidate)) {
                usedPids.add(candidate);
                return candidate;
            }
        }
    };
    pages.forEach((page, index) => {
        if (index > 0) {
            const sourceBreak = boundaries[index];
            const sourceAttrs = (sourceBreak?.attrs ?? {});
            let pid = typeof sourceAttrs.pid === 'string' && sourceAttrs.pid ? sourceAttrs.pid : '';
            if (!pid || usedPids.has(pid))
                pid = nextAutoPid();
            else
                usedPids.add(pid);
            const kind = typeof sourceAttrs.kind === 'string' ? sourceAttrs.kind : pageKind;
            out.push({
                type: 'pageBreak',
                attrs: {
                    ...sourceAttrs,
                    pid,
                    ...(kind ? { kind } : {}),
                    /* auto marks a layout-generated separator: the studio may re-pack it
                       when the user changes type size/page kind. A boundary whose source
                       was an explicit pageBreak keeps its own attrs (normally no auto) so
                       it stays a hard boundary. */
                    ...(sourceBreak ? {} : { auto: true }),
                },
            });
        }
        out.push(...page);
    });
    if (!out.length)
        out.push({ type: 'paragraph' });
    return {
        doc: { ...input, type: 'doc', content: out },
        pageCount: pages.length,
        pageHeights: heights,
        warnings,
    };
}
/** Count the page separators currently in a doc (pages = breaks + 1). */
export function countPages(doc) {
    const nodes = Array.isArray(doc.content) ? doc.content : [];
    return 1 + nodes.filter((n) => n.type === 'pageBreak').length;
}
