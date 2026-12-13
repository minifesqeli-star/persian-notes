/**
 * AI note generator — ENGINE-BOUNDARY tests.
 *
 * These prove the property that was broken: when a provider is configured, the
 * document in the draft/preview is the one the MODEL wrote (title, headings,
 * blocks, paragraph text). The deterministic structurer may not replace it.
 *
 * The provider is mocked at the `fetch` level — the same boundary the real
 * OpenAI-compatible client uses — so no live model is called and no key is
 * needed. These tests exercise the integration logic (prompt → transport →
 * schema validation → bounded repair → IR → TipTap), NOT a live model.
 *
 * Run:  npx tsx --test server/src/test/ainotes.engine.test.mts
 */
import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
/* env is read once at import time → configure it BEFORE importing the pipeline */
process.env.NODE_ENV = 'test';
process.env.AI_PROVIDER = 'openai';
process.env.OPENAI_API_KEY = 'test-key-not-a-secret';
process.env.OPENAI_BASE_URL = 'https://provider.invalid/v1';
process.env.OPENAI_MODEL = 'gpt-6-luna';
process.env.OPENAI_TIMEOUT_MS = '5000';
const { generateNoteDraft } = await import('../services/ai/notes/pipeline.js');
const { llmConfigured } = await import('../services/ai/notes/llm.js');
const { sectionsToNoteContent, plainTextOfDoc } = await import('../services/ai/notes/tipTap.js');
let calls = [];
let outlineReply = () => ({ status: 500 });
let sectionsReply = () => ({ status: 500 });
const realFetch = globalThis.fetch;
function installProvider(outline, sections) {
    outlineReply = outline;
    sectionsReply = sections;
    calls = [];
    globalThis.fetch = (async (_url, init) => {
        const body = JSON.parse(String(init?.body ?? '{}'));
        calls.push({ messages: body.messages });
        assert.equal(body.model, 'gpt-6-luna', 'the configured model id is what goes on the wire');
        const isOutline = body.messages.some((m) => m.content.includes('مرحلهٔ outline'));
        const reply = (isOutline ? outlineReply : sectionsReply)(body, calls.length);
        if (reply.status !== 200) {
            return new Response(reply.raw ?? '{"error":"upstream"}', {
                status: reply.status,
                headers: { 'Content-Type': 'application/json' },
            });
        }
        return new Response(JSON.stringify({ choices: [{ message: { role: 'assistant', content: reply.content ?? '' } }] }), { status: 200, headers: { 'Content-Type': 'application/json' } });
    });
}
const OUTLINE = JSON.stringify({
    title: 'جزوهٔ آزمون موتور هوش مصنوعی',
    sections: [
        { title: 'آغاز', level: 1 },
        { title: 'میانه', level: 2 },
    ],
});
const AI_SECTIONS = JSON.stringify({
    sections: [
        {
            title: 'آغاز',
            level: 1,
            blocks: [
                { kind: 'heading', level: 1, text: 'آغاز' },
                { kind: 'paragraph', text: 'این جمله را خود مدل نوشت و در متن ورودی نیست.' },
            ],
        },
    ],
});
const LESSON = [
    'قلب انسان چهار حفره دارد و خون را در دو مسیر ریوی و سیستمیک پمپ می‌کند.',
    'بطن چپ دیوارهٔ ضخیم‌تری دارد و فشار سیستولیک را تأمین می‌کند.',
    'دریچهٔ میترال بین دهلیز و بطن چپ قرار دارد.',
].join('\n');
beforeEach(() => {
    calls = [];
});
afterEach(() => {
    globalThis.fetch = realFetch;
});
/* ── the engine boundary ──────────────────────────────────────────────── */
describe('AI engine boundary — the model authors the document', () => {
    it('uses a provider when one is configured (precondition for every test here)', () => {
        assert.equal(llmConfigured(), true);
    });
    it('the AI title, headings and paragraph text reach the preview document', async () => {
        installProvider(() => ({ status: 200, content: OUTLINE }), () => ({ status: 200, content: AI_SECTIONS }));
        const draft = await generateNoteDraft({ ownerId: 'u1', text: LESSON, noteType: 'full' });
        assert.equal(draft.provider, 'openai-compatible', 'a provider draft is reported as such');
        assert.equal(draft.title, 'جزوهٔ آزمون موتور هوش مصنوعی', 'the title is the one the model derived');
        assert.equal(draft.sections[0].title, 'آغاز');
        assert.ok(!draft.warnings.some((w) => w.code === 'local_engine'), 'no internal-engine disclosure on an AI draft');
        const text = plainTextOfDoc(sectionsToNoteContent(draft.sections));
        assert.ok(text.includes('این جمله را خود مدل نوشت'), 'the model text is rendered, not a template');
        assert.ok(!text.includes('چهار حفره'), 'the local structurer did not re-emit source sentences as the body');
    });
    it('the internal structurer is not used after a valid AI response', async () => {
        installProvider(() => ({ status: 200, content: OUTLINE }), () => ({ status: 200, content: AI_SECTIONS }));
        const draft = await generateNoteDraft({ ownerId: 'u1', text: LESSON, noteType: 'full' });
        /* The local engine only ever emits verbatim source sentences with headings
           sliced from the source. This source has no heading line at all, so a
           section titled «آغاز» plus a paragraph that is absent from the source can
           only come from the model's document. */
        assert.notEqual(draft.provider, 'local-structurer');
        assert.equal(draft.sections.length, 1);
        assert.deepEqual(draft.sections[0].blocks.map((b) => b.kind), ['heading', 'paragraph']);
        assert.equal(draft.sections[0].blocks[1].kind === 'paragraph' && draft.sections[0].blocks[1].text, 'این جمله را خود مدل نوشت و در متن ورودی نیست.');
    });
    it('supported blocks and heading levels survive validation and TipTap conversion', async () => {
        const rich = JSON.stringify({
            sections: [
                {
                    title: 'میانه',
                    level: 2,
                    blocks: [
                        { kind: 'heading', level: 2, text: 'میانه' },
                        { kind: 'paragraph', text: 'توضیح پیوستهٔ مدل.' },
                        { kind: 'bullets', items: ['مورد یک', 'مورد دو'] },
                        { kind: 'keyterm', term: 'پیش‌بار', text: 'نیرویی که کشش فیبر را زیاد می‌کند.' },
                        { kind: 'callout', variant: 'important', title: 'نکته', text: 'این نکته را مدل ساخت.' },
                        { kind: 'table', header: ['ویژگی', 'مقدار'], rows: [['ضربان', 'هفتاد']] },
                        { kind: 'formula', latex: 'CO = HR \\times SV' },
                    ],
                },
            ],
        });
        installProvider(() => ({ status: 200, content: JSON.stringify({ title: 'عنوان', sections: [{ title: 'میانه', level: 1 }] }) }), () => ({ status: 200, content: rich }));
        const draft = await generateNoteDraft({ ownerId: 'u1', text: LESSON, noteType: 'full' });
        const doc = sectionsToNoteContent(draft.sections);
        const types = new Set();
        const walk = (node) => {
            if (!node || typeof node !== 'object')
                return;
            const n = node;
            if (n.type)
                types.add(n.type);
            if (n.type === 'heading')
                assert.equal(n.attrs?.level, 2, 'the model heading level survives');
            for (const child of n.content ?? [])
                walk(child);
        };
        walk(doc);
        for (const expected of ['heading', 'paragraph', 'bulletList', 'keyTermBlock', 'calloutBlock', 'table', 'formulaBlock']) {
            assert.ok(types.has(expected), `expected node ${expected} in the converted document`);
        }
    });
});
/* ── failure handling ─────────────────────────────────────────────────── */
describe('AI engine boundary — failures are reported, never faked', () => {
    it('a provider failure produces an error, not a locally generated "AI" result', async () => {
        installProvider(() => ({ status: 500, raw: '{"error":"boom"}' }), () => ({ status: 500, raw: '{"error":"boom"}' }));
        await assert.rejects(() => generateNoteDraft({ ownerId: 'u1', text: LESSON, noteType: 'full' }), (err) => {
            assert.match(err.message, /هیچ جزوه‌ای ساخته نشد/);
            assert.ok(!err.message.includes('موتور ساختاری'), 'the failure must not be disguised as the internal engine');
            assert.equal(err.status, 502);
            return true;
        });
    });
    it('invalid structured output gets exactly ONE bounded repair request', async () => {
        let sectionCalls = 0;
        installProvider(() => ({ status: 200, content: OUTLINE }), () => {
            sectionCalls += 1;
            return { status: 200, content: JSON.stringify({ sections: [{ title: 'بی‌بلوک', level: 9 }] }) };
        });
        await assert.rejects(() => generateNoteDraft({ ownerId: 'u1', text: LESSON, noteType: 'full' }), /هیچ بخش معتبری تولید نکرد/);
        assert.equal(sectionCalls, 2, 'one initial call + exactly one repair call');
    });
    it('a successful repair is what reaches the draft', async () => {
        let sectionCalls = 0;
        installProvider(() => ({ status: 200, content: OUTLINE }), () => {
            sectionCalls += 1;
            if (sectionCalls === 1) {
                return { status: 200, content: JSON.stringify({ sections: [{ title: 'ناقص', level: 1, blocks: [{ kind: 'image' }] }] }) };
            }
            return { status: 200, content: AI_SECTIONS };
        });
        const draft = await generateNoteDraft({ ownerId: 'u1', text: LESSON, noteType: 'full' });
        assert.equal(sectionCalls, 2);
        assert.equal(draft.provider, 'openai-compatible');
        assert.ok(plainTextOfDoc(sectionsToNoteContent(draft.sections)).includes('این جمله را خود مدل نوشت'));
    });
    it('a repair failure never substitutes the internal engine', async () => {
        installProvider(() => ({ status: 200, content: OUTLINE }), () => ({ status: 200, content: 'this is not json at all' }));
        await assert.rejects(() => generateNoteDraft({ ownerId: 'u1', text: LESSON, noteType: 'full' }), (err) => {
            assert.match(err.message, /هیچ بخش معتبری تولید نکرد/);
            assert.match(err.message, /JSON/);
            return true;
        });
    });
});
/* ── fidelity and long input ──────────────────────────────────────────── */
describe('AI engine boundary — fidelity and long input', () => {
    it('missing source numbers are surfaced as a warning, not a silent engine swap', async () => {
        const numbered = [
            'سرعت فیلتراسیون گلومرولی حدود ۱۲۵ میلی‌لیتر در دقیقه است.',
            'حجم ادرار روزانه بین ۰٫۸ تا ۲ لیتر تغییر می‌کند.',
            'غلظت سدیم پلاسما ۱۳۵ تا ۱۴۵ میلی‌مول در لیتر است.',
        ].join('\n');
        installProvider(() => ({ status: 200, content: OUTLINE }), () => ({
            status: 200,
            content: JSON.stringify({
                sections: [
                    {
                        title: 'کلیه',
                        level: 1,
                        blocks: [
                            { kind: 'heading', level: 1, text: 'کلیه' },
                            { kind: 'paragraph', text: 'این پاراگراف عمداً هیچ عددی از متن را نگه نداشته است.' },
                        ],
                    },
                ],
            }),
        }));
        const draft = await generateNoteDraft({ ownerId: 'u1', text: numbered, noteType: 'full' });
        assert.equal(draft.provider, 'openai-compatible', 'the AI document is kept');
        assert.ok(draft.warnings.some((w) => w.code === 'lost_numbers'), 'the numeric deviation is visible to the user');
    });
    it('a long source is not truncated: every chunk reaches the model and is merged in order', async () => {
        const markers = Array.from({ length: 18 }, (_, i) => `MARKER-${i + 1}`);
        const long = markers
            .map((marker) => `${'این جملهٔ توضیحی برای آزمون قطعه‌بندی متن است. '.repeat(12)} نشانگر ${marker} در این بخش آمده است.`)
            .join('\n\n');
        assert.ok(long.length > 9_000, 'precondition: the source is longer than one chunk');
        installProvider(() => ({ status: 200, content: JSON.stringify({ title: 'سند بلند', sections: [{ title: 'بخش', level: 1 }] }) }), (body) => {
            const source = body.messages[body.messages.length - 1].content;
            /* the chunk is answered with one section per marker it contains — the
               model is the only thing that can decide this structure */
            const found = [...source.matchAll(/MARKER-\d+/g)].map((m) => m[0]);
            const unique = [...new Set(found)];
            return {
                status: 200,
                content: JSON.stringify({
                    sections: unique.map((marker) => ({
                        title: `بخش ${marker}`,
                        level: 1,
                        blocks: [
                            { kind: 'heading', level: 1, text: `بخش ${marker}` },
                            { kind: 'paragraph', text: `پاراگراف مدل برای ${marker}.` },
                        ],
                    })),
                }),
            };
        });
        const draft = await generateNoteDraft({ ownerId: 'u1', text: long, noteType: 'full' });
        const sectionCalls = calls.filter((c) => c.messages.some((m) => m.content.includes('این بخش از متن درس را به سند جزوه تبدیل کن')));
        assert.ok(sectionCalls.length > 1, 'the long source was split into several provider calls');
        const text = plainTextOfDoc(sectionsToNoteContent(draft.sections));
        for (const marker of markers) {
            assert.ok(text.includes(marker), `chunk result for ${marker} is in the document`);
        }
        assert.equal(draft.partial, false);
    });
});
