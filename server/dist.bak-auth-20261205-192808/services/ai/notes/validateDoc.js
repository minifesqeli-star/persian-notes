/* ════════════════════════════════════════════════════════════════════════
   CANONICAL DOCUMENT VALIDATION for AI-generated notes.

   The preview can refine page assignment in the browser (real DOM metrics),
   so the commit endpoint accepts the client's paginated document. That is
   still untrusted input: this validator enforces the SUBSET of the editor
   schema the AI generator may produce, the existing pageBreak storage format,
   safe attribute types/values, and hard size/depth bounds. Unknown nodes,
   unsafe CSS colors, malformed page breaks and arbitrary attrs are rejected —
   nothing is silently written into a note.
   ════════════════════════════════════════════════════════════════════════ */
const COLORS = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const PID = /^[A-Za-z0-9_-]{1,80}$/;
const PAGE_KINDS = [
    'framed',
    'blank',
    'notebook',
    'cover',
    'toc',
    'booklet',
    'cornell',
    'grid',
    'exam',
    'timeline',
    'planner',
];
const CALLOUT_KINDS = ['definition', 'important', 'exam', 'warning', 'summary'];
const BLOCK_TYPES = new Set([
    'paragraph', 'heading', 'bulletList', 'orderedList', 'listItem',
    'table', 'tableRow', 'tableHeader', 'tableCell',
    'keyTermBlock', 'exampleBlock', 'calloutBlock', 'questionBlock', 'formulaBlock',
    'pageBreak',
]);
const MARKS = new Set(['bold', 'italic', 'underline', 'strike', 'code']);
const STYLE_ATTRS = ['styleBg', 'styleBorder', 'styleBorderWidth', 'styleBorderStyle', 'styleRadius', 'styleTitle'];
export const GENERATED_DOC_LIMITS = {
    maxJsonChars: 600_000,
    maxNodes: 20_000,
    maxDepth: 24,
    maxTextChars: 500_000,
    maxPages: 200,
    maxTableRows: 500,
    maxTableCols: 30,
    maxAttrText: 2_000,
};
function isObj(v) {
    return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}
