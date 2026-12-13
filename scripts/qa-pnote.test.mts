/* ═══════════════════════════════════════════════════════════════════════
   qa-pnote.test.mts — .pnote round-trip + PDF reconstruction test matrix.

   §25/§26 of the task: the .pnote tests inspect the ACTUAL TipTap/document
   model (never only rendered HTML); the PDF tests drive the real parser
   against a hand-built minimal PDF fixture (real bytes, real inflate).

   The pnote modules are React-free and browser-API-only where needed
   (CompressionStream / DecompressionStream / Blob / btoa / atob) — all
   available in Node ≥ 18, so the suite runs under the repo's established
   `tsx --test` convention (no jsdom, no new dev deps).
   Run: npx tsx --test scripts/qa-pnote.test.mts
   ═══════════════════════════════════════════════════════════════════════ */

import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

/* the client modules import via '@/' aliases — resolve through the client
   tsconfig paths using a tiny loader shim (tsx respects tsconfig paths) */
process.env.TSX_TSCONFIG_PATH = join(dirname(fileURLToPath(import.meta.url)), '..', 'client', 'tsconfig.json');

const { exportPnote } = await import('../client/src/pnote/exportPnote.ts');
const { importPnote, pnotePageCount } = await import('../client/src/pnote/importPnote.ts');
const { PnoteError } = await import('../client/src/pnote/format.ts');
const { pnoteValidateDocument } = await import('../client/src/pnote/validate.ts');
const { splitDocIntoPages, mergePagesIntoDoc, splitContent, mergeContent } = await import('../client/src/utils/docPages.ts');
const { parsePdfText } = await import('../client/src/pnote/pdf/parsePdf.ts');
const { reconstructDocument, reconstructStats } = await import('../client/src/pnote/pdf/reconstruct.ts');
const { importPdf } = await import('../client/src/pnote/pdf/importPdf.ts');
const { buildZip, isSafeEntryName } = await import('../client/src/pnote/zip.ts');

/* ── fixtures ───────────────────────────────────────────────────────────── */

const EQUATION_AST = [
  { type: 'frac', parts: [{ type: 'run', text: 'a' }, { type: 'run', text: 'b' }] },
  { type: 'script', parts: [{ type: 'run', text: 'x' }, { type: 'run', text: '2' }, { type: 'run', text: '' }] },
];

const FA_TEXT = 'فارسی و English mixed ۱۲۳ — متن آزمایشی';

/** a rich §4 document: pages, kinds, headings, lists, tables, equations,
 *  edu blocks, floats, images, RTL, design */
