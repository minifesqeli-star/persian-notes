/* ════════════════════════════════════════════════════════════════════════
   IR → TipTap JSON — stage 3 of the pipeline (and the commit step).

   The authoritative output of the generator is NEVER HTML: it is this
   canonical document JSON, built from the validated IR and using only the
   node types/attrs the editor's own schema declares (see
   client/src/components/editor/Page.tsx and editor/extensions/blocks.ts):
   heading · paragraph · bulletList/orderedList · table · keyTermBlock ·
   exampleBlock · calloutBlock · questionBlock · formulaBlock.

   Pagination IS performed here now. The editor runs in `manualFixedPage`
   mode, where pages exist only between `pageBreak` nodes; a flowing doc
   therefore became one overflowing A4 sheet. `paginateDoc` inserts the
   existing page separators (same page ids/geometry as the editor's page
   model) using a conservative server-side height estimate. The browser
   refines the same packing with real rendered heights before approval.
   ════════════════════════════════════════════════════════════════════════ */
import { treePlainText } from '../../treeDiagram/model.js';
import { paginateDoc } from './pagination.js';
/** `**bold**` → real bold marks; everything else stays plain text */
function inline(text) {
    const nodes = [];
    const re = /\*\*([^*]+)\*\*/g;
    let last = 0;
    let m;
    while ((m = re.exec(text)) !== null) {
        if (m.index > last)
            nodes.push({ type: 'text', text: text.slice(last, m.index) });
        nodes.push({ type: 'text', text: m[1], marks: [{ type: 'bold' }] });
        last = m.index + m[0].length;
    }
    if (last < text.length)
        nodes.push({ type: 'text', text: text.slice(last) });
    return nodes.filter((n) => n.text && n.text.length > 0);
}
function paragraph(text) {
    const content = inline(text);
    return content.length ? { type: 'paragraph', content } : { type: 'paragraph' };
}
function list(items, ordered) {
    return {
        type: ordered ? 'orderedList' : 'bulletList',
        content: items.map((item) => ({ type: 'listItem', content: [paragraph(item)] })),
    };
}
function cell(text, header) {
    return {
        type: header ? 'tableHeader' : 'tableCell',
        /* the editor's cell attrs are optional; `paragraph` ensures a valid
           textblock so an empty cell can never produce an invalid document */
        content: [paragraph(text)],
    };
}
export function blockToNode(block) {
    switch (block.kind) {
        case 'heading':
            return { type: 'heading', attrs: { level: block.level }, content: inline(block.text) };
        case 'paragraph':
            return paragraph(block.text);
        case 'bullets':
            return list(block.items, false);
        case 'numbers':
            return list(block.items, true);
        case 'keyterm':
            return {
                type: 'keyTermBlock',
                attrs: { term: block.term },
                content: [paragraph(block.text)],
            };
        case 'example':
            return {
                type: 'exampleBlock',
                attrs: { title: block.title ?? 'مثال' },
                content: [paragraph(block.text)],
            };
        case 'callout':
            return {
                type: 'calloutBlock',
                attrs: { kind: block.variant, title: block.title ?? '' },
                content: [paragraph(block.text)],
            };
        case 'table':
            return {
                type: 'table',
                content: [
                    { type: 'tableRow', content: block.header.map((h) => cell(h, true)) },
                    ...block.rows.map((row) => ({ type: 'tableRow', content: row.map((c) => cell(c, false)) })),
                ],
            };
        case 'question':
            return {
                type: 'questionBlock',
                attrs: {
                    question: block.question,
                    answerText: '',
                    showAnswer: true,
                    answerAt: 'mark',
                },
                content: [paragraph(block.answer)],
            };
        case 'formula':
            return { type: 'formulaBlock', content: [{ type: 'text', text: block.latex }] };
        default:
            return null;
    }
}
/** the unpaginated projection — kept for tests/QA and for callers that need
 *  to re-pack the document themselves */
export function sectionsToFlowingDoc(sections) {
    const content = [];
    for (const section of sections) {
        for (const block of section.blocks) {
            const node = blockToNode(block);
            if (node)
                content.push(node);
        }
    }
    return {
        type: 'doc',
        content: content.length ? content : [{ type: 'paragraph' }],
    };
}
/** the canonical note content: a paginated TipTap doc (+ the stored float
 *  bucket and optional per-note design the §4 content shape expects). */
export function sectionsToNoteContent(sections, design) {
    const flowing = sectionsToFlowingDoc(sections);
    const paginated = paginateDoc(flowing).doc;
    const content = {
        ...paginated,
        floatingElements: [],
    };
    if (design && Object.keys(design).length)
        content.noteDesign = design;
    return content;
}
/** plain text projection — used for the note's searchable plainText field */
export function plainTextOfDoc(doc) {
    const parts = [];
    const walk = (node) => {
        if (!node || typeof node !== 'object')
            return;
        const n = node;
        if (n.type === 'text' && typeof n.text === 'string')
            parts.push(n.text);
        if (n.type === 'treeDiagram' && n.attrs?.data)
            parts.push(treePlainText(n.attrs.data));
        if (n.attrs) {
            for (const key of ['term', 'question', 'title']) {
                const v = n.attrs[key];
                if (typeof v === 'string' && v)
                    parts.push(v);
            }
        }
        for (const child of n.content ?? [])
            walk(child);
    };
    walk(doc);
    return parts.join(' ').replace(/\s+/g, ' ').trim();
}
export function wordCountOfDoc(doc) {
    const text = plainTextOfDoc(doc);
    return text ? text.split(/\s+/).filter(Boolean).length : 0;
}
