/**
 * TipTap JSON builders used to generate template & seed-note content.
 */
export const doc = (...nodes) => ({ type: 'doc', content: nodes });
export const p = (text, marks) => ({
    type: 'paragraph',
    ...(text ? { content: [{ type: 'text', text, ...(marks ? { marks } : {}) }] } : {}),
});
export const bold = (text) => ({
    type: 'text',
    text,
    marks: [{ type: 'bold' }],
});
export const h = (level, text) => ({
    type: 'heading',
    attrs: { level, textAlign: 'right' },
    content: [{ type: 'text', text }],
});
export const callout = (kind, title, paragraphs) => ({
    type: 'calloutBlock',
    attrs: { kind, title },
    content: paragraphs.map((t) => p(t)),
});
export const question = (q, a) => ({
    type: 'questionBlock',
    attrs: { question: q },
    content: [p(a)],
});
export const keyTerm = (term, explanation) => ({
    type: 'keyTermBlock',
    attrs: { term },
    content: [p(explanation)],
});
export const example = (title, paragraphs) => ({
    type: 'exampleBlock',
    attrs: { title },
    content: paragraphs.map((t) => p(t)),
});
export const formula = (latex, caption) => ({
    type: 'formulaBlock',
    attrs: { latex },
    ...(caption ? { content: [p(caption)] } : {}),
});
/** structured equation object (the REAL editable math AST node) */
export const equation = (latex, opts) => ({
    type: opts?.display === false ? 'equationInline' : 'equation',
    attrs: {
        ast: [{ type: 'latex', latex }],
        display: opts?.display !== false,
        mode: 'professional',
        align: opts?.align ?? 'center',
        numbered: opts?.numbered ?? false,
    },
});
/** inline equation flowing inside a paragraph: pInline('متن', eq('x^2')) */
export const pInline = (parts) => ({
    type: 'paragraph',
    attrs: { textAlign: 'right' },
    content: parts.map((part) => (typeof part === 'string' ? { type: 'text', text: part } : part)),
});
export const bullet = (text) => ({
    type: 'bulletList',
    content: [{ type: 'listItem', content: [p(text)] }],
});
export const ul = (...items) => ({
    type: 'bulletList',
    content: items.map((t) => ({ type: 'listItem', content: [p(t)] })),
});
export const ol = (...items) => ({
    type: 'orderedList',
    content: items.map((t) => ({ type: 'listItem', content: [p(t)] })),
});
export const table = (headers, rows) => ({
    type: 'table',
    content: [
        {
            type: 'tableRow',
            content: headers.map((c) => ({
                type: 'tableHeader',
                attrs: { textAlign: 'right' },
                content: [p(c)],
            })),
        },
        ...rows.map((row) => ({
            type: 'tableRow',
            content: row.map((c) => ({ type: 'tableCell', attrs: { textAlign: 'right' }, content: [p(c)] })),
        })),
    ],
});
export const hr = () => ({ type: 'horizontalRule' });
/* ── additional edu blocks (used by the physiology booklet seed) ─────── */
export const longAnswer = (question, answer, points) => ({
    type: 'longAnswerBlock',
    attrs: { question, points },
    content: answer.map((t) => p(t)),
});
export const timeline = (title, events) => ({
    type: 'timeline',
    attrs: { title },
    content: events.map((t) => p(t)),
});
export const footnote = (label, text) => ({
    type: 'footnoteBlock',
    attrs: { label },
    content: [p(text)],
});
export const highlight = (title, paragraphs) => ({
    type: 'highlightBox',
    attrs: { title },
    content: paragraphs.map((t) => p(t)),
});
export const reference = (authors, year, title, url) => ({
    type: 'referenceBlock',
    attrs: { authors, year, title, url },
    content: [p('')],
});
export const proCon = (topic, pro, con) => ({
    type: 'proConBlock',
    attrs: { topic, proText: pro, conText: con },
    content: [p('')],
});
export const styled = (node, style) => ({
    ...node,
    attrs: { ...(node.attrs ?? {}), ...style },
});
/** body text in latin paragraphs inside RTL docs */
export const pLtr = (text) => ({
    type: 'paragraph',
    attrs: { textAlign: 'left' },
    content: [{ type: 'text', text }],
});