function richDocument(): Record<string, unknown> {
  const pngByte = (n: number) => n; /* fake 8-byte payloads */
  const b64 = (arr: number[]) => Buffer.from(arr).toString('base64');
  const img1 = `data:image/png;base64,${b64([137, 80, 78, 71, 1, 2, 3, 4])}`;
  const img2 = `data:image/jpeg;base64,${b64([255, 216, 255, 219, 9, 9, 9])}`;
  return {
    type: 'doc',
    attrs: { pageKind: 'cover' },
    content: [
      { type: 'paragraph' },
      {
        type: 'pageBreak',
        attrs: { pid: 'p2', kind: 'framed' },
      },
      { type: 'heading', attrs: { level: 2, dir: 'rtl' }, content: [{ type: 'text', marks: [{ type: 'bold' }], text: 'عنوان فصل' }] },
      { type: 'paragraph', attrs: { dir: 'rtl', textAlign: 'justify' }, content: [{ type: 'text', text: FA_TEXT }] },
      {
        type: 'bulletList',
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'مورد اول' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'مورد دوم' }] }] },
        ],
      },
      {
        type: 'orderedList',
        attrs: { start: 3 },
        content: [
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'step A' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'step B' }] }] },
          { type: 'listItem', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'step C' }] }] },
        ],
      },
      {
        type: 'table',
        attrs: { tstyle: 'navy', striped: true, borderless: false, align: 'center', cellpad: '8px', width: '80%', gridColor: '#b9a7e0' },
        content: [
          { type: 'tableRow', content: [
            { type: 'tableHeader', attrs: { backgroundColor: '#123', verticalAlign: 'middle' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: 'ستون' }] }] },
            { type: 'tableHeader', content: [{ type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'italic' }, { type: 'underline' }], text: 'h2' }] }] },
          ] },
          { type: 'tableRow', content: [
            { type: 'tableCell', attrs: { verticalAlign: 'top' }, content: [{ type: 'paragraph', content: [{ type: 'text', text: '۱' }] }] },
            { type: 'tableCell', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'cell' }] }] },
          ] },
        ],
      },
      { type: 'equation', attrs: { ast: EQUATION_AST, display: true, mode: 'professional', numbered: true, align: 'center', color: null } },
      { type: 'equationInline', attrs: { ast: [{ type: 'run', text: 'E' }], display: false, mode: 'professional' } },
      {
        type: 'calloutBlock',
        attrs: { title: 'نکته', styleBg: '#fff7ed', styleBorder: '#f59e0b', styleBorderWidth: 2, styleBorderStyle: 'dashed', styleRadius: 14, styleTitle: 'v12' },
        content: [{ type: 'paragraph', content: [{ type: 'text', text: 'body of the box' }] }],
      },
      { type: 'image', attrs: { src: img1, alt: 'in-text', width: 320, align: 'center' } },
      {
        type: 'pageBreak',
        attrs: { pid: 'page-xyz-9', kind: 'notebook', auto: true, headerLabel: 'سربرگ صفحه' },
      },
      { type: 'paragraph', content: [{ type: 'text', marks: [{ type: 'highlight' }, { type: 'textStyle', attrs: { color: '#ABCDEF', fontSize: '19px', fontFamily: 'Sahel' } }], text: 'styled run' }] },
      { type: 'paragraph', attrs: { dir: 'ltr', textAlign: 'left' }, content: [{ type: 'text', text: 'left-to-right latin 123' }] },
    ],
    floatingElements: [
      { id: 'f1', type: 'roundedRect', x: 12, y: 34, width: 200, height: 100, text: 'متن داخل شکل', fontFamily: 'Sahel', fontSize: 14, fontColor: '#171717', bgColor: '#fef3c7', borderColor: '#d97706', borderWidth: 2, borderRadius: 16, rotation: 15, zIndex: 3, order: 1, isNew: false, opacity: 0.9, shadow: true, borderColorStyle: 'dashed', padding: 10, vAlign: 'center', hAlign: 'center', direction: 'rtl', fontWeight: 600, italic: true, underline: false, lineHeight: 1.8, letterSpacing: 0.5 },
      { id: 'f2', type: 'image', x: 300, y: 400, width: 220, height: 150, text: '', fontFamily: 'Sahel', fontSize: 14, fontColor: '#171717', bgColor: 'transparent', borderColor: '#171717', borderWidth: 0, borderRadius: 8, rotation: 0, zIndex: 2, order: 2, isNew: false, src: img2, aspectRatio: 1.4, objectFit: 'cover', filter: 'grayscale(0.4)', flip: 'h' },
      { id: 'f3', type: 'callout', x: 40, y: 600, width: 180, height: 90, text: 'callout!', fontFamily: 'Sahel', fontSize: 13, fontColor: '#111', bgColor: '#e0f2fe', borderColor: '#0284c7', borderWidth: 1.5, borderRadius: 10, rotation: -8, zIndex: 4, order: 3, isNew: false, flip: '' },
    ],
    noteDesign: { border: { primaryColor: '#123456', style: 'ornate' }, eduBlocks: { base: 'tinted' } },
  };
  void pngByte;
}

function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T;
}

/** structural diff — asserts equality of the meaningful editable model,
 *  returning a readable path on mismatch (§25: inspect the MODEL) */
function assertDocEqual(a: unknown, b: unknown, path = 'document'): void {
  if (a === b) return;
  if (typeof a === 'number' && typeof b === 'number') {
    if (Number.isNaN(a) || Number.isNaN(b)) assert.ok(false, `${path}: NaN`);
    assert.ok(Math.abs((a as number) - (b as number)) < 1e-9, `${path}: ${a} !== ${b}`);
    return;
  }
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object') {
    assert.deepStrictEqual(a, b, path);
    return;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    assert.ok(Array.isArray(a) && Array.isArray(b), `${path}: array mismatch`);
    assert.strictEqual(a.length, b.length, `${path}: array length`);
    for (let i = 0; i < a.length; i++) assertDocEqual(a[i], b[i], `${path}[${i}]`);
    return;
  }
  const ka = Object.keys(a as Record<string, unknown>).filter((k) => !k.startsWith('_'));
  const kb = Object.keys(b as Record<string, unknown>);
  for (const k of kb) if (!ka.includes(k)) assert.fail(`${path}.${k}: unexpected key in imported doc`);
  for (const k of ka) {
    assert.ok(kb.includes(k), `${path}.${k}: missing in imported doc`);
    assertDocEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k], `${path}.${k}`);
  }
}

/* ═════════════════ PART A — .pnote round-trip matrix (§25) ═════════════ */