function safeColor(v) {
    return typeof v === 'string' && COLORS.test(v);
}
function limitText(v, max = GENERATED_DOC_LIMITS.maxAttrText) {
    if (v === undefined || v === null)
        return '';
    if (typeof v !== 'string')
        return null;
    if (v.length > max)
        return null;
    return v;
}
function validateStyleAttrs(attrs, errors, path) {
    if (attrs.styleBg !== undefined && attrs.styleBg !== '' && !safeColor(attrs.styleBg)) {
        errors.push(`${path}: styleBg must be a hex color`);
    }
    if (attrs.styleBorder !== undefined && attrs.styleBorder !== '' && !safeColor(attrs.styleBorder)) {
        errors.push(`${path}: styleBorder must be a hex color`);
    }
    if (attrs.styleTitle !== undefined && attrs.styleTitle !== '' && !safeColor(attrs.styleTitle)) {
        errors.push(`${path}: styleTitle must be a hex color`);
    }
    if (attrs.styleBorderWidth !== undefined) {
        const n = attrs.styleBorderWidth;
        if (typeof n !== 'number' || !Number.isFinite(n) || n < -1 || n > 8) {
            errors.push(`${path}: styleBorderWidth out of range`);
        }
    }
    if (attrs.styleBorderStyle !== undefined && !['', 'solid', 'dashed', 'dotted'].includes(String(attrs.styleBorderStyle))) {
        errors.push(`${path}: styleBorderStyle is invalid`);
    }
    if (attrs.styleRadius !== undefined) {
        const n = attrs.styleRadius;
        if (typeof n !== 'number' || !Number.isFinite(n) || n < -1 || n > 40) {
            errors.push(`${path}: styleRadius out of range`);
        }
    }
}
function validateAttrs(node, errors, path) {
    const attrs = isObj(node.attrs) ? node.attrs : {};
    const keys = Object.keys(attrs);
    const allowed = (list) => {
        for (const key of keys)
            if (!list.includes(key))
                errors.push(`${path}: unsupported attr "${key}"`);
    };
    switch (node.type) {
        case 'doc': {
            allowed(['pageKind']);
            if (attrs.pageKind !== undefined && !PAGE_KINDS.includes(String(attrs.pageKind))) {
                errors.push(`${path}: invalid page kind`);
            }
            break;
        }
        case 'heading': {
            allowed(['level']);
            if (![1, 2, 3].includes(Number(attrs.level)))
                errors.push(`${path}: heading level must be 1..3`);
            break;
        }
        case 'pageBreak': {
            allowed(['kind', 'auto', 'pid']);
            if (attrs.kind !== undefined && !PAGE_KINDS.includes(String(attrs.kind))) {
                errors.push(`${path}: invalid page kind`);
            }
            if (attrs.auto !== undefined && typeof attrs.auto !== 'boolean')
                errors.push(`${path}: auto must be boolean`);
            if (attrs.pid !== undefined && (typeof attrs.pid !== 'string' || !PID.test(attrs.pid))) {
                errors.push(`${path}: invalid page id`);
            }
            break;
        }
        case 'calloutBlock': {
            allowed(['kind', 'title', ...STYLE_ATTRS]);
            if (!CALLOUT_KINDS.includes(String(attrs.kind)))
                errors.push(`${path}: invalid callout kind`);
            if (limitText(attrs.title) === null)
                errors.push(`${path}: callout title too long`);
            validateStyleAttrs(attrs, errors, path);
            break;
        }
        case 'keyTermBlock': {
            allowed(['term', ...STYLE_ATTRS]);
            if (limitText(attrs.term, 300) === null)
                errors.push(`${path}: term is invalid`);
            validateStyleAttrs(attrs, errors, path);
            break;
        }
        case 'exampleBlock': {
            allowed(['title', ...STYLE_ATTRS]);
            if (limitText(attrs.title) === null)
                errors.push(`${path}: example title too long`);
            validateStyleAttrs(attrs, errors, path);
            break;
        }
        case 'questionBlock': {
            allowed([
                'question', 'answerText', 'points', 'qVariant', 'showAnswer', 'answerAt',
                'qAccent', 'qChip', 'qGap', ...STYLE_ATTRS,
            ]);
            if (limitText(attrs.question) === null)
                errors.push(`${path}: question too long`);
            if (limitText(attrs.answerText) === null)
                errors.push(`${path}: answer too long`);
            if (attrs.showAnswer !== undefined && typeof attrs.showAnswer !== 'boolean')
                errors.push(`${path}: showAnswer must be boolean`);
            if (attrs.answerAt !== undefined && !['mark', 'end', 'none'].includes(String(attrs.answerAt))) {
                errors.push(`${path}: answerAt is invalid`);
            }
            if (attrs.points !== undefined && (typeof attrs.points !== 'number' || attrs.points < 0 || attrs.points > 100)) {
                errors.push(`${path}: points out of range`);
            }
            validateStyleAttrs(attrs, errors, path);
            break;
        }
        case 'formulaBlock':
            allowed([]);
            break;
        case 'table':
        case 'tableRow':
        case 'tableHeader':
        case 'tableCell':
            allowed([]);
            break;
        default:
            allowed([]);
    }
}
/** pure structural validator — no note/auth access, safe in tests */
export function validateGeneratedDoc(input) {
    const errors = [];
    let nodeCount = 0;
    let textChars = 0;
    let pageBreakCount = 0;
    if (JSON.stringify(input).length > GENERATED_DOC_LIMITS.maxJsonChars) {
        return { ok: false, errors: ['document exceeds the maximum size'], pageCount: 0, nodeCount: 0, textChars: 0 };
    }
    if (!isObj(input) || input.type !== 'doc' || !Array.isArray(input.content)) {
        return { ok: false, errors: ['document must be a TipTap doc'], pageCount: 0, nodeCount: 0, textChars: 0 };
    }
    const walk = (value, depth, path, topLevel) => {
        if (depth > GENERATED_DOC_LIMITS.maxDepth) {
            errors.push(`${path}: nesting too deep`);
            return;
        }
        if (!isObj(value)) {
            errors.push(`${path}: node must be an object`);
            return;
        }
        const node = value;
        nodeCount += 1;
        if (nodeCount > GENERATED_DOC_LIMITS.maxNodes) {
            if (errors.length < 50)
                errors.push('document has too many nodes');
            return;
        }
        if (typeof node.type !== 'string' || !node.type) {
            errors.push(`${path}: missing node type`);
            return;
        }
        if (node.type === 'text') {
            if (typeof node.text !== 'string' || !node.text)
                errors.push(`${path}: text node is empty`);
            else
                textChars += node.text.length;
            if (node.marks !== undefined) {
                if (!Array.isArray(node.marks))
                    errors.push(`${path}: marks must be an array`);
                else {
                    for (const mark of node.marks) {
                        if (!isObj(mark) || typeof mark.type !== 'string' || !MARKS.has(mark.type)) {
                            errors.push(`${path}: unsupported mark`);
                        }
                    }
                }
            }
            if (node.content !== undefined)
                errors.push(`${path}: text cannot have content`);
            if (node.attrs !== undefined)
                errors.push(`${path}: text cannot have attrs`);
            return;
        }
        if (node.type === 'doc' && !topLevel) {
            errors.push(`${path}: doc may only be the root node`);
            return;
        }
        if (node.type !== 'doc' && !BLOCK_TYPES.has(node.type) && !['bulletList', 'orderedList', 'listItem', 'table', 'tableRow', 'tableHeader', 'tableCell'].includes(node.type) && node.type !== 'paragraph' && node.type !== 'heading') {
            errors.push(`${path}: unsupported node type "${node.type}"`);
            return;
        }
        validateAttrs(node, errors, path);
        if (node.text !== undefined)
            errors.push(`${path}: block node cannot have text`);
        if (node.attrs !== undefined && !isObj(node.attrs))
            errors.push(`${path}: attrs must be an object`);
        if (node.type === 'table') {
            const rows = Array.isArray(node.content) ? node.content.filter((n) => n?.type === 'tableRow') : [];
            if (rows.length > GENERATED_DOC_LIMITS.maxTableRows)
                errors.push(`${path}: table has too many rows`);
            for (const row of rows) {
                const cols = Array.isArray(row.content) ? row.content.length : 0;
                if (cols > GENERATED_DOC_LIMITS.maxTableCols)
                    errors.push(`${path}: table has too many columns`);
            }
        }
        if (node.type === 'pageBreak') {
            pageBreakCount += 1;
            if (pageBreakCount >= GENERATED_DOC_LIMITS.maxPages)
                errors.push('document has too many pages');
            /* depth 0 is the doc root; its direct children (the page blocks) are
               depth 1 — a pageBreak inside a list/block is never valid */
            if (depth !== 1)
                errors.push(`${path}: pageBreak must be a top-level block`);
            if (node.content !== undefined && (!Array.isArray(node.content) || node.content.length)) {
                errors.push(`${path}: pageBreak cannot have content`);
            }
        }
        const children = node.content;
        if (children !== undefined && !Array.isArray(children)) {
            errors.push(`${path}: content must be an array`);
            return;
        }
        for (let i = 0; i < (children?.length ?? 0); i += 1) {
            walk(children[i], depth + 1, `${path}.${i}`, false);
        }
    };
    walk(input, 0, 'doc', true);
    const content = input.content;
    const typeAt = (i) => content[i]?.type;
    if (!content.length)
        errors.push('document is empty');
    if (typeAt(0) === 'pageBreak')
        errors.push('document cannot start with a page break');
    if (typeAt(content.length - 1) === 'pageBreak')
        errors.push('document cannot end with a page break');
    for (let i = 1; i < content.length; i += 1) {
        if (typeAt(i - 1) === 'pageBreak' && typeAt(i) === 'pageBreak') {
            errors.push('document contains an empty page');
            break;
        }
    }
    if (textChars > GENERATED_DOC_LIMITS.maxTextChars)
        errors.push('document text is too long');
    return {
        ok: errors.length === 0,
        errors: errors.slice(0, 40),
        pageCount: pageBreakCount + 1,
        nodeCount,
        textChars,
    };
}
/** structural copy that only keeps schema-supported shape (used after a
 *  successful validation so no prototype/extra keys survive) */
export function cloneGeneratedDoc(doc) {
    const node = { type: doc.type };
    if (doc.attrs)
        node.attrs = { ...doc.attrs };
    if (doc.text)
        node.text = doc.text;
    if (doc.marks)
        node.marks = doc.marks.map((m) => ({ type: String(m.type) }));
    if (doc.content)
        node.content = doc.content.map(cloneGeneratedDoc);
    return node;
}
