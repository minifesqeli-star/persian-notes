/* ════════════════════════════════════════════════════════════════════════
   VALIDATION / QA — stage 4 of the pipeline.

   A successful model response never counts as a passing draft. These checks
   are deterministic and run on EVERY draft (local or LLM):
     · structure   — heading nesting, empty sections, duplicated blocks
     · schema      — only known block kinds/attrs may continue
     · fidelity    — numbers and Latin terms of the source must survive, and
                     a number that is NOT in the source is a hard failure
     · presentation— tables must be rectangular, callouts must not flood
   The output is honest: `errors` block the commit, `warnings` travel with the
   preview so the user sees exactly what is doubtful.
   ════════════════════════════════════════════════════════════════════════ */
import { asciiDigits, canonicalNumber, numericTokens } from './source.js';
import { CALLOUT_VARIANTS, clampText, isBlock, stripMarkup } from './structure.js';
import { NOTE_GEN_LIMITS, } from './types.js';
/* ── runtime sanitizing of model-supplied JSON ──────────────────────────
   The LLM returns JSON we do NOT trust: every node is rebuilt from the
   whitelist below, every string is clamped, unknown kinds are dropped (their
   text is never discarded when it can still be a paragraph — that would
   silently lose content). */
function text(value, max = 4000) {
    return typeof value === 'string' ? clampText(value, max) : '';
}
function stringList(value, max = 40) {
    if (!Array.isArray(value))
        return [];
    return value.map((v) => text(v, 800)).filter(Boolean).slice(0, max);
}
export function sanitizeBlock(raw) {
    if (!isBlock(raw))
        return null;
    switch (raw.kind) {
        case 'heading': {
            const t = text(raw.text, 200);
            if (!t)
                return null;
            const level = raw.level === 1 || raw.level === 2 || raw.level === 3 ? raw.level : 2;
            return { kind: 'heading', level, text: t };
        }
        case 'paragraph': {
            const t = text(raw.text);
            return t ? { kind: 'paragraph', text: t } : null;
        }
        case 'bullets':
        case 'numbers': {
            const items = stringList(raw.items);
            return items.length ? { kind: raw.kind, items } : null;
        }
        case 'keyterm': {
            const term = text(raw.term, 200);
            const body = text(raw.text);
            return term && body ? { kind: 'keyterm', term, text: body } : body ? { kind: 'paragraph', text: body } : null;
        }
        case 'callout': {
            const body = text(raw.text);
            if (!body)
                return null;
            const variant = CALLOUT_VARIANTS.has(raw.variant) ? raw.variant : 'important';
            const title = text(raw.title, 200);
            return { kind: 'callout', variant: variant, ...(title ? { title } : {}), text: body };
        }
        case 'example': {
            const body = text(raw.text);
            if (!body)
                return null;
            const title = text(raw.title, 120);
            return { kind: 'example', ...(title ? { title } : {}), text: body };
        }
        case 'table': {
            const header = stringList(raw.header, 8);
            const rowsRaw = Array.isArray(raw.rows) ? raw.rows.slice(0, 40) : [];
            const rows = rowsRaw.map((r) => stringList(r, 8));
            if (header.length < 2) {
                /* a broken table degrades to readable paragraphs — content is kept */
                const lines = rows.filter((r) => r.length).map((r) => r.join(' — '));
                return lines.length ? { kind: 'bullets', items: lines } : null;
            }
            const width = header.length;
            const fixed = rows.filter((r) => r.length > 0).map((r) => (r.length === width ? r : [...r, ...Array(Math.max(0, width - r.length)).fill('')].slice(0, width)));
            return fixed.length ? { kind: 'table', header, rows: fixed } : null;
        }
        case 'question': {
            const question = text(raw.question, 500);
            const answer = text(raw.answer);
            return question && answer ? { kind: 'question', question, answer } : null;
        }
        case 'formula': {
            const latex = text(raw.latex, 1000);
            return latex ? { kind: 'formula', latex } : null;
        }
        default:
            return null;
    }
}
/** rebuild a section list from untrusted data (LLM output / edited text) */
export function sanitizeSections(raw) {
    if (!Array.isArray(raw))
        return [];
    const out = [];
    for (const item of raw.slice(0, NOTE_GEN_LIMITS.maxSections)) {
        if (!item || typeof item !== 'object')
            continue;
        const src = item;
        const title = text(src.title, 200) || 'بخش';
        const levelRaw = src.level;
        const level = levelRaw === 1 || levelRaw === 2 || levelRaw === 3 ? levelRaw : 1;
        const blocks = Array.isArray(src.blocks) ? src.blocks.map(sanitizeBlock).filter((b) => Boolean(b)) : [];
        const withHeading = blocks[0]?.kind === 'heading' ? blocks : [{ kind: 'heading', level, text: title }, ...blocks];
        out.push({
            id: typeof src.id === 'string' && src.id ? src.id.slice(0, 40) : `s${out.length + 1}`,
            title,
            level,
            blocks: withHeading.slice(0, NOTE_GEN_LIMITS.maxBlocksPerSection),
            sourceSpan: null,
        });
    }
    return out;
}
/* ── the deterministic QA pass ─────────────────────────────────────────── */
function blockText(block) {
    switch (block.kind) {
        case 'heading':
        case 'paragraph':
            return block.text;
        case 'bullets':
        case 'numbers':
            return block.items.join(' ');
        case 'keyterm':
            return `${block.term} ${block.text}`;
        case 'callout':
        case 'example':
            return `${block.title ?? ''} ${block.text}`;
        case 'table':
            return [block.header, ...block.rows].map((r) => r.join(' ')).join(' ');
        case 'question':
            return `${block.question} ${block.answer}`;
        case 'formula':
            return block.latex;
        default:
            return '';
    }
}
function normalizeForCompare(s) {
    return asciiDigits(stripMarkup(s))
        .replace(/[\s\u200C]+/g, ' ')
        .replace(/[.،؛:!?؟]/g, '')
        .trim();
}
/** QA of a finished draft against the source it was generated from. */
export function validateDraft(sections, warnings, model, noteType) {
    const errors = [];
    const outWarnings = [...warnings];
    if (!sections.length) {
        errors.push('پیش‌نویس هیچ بخش قابل‌استفاده‌ای ندارد.');
        return { errors, warnings: outWarnings, missingNumbers: [] };
    }
    /* a passage that the USER pasted twice is not a generation defect: in the
       wording-preserving modes the repeat is the faithful output, so it is
       reported for review instead of failing the draft. */
    const sourceParagraphs = new Set(model.paragraphs.map((p) => normalizeForCompare(p.text)));
    /* structure: every section starts with a heading, no level jumps */
    let previousLevel = 1;
    for (const section of sections) {
        const first = section.blocks[0];
        if (!first || first.kind !== 'heading') {
            errors.push(`بخش «${section.title}» با تیتر شروع نمی‌شود.`);
        }
        if (section.level - previousLevel > 1) {
            errors.push(`سطح تیترهای بخش «${section.title}» پرش دارد.`);
        }
        previousLevel = section.level;
        const contentBlocks = section.blocks.filter((b) => b.kind !== 'heading');
        if (!contentBlocks.length) {
            errors.push(`بخش «${section.title}» خالی است.`);
        }
        /* duplicated paragraphs inside one section */
        const seen = new Set();
        for (const block of contentBlocks) {
            const key = normalizeForCompare(blockText(block));
            if (!key) {
                errors.push(`بخش «${section.title}» بلوک خالی دارد.`);
                continue;
            }
            if (key.length > 40 && seen.has(key)) {
                if (sourceParagraphs.has(key)) {
                    outWarnings.push({
                        code: 'unsupported_structure',
                        message: `بخش «${section.title}» یک پاراگراف را دو بار دارد — این تکرار در متن ورودی هم بود و دست‌نخورده نگه داشته شد؛ اگر لازم نیست خودتان حذفش کنید.`,
                        sectionId: section.id,
                    });
                }
                else {
                    errors.push(`بخش «${section.title}» یک پاراگراف تکراری دارد.`);
                }
            }
            seen.add(key);
        }
        /* callout flood: one per three content blocks is the practical ceiling */
        const callouts = contentBlocks.filter((b) => b.kind === 'callout').length;
        if (callouts > Math.max(3, Math.ceil(contentBlocks.length / 3))) {
            outWarnings.push({
                code: 'unsupported_structure',
                message: `بخش «${section.title}» کادرهای تأکیدی بیشتری از حد معمول دارد؛ ممکن است بخشی از متن در کادرها تکرار شده باشد.`,
                sectionId: section.id,
            });
        }
        /* tables must stay rectangular */
        for (const block of contentBlocks) {
            if (block.kind !== 'table')
                continue;
            if (block.header.length < 2 || block.rows.some((r) => r.length !== block.header.length)) {
                errors.push(`جدول بخش «${section.title}» سطر و ستون ناهماهنگ دارد.`);
            }
        }
        /* mixed-direction sanity: a mostly-Latin paragraph inside a Persian note */
        for (const block of contentBlocks) {
            if (block.kind !== 'paragraph')
                continue;
            const latin = (block.text.match(/[A-Za-z]/g) ?? []).length;
            const persian = (block.text.match(/[\u0600-\u06FF]/g) ?? []).length;
            if (persian > 0 && latin > persian * 3) {
                outWarnings.push({
                    code: 'unsupported_structure',
                    message: `بخش «${section.title}» یک پاراگراف عمدتاً لاتین دارد؛ جهت‌نمایی را در ویرایشگر بررسی کنید.`,
                    sectionId: section.id,
                });
            }
        }
    }
    /* ── fidelity: numbers ─────────────────────────────────────────────── */
    const draftText = sections.map((s) => s.blocks.map(blockText).join(' ')).join(' ');
    const draftNumbers = new Map(numericTokens(draftText).map((t) => [canonicalNumber(t), t]));
    const sourceNumbers = new Map(model.numbers.map((t) => [canonicalNumber(t), t]));
    const invented = [...draftNumbers.keys()].filter((n) => !sourceNumbers.has(n)).map((n) => draftNumbers.get(n) ?? n);
    if (invented.length) {
        errors.push(`اعدادی در پیش‌نویس هست که در متن ورودی نیست: ${invented.slice(0, 8).join('، ')}. این نشانهٔ افزوده‌شدن اطلاعات بیرونی است.`);
    }
    const missing = model.numbers.filter((n) => !draftNumbers.has(canonicalNumber(n)));
    if (missing.length) {
        const ratio = model.numbers.length ? missing.length / model.numbers.length : 0;
        if (noteType === 'full' && ratio > 0.15) {
            errors.push(`بخش زیادی از اعداد متن اصلی در جزوهٔ کامل نیامده است: ${missing.slice(0, 8).join('، ')}`);
        }
        else if (noteType !== 'summary' && noteType !== 'exam') {
            outWarnings.push({
                code: 'lost_numbers',
                message: `این اعداد از متن اصلی در پیش‌نویس نیستند: ${missing.slice(0, 8).join('، ')}${missing.length > 8 ? ' …' : ''}`,
            });
        }
    }
    /* ── fidelity: Latin / technical terms ─────────────────────────────── */
    const lowered = draftText.toLowerCase();
    const lostTerms = model.latinTerms.filter((t) => !lowered.includes(t.toLowerCase()));
    if (lostTerms.length) {
        outWarnings.push({
            code: 'lost_terms',
            message: `این اصطلاحات لاتین از متن اصلی در پیش‌نویس نیامده‌اند: ${lostTerms.slice(0, 8).join('، ')}${lostTerms.length > 8 ? ' …' : ''}`,
        });
    }
    return { errors, warnings: outWarnings, missingNumbers: missing };
}