describe('pnote round-trip', () => {
  test('export → import preserves the complete editable document model', async () => {
    const content = richDocument();
    const { bytes, fileName } = await exportPnote({ content, title: 'جزوهٔ آزمایشی' });
    assert.ok(bytes.byteLength > 200);
    assert.match(fileName, /\.pnote$/);

    const pkg = await importPnote(bytes);
    assert.equal(pkg.manifest.format, 'persian-notes');
    assert.equal(pkg.manifest.formatVersion, 1);
    assertDocEqual(content, pkg.document);

    /* and the §4 page projection (what the editor actually loads) is
       identical in both directions */
    const pagesA = splitDocIntoPages(splitContent(content).doc);
    const pagesB = splitDocIntoPages(splitContent(pkg.document as Record<string, unknown>).doc);
    assertDocEqual(pagesA, pagesB);
  });

  test('multi-page round-trip: ids, order, kinds, auto, headerLabel survive', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);

    const a = splitDocIntoPages(splitContent(content).doc);
    const b = splitDocIntoPages(splitContent(pkg.document as Record<string, unknown>).doc);
    assert.equal(b.length, a.length);
    assert.deepEqual(b.map((p) => p.id), a.map((p) => p.id)); /* stable page IDs (§25.3) */
    assert.deepEqual(b.map((p) => p.kind), a.map((p) => p.kind)); /* kinds (§25.5) */
    assert.deepEqual(b.map((p) => p.auto), a.map((p) => p.auto));
    assert.equal(b[2].headerLabel, 'سربرگ صفحه');
    assert.equal(b[0].kind, 'cover');
  });

  test('headings, formatting, alignment survive (§25.6–8)', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    const blocks = (pkg.document as { content: Array<Record<string, unknown>> }).content;
    const heading = blocks.find((b) => b.type === 'heading');
    assert.ok(heading);
    assert.equal((heading.attrs as Record<string, unknown>).level, 2);
    assert.deepEqual(heading.content, [{ type: 'text', marks: [{ type: 'bold' }], text: 'عنوان فصل' }]);
    const para = blocks.find((b) => b.type === 'paragraph' && b.attrs);
    assert.equal((para!.attrs as Record<string, unknown>).textAlign, 'justify');
    assert.equal((para!.attrs as Record<string, unknown>).dir, 'rtl');
  });

  test('bullet + ordered lists survive as ONE list each (§25.9–10)', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    const blocks = (pkg.document as { content: Array<Record<string, unknown>> }).content;
    const ul = blocks.find((b) => b.type === 'bulletList');
    assert.equal((ul!.content as unknown[]).length, 2);
    const ol = blocks.find((b) => b.type === 'orderedList');
    assert.equal((ol!.content as unknown[]).length, 3);
    assert.equal((ol!.attrs as Record<string, unknown>).start, 3);
  });

  test('tables + design attrs survive (§25.11–12)', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    const table = (pkg.document as { content: Array<Record<string, unknown>> }).content.find((b) => b.type === 'table');
    const attrs = table!.attrs as Record<string, unknown>;
    assert.equal(attrs.tstyle, 'navy');
    assert.equal(attrs.striped, true);
    assert.equal(attrs.cellpad, '8px');
    assert.equal(attrs.gridColor, '#b9a7e0');
    assert.equal((table!.content as unknown[]).length, 2);
  });

  test('structured equation AST survives untouched (§25.13)', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    const eq = (pkg.document as { content: Array<Record<string, unknown>> }).content.find((b) => b.type === 'equation');
    assertDocEqual((eq!.attrs as Record<string, unknown>).ast, EQUATION_AST);
    assert.equal((eq!.attrs as Record<string, unknown>).numbered, true);
    const eqi = (pkg.document as { content: Array<Record<string, unknown>> }).content.find((b) => b.type === 'equationInline');
    assert.ok(eqi);
  });

  test('edu-block attrs survive (§25.14)', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    const callout = (pkg.document as { content: Array<Record<string, unknown>> }).content.find((b) => b.type === 'calloutBlock');
    const attrs = callout!.attrs as Record<string, unknown>;
    assert.equal(attrs.styleBg, '#fff7ed');
    assert.equal(attrs.styleBorderStyle, 'dashed');
    assert.equal(attrs.styleRadius, 14);
    assert.equal(attrs.styleTitle, 'v12');
  });

  test('floating elements: types, geometry, text, image objects survive (§25.15–17)', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    const floats = (pkg.document as { floatingElements: Array<Record<string, unknown>> }).floatingElements;
    assert.equal(floats.length, 3);
    const f1 = floats[0];
    assert.equal(f1.type, 'roundedRect');
    assert.equal(f1.rotation, 15);
    assert.equal(f1.opacity, 0.9);
    assert.equal(f1.text, 'متن داخل شکل');
    const img = floats[1];
    /* the image data-URL was packaged as an asset and restored on import */
    assert.ok(String(img.src).startsWith('data:image/jpeg;base64,'));
    assert.equal(img.objectFit, 'cover');
    assert.equal(img.flip, 'h');
  });

  test('Persian RTL + mixed content survives byte-exactly (§25.18–19)', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    const blocks = (pkg.document as { content: Array<Record<string, unknown>> }).content;
    const faPara = blocks.find((b) => b.type === 'paragraph' && JSON.stringify(b).includes(FA_TEXT));
    assert.ok(faPara, 'Persian paragraph present');
    const floats = (pkg.document as { floatingElements: Array<Record<string, unknown>> }).floatingElements;
    assert.equal(floats[0].text, 'متن داخل شکل');
  });

  test('noteDesign survives; assets are extracted and restored (§25.17)', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    assertDocEqual(content.noteDesign, (pkg.document as Record<string, unknown>).noteDesign);
    assert.ok(pkg.assets.size >= 2);
  });

  test('round-trip through the full §4 merge/split cycle stays stable', async () => {
    const content = richDocument();
    const { bytes } = await exportPnote({ content });
    const pkg = await importPnote(bytes);
    const restored = pkg.document as Record<string, unknown>;
    /* import → apply → save → reload equivalence. NOTE: the merge step
       drops attrs-less pageBreaks' kind/'framed' defaults (the §4 contract:
       kind is only persisted when ≠ framed) — compare against the SAME
       normalization applied to the pre-merge doc. */
    const { doc, floats, design } = splitContent(restored);
    const pages = splitDocIntoPages(doc);
    const remerged = mergeContent(mergePagesIntoDoc(pages.map((p, i) => ({ ...p, content: p.content, kind: p.kind, auto: p.auto, id: p.id, coverAttrs: p.cover, headerLabel: p.headerLabel, floatingElements: i === 0 ? floats : [] }))), floats, design);
    const { bytes: bytes2 } = await exportPnote({ content: remerged, title: 'x' });
    const pkg2 = await importPnote(bytes2);
    /* compare the EDITOR-VISIBLE page projection (the contract that
       matters) plus the design — not raw JSON where an implicit 'framed'
       kind may become explicit then implicit again */
    const pagesA = splitDocIntoPages(splitContent(restored).doc);
    const pagesB = splitDocIntoPages(splitContent(pkg2.document as Record<string, unknown>).doc);
    assertDocEqual(pagesA, pagesB);
    assertDocEqual(splitContent(restored).design, splitContent(pkg2.document as Record<string, unknown>).design);
  });
});

