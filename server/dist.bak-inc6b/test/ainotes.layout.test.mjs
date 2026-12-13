/**
 * AI note pagination / document-validation / design / key-vault tests.
 * Run: npm run test:ainotes -w server
 *
 * These are pure Node tests (no database, no browser, no network model call).
 * They pin the behaviour the editor depends on:
 *   · a long lesson becomes MULTIPLE A4 pages using the existing pageBreak
 *     node, with no empty page and no silently dropped text;
 *   · splitting happens only at safe boundaries and every page fits;
 *   · headings are kept with their following block;
 *   · commit-time document validation rejects anything outside the editor's
 *     AI node subset / page-break format;
 *   · note design values are bounded and color/font sanitised;
 *   · user API keys are encrypted at rest and a tampered vault payload fails
 *     closed;
 *   · custom provider URLs reject SSRF-capable targets.
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { USABLE, countPages, estimateNodeHeight, paginateDoc, } from '../services/ai/notes/pagination.js';
import { GENERATED_DOC_LIMITS, validateGeneratedDoc, } from '../services/ai/notes/validateDoc.js';
import { sanitizeNoteDesign } from '../services/ai/notes/design.js';
import { decryptSecret, encryptSecret, keyHint, sameSecret } from '../services/ai/keyVault.js';
import { assertSafeBaseUrl } from '../services/ai/providerConfig.js';
const lessonParagraph = (n) => `جملهٔ شمارهٔ ${n}. ` +
    'این جمله برای آزمون صفحه‌بندی نوشته شده است و باید بدون هیچ تغییری از متن منبع باقی بماند. '.repeat(7);
function paragraph(text) {
    return { type: 'paragraph', content: [{ type: 'text', text }] };
}
function heading(text, level = 1) {
    return { type: 'heading', attrs: { level }, content: [{ type: 'text', text }] };
}
function docText(node) {
    const walk = (n) => {
        if (n.type === 'text')
            return n.text ?? '';
        return (n.content ?? []).map(walk).join(' ');
    };
    return (Array.isArray(node) ? node : [node]).map(walk).join(' ').replace(/\s+/g, ' ').trim();
}
/** body text without repeated table headers (a split table repeats its header
 *  on every page by design; that is layout, not duplicated content) */
