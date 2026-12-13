/**
 * AI note generator — pipeline tests (node:test, no database needed).
 * Run:  npx tsx --test server/src/test/ainotes.test.mts
 *
 * These cover the parts that decide whether a generated note may exist at
 * all: source analysis, per-type structure, strict source fidelity (invented
 * numbers / lost numbers / lost terms), ambiguous passages, long-input
 * chunking, bounded repair, schema sanitizing and the IR → TipTap mapping.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeSource, canonicalNumber, chunkSource, numericTokens } from '../services/ai/notes/source.js';
import { buildLocalDraft } from '../services/ai/notes/localGenerator.js';
import { repairSections, generateNoteDraft } from '../services/ai/notes/pipeline.js';
import { sanitizeBlock, sanitizeSections, validateDraft } from '../services/ai/notes/validate.js';
import { sectionsToNoteContent, plainTextOfDoc } from '../services/ai/notes/tipTap.js';
import { draftToText, textToSections } from '../services/ai/notes/format.js';
import { _resetDraftStore, discardDraft, getDraft } from '../services/ai/notes/jobs.js';
const LESSON = `فیزیولوژی قلب — جلسهٔ چهارم

سیکل قلبی
سیکل قلبی عبارت است از توالی انقباض و انبساط دهلیزها و بطن‌ها. هر سیکل قلبی در حالت استراحت حدود ۰٫۸ ثانیه طول می‌کشد.
- سیستول دهلیزی: ۰٫۱ ثانیه
- سیستول بطنی: ۰٫۳ ثانیه
- دیاستول: ۰٫۴ ثانیه
برون‌ده قلبی در حالت استراحت حدود ۵ لیتر در دقیقه است (HR × SV).

نکته امتحانی: حجم ضربه‌ای (SV) برابر تفاضل حجم پایان دیاستول و حجم پایان سیستول است.
مثال: اگر EDV برابر ۱۲۰ میلی‌لیتر و ESV برابر ۵۰ میلی‌لیتر باشد، SV برابر ۷۰ میلی‌لیتر خواهد بود.

تنظیم برون‌ده قلبی
برون‌ده قلبی با فرمول CO = HR × SV محاسبه می‌شود. عامل اصلی تنظیم کوتاه‌مدت، بازگشت وریدی است.
شاید منظور مدرس از «فشار انتهای دیاستول» فشار بطن چپ بوده باشد؟ این جمله در متن با تردید بیان شده است.
سازوکار فرانک-استارلینگ: افزایش کشش فیبرهای قلبی باعث افزایش نیروی انقباض می‌شود.
`;
function sectionsOf(type) {
    const model = analyzeSource(LESSON);
    const local = buildLocalDraft(model, type);
    return local.sections;
}
function allBlocks(sections) {
    return sections.flatMap((s) => s.blocks);
}
describe('AI note generator — input validation', () => {
    it('rejects empty and whitespace-only input', async () => {
        await assert.rejects(() => generateNoteDraft({ ownerId: 'u1', text: '   ', noteType: 'full' }), /متنی برای ساخت جزوه/);
        await assert.rejects(() => generateNoteDraft({ ownerId: 'u1', text: '', noteType: 'full' }), /متنی برای ساخت جزوه/);
    });
    it('rejects input that carries no usable content', async () => {
        await assert.rejects(() => generateNoteDraft({ ownerId: 'u1', text: 'سلام', noteType: 'full' }), /محتوا ندارد/);
    });
    it('rejects oversized input instead of truncating it silently', async () => {
        const huge = 'این یک جملهٔ آزمایشی است. '.repeat(4000);
        await assert.rejects(() => generateNoteDraft({ ownerId: 'u1', text: huge, noteType: 'full' }), /بیش از حد بلند/);
    });
    it('honours the explicit no-fallback setting when the provider is unusable', async () => {
        const config = {
            apiKey: 'sk-test-not-a-real-key',
            baseUrl: 'https://127.0.0.1/v1',
            model: 'test-model',
            timeoutMs: 5_000,
            label: 'test',
        };
        await assert.rejects(() => generateNoteDraft({ ownerId: 'u-none', text: LESSON, noteType: 'full', config, allowLocalFallback: false }), /پاسخ قابل‌استفاده نداد/);
        const local = await generateNoteDraft({ ownerId: 'u-local', text: LESSON, noteType: 'full', config, allowLocalFallback: true });
        assert.equal(local.provider, 'local-structurer');
        assert.ok(local.warnings.some((w) => w.code === 'local_engine'));
    });
});
describe('AI note generator — note types', () => {
    it('«جزوه کامل» keeps every source number and produces headings + definitions', () => {
        const sections = sectionsOf('full');
        assert.ok(sections.length >= 2, 'source headings become sections');
        assert.ok(sections.every((s) => s.blocks[0]?.kind === 'heading'));
        const text = plainTextOfDoc(sectionsToNoteContent(sections));
        const draftNumbers = new Set(numericTokens(text).map((n) => canonicalNumber(n)));
        for (const number of numericTokens(LESSON)) {
            assert.ok(draftNumbers.has(canonicalNumber(number)), `number ${number} must survive`);
        }
        assert.ok(allBlocks(sections).some((b) => b.kind === 'keyterm'), 'the definition became a key-term block');
        assert.ok(allBlocks(sections).some((b) => b.kind === 'example'), 'the example became an example block');
    });
    it('«جزوه امتحانی» adds exam callouts without dropping the content', () => {
        const sections = sectionsOf('exam');
        const blocks = allBlocks(sections);
        assert.ok(blocks.some((b) => b.kind === 'callout' && b.variant === 'exam'));
        const text = plainTextOfDoc(sectionsToNoteContent(sections));
        assert.ok(text.includes('فرانک-استارلینگ'), 'context survives in exam mode');
    });
    it('«خلاصه» is labelled as a summary and stays concise', () => {
        const model = analyzeSource(LESSON);
        const local = buildLocalDraft(model, 'summary');
        assert.ok(local.warnings.some((w) => w.code === 'summary_document'));
        const fullText = plainTextOfDoc(sectionsToNoteContent(sectionsOf('full')));
        const summaryText = plainTextOfDoc(sectionsToNoteContent(local.sections));
        assert.ok(summaryText.length < fullText.length, 'the summary is actually shorter');
    });
    it('«فلش‌کارت» produces question blocks answerable from the source', () => {
        const sections = sectionsOf('flashcards');
        const questions = allBlocks(sections).filter((b) => b.kind === 'question');
        assert.ok(questions.length >= 1);
        for (const q of questions) {
            if (q.kind !== 'question')
                continue;
            assert.ok(q.answer.length > 10, 'an answer is never empty');
            /* the answer is a verbatim passage of the lesson — nothing paraphrased
               by the engine itself */
            const probe = q.answer.replace(/\s+/g, ' ').slice(0, 30);
            assert.ok(LESSON.replace(/\s+/g, ' ').includes(probe), `answer must be source text: ${q.answer.slice(0, 60)}`);
        }
    });
    it('«نمودار درختی» organizes the same material into lists', () => {
        const sections = sectionsOf('tree');
        assert.ok(allBlocks(sections).some((b) => b.kind === 'bullets'));
    });
});
describe('AI note generator — strict source fidelity', () => {
    it('flags a number that is not in the source as a hard error', () => {
        const model = analyzeSource(LESSON);
        const sections = [
            {
                id: 's1',
                title: 'بخش',
                level: 1,
                sourceSpan: null,
                blocks: [
                    { kind: 'heading', level: 1, text: 'بخش' },
                    { kind: 'paragraph', text: 'برون‌ده قلبی در حالت استراحت ۹ لیتر در دقیقه است.' },
                ],
            },
        ];
        const qa = validateDraft(sections, [], model, 'full');
        assert.ok(qa.errors.some((e) => e.includes('اعدادی')), `invented number must be reported: ${qa.errors.join(' | ')}`);
    });
    it('bounded repair removes exactly the offending block and keeps the rest', () => {
        const model = analyzeSource(LESSON);
        const good = { kind: 'paragraph', text: 'سیکل قلبی حدود ۰٫۸ ثانیه است.' };
        const bad = { kind: 'paragraph', text: 'این دارو ۹۹ میلی‌گرم است.' };
        const sections = [
            {
                id: 's1',
                title: 'بخش',
                level: 1,
                sourceSpan: null,
                blocks: [{ kind: 'heading', level: 1, text: 'بخش' }, good, bad],
            },
        ];
        const repaired = repairSections(sections, model);
        assert.equal(repaired.removed, 1);
        assert.equal(repaired.sections.length, 1);
        assert.ok(repaired.sections[0].blocks.some((b) => b.kind === 'paragraph' && b.text === good.text));
        assert.ok(!repaired.sections[0].blocks.some((b) => b.kind === 'paragraph' && b.text === bad.text));
    });
    it('never silently corrects an uncertain passage', () => {
        const model = analyzeSource(LESSON);
        const local = buildLocalDraft(model, 'full');
        const text = plainTextOfDoc(sectionsToNoteContent(local.sections));
        assert.ok(text.includes('شاید'), 'the uncertain sentence is preserved verbatim');
        assert.ok(local.warnings.some((w) => w.code === 'ambiguous_source'), 'the uncertainty is surfaced as a warning');
        const qa = validateDraft(local.sections, local.warnings, model, 'full');
        assert.ok(qa.warnings.some((w) => w.code === 'ambiguous_source'));
    });
    it('reports source numbers that went missing from a full note', () => {
        const model = analyzeSource(LESSON);
        const sections = [
            {
                id: 's1',
                title: 'بخش',
                level: 1,
                sourceSpan: null,
                blocks: [
                    { kind: 'heading', level: 1, text: 'بخش' },
                    { kind: 'paragraph', text: 'سیکل قلبی توضیح داده شد.' },
                ],
            },
        ];
        const qa = validateDraft(sections, [], model, 'full');
        assert.ok(qa.errors.some((e) => e.includes('اعداد')) || qa.warnings.some((w) => w.code === 'lost_numbers'));
    });
});
describe('AI note generator — long input', () => {
    it('chunks long text on topic boundaries and keeps source order', () => {
        const long = Array.from({ length: 12 }, (_, i) => `بخش شمارهٔ ${i + 1}\n${'این جملهٔ توضیحی بخش است. '.repeat(40)}`).join('\n');
        const model = analyzeSource(long);
        const chunks = chunkSource(model.paragraphs, 2000);
        assert.ok(chunks.length > 1, 'long input is chunked');
        const reassembled = chunks.flatMap((c) => c.paragraphs.map((p) => p.text));
        assert.deepEqual(reassembled, model.paragraphs.map((p) => p.text), 'no paragraph is lost or reordered');
        for (const chunk of chunks)
            assert.ok(chunk.span.end > chunk.span.start);
    });
    it('processes a long lesson without silent truncation', async () => {
        _resetDraftStore();
        const long = [LESSON, LESSON.replace('جلسهٔ چهارم', 'جلسهٔ پنجم'), LESSON.replace('جلسهٔ چهارم', 'جلسهٔ ششم')].join('\n\n');
        const draft = await generateNoteDraft({ ownerId: 'u2', text: long, noteType: 'full' });
        assert.ok(draft.sections.length >= 3, 'every part of the source is represented');
        const text = plainTextOfDoc(sectionsToNoteContent(draft.sections));
        assert.ok(text.includes('استارلینگ'));
        discardDraft(draft.id, 'u2');
    });
});
describe('AI note generator — schema safety', () => {
    it('drops unknown node kinds and strips HTML from model output', () => {
        assert.equal(sanitizeBlock({ kind: 'script', text: 'alert(1)' }), null);
        assert.equal(sanitizeBlock({ kind: 'image', src: 'x' }), null);
        const block = sanitizeBlock({ kind: 'paragraph', text: '<img src=x onerror=alert(1)>سلام' });
        assert.ok(block && block.kind === 'paragraph');
        assert.ok(!block.text.includes('<'));
    });
    it('downgrades a broken table instead of emitting an invalid node', () => {
        const block = sanitizeBlock({ kind: 'table', header: ['یک'], rows: [['a', 'b']] });
        assert.ok(block);
        assert.ok(block.kind === 'bullets' || block.kind === 'table');
    });
    it('sanitized sections always start with a heading', () => {
        const sections = sanitizeSections([{ title: 'بخش اول', level: 1, blocks: [{ kind: 'paragraph', text: 'متن' }] }]);
        assert.equal(sections[0].blocks[0].kind, 'heading');
    });
    it('never emits a pageBreak or an unsupported node in the document JSON', () => {
        const doc = sectionsToNoteContent(sectionsOf('full'));
        const allowed = new Set([
            'doc', 'heading', 'paragraph', 'bulletList', 'orderedList', 'listItem',
            'table', 'tableRow', 'tableHeader', 'tableCell',
            'keyTermBlock', 'exampleBlock', 'calloutBlock', 'questionBlock', 'formulaBlock', 'text',
        ]);
        const walk = (node) => {
            if (!node || typeof node !== 'object')
                return;
            const n = node;
            if (n.type)
                assert.ok(allowed.has(n.type), `unexpected node type ${n.type}`);
            if (n.type === 'pageBreak')
                assert.fail('the generator must not force page breaks');
            for (const child of n.content ?? [])
                walk(child);
        };
        walk(doc);
        assert.equal(doc.type, 'doc');
        assert.ok(Array.isArray(doc.content) && doc.content.length > 0);
    });
});
describe('AI note generator — draft editing round-trip', () => {
    it('text → draft → text keeps the content and structure', () => {
        const sections = sectionsOf('full');
        const text = draftToText(sections);
        const back = textToSections(text);
        const before = plainTextOfDoc(sectionsToNoteContent(sections));
        const after = plainTextOfDoc(sectionsToNoteContent(back));
        assert.equal(after.replace(/\s+/g, ' ').trim(), before.replace(/\s+/g, ' ').trim());
    });
    it('a draft is private to its owner', async () => {
        _resetDraftStore();
        const draft = await generateNoteDraft({ ownerId: 'owner-a', text: LESSON, noteType: 'full' });
        assert.ok(getDraft(draft.id, 'owner-a'));
        assert.equal(getDraft(draft.id, 'owner-b'), null);
        discardDraft(draft.id, 'owner-a');
        assert.equal(getDraft(draft.id, 'owner-a'), null);
    });
});