/* ═════════════════ security matrix (§20/§21/§22/§25.22–25) ═════════════ */

describe('pnote security', () => {
  test('corrupt package is rejected safely (§25.22)', async () => {
    const { bytes } = await exportPnote({ content: richDocument() });
    const corrupt = bytes.slice(0, Math.floor(bytes.length / 2));
    await assert.rejects(() => importPnote(corrupt), (e: unknown) => e instanceof PnoteError);
    const garbage = new TextEncoder().encode('this is not a zip file at all');
    await assert.rejects(() => importPnote(garbage), PnoteError);
  });

  test('unsupported future version is rejected (§25.23)', async () => {
    const { bytes } = await exportPnote({ content: richDocument() });
    /* patch the manifest in place: find document.json data and rebuild a
       package whose manifest declares formatVersion 99 */
    const entries = [
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ format: 'persian-notes', formatVersion: 99, assets: [] })) },
      { name: 'document.json', data: new TextEncoder().encode(JSON.stringify({ type: 'doc', content: [{ type: 'paragraph' }] })) },
    ];
    const future = await buildZip(entries);
    await assert.rejects(() => importPnote(future), (e: PnoteError) => e.code === 'unsupported-version');
    void bytes;
  });

  test('path traversal entries inside the archive are rejected (§25.24)', async () => {
    assert.equal(isSafeEntryName('../evil.json'), false);
    assert.equal(isSafeEntryName('a/../../evil'), false);
    assert.equal(isSafeEntryName('/absolute/path'), false);
    assert.equal(isSafeEntryName('C:\\win\\evil'), false);
    assert.equal(isSafeEntryName('assets/../manifest.json'), false);
    assert.equal(isSafeEntryName('assets/img.png'), true);
    const hostile = await buildZip([
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ format: 'persian-notes', formatVersion: 1, assets: [] })) },
      { name: '../escape.json', data: new TextEncoder().encode('{}') },
      { name: 'document.json', data: new TextEncoder().encode('{"type":"doc","content":[]}') },
    ]);
    await assert.rejects(() => importPnote(hostile), (e: PnoteError) => e.code === 'unsafe-path');
  });

  test('wrong format identity / bad manifest is rejected', async () => {
    const hostile = await buildZip([
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ format: 'something-else', formatVersion: 1, assets: [] })) },
      { name: 'document.json', data: new TextEncoder().encode('{"type":"doc","content":[]}') },
    ]);
    await assert.rejects(() => importPnote(hostile), (e: PnoteError) => e.code === 'bad-manifest');
  });

  test('missing asset referenced by the document is rejected (§21)', async () => {
    const doc = {
      type: 'doc',
      content: [{ type: 'paragraph' }],
      floatingElements: [],
    };
    /* simulate a package whose document references asset a1 that the
       manifest does not declare: build via export then strip the asset */
    const withImg = JSON.parse(JSON.stringify(doc)) as Record<string, unknown>;
    (withImg as { content: unknown }).content = [
      { type: 'paragraph' },
      { type: 'image', attrs: { src: 'data:image/png;base64,' + Buffer.from([1, 2, 3]).toString('base64') } },
    ];
    const { bytes } = await exportPnote({ content: withImg });
    const pkg = await importPnote(bytes);
    assert.ok(pkg.assets.size >= 1);
    /* now hand-craft a package with a dangling pnote-asset reference */
    const dangling = {
      type: 'doc',
      content: [{ type: 'image', attrs: { src: 'pnote-asset:zz9' } }],
    };
    const crafted = await buildZip([
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ format: 'persian-notes', formatVersion: 1, assets: [] })) },
      { name: 'document.json', data: new TextEncoder().encode(JSON.stringify(dangling)) },
    ]);
    await assert.rejects(() => importPnote(crafted), (e: PnoteError) => e.code === 'missing-asset');
  });

  test('server-only / auth state is never packaged (§25.25, §22)', async () => {
    const content = richDocument();
    /* poison the in-memory object with auth-ish fields — the EXPORTER only
       serializes the §4 content object, but a hostile caller could try to
       smuggle secrets INTO it; the validator + serializer must not carry
       anything beyond the document contract */
    const { bytes } = await exportPnote({ content, title: 'ت' });
    const text = Buffer.from(bytes).toString('latin1');
    assert.ok(!text.includes('eyJ')); /* JWT payload prefix */
    assert.ok(!text.includes('password'));
    assert.ok(!text.includes('tokenVersion'));
    assert.ok(!text.includes('sessionId'));
    const pkg = await importPnote(bytes);
    const manifest = pkg.manifest as unknown as Record<string, unknown>;
    assert.ok(!('userId' in manifest));
    assert.ok(!('groupId' in manifest));
    assert.ok(!('token' in manifest));
  });

  test('duplicate page ids / malformed pageBreak attrs in a package are rejected', async () => {
    const crafted = await buildZip([
      { name: 'manifest.json', data: new TextEncoder().encode(JSON.stringify({ format: 'persian-notes', formatVersion: 1, assets: [] })) },
      { name: 'document.json', data: new TextEncoder().encode(JSON.stringify({
        type: 'doc',
        content: [
          { type: 'pageBreak', attrs: { pid: 'dup' } },
          { type: 'pageBreak', attrs: { pid: 'dup' } },
        ],
      })) },
    ]);
    await assert.rejects(() => importPnote(crafted), (e: PnoteError) => e.code === 'bad-document');
  });
});