function docBodyText(node) {
    const walk = (n) => {
        if (n.type === 'tableHeader')
            return '';
        if (n.type === 'text')
            return n.text ?? '';
        return (n.content ?? []).map(walk).join(' ');
    };
    return (Array.isArray(node) ? node : [node]).map(walk).join(' ').replace(/\s+/g, ' ').trim();
}
function pagesOf(doc) {
    const pages = [[]];
    for (const node of doc.content ?? []) {
        if (node.type === 'pageBreak')
            pages.push([]);
        else
            pages[pages.length - 1].push(node);
    }
    return pages;
}
describe('AI note pagination — A4 page model', () => {
    it('turns a long lesson into several real pageBreak-separated pages', () => {
        const flowing = {
            type: 'doc',
            content: [
                heading('فصل اول — تنظیم قلب'),
                ...Array.from({ length: 45 }, (_, i) => paragraph(lessonParagraph(i + 1))),
                heading('فصل دوم — گردش خون', 2),
                ...Array.from({ length: 30 }, (_, i) => paragraph(lessonParagraph(i + 100))),
            ],
        };
        const result = paginateDoc(flowing);
        assert.ok(result.pageCount > 1, 'a lesson this long must not remain one sheet');
        assert.equal(result.pageCount, countPages(result.doc));
        assert.equal(result.doc.content?.[0]?.type, 'heading');
        assert.notEqual(result.doc.content?.at(-1)?.type, 'pageBreak');
        const insertedBreaks = (result.doc.content ?? []).filter((n) => n.type === 'pageBreak');
        assert.ok(insertedBreaks.length > 0);
        assert.ok(insertedBreaks.every((b) => b.attrs?.auto === true), 'layout breaks must be re-packable');
        const pids = insertedBreaks.map((b) => b.attrs?.pid);
        assert.equal(new Set(pids).size, pids.length, 'page ids must stay unique after re-packing');
        for (let i = 1; i < (result.doc.content?.length ?? 0); i += 1) {
            assert.ok(!(result.doc.content[i - 1].type === 'pageBreak' && result.doc.content[i].type === 'pageBreak'), 'there must never be an empty page');
        }
        assert.equal(docText(result.doc), docText(flowing), 'no source text may be dropped');
        for (const [index, height] of result.pageHeights.entries()) {
            assert.ok(height <= USABLE.height + 2 || result.warnings.some((w) => w.message.includes(`صفحهٔ ${index + 1}`)), `page ${index + 1} height ${height} exceeds the printable A4 height`);
        }
    });
    it('fills every page with safe fragments instead of moving whole blocks at ~70% capacity', () => {
        const longList = (n) => ({
            type: 'bulletList',
            content: Array.from({ length: n }, (_, i) => ({
                type: 'listItem',
                content: [paragraph(lessonParagraph(i + 200))],
            })),
        });
        const table = {
            type: 'table',
            content: [
                { type: 'tableRow', content: ['ردیف', 'توضیح'].map((t) => ({ type: 'tableHeader', content: [paragraph(t)] })) },
                ...Array.from({ length: 10 }, (_, i) => ({
                    type: 'tableRow',
                    content: [paragraph(`${i + 1}`), paragraph(`توضیح کوتاه ${i + 1}`)],
                })),
            ],
        };
        const keyTerm = (text) => ({
            type: 'keyTermBlock',
            attrs: { term: 'واژه' },
            content: [paragraph(text)],
        });
        const flowing = {
            type: 'doc',
            content: [
                heading('بخش اول'),
                ...Array.from({ length: 12 }, (_, i) => paragraph(lessonParagraph(i))),
                heading('بخش دوم', 2),
                longList(10),
                heading('بخش سوم', 2),
                table,
                keyTerm(lessonParagraph(500)),
                keyTerm(lessonParagraph(501)),
                ...Array.from({ length: 12 }, (_, i) => paragraph(lessonParagraph(i + 600))),
            ],
        };
        const result = paginateDoc(flowing);
        const pages = pagesOf(result.doc);
        assert.ok(pages.length > 2);
        assert.equal(docBodyText(result.doc), docBodyText(flowing));
        pages.slice(0, -1).forEach((_page, index) => {
            assert.ok(result.pageHeights[index] >= USABLE.height * 0.88, `page ${index + 1} only filled ${Math.round((result.pageHeights[index] / USABLE.height) * 100)}%`);
        });
        assert.ok(result.pageHeights.every((h) => h <= USABLE.height + 2));
    });
    it('splits one oversized paragraph at sentence/word boundaries and keeps its text', () => {
        const long = `${Array.from({ length: 120 }, (_, i) => `این جملهٔ بلند شمارهٔ ${i + 1} است.`).join(' ')}`;
        const flowing = { type: 'doc', content: [paragraph(long)] };
        const result = paginateDoc(flowing);
        assert.ok(result.pageCount > 1, 'the paragraph must be split across pages');
        assert.equal(docText(result.doc), docText(flowing));
        assert.equal(result.warnings.filter((w) => w.code === 'oversized_block').length, 0);
        assert.ok(result.pageHeights.every((h) => h <= USABLE.height + 2));
    });
    it('keeps every heading together with the block that follows it', () => {
        const flowing = {
            type: 'doc',
            content: Array.from({ length: 30 }, (_, i) => [
                heading(`عنوان ${i + 1}`),
                paragraph(lessonParagraph(i + 1)),
                paragraph(lessonParagraph(i + 50)),
            ]).flat(),
        };
        const result = paginateDoc(flowing);
        const pages = pagesOf(result.doc);
        /* a heading must not be the final node of a page when a following block
           exists somewhere in the document (the packer moved it instead) */
        pages.forEach((page, index) => {
            const last = page[page.length - 1];
            if (last?.type === 'heading') {
                assert.equal(index, pages.length - 1, 'orphan heading at the bottom of a page');
            }
        });
        assert.ok(pages.length > 1);
    });
    it('preserves an explicit page break instead of merging the pages', () => {
        const flowing = {
            type: 'doc',
            content: [heading('یک'), paragraph('متن اول'), { type: 'pageBreak', attrs: { pid: 'p2' } }, heading('دو'), paragraph('متن دوم')],
        };
        const result = paginateDoc(flowing);
        assert.ok(result.pageCount >= 2);
        const pages = pagesOf(result.doc);
        const breaks = (result.doc.content ?? []).filter((n) => n.type === 'pageBreak');
        assert.ok(breaks.length > 0);
        assert.ok(breaks.every((b) => b.attrs?.auto !== true), 'an explicit break must stay hard');
        assert.equal(breaks[0]?.attrs?.pid, 'p2', 'an explicit page id is preserved');
        assert.ok(pages[0].some((n) => n.type === 'paragraph'));
        assert.ok(pages[1].some((n) => n.type === 'heading'));
    });
    it('bounds page creation and reports the truncation instead of looping', () => {
        const flowing = {
            type: 'doc',
            content: Array.from({ length: 80 }, (_, i) => paragraph(lessonParagraph(i))),
        };
        const result = paginateDoc(flowing, { maxPages: 2 });
        assert.equal(result.pageCount, 2);
        assert.ok(result.warnings.some((w) => w.code === 'page_limit'));
    });
    it('adds the page kind to inserted breaks so blank/notebook pages stay blank/notebook', () => {
        const flowing = {
            type: 'doc',
            attrs: { pageKind: 'blank' },
            content: Array.from({ length: 20 }, (_, i) => paragraph(lessonParagraph(i))),
        };
        const result = paginateDoc(flowing);
        const breaks = (result.doc.content ?? []).filter((n) => n.type === 'pageBreak');
        assert.ok(breaks.length > 0);
        assert.ok(breaks.every((b) => b.attrs?.kind === 'blank'));
        assert.ok(breaks.every((b) => b.attrs?.auto === true));
    });
    it('measures content with the real design margins (paragraph spacing)', () => {
        const text = 'یک پاراگراف کوتاه برای سنجش فاصله.';
        const plain = estimateNodeHeight(paragraph(text));
        const words = 'یک پاراگراف بلندتر '.repeat(20);
        const long = estimateNodeHeight(paragraph(words));
        assert.ok(long > plain, 'a longer paragraph must estimate taller');
    });
});
describe('AI note document validation — commit boundary', () => {
    const valid = () => ({
        type: 'doc',
        content: [
            heading('فصل'),
            paragraph('متن'),
            { type: 'pageBreak', attrs: { pid: 'p2', kind: 'framed' } },
            {
                type: 'calloutBlock',
                attrs: { kind: 'important', title: 'نکته', styleBg: '#ffeedd' },
                content: [paragraph('محتوا')],
            },
        ],
    });
    it('accepts the canonical paginated document shape', () => {
        const result = validateGeneratedDoc(valid());
        assert.equal(result.ok, true, result.errors.join(' | '));
        assert.equal(result.pageCount, 2);
    });
    it('rejects unknown nodes, raw attrs, unsafe colors and malformed breaks', () => {
        const script = validateGeneratedDoc({ type: 'doc', content: [{ type: 'script' }] });
        assert.equal(script.ok, false);
        const color = valid();
        color.content[1].attrs = { styleBg: 'red' };
        assert.equal(validateGeneratedDoc(color).ok, false);
        const attr = valid();
        attr.content[1].attrs = { onclick: 'alert(1)' };
        assert.equal(validateGeneratedDoc(attr).ok, false);
        const start = valid();
        start.content.unshift({ type: 'pageBreak' });
        assert.equal(validateGeneratedDoc(start).ok, false);
        const end = valid();
        end.content.push({ type: 'pageBreak' });
        assert.equal(validateGeneratedDoc(end).ok, false);
        const empty = valid();
        empty.content.splice(2, 0, { type: 'pageBreak' });
        assert.equal(validateGeneratedDoc(empty).ok, false);
    });
    it('caps the number of pages at the same 200 limit as the studio', () => {
        const content = [paragraph('شروع')];
        for (let i = 0; i < GENERATED_DOC_LIMITS.maxPages; i += 1) {
            content.push({ type: 'pageBreak', attrs: { pid: `p${i + 2}` } });
            content.push(paragraph(`صفحهٔ ${i + 1}`));
        }
        const result = validateGeneratedDoc({ type: 'doc', content });
        assert.equal(result.ok, false);
        assert.ok(result.errors.some((e) => e.includes('too many pages')));
    });
});
describe('note design — bounded, sanitised CSS inputs', () => {
    it('keeps valid values and drops invalid colors/fonts/unknown keys', () => {
        const design = sanitizeNoteDesign({
            preset: 'academic',
            border: { primaryColor: '#123456', secondaryColor: 'red', style: 'ornate', thickness: 99 },
            eduBlocks: {
                base: 'tinted',
                borderWidth: 99,
                titleColors: { definition: '#abc', evil: '#fff' },
                fillColors: { important: 'blue' },
            },
            typography: {
                fontFamily: 'Vazirmatn',
                fontSize: 99,
                lineHeight: 0.2,
                accentColor: '#abcdef',
                evil: 'x',
            },
            evil: 'x',
        });
        assert.ok(design);
        const d = design;
        assert.equal(d.border.primaryColor, '#123456');
        assert.equal(d.border.secondaryColor, '#c5a24d');
        assert.equal(d.border.thickness, 3);
        assert.equal(d.eduBlocks.borderWidth, 6);
        assert.deepEqual(d.eduBlocks.titleColors, { definition: '#abc' });
        assert.deepEqual(d.eduBlocks.fillColors, {});
        assert.equal(d.typography.fontFamily, 'Vazirmatn');
        assert.equal(d.typography.fontSize, 22);
        assert.equal(d.typography.lineHeight, 1.4);
        assert.equal(d.typography.accentColor, '#abcdef');
        assert.equal('evil' in d.typography, false);
        assert.equal('evil' in design, false);
    });
    it('rejects a non-object or oversized design payload', () => {
        assert.equal(sanitizeNoteDesign(null), null);
        assert.equal(sanitizeNoteDesign([]), null);
        assert.equal(sanitizeNoteDesign({ border: { sideLabel: 'x'.repeat(33000) } }), null);
    });
});
describe('user AI key vault', () => {
    it('round-trips a key and never stores plaintext', () => {
        const key = 'sk-test-1234567890';
        const enc = encryptSecret(key);
        assert.match(enc, /^v1:[^:]+:[^:]+:[^:]+$/);
        assert.equal(enc.includes(key), false);
        assert.equal(decryptSecret(enc), key);
        assert.equal(decryptSecret(encryptSecret(key)) !== enc, true, 'a fresh IV must randomise the ciphertext');
        assert.equal(keyHint(key), '7890');
        assert.equal(sameSecret(key, key), true);
        assert.equal(sameSecret(key, 'sk-test-1234567891'), false);
    });
    it('fails closed on tampering or a malformed payload', () => {
        const enc = encryptSecret('sk-test-abcdefgh');
        const parts = enc.split(':');
        const tampered = `${parts[0]}:${parts[1]}:${parts[2]}:${parts[3].slice(0, -4)}AAAA`;
        assert.equal(decryptSecret(tampered), null);
        assert.equal(decryptSecret('v1:not-base64:not-base64:not-base64'), null);
        assert.equal(decryptSecret('plaintext-key'), null);
    });
});
describe('AI provider base URL — SSRF guard', () => {
    it('normalises a valid public https URL', async () => {
        assert.equal(await assertSafeBaseUrl('  https://1.1.1.1/v1/  '), 'https://1.1.1.1/v1');
    });
    it('rejects localhost, private IPs, credentials, non-https and non-443 ports', async () => {
        const cases = [
            'http://1.1.1.1/v1',
            'ftp://1.1.1.1/v1',
            'https://localhost/v1',
            'https://127.0.0.1/v1',
            'https://10.10.10.10/v1',
            'https://192.168.1.1/v1',
            'https://169.254.169.254/latest/meta-data',
            'https://[::1]/v1',
            'https://[fd00::1]/v1',
            'https://[::ffff:127.0.0.1]/v1',
            'https://[::ffff:7f00:1]/v1',
            'https://user:pass@1.1.1.1/v1',
            'https://1.1.1.1:8443/v1',
            'not-a-url',
        ];
        for (const url of cases) {
            await assert.rejects(() => assertSafeBaseUrl(url), `expected ${url} to be rejected`);
        }
    });
});
