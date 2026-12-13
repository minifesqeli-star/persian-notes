/**
 * «ساخت هوشمند جزوه» — options, structured-output contract and intensity.
 * Run: npm run test:ainotes -w server
 *
 * The workflow's guarantees that can be proven without a browser/model:
 *   · the three optional choices have honest defaults and are validated;
 *   · a wording-preserving intensity never summarizes (the type is forced
 *     back to «کامل» and the user is told);
 *   · «فقط قالب‌بندی» keeps every published sentence verbatim;
 *   · «آماده‌سازی کامل» removes only exact repeated passages;
 *   · model JSON passes the Zod contract, and a malformed payload never
 *     enters the IR unchanged (it is rebuilt into supported blocks);
 *   · the draft keeps purpose/intensity and the public view leaks no owner
 *     id or source offsets.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_EDIT_INTENSITY, DEFAULT_NOTE_PURPOSE, EDIT_INTENSITIES, EDIT_INTENSITY_IDS, NOTE_PURPOSES, NOTE_PURPOSE_IDS, isWordingPreserving, publicDraft, } from '../services/ai/notes/types.js';
import { effectiveNoteType, generationOptionsSchema, normalizeOptions, } from '../services/ai/notes/options.js';
import { parseAiSections } from '../services/ai/notes/schema.js';
import { generateNoteDraft } from '../services/ai/notes/pipeline.js';
import { _resetDraftStore } from '../services/ai/notes/jobs.js';
import { analyzeSource, normalizeForNotes } from '../services/ai/notes/source.js';
import { buildLocalDraft } from '../services/ai/notes/localGenerator.js';
const LESSON = `فیزیولوژی قلب — جلسهٔ چهارم

سیکل قلبی
سیکل قلبی عبارت است از توالی انقباض و انبساط دهلیزها و بطن‌ها. هر سیکل قلبی در حالت استراحت حدود ۰٫۸ ثانیه طول می‌کشد.
- سیستول دهلیزی: ۰٫۱ ثانیه
- سیستول بطنی: ۰٫۳ ثانیه
- دیاستول: ۰٫۴ ثانیه
برون‌ده قلبی در حالت استراحت حدود ۵ لیتر در دقیقه است (HR × SV).

نکته امتحانی: حجم ضربه‌ای (SV) برابر تفاضل حجم پایان دیاستول و حجم پایان سیستول است.
مثال: اگر EDV برابر ۱۲۰ میلی‌لیتر و ESV برابر ۵۰ میلی‌لیتر باشد، SV برابر ۷۰ میلی‌لیتر خواهد بود.
`;
const REPEATED = `بخش اول
این یک پاراگراف تکراری است که برای آزمون حذف تکرار نوشته شده و بیش از شصت نویسه طول دارد تا شناسایی شود.
بخش دوم
این یک پاراگراف تکراری است که برای آزمون حذف تکرار نوشته شده و بیش از شصت نویسه طول دارد تا شناسایی شود.
`;
function blockText(block) {
    switch (block.kind) {
        case 'heading':
        case 'paragraph':
        case 'example':
        case 'callout':
            return block.text;
        case 'bullets':
        case 'numbers':
            return block.items.join(' ');
        case 'keyterm':
            return `${block.term} ${block.text}`;
        case 'table':
            return [block.header, ...block.rows].map((row) => row.join(' ')).join(' ');
        case 'question':
            return `${block.question} ${block.answer}`;
        case 'formula':
            return block.latex;
        default:
            return '';
    }
}
function allText(sections) {
    return sections.flatMap((section) => section.blocks.map(blockText)).join('\n');
}
function kinds(sections) {
    return sections.flatMap((section) => section.blocks.map((block) => block.kind));
}
describe('smart note — option catalog and validation', () => {
    it('exposes every purpose and intensity with stable ids', () => {
        assert.equal(NOTE_PURPOSES.length, 6);
        assert.deepEqual(NOTE_PURPOSE_IDS, ['general', 'lecture', 'textbook', 'exam', 'medical', 'research']);
        assert.equal(EDIT_INTENSITIES.length, 4);
        assert.deepEqual(EDIT_INTENSITY_IDS, ['format', 'language', 'reorganize', 'comprehensive']);
        assert.ok(EDIT_INTENSITIES.every((item) => item.label && item.description));
    });
    it('defaults to the non-destructive choices and clamps the instruction', () => {
        const options = normalizeOptions({});
        assert.equal(options.purpose, DEFAULT_NOTE_PURPOSE);
        assert.equal(options.intensity, DEFAULT_EDIT_INTENSITY);
        assert.equal(options.instruction, undefined);
        const whitespace = normalizeOptions({ instruction: '   همهٔ   جزئیات   را نگه دار  ' });
        assert.equal(whitespace.instruction, 'همهٔ جزئیات را نگه دار');
        const parsed = generationOptionsSchema.parse({});
        assert.equal(parsed.purpose, 'general');
        assert.equal(parsed.intensity, 'reorganize');
    });
    it('rejects an unknown intensity and an oversized instruction', () => {
        assert.equal(generationOptionsSchema.safeParse({ intensity: 'rewrite-everything' }).success, false);
        assert.equal(generationOptionsSchema.safeParse({ purpose: 'poetry' }).success, false);
        assert.equal(generationOptionsSchema.safeParse({ instruction: 'x'.repeat(601) }).success, false);
        assert.equal(generationOptionsSchema.safeParse({ instruction: 'x'.repeat(600) }).success, true);
    });
    it('never lets a wording-preserving intensity summarize', () => {
        for (const intensity of ['format', 'language']) {
            assert.equal(isWordingPreserving(intensity), true);
            const result = effectiveNoteType('summary', intensity);
            assert.equal(result.noteType, 'full');
            assert.equal(result.overridden, true);
        }
        for (const intensity of ['reorganize', 'comprehensive']) {
            const result = effectiveNoteType('summary', intensity);
            assert.equal(result.noteType, 'summary');
            assert.equal(result.overridden, false);
        }
    });
});
describe('smart note — structured output contract', () => {
    it('accepts a well-formed sections payload', () => {
        const result = parseAiSections([
            {
                title: 'سیکل قلبی',
                level: 1,
                blocks: [
                    { kind: 'heading', level: 1, text: 'سیکل قلبی' },
                    { kind: 'paragraph', text: 'متن منبع' },
                    { kind: 'table', header: ['موضوع', 'توضیح'], rows: [['الف', 'ب']] },
                ],
            },
        ]);
        assert.equal(result.ok, true);
        assert.equal(result.errors.length, 0);
        assert.equal(result.sections.length, 1);
        assert.equal(result.sections[0].level, 1);
        assert.ok(result.sections[0].blocks.some((block) => block.kind === 'table'));
    });
    it('rejects an unsupported node kind but keeps the usable content', () => {
        const result = parseAiSections([
            {
                title: 'بخش',
                level: 1,
                blocks: [
                    { kind: 'heading', level: 1, text: 'بخش' },
                    { kind: 'paragraph', text: 'متنی که باید بماند' },
                    { kind: 'html', html: '<script>alert(1)</script>' },
                ],
            },
        ]);
        assert.equal(result.ok, false);
        assert.ok(result.errors.length > 0);
        const text = allText(result.sections);
        assert.ok(text.includes('متنی که باید بماند'));
        assert.ok(!text.includes('<script'));
        assert.ok(result.sections.every((section) => section.blocks.every((block) => block.kind !== 'html')));
    });
    it('rejects a malformed table and degrades it to readable items', () => {
        const result = parseAiSections([
            {
                title: 'جدول ناقص',
                level: 1,
                blocks: [
                    { kind: 'heading', level: 1, text: 'جدول ناقص' },
                    { kind: 'table', header: ['تنها یک ستون'], rows: [['سلول']] },
                ],
            },
        ]);
        assert.equal(result.ok, false);
        assert.ok(result.errors.length > 0);
        /* the tolerant rebuild never silently keeps an invalid table */
        assert.ok(result.sections.every((section) => section.blocks.every((block) => block.kind !== 'table')));
    });
    it('rejects an invalid heading level and an empty section list', () => {
        const badLevel = parseAiSections([
            { title: 'بخش', level: 7, blocks: [{ kind: 'paragraph', text: 'متن' }] },
        ]);
        assert.equal(badLevel.ok, false);
        assert.equal(parseAiSections([]).ok, false);
        assert.equal(parseAiSections(null).ok, false);
    });
});
describe('smart note — intensity-aware generation', () => {
    it('formatting-only keeps source sentences verbatim and adds no boxes', async () => {
        _resetDraftStore();
        const draft = await generateNoteDraft({
            ownerId: 'u-format',
            text: LESSON,
            noteType: 'full',
            intensity: 'format',
            purpose: 'lecture',
        });
        const text = allText(draft.sections).replace(/\s+/g, ' ');
        assert.ok(text.includes("عبارت است از توالی انقباض و انبساط"), text.slice(0, 400));
        assert.ok(text.includes('برون‌ده قلبی در حالت استراحت حدود ۵ لیتر در دقیقه است'));
        const used = new Set(kinds(draft.sections));
        for (const kind of used) {
            assert.ok(['heading', 'paragraph', 'bullets', 'numbers', 'table'].includes(kind), `unexpected ${kind}`);
        }
        assert.equal(draft.intensity, 'format');
        assert.equal(draft.purpose, 'lecture');
        assert.ok(draft.warnings.some((warning) => warning.code === 'intensity'));
    });
    it('language correction normalizes spelling without changing the type', async () => {
        _resetDraftStore();
        const source = 'مقدمه\nاین جمله را می خواهم برای جزوه امتحان کنم و مقدار ۰٫۸ را نگه دار.';
        const draft = await generateNoteDraft({
            ownerId: 'u-language',
            text: source,
            noteType: 'summary',
            intensity: 'language',
            purpose: 'exam',
        });
        /* the source analyzer already applies the project's normalizer, and the
           language intensity finishes the same pass over the published blocks */
        assert.equal(normalizeForNotes(source).includes('می\u200Cخواهم'), true);
        const text = allText(draft.sections);
        assert.ok(text.includes('می\u200Cخواهم'));
        assert.ok(!text.includes('می خواهم'));
        assert.ok(text.includes('۰٫۸'));
        /* the summarizing type is overridden rather than dropping content */
        assert.equal(draft.noteType, 'full');
        assert.ok(draft.warnings.some((warning) => warning.code === 'intensity'));
    });
    it('comprehensive preparation removes only exact repeated passages', async () => {
        _resetDraftStore();
        const draft = await generateNoteDraft({
            ownerId: 'u-comprehensive',
            text: REPEATED,
            noteType: 'full',
            intensity: 'comprehensive',
            purpose: 'general',
        });
        const text = allText(draft.sections);
        const count = text.split('این یک پاراگراف تکراری است').length - 1;
        assert.equal(count, 1, text);
        assert.ok(draft.warnings.some((warning) => warning.code === 'unsupported_structure'));
    });
    it('keeps the default behavior for reorganize and never leaks internals', async () => {
        _resetDraftStore();
        const draft = await generateNoteDraft({
            ownerId: 'u-reorganize',
            text: LESSON,
            noteType: 'full',
            purpose: 'medical',
            intensity: 'reorganize',
        });
        assert.equal(draft.intensity, 'reorganize');
        assert.equal(draft.purpose, 'medical');
        assert.ok(kinds(draft.sections).includes('callout'));
        const pub = publicDraft(draft);
        assert.equal(pub.purpose, 'medical');
        assert.equal(pub.intensity, 'reorganize');
        assert.equal('ownerId' in pub, false);
        assert.ok(pub.sections.every((section) => section.sourceSpan === null));
    });
    it('the local structurer also honours the wording-preserving modes', () => {
        const model = analyzeSource(LESSON);
        for (const intensity of ['format', 'language']) {
            const local = buildLocalDraft(model, 'full', undefined, { intensity, purpose: 'lecture' });
            const text = allText(local.sections).replace(/\s+/g, ' ');
            assert.ok(text.includes('هر سیکل قلبی در حالت استراحت حدود ۰٫۸ ثانیه طول می‌کشد.'));
            assert.ok(!kinds(local.sections).includes('question'));
        }
    });
});