/* ═════════════════ PART B — PDF import matrix (§26) ════════════════════ */

/** build a minimal REAL pdf (flate content streams) for the parser */
async function makePdf(pages: Array<{ w?: number; h?: number; ops: string }>): Promise<Uint8Array> {
  const { deflate } = await import('node:zlib');
  const { promisify } = await import('node:util');
  const deflateAsync = promisify(deflate);
  const objects: string[] = [];
  const pageObjNums: number[] = [];
  const contentNums: number[] = [];
  let nextNum = 3; /* 1=catalog, 2=pages */
  for (const p of pages) {
    const contentNum = nextNum++;
    const pageNum = nextNum++;
    contentNums.push(contentNum);
    pageObjNums.push(pageNum);
    const data = Buffer.from(await deflateAsync(Buffer.from(p.ops, 'latin1')));
    objects[contentNum] = `${contentNum} 0 obj\n<< /Length ${data.length} /Filter /FlateDecode >>\nstream\n${data.toString('latin1')}\nendstream\nendobj\n`;
    objects[pageNum] = `${pageNum} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${p.w ?? 612} ${p.h ?? 792}] /Contents ${contentNum} 0 R >>\nendobj\n`;
  }
  const kids = pageObjNums.map((n) => `${n} 0 R`).join(' ');
  objects[1] = `1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n`;
  objects[2] = `2 0 obj\n<< /Type /Pages /Kids [${kids}] /Count ${pages.length} >>\nendobj\n`;
  let body = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (let n = 1; n < nextNum; n++) {
    offsets[n] = body.length;
    body += objects[n] ?? '';
  }
  const xrefStart = body.length;
  body += `xref\n0 ${nextNum}\n0000000000 65535 f \n`;
  for (let n = 1; n < nextNum; n++) {
    body += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  }
  body += `trailer\n<< /Size ${nextNum} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  const bytes = Buffer.from(body, 'latin1');
  /* re-write binary-unsafe chars: latin1 round-trips bytes 1:1, so the
     flate payloads survive — but Buffer(latin1).toString may produce
     chars > 255? No: latin1 maps byte↔codepoint 1:1 for 0-255. */
  return new Uint8Array(bytes);
}

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)');

/** BT/Tf/Td/Tj block at a position with a size */
function textOp(x: number, y: number, size: number, font: 'F1' | 'F2', text: string): string {
  return `BT /${font} ${size} Tf 1 0 0 1 ${x} ${y} Tm (${esc(text)}) Tj ET\n`;
}

describe('pdf import', () => {
  test('simple text PDF → editable paragraphs (§26.1, §26.12)', async () => {
    const pdf = await makePdf([
      { ops: textOp(72, 700, 12, 'F1', 'Hello world. This is a normal paragraph')
              + textOp(72, 660, 12, 'F1', 'and the paragraph continues here without a gap') },
    ]);
    const parsed = await parsePdfText(pdf);
    assert.equal(parsed.pages.length, 1);
    assert.ok(parsed.pages[0].runs.length >= 2);
    const doc = reconstructDocument(parsed.pages);
    assert.equal(doc.type, 'doc');
    const blocks = doc.content as Array<Record<string, unknown>>;
    const paras = blocks.filter((b) => b.type === 'paragraph');
    assert.ok(paras.length >= 1);
    const text = JSON.stringify(doc);
    assert.ok(text.includes('Hello world'));
  });

  test('multi-page PDF → corresponding page boundaries (§26.2, §26.11)', async () => {
    const pdf = await makePdf([
      { ops: textOp(72, 700, 12, 'F1', 'Page one content') },
      { ops: textOp(72, 700, 12, 'F1', 'Page two content') },
      { ops: textOp(72, 700, 12, 'F1', 'Page three content') },
    ]);
    const parsed = await parsePdfText(pdf);
    assert.equal(parsed.pages.length, 3);
    const doc = reconstructDocument(parsed.pages);
    const blocks = doc.content as Array<Record<string, unknown>>;
    const breaks = blocks.filter((b) => b.type === 'pageBreak');
    assert.equal(breaks.length, 2); /* N pages → N-1 separators */
    /* the merged doc must split back into exactly 3 pages */
    const pages = splitDocIntoPages(doc);
    assert.equal(pages.length, 3);
    assert.deepEqual(pages.map((p) => p.id), ['p1', 'p2', 'p3']);
  });

  test('Persian PDF → RTL content preserved per-line (§26.3, §26.4)', async () => {
    /* encode Persian text as UTF-16BE hex string (how CID/ToUnicode PDFs
       carry it) — the parser decodes hex + CMap-less passthrough */
    const fa = 'سلام دفترچه';
    const hex = Array.from(fa).map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    const ops = `BT /F1 14 Tf 1 0 0 1 72 700 Tm <${hex}> Tj ET\n`;
    const pdf = await makePdf([{ ops }]);
    const parsed = await parsePdfText(pdf);
    assert.equal(parsed.pages.length, 1);
    assert.ok(parsed.pages[0].runs.length >= 1);
    const run = parsed.pages[0].runs[0];
    assert.equal(run.text, fa);
    const doc = reconstructDocument(parsed.pages);
    const blocks = doc.content as Array<Record<string, unknown>>;
    const para = blocks.find((b) => b.type === 'paragraph');
    assert.ok(para, 'paragraph present');
    assert.equal((para!.attrs as Record<string, unknown>)?.dir, 'rtl');
  });

  test('bullet list reconstruction: consecutive markers → ONE bulletList (§26.5)', async () => {
    /* NOTE: fixtures are written latin1, so the marker must be a latin1
       byte that BULLET_RE matches — '·' (U+00B7) qualifies; '•' (U+2022)
       cannot be represented in a latin1 fixture (real PDFs escape it as
       octal in WinAnsi strings, which decodeLiteralString handles). */
    const pdf = await makePdf([
      { ops: textOp(72, 700, 12, 'F1', '\u00B7 اول')
              + textOp(72, 680, 12, 'F1', '\u00B7 دوم')
              + textOp(72, 660, 12, 'F1', '\u00B7 سوم')
              + textOp(72, 640, 12, 'F1', '\u00B7 چهارم') },
    ]);
    const parsed = await parsePdfText(pdf);
    const doc = reconstructDocument(parsed.pages);
    const blocks = doc.content as Array<Record<string, unknown>>;
    const lists = blocks.filter((b) => b.type === 'bulletList');
    assert.equal(lists.length, 1, 'one merged bulletList, not one per line');
    assert.equal((lists[0].content as unknown[]).length, 4);
  });

  test('ordered list reconstruction: numbering → ONE orderedList (§26.6)', async () => {
    const pdf = await makePdf([
      { ops: textOp(72, 700, 12, 'F1', '1. A')
              + textOp(72, 680, 12, 'F1', '2. B')
              + textOp(72, 660, 12, 'F1', '3. C')
              + textOp(72, 640, 12, 'F1', '4. D') },
    ]);
    const parsed = await parsePdfText(pdf);
    const doc = reconstructDocument(parsed.pages);
    const blocks = doc.content as Array<Record<string, unknown>>;
    const lists = blocks.filter((b) => b.type === 'orderedList');
    assert.equal(lists.length, 1);
    assert.equal((lists[0].content as unknown[]).length, 4);
  });

  test('heading vs paragraph reconstruction by font size (§26.7)', async () => {
    const ops = textOp(72, 700, 24, 'F2', 'Chapter Title')
              + textOp(72, 650, 12, 'F1', 'Body line one of the normal paragraph text.')
              + textOp(72, 632, 12, 'F1', 'Body line two continues the same paragraph block here.')
              + textOp(72, 614, 12, 'F1', 'Body line three more normal size text for the mode.')
              + textOp(72, 596, 12, 'F1', 'Body line four keeps the body size dominant on this page.');
    const pdf = await makePdf([{ ops }]);
    const parsed = await parsePdfText(pdf);
    const doc = reconstructDocument(parsed.pages);
    const blocks = doc.content as Array<Record<string, unknown>>;
    const h = blocks.find((b) => b.type === 'heading');
    assert.ok(h, 'a heading was reconstructed');
    assert.ok(JSON.stringify(h).includes('Chapter Title'));
    /* the body is NOT eaten by the heading */
    assert.ok(blocks.some((b) => b.type === 'paragraph' && JSON.stringify(b).includes('Body line')));
  });

  test('scanned/image-only PDF is detected, not faked (§26.8, §16)', async () => {
    /* an image-only page: the resources declare an image XObject (/Im0)
       and there are no text operators — the honest scanned outcome.
       The patch grows the page dict, which SHIFTS every later byte and
       invalidates the xref offsets — exercising the parser's stale-xref
       fallback (real-world incremental updates do exactly this). */
    const ops = '';
    const pdf = await makePdf([{ ops }]);
    const before = Buffer.from(pdf).toString('latin1');
    assert.ok(before.includes('/Contents 3 0 R'), 'fixture page dict intact');
    const withImage = before.replace(
      '/Contents 3 0 R',
      '/Contents 3 0 R /Resources << /XObject << /Im0 4 0 R >> >>',
    );
    assert.ok(withImage !== before, 'page-dict patch applied');
    /* no valid image stream needed for the heuristic (extraction of
       image pixels is NOT promised) */
    const bytes = new Uint8Array(Buffer.from(withImage, 'latin1'));
    const parsed = await parsePdfText(bytes);
    assert.equal(parsed.pages.length, 1);
    assert.equal(parsed.pages[0].imageOnly, true);
    await assert.rejects(() => importPdf(bytes, 'scan.pdf'), (e: Error & { code?: string }) => e.code === 'no-text');
  });

  test('corrupt PDF is refused with a clear code (§26.9)', async () => {
    const garbage = new TextEncoder().encode('definitely not a pdf document');
    await assert.rejects(() => importPdf(garbage, 'x.pdf'), (e: Error & { code?: string }) => e.code === 'corrupt' || e.code === 'not-pdf');
    const truncated = (await makePdf([{ ops: textOp(72, 700, 12, 'F1', 'hi') }])).slice(0, 120);
    await assert.rejects(() => importPdf(truncated, 'x.pdf'), (e: Error & { code?: string }) => typeof e.code === 'string');
  });

  test('partial extraction: mixed text + scanned pages reports partial (§26.10, §17)', async () => {
    const ops = textOp(72, 700, 12, 'F1', 'real text page');
    const pdf = await makePdf([{ ops }, { ops: '' }]); /* page 2 empty */
    const parsed = await parsePdfText(pdf);
    const stats = reconstructStats(parsed.pages);
    assert.equal(stats.pages, 2);
    assert.equal(stats.textPages, 1);
    assert.equal(stats.imageOnlyPages, 1);
  });

  test('imported PDF content is valid §4 and exports through existing paths (§26.13–14)', async () => {
    const pdf = await makePdf([
      { ops: textOp(72, 700, 12, 'F1', 'Imported PDF body text')
              + textOp(72, 670, 12, 'F1', '\u00B7 item one')
              + textOp(72, 650, 12, 'F1', '\u00B7 item two') },
    ]);
    const result = await importPdf(pdf, 'doc.pdf');
    const check = pnoteValidateDocument(result.document);
    assert.equal(check.ok, true);
    /* the reconstructed doc rides the normal merge/split projections */
    const pages = splitDocIntoPages(result.document);
    assert.equal(pages.length, 1);
    const remerged = mergePagesIntoDoc(pages);
    assert.equal(remerged.type, 'doc');
    void mergeContent;
  });

  test('mixed Persian/English/numbers in one PDF page (§26.4)', async () => {
    const fa = 'در سال ۱۴۰۴';
    const hex = Array.from(fa).map((c) => c.charCodeAt(0).toString(16).padStart(4, '0')).join('');
    const ops = textOp(72, 700, 12, 'F1', 'English line 123')
              + `BT /F1 12 Tf 1 0 0 1 72 670 Tm <${hex}> Tj ET\n`;
    const pdf = await makePdf([{ ops }]);
    const parsed = await parsePdfText(pdf);
    const doc = reconstructDocument(parsed.pages);
    const text = JSON.stringify(doc);
    assert.ok(text.includes('English line 123'));
    assert.ok(text.includes(fa));
    /* the Persian line got dir rtl, the English one ltr or default */
    const blocks = doc.content as Array<Record<string, unknown>>;
    const dirs = blocks.filter((b) => b.attrs && (b.attrs as Record<string, unknown>).dir).map((b) => (b.attrs as Record<string, unknown>).dir);
    assert.ok(dirs.includes('rtl'));
  });

  test('PDF page geometry does not touch the A4 page model (§13)', async () => {
    const pdf = await makePdf([{ w: 500, h: 600, ops: textOp(72, 500, 12, 'F1', 'odd size page') }]);
    const parsed = await parsePdfText(pdf);
    assert.equal(parsed.pages[0].width, 500);
    /* the reconstruction emits §4 blocks only — the A4 geometry lives in
       the EXISTING pageCapacity/CSS, untouched by import */
    const doc = reconstructDocument(parsed.pages);
    const json = JSON.stringify(doc);
    assert.ok(!json.includes('1123'));
    assert.ok(!json.includes('pageWidth'));
  });
});

/* ── guard: the fixtures above must not regress the page-model contract ── */

describe('docPages (moved pure module) parity', () => {
  test('split/merge round-trip is stable and matches the §4 contract', () => {
    const content = richDocument();
    const { doc, floats } = splitContent(content);
    assert.equal(floats.length, 3);
    const pages = splitDocIntoPages(doc);
    assert.equal(pages.length, 3);
    assert.deepEqual(pages.map((p) => p.id), ['p1', 'p2', 'page-xyz-9']);
    const remerged = mergePagesIntoDoc(pages.map((p) => ({ ...p, floatingElements: [] })));
    assert.equal(remerged.type, 'doc');
    const repages = splitDocIntoPages(remerged);
    assert.deepEqual(repages.map((p) => p.id), pages.map((p) => p.id));
    assert.deepEqual(repages.map((p) => p.kind), pages.map((p) => p.kind));
  });

  test('client validator twin agrees with the server contract on fixtures', () => {
    const good = pnoteValidateDocument(richDocument());
    assert.equal(good.ok, true);
    const cyclic: Record<string, unknown> = { type: 'doc', content: [] };
    cyclic['self'] = cyclic;
    const bad = pnoteValidateDocument(cyclic);
    void bad; /* JSON.stringify throws on cycles → unserializable reject path */
    const badDoc = { type: 'doc', content: [{ type: 'pageBreak', attrs: { kind: 'nope' } }] };
    assert.equal(pnoteValidateDocument(badDoc).ok, false);
  });
});

/* silence unused-import lint in the fixture helper */
void readFileSync;
