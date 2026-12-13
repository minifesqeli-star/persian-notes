/* Phase 4 Foundation server checks — run: npm run test:design -w server
   Covers sanitizePageLayout() bounds, enum validation, margin writable clamping,
   and NoteDesign integration. Pure Node, no database. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizePageLayout, type PageLayout } from '../services/ai/notes/layoutSanitizer.js';
import { sanitizeNoteDesign } from '../services/ai/notes/design.js';

test('absent or null layout returns undefined (legacy A4 compatibility)', () => {
  assert.equal(sanitizePageLayout(undefined), undefined);
  assert.equal(sanitizePageLayout(null), undefined);
  const design = sanitizeNoteDesign({ designVersion: 2, border: { enabled: true } });
  assert.ok(design);
  assert.equal(design.layout, undefined);
});

test('valid A5 landscape layout with header/footer/pageNumbers is preserved', () => {
  const out = sanitizePageLayout({
    version: 1,
    size: { preset: 'A5', widthMm: 148, heightMm: 210 },
    orientation: 'landscape',
    margins: { top: 12, right: 14, bottom: 16, left: 14 },
    columns: { count: 2, gapMm: 8 },
    header: { enabled: true, text: '  فصل اول  ', distanceMm: 10 },
    footer: { enabled: false, text: '', distanceMm: 6 },
    pageNumbers: { enabled: true, position: 'center', format: 'persian' },
  });
  assert.ok(out);
  assert.equal(out.version, 1);
  assert.equal(out.size.preset, 'A5');
  assert.equal(out.size.widthMm, 148);
  assert.equal(out.size.heightMm, 210);
  assert.equal(out.orientation, 'landscape');
  assert.deepEqual(out.margins, { top: 12, right: 14, bottom: 16, left: 14 });
  assert.deepEqual(out.columns, { count: 2, gapMm: 8, separator: false });
  assert.equal(out.header?.enabled, true);
  assert.equal(out.header?.text, 'فصل اول');
  assert.equal(out.pageNumbers?.format, 'persian');
});

test('invalid preset/orientation/columns/pageNumbers fall back safely', () => {
  const out = sanitizePageLayout({
    size: { preset: 'TABLOID', widthMm: 9999, heightMm: 10 },
    orientation: 'diagonal',
    columns: { count: 99, gapMm: -5 },
    pageNumbers: { enabled: true, position: 'nowhere', format: 'roman' },
  });
  assert.ok(out);
  assert.equal(out.size.preset, 'A4');
  assert.equal(out.size.widthMm, 210);
  assert.equal(out.size.heightMm, 297);
  assert.equal(out.orientation, 'portrait');
  assert.equal(out.columns.count, 1);
  assert.equal(out.columns.gapMm, 0);
  assert.equal(out.pageNumbers?.position, 'end');
  assert.equal(out.pageNumbers?.format, 'persian');
});

test('custom size dimensions clamp to safe mm bounds', () => {
  const out = sanitizePageLayout({
    size: { preset: 'custom', widthMm: 10, heightMm: 2000 },
  });
  assert.ok(out);
  assert.equal(out.size.preset, 'custom');
  assert.ok(out.size.widthMm >= 50 && out.size.widthMm <= 100);
  assert.ok(out.size.heightMm >= 400 && out.size.heightMm <= 600);
});

test('excessive margins are clamped so writable area never collapses below minimum', () => {
  const out = sanitizePageLayout({
    size: { preset: 'custom', widthMm: 100, heightMm: 100 },
    orientation: 'portrait',
    margins: { top: 80, right: 80, bottom: 80, left: 80 },
  });
  assert.ok(out);
  const writableW = out.size.widthMm - out.margins.left - out.margins.right;
  const writableH = out.size.heightMm - out.margins.top - out.margins.bottom;
  assert.ok(writableW >= 30 - 0.1, `writableW=${writableW}`);
  assert.ok(writableH >= 30 - 0.1, `writableH=${writableH}`);
});

test('sanitizeNoteDesign wires layout sanitization end-to-end', () => {
  const d = sanitizeNoteDesign({
    layout: {
      size: { preset: 'Letter' },
      orientation: 'portrait',
      margins: { top: -5, right: 20, bottom: 20, left: 20 },
    },
  });
  assert.ok(d);
  const layout = d.layout as PageLayout | undefined;
  assert.ok(layout);
  assert.equal(layout.size.preset, 'Letter');
  assert.equal(layout.size.widthMm, 215.9);
  assert.equal(layout.margins.top, 0);
});

test('Phase 4.2: empty header/footer text omitted, distances clamp, page numbers persist', () => {
  const out = sanitizePageLayout({
    size: { preset: 'A4' },
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    header: { enabled: true, text: '   ', distanceMm: 999 },
    footer: { enabled: false, text: '', distanceMm: -3 },
    pageNumbers: { enabled: true, position: 'start', format: 'latin' },
  });
  assert.ok(out);
  assert.equal(out.header?.enabled, true);
  assert.equal(out.header?.text, undefined, 'blank header text is omitted');
  assert.equal(out.header?.distanceMm, 40, 'distance clamps to max');
  assert.equal(out.footer?.distanceMm, 0, 'distance clamps to min');
  assert.equal(out.pageNumbers?.enabled, true);
  assert.equal(out.pageNumbers?.position, 'start');
  assert.equal(out.pageNumbers?.format, 'latin');
});

test('Phase 4.3: columns count 1..4, gap clamp, separator persist', () => {
  const out = sanitizePageLayout({
    size: { preset: 'A4' },
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    columns: { count: 4, gapMm: 8, separator: true },
  });
  assert.ok(out);
  assert.equal(out.columns.count, 4);
  assert.equal(out.columns.gapMm, 8);
  assert.equal(out.columns.separator, true);

  const bad = sanitizePageLayout({
    size: { preset: 'A4' },
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    columns: { count: 9, gapMm: 99, separator: false },
  });
  assert.ok(bad);
  assert.equal(bad.columns.count, 1);
  assert.equal(bad.columns.gapMm, 30);
});

test('Phase 4.2: long header text is capped to 120 chars', () => {
  const out = sanitizePageLayout({
    size: { preset: 'A5' },
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    header: { enabled: true, text: 'س'.repeat(300), distanceMm: 8 },
  });
  assert.ok(out);
  assert.equal(out.header?.text?.length, 120);
});
