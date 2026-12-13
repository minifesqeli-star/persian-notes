/* ═══════════════════════════════════════════════════════════════════════
   Page-aware document operations for proposals.

   The persisted document is ONE TipTap JSON whose top-level `pageBreak`
   nodes separate A4 sheets (§4 storage contract). A proposal targets a
   STABLE page id + a block path inside that page, never a page index —
   so an edit on page 7 can never land on page 1.

   This module only projects the existing document, applies ONE typed
   operation, and re-merges it. It never invents new storage: floats stay
   on the root, page kinds stay on `doc.attrs.pageKind` / pageBreak attrs,
   and page ids round-trip through `attrs.pid` (same derivation as
   `collab/rooms.ts` and the client's splitDocIntoPages).
   ═══════════════════════════════════════════════════════════════════════ */
import { createHash } from 'node:crypto';
import { ApiError } from '../../middleware/error.js';
import { validateNoteDocument } from '../../collab/validateDoc.js';
/* ── formatting whitelists ───────────────────────────────────────────────
   Proposals may restyle EXISTING nodes, never invent node types or attrs.
   Each node type owns an explicit rule set; a key outside it (or a value
   outside the rule) is refused before anything reaches the document. */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;
const EDU_NODE_TYPES = new Set([
    'calloutBlock',
    'questionBlock',
    'trueFalseBlock',
    'mcqBlock',
    'exampleBlock',
    'keyTermBlock',
    'formulaBlock',
    'comparisonTable',
    'timeline',
    'footnoteBlock',
    'longAnswerBlock',
    'highlightBox',
    'referenceBlock',
    'proConBlock',
    'codeOutputBlock',
    'matrixCompareBlock',
    'orderStepsBlock',
]);
const QUIZ_NODE_TYPES = new Set(['questionBlock', 'trueFalseBlock', 'mcqBlock', 'longAnswerBlock']);
const TABLE_STYLE_TOKENS = ['navy', 'soft', 'minimal', 'academic', 'bold', 'plain'];
const BAD_ATTR = 'این ویژگی قالب‌بندی برای این بخش پشتیبانی نمی‌شود.';
const BAD_VALUE = 'مقدار این ویژگی قالب‌بندی معتبر نیست.';
function oneOf(values) {
    return (v) => {
        if (v === null)
            return null;
        if (!values.includes(v))
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        return v;
    };
}
function color(allowTransparent = false) {
    return (v) => {
        if (v === null)
            return null;
        if (typeof v !== 'string')
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        const s = v.trim();
        if (allowTransparent && (s === '' || s === 'transparent'))
            return s;
        if (!HEX.test(s))
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        return s.toLowerCase();
    };
}
function intBetween(min, max) {
    return (v) => {
        if (v === null)
            return null;
        if (typeof v !== 'number' || !Number.isFinite(v) || !Number.isInteger(v) || v < min || v > max) {
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        }
        return v;
    };
}
function numberBetween(min, max) {
    return (v) => {
        if (v === null)
            return null;
        if (typeof v !== 'number' || !Number.isFinite(v) || v < min || v > max) {
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        }
        return v;
    };
}
function bool() {
    return (v) => {
        if (v === null)
            return null;
        if (typeof v !== 'boolean')
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        return v;
    };
}
function textBetween(max) {
    return (v) => {
        if (v === null)
            return null;
        if (typeof v !== 'string' || v.length > max)
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        return v;
    };
}
function pattern(re, allowEmpty = false) {
    return (v) => {
        if (v === null)
            return null;
        if (typeof v !== 'string')
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        const s = v.trim();
        if (allowEmpty && s === '')
            return '';
        if (!re.test(s))
            throw new ApiError(422, BAD_VALUE, { code: 'unsupported_attr' });
        return s;
    };
}
const ALIGN = ['right', 'center', 'left', 'justify'];
const ATTR_RULES = {
    paragraph: { textAlign: oneOf(ALIGN), indent: intBetween(0, 4) },
    heading: { textAlign: oneOf(ALIGN), indent: intBetween(0, 4) },
    table: {
        striped: bool(),
        borderless: bool(),
        align: oneOf(['right', 'center', 'left']),
        width: pattern(/^\d{1,4}(px|%)$/),
        cellpad: pattern(/^\d{1,3}px$/),
        tstyle: oneOf(TABLE_STYLE_TOKENS),
        gridColor: color(),
    },
    tableRow: { height: numberBetween(0, 2000) },
    tableCell: {
        backgroundColor: color(true),
        verticalAlign: oneOf(['top', 'middle', 'bottom']),
    },
    tableHeader: {
        backgroundColor: color(true),
        verticalAlign: oneOf(['top', 'middle', 'bottom']),
    },
    image: {
        width: intBetween(20, 2000),
        align: oneOf(['right', 'center', 'left']),
        alt: textBetween(300),
    },
    floatingElement: {
        x: numberBetween(0, 5000),
        y: numberBetween(0, 5000),
        width: numberBetween(20, 5000),
        height: numberBetween(20, 5000),
        rotation: numberBetween(-360, 360),
        opacity: numberBetween(0, 1),
        zIndex: intBetween(0, 999),
        text: textBetween(5000),
        fontFamily: pattern(/^[\p{L}\p{N}\s,"'_-]{1,80}$/u),
        fontSize: numberBetween(6, 200),
        fontColor: color(),
        bgColor: color(true),
        borderColor: color(),
        borderWidth: numberBetween(0, 40),
        borderRadius: numberBetween(0, 400),
        lineHeight: numberBetween(0.8, 4),
        letterSpacing: numberBetween(-10, 30),
        padding: numberBetween(0, 200),
        shadow: bool(),
        borderColorStyle: oneOf(['solid', 'dashed', 'dotted']),
        objectFit: oneOf(['contain', 'cover', 'fill']),
        filter: pattern(/^(?!.*(url\(|;|\{|\}))[a-z0-9().,%\s-]{0,120}$/i, true),
        flip: oneOf(['h', 'v', 'hv']),
        vAlign: oneOf(['top', 'center', 'bottom']),
        hAlign: oneOf(ALIGN),
        direction: oneOf(['rtl', 'ltr']),
        fontWeight: oneOf([400, 500, 600, 700]),
        italic: bool(),
        underline: bool(),
    },
};
function rulesFor(nodeType) {
    if (EDU_NODE_TYPES.has(nodeType)) {
        const rules = {
            styleBg: color(true),
            styleBorder: color(),
            styleBorderWidth: intBetween(-1, 20),
            styleBorderStyle: oneOf(['solid', 'dashed', 'dotted']),
            styleRadius: intBetween(-1, 64),
            styleTitle: color(),
        };
        if (QUIZ_NODE_TYPES.has(nodeType)) {
            rules.qVariant = pattern(/^v(?:[1-9]|1[0-2])$/, true);
            rules.qAccent = color();
            rules.qChip = oneOf(['circle', 'square', 'none']);
            rules.qGap = oneOf(['tight', 'wide']);
        }
        return rules;
    }
    return ATTR_RULES[nodeType] ?? null;
}
function validateAttrs(nodeType, attrs) {
    const rules = rulesFor(nodeType);
    if (!rules) {
        throw new ApiError(422, 'این نوع بخش از قالب‌بندی پشتیبانی نمی‌کند.', { code: 'unsupported_target' });
    }
    const entries = Object.entries(attrs ?? {});
    if (entries.length === 0)
        throw new ApiError(400, 'هیچ ویژگی‌ای برای تغییر مشخص نشده است.');
    if (entries.length > 12)
        throw new ApiError(400, 'تعداد ویژگی‌ها بیش از حد مجاز است.');
    const out = {};
    for (const [key, value] of entries) {
        const rule = rules[key];
        if (!rule)
            throw new ApiError(422, BAD_ATTR, { code: 'unsupported_attr' });
        out[key] = rule(value);
    }
    return out;
}
const MARK_RULES = {
    bold: {},
    italic: {},
    underline: {},
    strike: {},
    highlight: { color: color() },
    textStyle: {
        color: color(),
        fontSize: pattern(/^\d{1,3}(?:\.\d{1,2})?(px|pt|em|rem|%)$/),
        fontFamily: pattern(/^[\p{L}\p{N}\s,"'_-]{1,80}$/u),
    },
};
function normalizeMark(mark) {
    const rules = MARK_RULES[mark.type];
    if (!rules)
        throw new ApiError(422, 'این نوع قالب‌بندی پشتیبانی نمی‌شود.', { code: 'unsupported_op' });
    const cleaned = validateAttrsForRules(rules, mark.attrs ?? {});
    /* textStyle is a CONTAINER mark: an empty one would be meaningless */
    if (mark.type === 'textStyle' && Object.keys(cleaned).length === 0) {
        throw new ApiError(400, 'برای تغییر قالب متن باید رنگ، اندازه یا قلم مشخص شود.');
    }
    return Object.keys(cleaned).length ? { type: mark.type, attrs: cleaned } : { type: mark.type };
}
function validateAttrsForRules(rules, attrs) {
    const out = {};
    for (const [key, value] of Object.entries(attrs)) {
        const rule = rules[key];
        if (!rule)
            throw new ApiError(422, BAD_ATTR, { code: 'unsupported_attr' });
        out[key] = rule(value);
    }
    return out;
}
/* ── page split / merge (same derivation as rooms.ts + the client) ────── */
export function splitPages(doc) {
    const root = (doc ?? {});
    const blocks = Array.isArray(root.content) ? root.content : [];
    const firstKind = typeof root.attrs?.pageKind === 'string' && root.attrs.pageKind ? root.attrs.pageKind : 'framed';
    const pages = [{ id: 'p1', kind: firstKind, auto: false, nodes: [] }];
    let ordinal = 1;
    for (const b of blocks) {
        if (b && b.type === 'pageBreak') {
            ordinal += 1;
            const attrs = (b.attrs ?? {});
            pages.push({
                id: typeof attrs.pid === 'string' && attrs.pid ? attrs.pid : `p${ordinal}`,
                kind: typeof attrs.kind === 'string' && attrs.kind ? attrs.kind : 'framed',
                auto: attrs.auto === true,
                nodes: [],
                breakAttrs: attrs,
            });
            continue;
        }
        pages[pages.length - 1].nodes.push(b);
    }
    return pages;
}
export function mergePages(pages, base) {
    const content = [];
    pages.forEach((p, i) => {
        if (i > 0) {
            content.push({
                type: 'pageBreak',
                attrs: { ...(p.breakAttrs ?? {}), pid: p.id, kind: p.kind, auto: p.auto },
            });
        }
        for (const node of p.nodes)
            content.push(node);
    });
    return {
        ...base,
        type: typeof base.type === 'string' ? base.type : 'doc',
        attrs: { ...(base.attrs ?? {}), pageKind: pages[0]?.kind ?? 'framed' },
        content,
    };
}
/* ── block resolution + fingerprints ─────────────────────────────────── */
export function resolveBlock(pages, pageId, blockPath) {
    const page = pages.find((p) => p.id === pageId);
    if (!page)
        return null;
    let list = page.nodes;
    let block = null;
    for (let i = 0; i < blockPath.length; i += 1) {
        const idx = blockPath[i];
        if (!Array.isArray(list) || idx < 0 || idx >= list.length)
            return null;
        block = list[idx];
        if (!block || typeof block !== 'object')
            return null;
        if (i < blockPath.length - 1) {
            if (!Array.isArray(block.content))
                return null;
            list = block.content;
        }
    }
    return block ? { page, block } : null;
}
export function targetFingerprint(pageId, blockPath, blockType, text) {
    return createHash('sha256')
        .update([pageId, blockPath.join('.'), blockType, text].join('\u0000'))
        .digest('hex')
        .slice(0, 32);
}
/** A block is supported only when its inline content is plain text nodes.
 *  Equations, images, hard breaks and other inline atoms are deliberately
 *  rejected: the operation layer must never guess how to persist them. */
function textSegments(block) {
    const content = Array.isArray(block.content) ? block.content : [];
    const segs = [];
    for (const node of content) {
        if (!node || node.type !== 'text' || typeof node.text !== 'string')
            return null;
        if (!node.text)
            continue;
        segs.push({ text: node.text, marks: Array.isArray(node.marks) ? node.marks : [] });
    }
    return segs;
}
export function textOfBlock(block) {
    const segs = textSegments(block);
    if (!segs)
        return '';
    return segs.map((s) => s.text).join('');
}
export function isTextBlock(block) {
    return block.type === 'paragraph' || block.type === 'heading';
}
/* ── operations ──────────────────────────────────────────────────────── */
const sameMarks = (a, b) => JSON.stringify(a) === JSON.stringify(b);
function mergeSegments(segs) {
    const out = [];
    for (const s of segs) {
        if (!s.text)
            continue;
        const last = out[out.length - 1];
        if (last && sameMarks(last.marks, s.marks))
            last.text += s.text;
        else
            out.push({ text: s.text, marks: s.marks });
    }
    return out;
}
function marksAt(segs, offset) {
    let pos = 0;
    for (const s of segs) {
        const end = pos + s.text.length;
        if (offset >= pos && offset < end)
            return s.marks;
        pos = end;
    }
    const last = segs[segs.length - 1];
    return last ? last.marks : [];
}
/** Splice [from,to) with `insert` (empty string = pure deletion) while
 *  preserving the marks of every untouched fragment. */
function spliceText(segs, from, to, insert) {
    const out = [];
    const insertMarks = marksAt(segs, from);
    let inserted = false;
    const pushInsert = () => {
        if (inserted)
            return;
        inserted = true;
        if (insert)
            out.push({ text: insert, marks: insertMarks });
    };
    let pos = 0;
    for (const s of segs) {
        const start = pos;
        const end = pos + s.text.length;
        pos = end;
        if (end < from) {
            out.push({ ...s });
            continue;
        }
        if (start > to) {
            pushInsert();
            out.push({ ...s });
            continue;
        }
        if (start < from)
            out.push({ text: s.text.slice(0, from - start), marks: s.marks });
        if (from === to) {
            pushInsert();
            out.push({ text: s.text.slice(from - start), marks: s.marks });
            continue;
        }
        pushInsert();
        if (end > to)
            out.push({ text: s.text.slice(to - start), marks: s.marks });
    }
    pushInsert();
    return mergeSegments(out);
}
function toggleMark(marks, mark, action) {
    const matches = (m) => m?.type === mark.type && JSON.stringify(m?.attrs ?? {}) === JSON.stringify(mark.attrs ?? {});
    if (action === 'remove')
        return marks.filter((m) => !matches(m));
    if (marks.some(matches))
        return marks;
    return [...marks, mark.attrs ? { type: mark.type, attrs: mark.attrs } : { type: mark.type }];
}
/** textStyle is a single CONTAINER mark: colour/size/family patches merge
 *  into the existing mark instead of stacking duplicate textStyle marks
 *  (which ProseMirror re-merges anyway, with surprising attr loss). */
function setTextStyleMark(marks, attrs, action) {
    const existing = marks.find((m) => m?.type === 'textStyle');
    const next = { ...(existing?.attrs ?? {}) };
    for (const [key, value] of Object.entries(attrs)) {
        if (action === 'remove' || value === null)
            delete next[key];
        else
            next[key] = value;
    }
    const rest = marks.filter((m) => m?.type !== 'textStyle');
    return Object.keys(next).length ? [...rest, { type: 'textStyle', attrs: next }] : rest;
}
function applyMarkToRange(segs, from, to, mark, action) {
    const apply = (marks) => mark.type === 'textStyle' ? setTextStyleMark(marks, mark.attrs ?? {}, action) : toggleMark(marks, mark, action);
    const out = [];
    let pos = 0;
    for (const s of segs) {
        const start = pos;
        const end = pos + s.text.length;
        pos = end;
        const insideStart = Math.max(start, from);
        const insideEnd = Math.min(end, to);
        if (insideStart >= insideEnd) {
            out.push({ ...s });
            continue;
        }
        if (start < insideStart)
            out.push({ text: s.text.slice(0, insideStart - start), marks: s.marks });
        out.push({
            text: s.text.slice(insideStart - start, insideEnd - start),
            marks: apply(s.marks),
        });
        if (end > insideEnd)
            out.push({ text: s.text.slice(insideEnd - start), marks: s.marks });
    }
    return mergeSegments(out);
}
function writeSegments(block, segs) {
    const content = segs
        .filter((s) => s.text.length > 0)
        .map((s) => {
        const node = { type: 'text', text: s.text };
        if (s.marks.length)
            node.marks = s.marks;
        return node;
    });
    if (content.length)
        block.content = content;
    else
        delete block.content;
}
const STALE = 'این بخش از جزوه دیگر با پیشنهاد هم‌خوان نیست؛ ممکن است متن پس از ثبت پیشنهاد تغییر کرده باشد.';
/**
 * Apply ONE proposal operation to a §4 document and return the new document.
 * Everything is validated here (target exists, text still matches, the op is
 * supported, the merged doc still passes snapshot validation). On any
 * mismatch the caller gets a typed ApiError with a Persian message and a
 * machine-readable `code` in meta — nothing is mutated.
 */
export function applyOpToDoc(doc, target, op) {
    /* Work on a deep copy: the caller's document (a Note row, a live room
       projection, or a preview) must never be mutated — block objects are
       shared by reference with the source JSON. */
    const working = structuredClone(doc);
    /* floating objects live in the note-scoped root array, not inside pages */
    if (op.type === 'setFloatAttrs')
        return applyFloatAttrs(working, target, op);
    const pages = splitPages(working);
    const found = resolveBlock(pages, target.pageId, target.blockPath);
    if (!found)
        throw new ApiError(409, STALE, { code: 'proposal_stale' });
    const { block } = found;
    const blockType = String(block.type);
    if (op.type === 'setBlockAttrs') {
        if (target.from !== 0 || target.to !== 0 || target.expected !== '') {
            throw new ApiError(400, 'تغییر قالب‌بندی باید کل بلوک را هدف بگیرد و متن مرجع نداشته باشد.');
        }
        const cleaned = validateAttrs(blockType, op.attrs);
        const attrs = { ...(block.attrs ?? {}) };
        for (const [key, value] of Object.entries(cleaned)) {
            if (value === null)
                delete attrs[key];
            else
                attrs[key] = value;
        }
        if (Object.keys(attrs).length)
            block.attrs = attrs;
        else
            delete block.attrs;
        const text = textOfBlock(block);
        const newDoc = mergePages(pages, working);
        const validation = validateNoteDocument(newDoc);
        if (!validation.ok) {
            throw new ApiError(422, 'اعمال این پیشنهاد سند را نامعتبر می‌کند و انجام نشد.', {
                code: 'invalid_result',
                reason: validation.reason,
            });
        }
        return {
            doc: newDoc,
            before: text,
            after: text,
            fingerprint: targetFingerprint(target.pageId, target.blockPath, blockType, text),
        };
    }
    if (!isTextBlock(block)) {
        throw new ApiError(422, 'این پیشنهاد به بخشی از جزوه اشاره می‌کند که ویرایش متنی روی آن پشتیبانی نمی‌شود.', {
            code: 'unsupported_target',
        });
    }
    const segs = textSegments(block);
    if (!segs) {
        throw new ApiError(422, 'در این بخش عناصر غیرمتنی وجود دارد و پیشنهاد متنی روی آن اعمال نمی‌شود.', {
            code: 'unsupported_target',
        });
    }
    const before = segs.map((s) => s.text).join('');
    const fingerprint = targetFingerprint(target.pageId, target.blockPath, blockType, before);
    if (target.from < 0 || target.to < target.from || target.to > before.length) {
        throw new ApiError(409, STALE, { code: 'proposal_stale' });
    }
    const current = before.slice(target.from, target.to);
    if (current !== target.expected)
        throw new ApiError(409, STALE, { code: 'proposal_stale' });
    switch (op.type) {
        case 'replaceText':
        case 'insertText':
        case 'deleteText': {
            if (op.type === 'insertText' && target.from !== target.to) {
                throw new ApiError(400, 'محدودهٔ درج باید نقطه‌ای (خالی) باشد.');
            }
            if (op.type === 'deleteText' && target.from === target.to) {
                throw new ApiError(400, 'محدودهٔ حذف خالی است.');
            }
            if (op.type === 'replaceText' && target.from === target.to) {
                throw new ApiError(400, 'برای درج متن از نوع «افزودن» استفاده کنید.');
            }
            const insert = op.type === 'deleteText' ? '' : op.text;
            writeSegments(block, spliceText(segs, target.from, target.to, insert));
            break;
        }
        case 'setMark': {
            if (target.from === target.to)
                throw new ApiError(400, 'برای قالب‌بندی باید بخشی از متن انتخاب شود.');
            const mark = normalizeMark(op.mark);
            writeSegments(block, applyMarkToRange(segs, target.from, target.to, mark, op.action));
            break;
        }
        case 'setBlockType': {
            if (target.from !== 0 || target.to !== before.length) {
                throw new ApiError(400, 'تغییر نوع بلوک باید کل پاراگراف را هدف بگیرد.');
            }
            block.type = op.blockType;
            const attrs = { ...(block.attrs ?? {}) };
            if (op.blockType === 'heading')
                attrs.level = op.level ?? 2;
            else
                delete attrs.level;
            if (Object.keys(attrs).length)
                block.attrs = attrs;
            else
                delete block.attrs;
            break;
        }
        default:
            throw new ApiError(422, 'این نوع تغییر پشتیبانی نمی‌شود.', { code: 'unsupported_op' });
    }
    const newDoc = mergePages(pages, working);
    const mergedSegs = textSegments(block);
    const after = mergedSegs ? mergedSegs.map((s) => s.text).join('') : before;
    const validation = validateNoteDocument(newDoc);
    if (!validation.ok) {
        throw new ApiError(422, 'اعمال این پیشنهاد سند را نامعتبر می‌کند و انجام نشد.', {
            code: 'invalid_result',
            reason: validation.reason,
        });
    }
    return { doc: newDoc, before, after, fingerprint };
}
/** apply an attribute patch to ONE floating object (root floatingElements).
 *  Position/size/typography are editable; identity and image data are not. */
function applyFloatAttrs(working, target, op) {
    if (target.from !== 0 || target.to !== 0 || target.expected !== '') {
        throw new ApiError(400, 'تغییر قالب شیء شناور نباید متن مرجع داشته باشد.');
    }
    const floats = Array.isArray(working.floatingElements)
        ? working.floatingElements
        : null;
    if (!floats)
        throw new ApiError(409, STALE, { code: 'proposal_stale' });
    const index = floats.findIndex((f) => f && typeof f === 'object' && String(f.id ?? '') === op.floatId);
    if (index < 0)
        throw new ApiError(409, STALE, { code: 'proposal_stale' });
    const original = floats[index];
    const cleaned = validateAttrs('floatingElement', op.attrs);
    const next = { ...original };
    for (const [key, value] of Object.entries(cleaned)) {
        if (value === null)
            delete next[key];
        else
            next[key] = value;
    }
    floats[index] = next;
    const validation = validateNoteDocument(working);
    if (!validation.ok) {
        throw new ApiError(422, 'اعمال این پیشنهاد سند را نامعتبر می‌کند و انجام نشد.', {
            code: 'invalid_result',
            reason: validation.reason,
        });
    }
    return {
        doc: working,
        before: typeof original.text === 'string' ? original.text : '',
        after: typeof next.text === 'string' ? next.text : '',
        fingerprint: targetFingerprint(target.pageId, [], 'floatingElement', op.floatId),
    };
}
/** Dry-run used at creation time: validates the target + op without keeping
 *  the result, so only actionable proposals are ever stored. */
export function inspectTarget(doc, target, op) {
    const outcome = applyOpToDoc(doc, target, op);
    return { fingerprint: outcome.fingerprint };
}
