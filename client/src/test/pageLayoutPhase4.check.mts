/* Phase 4 Foundation client checks — run: npx tsx src/test/pageLayoutPhase4.check.mts
   Covers PageLayout resolution, PageGeometry (Margin Decision B), Border Decision B,
   Floating Objects Decision B, per-page headerLabel export, and Legacy A4 Regression Fixture. */

import {
  MM_TO_PX,
  PX_TO_MM,
  PAGE_SIZE_PRESETS_MM,
  LEGACY_A4_W_PX,
  LEGACY_A4_H_PX,
  resolvePageLayout,
  resolvePageGeometry,
  pageSizeCssVars,
  pageKindSupportsColumns,
} from '../utils/pageGeometry';
import {
  A4_W_PX,
  A4_H_PX,
  FRAMED_PADDING,
  PLAIN_PADDING,
  CORNELL_PADDING,
  GRID_PADDING,
  EXAM_PADDING,
  TIMELINE_PADDING,
  PLANNER_PADDING,
  BOOKLET_PADDING,
  pageContentBounds,
} from '../editor/pageCapacity';
import {
  samePageGeometry,
  transformFloatingObjectPosition,
  transformFloatingElements,
} from '../utils/floatingTransform';
import {
  BORDER_COMPATIBILITY,
  borderViewBoxForGeometry,
  pageBorderSvgString,
} from '../components/border/PageBorder';
import { printCss } from '../utils/printCss';
import { buildPagesHtml } from '../utils/pageModelExport';
import type { FloatingElement } from '../components/editor/FloatingLayer';
import { DEFAULT_BORDER_SETTINGS, type NoteDesign, type PageKind, type PageLayout } from '../types';
import {
  selectPageSizePreset,
  validateAndApplyCustomSize,
  selectOrientation,
  validateAndApplyMargins,
  applyNoteDesignLayout,
  updateHeaderConfig,
  updateFooterConfig,
  updatePageNumbers,
  updateColumns,
} from '../utils/pageLayoutState';
import { runningHeadsHtml, formatPageNumber } from '../utils/runningHeads';

function fail(msg: string): never {
  throw new Error(msg);
}
function eq<T>(a: T, b: T, msg?: string) {
  if (a !== b) fail(msg ?? `Expected ${String(b)}, got ${String(a)}`);
}
function ok(cond: unknown, msg?: string) {
  if (!cond) fail(msg ?? 'Assertion failed');
}
function deepEq(a: unknown, b: unknown, msg?: string) {
  if (JSON.stringify(a) !== JSON.stringify(b)) {
    fail(msg ?? `Deep equality failed:\n  actual:   ${JSON.stringify(a)}\n  expected: ${JSON.stringify(b)}`);
  }
}

function makeFloat(x: number, y: number, width: number, height: number): FloatingElement {
  return {
    id: 'f-test',
    type: 'rect',
    x,
    y,
    width,
    height,
    text: '',
    fontFamily: 'Sahel',
    fontSize: 16,
    fontColor: '#111111',
    fill: '#ffffff',
    stroke: '#111111',
    strokeWidth: 1,
    strokeStyle: 'solid',
    opacity: 1,
    rotation: 0,
    zIndex: 1,
  } as unknown as FloatingElement;
}

let passed = 0;
function check(name: string, fn: () => void) {
  try {
    fn();
    passed += 1;
  } catch (err) {
    console.error(`FAIL [${name}]:`, err);
    throw err;
  }
}

// 1. Legacy A4 Regression Fixture (no design.layout)
check('Legacy A4: constants and resolvePageLayout(null) preserve exact legacy A4', () => {
  eq(LEGACY_A4_W_PX, 794);
  eq(LEGACY_A4_H_PX, 1123);
  eq(A4_W_PX, 794);
  eq(A4_H_PX, 1123);
  ok(Math.abs(MM_TO_PX * PX_TO_MM - 1) < 1e-12);

  const layoutNull = resolvePageLayout(null);
  eq(layoutNull.size.preset, 'A4');
  eq(layoutNull.orientation, 'portrait');
  eq(layoutNull.columns.count, 1);

  const geom = resolvePageGeometry(null, 'framed');
  eq(geom.isLegacy, true);
  eq(geom.widthPx, 794);
  eq(geom.heightPx, 1123);
  eq(geom.widthMm, 210);
  eq(geom.heightMm, 297);
});

check('Legacy A4 Regression Fixture: all 11 PageKinds preserve exact legacy paddings & writable bounds', () => {
  const legacyDesign: NoteDesign = {
    designVersion: 2,
    border: { ...DEFAULT_BORDER_SETTINGS, headerLabel: 'فصل اول' },
  };
  const expected: Record<PageKind, { top: number; right: number; bottom: number; left: number }> = {
    framed: FRAMED_PADDING,
    blank: PLAIN_PADDING,
    notebook: PLAIN_PADDING,
    cover: PLAIN_PADDING,
    toc: PLAIN_PADDING,
    cornell: CORNELL_PADDING,
    grid: GRID_PADDING,
    exam: EXAM_PADDING,
    timeline: TIMELINE_PADDING,
    planner: PLANNER_PADDING,
    booklet: BOOKLET_PADDING,
  };
  (Object.keys(expected) as PageKind[]).forEach((kind) => {
    const geom = resolvePageGeometry(legacyDesign, kind);
    eq(geom.isLegacy, true, `${kind} should be legacy`);
    deepEq(geom.paddingPx, expected[kind], `${kind} padding mismatch`);
    const bounds = pageContentBounds(kind, legacyDesign);
    eq(bounds.width, 794 - expected[kind].left - expected[kind].right, `${kind} bounds.width`);
    eq(bounds.height, 1123 - expected[kind].top - expected[kind].bottom, `${kind} bounds.height`);
  });
});

check('Legacy A4 Regression Fixture: printCss emits @page size A4 without duplicate @media print size', () => {
  const css = printCss({ fontSize: 16, lineHeight: 1.8, noteDesign: null });
  ok(css.includes('@page { size: A4; margin: 0; }'));
  ok(css.includes('width: 210mm;'));
  ok(css.includes('height: 297mm;'));
  const mediaIdx = css.indexOf('@media print');
  ok(mediaIdx > 0);
  const afterMedia = css.slice(mediaIdx);
  eq(afterMedia.includes('width: 210mm'), false, 'duplicate @media print width should be removed');
});

// 2. Per-page headerLabel export fix
check('Export: buildPagesHtml renders per-page headerLabel override and empty clear', () => {
  const border = { ...DEFAULT_BORDER_SETTINGS, headerLabel: 'عنوان سند' };
  const result = buildPagesHtml(
    [
      { id: 'p1', html: '<p>صفحه ۱</p>', kind: 'framed' },
      { id: 'p2', html: '<p>صفحه ۲</p>', kind: 'framed', headerLabel: 'فصل ویژه' },
      { id: 'p3', html: '<p>صفحه ۳</p>', kind: 'framed', headerLabel: '' },
    ],
    { title: 'آزمون', subject: 'ریاضی', chapter: 'اول' },
    { fontSize: 16, lineHeight: 1.8, border },
  );
  ok(result.pagesHtml.includes('عنوان سند'), 'page 1 should inherit document headerLabel');
  ok(result.pagesHtml.includes('فصل ویژه'), 'page 2 should render per-page headerLabel');
  const docLabelCount = (result.pagesHtml.match(/عنوان سند/g) ?? []).length;
  eq(docLabelCount, 1, 'only page 1 should contain document headerLabel');
});

// 3. Explicit PageLayout + Margin Decision B
check('Margin Decision B: general margins apply across kinds while preserving structural minimums', () => {
  const designWithSmallMargins: NoteDesign = {
    layout: {
      version: 1,
      size: { preset: 'A4', widthMm: PAGE_SIZE_PRESETS_MM.A4.widthMm, heightMm: PAGE_SIZE_PRESETS_MM.A4.heightMm },
      orientation: 'portrait',
      margins: { top: 5, right: 5, bottom: 5, left: 5 },
      columns: { count: 1, gapMm: 6 },
    },
  };
  const framed = resolvePageGeometry(designWithSmallMargins, 'framed');
  eq(framed.isLegacy, false);
  ok(framed.paddingPx.top > 0);

  const cornell = resolvePageGeometry(designWithSmallMargins, 'cornell');
  ok(cornell.paddingPx.bottom >= CORNELL_PADDING.bottom);
  ok(cornell.paddingPx.right >= CORNELL_PADDING.right);
  ok(cornell.writable.width >= 80);
  ok(cornell.writable.height >= 80);

  const exam = resolvePageGeometry(designWithSmallMargins, 'exam');
  ok(exam.paddingPx.top >= EXAM_PADDING.top);
});

// 4. Presets, orientation, header/footer band, columns metadata, CSS vars
check('Presets & Orientation: A5 landscape, Letter, header/footer bands, columns metadata', () => {
  const design: NoteDesign = {
    layout: {
      version: 1,
      size: { preset: 'A5', widthMm: 148, heightMm: 210 },
      orientation: 'landscape',
      margins: { top: 12, right: 12, bottom: 12, left: 12 },
      columns: { count: 2, gapMm: 8 },
      header: { enabled: true, text: 'سربرگ', distanceMm: 10 },
      footer: { enabled: true, text: 'پاورقی', distanceMm: 8 },
    },
  };
  const geom = resolvePageGeometry(design, 'framed');
  eq(geom.widthMm, 210);
  eq(geom.heightMm, 148);
  ok(geom.widthPx > geom.heightPx);
  ok(geom.headerBandPx > 0);
  ok(geom.footerBandPx > 0);
  eq(geom.columns.count, 2);
  ok(geom.columns.columnWidthPx < geom.writable.width / 2);

  const vars = pageSizeCssVars(geom);
  eq(vars['--pn-page-w'], `${geom.widthPx}px`);
  eq(vars['--pn-page-h'], `${geom.heightPx}px`);

  const css = printCss({ fontSize: 16, lineHeight: 1.8, noteDesign: design });
  ok(css.includes('@page { size: 210mm 148mm; margin: 0; }'));
});

// 5. Border Decision B (9-slice / edge-preserving SVG viewBox)
check('Border Decision B: legacy A4 uses 1000x1414, non-A4 adapts VH proportionally', () => {
  eq(BORDER_COMPATIBILITY.classic, '9-slice-procedural');
  eq(BORDER_COMPATIBILITY.booklet, 'edge-preserving-corner-anchored');
  eq(BORDER_COMPATIBILITY.vml, 'proportional-fallback');

  const legacyVb = borderViewBoxForGeometry(undefined);
  eq(legacyVb.vw, 1000);
  eq(legacyVb.vh, 1414);

  const landscapeDesign: NoteDesign = {
    layout: {
      version: 1,
      size: { preset: 'A4', widthMm: 210, heightMm: 297 },
      orientation: 'landscape',
      margins: { top: 15, right: 15, bottom: 15, left: 15 },
      columns: { count: 1, gapMm: 6 },
    },
  };
  const lGeom = resolvePageGeometry(landscapeDesign, 'framed');
  const lVb = borderViewBoxForGeometry(lGeom);
  eq(lVb.vw, 1000);
  eq(lVb.vh, Math.round(1000 * (210 / 297)));

  const svg = pageBorderSvgString(DEFAULT_BORDER_SETTINGS, 'درس', 'فصل', 1, 2, 'عنوان', lGeom);
  ok(svg.includes(`viewBox="0 0 1000 ${lVb.vh}"`));
  ok(svg.includes('preserveAspectRatio="xMidYMid meet"'));
});

// 6. Floating Objects Decision B
check('Floating Objects Decision B: proportional mapping, clamping, oversized, idempotency', () => {
  const a4Geom = resolvePageGeometry(null, 'framed');
  const a5Geom = resolvePageGeometry({
    layout: {
      version: 1,
      size: { preset: 'A5', widthMm: 148, heightMm: 210 },
      orientation: 'portrait',
      margins: { top: 10, right: 10, bottom: 10, left: 10 },
      columns: { count: 1, gapMm: 6 },
    },
  }, 'framed');

  eq(samePageGeometry(a4Geom, resolvePageGeometry(null, 'framed')), true);
  eq(samePageGeometry(a4Geom, a5Geom), false);

  const obj = makeFloat(300, 400, 120, 80);
  const same = transformFloatingObjectPosition(obj, a4Geom, a4Geom);
  eq(same, obj);

  const mapped = transformFloatingObjectPosition(obj, a4Geom, a5Geom);
  eq(mapped.width, 120);
  eq(mapped.height, 80);
  ok(mapped.x >= 0 && mapped.x + mapped.width <= a5Geom.writable.width);
  ok(mapped.y >= 0 && mapped.y + mapped.height <= a5Geom.writable.height);

  const huge = makeFloat(50, 50, 900, 900);
  const mappedHuge = transformFloatingObjectPosition(huge, a4Geom, a5Geom);
  eq(mappedHuge.x, 0);
  eq(mappedHuge.y, 0);
  eq(mappedHuge.width, 900);
  eq(mappedHuge.height, 900);

  const arr = [obj];
  eq(transformFloatingElements(arr, a4Geom, a4Geom), arr);
});

// 7. Phase 4.1 — user-facing page size / orientation / margins state helpers
check('Page size: preset switch preserves orientation & margins; custom→preset replaces dimensions', () => {
  const base: PageLayout = {
    version: 1,
    size: { preset: 'A4', widthMm: 210, heightMm: 297 },
    orientation: 'landscape',
    margins: { top: 12, right: 14, bottom: 16, left: 18 },
    columns: { count: 1, gapMm: 6 },
  };
  const a5 = selectPageSizePreset(base, 'A5');
  ok(a5.ok);
  if (!a5.ok) return;
  eq(a5.layout.size.preset, 'A5');
  eq(a5.layout.size.widthMm, 148);
  eq(a5.layout.size.heightMm, 210);
  eq(a5.layout.orientation, 'landscape');
  deepEq(a5.layout.margins, base.margins);

  const custom = selectPageSizePreset(a5.layout, 'custom');
  ok(custom.ok);
  if (!custom.ok) return;
  eq(custom.layout.size.preset, 'custom');
  eq(custom.layout.size.widthMm, 148);
  eq(custom.layout.size.heightMm, 210);

  const letter = selectPageSizePreset(custom.layout, 'Letter');
  ok(letter.ok);
  if (!letter.ok) return;
  eq(letter.layout.size.preset, 'Letter');
  eq(letter.layout.size.widthMm, 215.9);
  eq(letter.layout.size.heightMm, 279.4);
});

check('Custom dimensions: 50..600 mm validation, no silent preset conversion, invalid rejected', () => {
  const base: PageLayout = {
    version: 1,
    size: { preset: 'A4', widthMm: 210, heightMm: 297 },
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    columns: { count: 1, gapMm: 6 },
  };
  const okCustom = validateAndApplyCustomSize(base, '150.5', 220);
  ok(okCustom.ok);
  if (okCustom.ok) {
    eq(okCustom.layout.size.preset, 'custom');
    eq(okCustom.layout.size.widthMm, 150.5);
    eq(okCustom.layout.size.heightMm, 220);
  }
  const tooSmall = validateAndApplyCustomSize(base, 49, 200);
  eq(tooSmall.ok, false);
  const tooBig = validateAndApplyCustomSize(base, 200, 601);
  eq(tooBig.ok, false);
  const zero = validateAndApplyCustomSize(base, 0, 0);
  eq(zero.ok, false);
  const nan = validateAndApplyCustomSize(base, 'abc', 200);
  eq(nan.ok, false);
  const min = validateAndApplyCustomSize(base, 50, 50);
  ok(min.ok, 'exactly 50mm should be accepted');
});

check('Orientation: swaps resolved dimensions without mutating physical size or margins', () => {
  const base: PageLayout = {
    version: 1,
    size: { preset: 'A4', widthMm: 210, heightMm: 297 },
    orientation: 'portrait',
    margins: { top: 20, right: 10, bottom: 20, left: 10 },
    columns: { count: 1, gapMm: 6 },
  };
  const land = selectOrientation(base, 'landscape');
  ok(land.ok);
  if (!land.ok) return;
  eq(land.layout.orientation, 'landscape');
  eq(land.layout.size.widthMm, 210);
  eq(land.layout.size.heightMm, 297);
  deepEq(land.layout.margins, base.margins);
  const geom = resolvePageGeometry({ layout: land.layout }, 'framed');
  eq(geom.widthMm, 297);
  eq(geom.heightMm, 210);
  /* repeated switching must not accumulate drift */
  const back = selectOrientation(land.layout, 'portrait');
  ok(back.ok);
  if (back.ok) {
    eq(back.layout.size.widthMm, 210);
    eq(back.layout.size.heightMm, 297);
  }
});

check('Margins: asymmetric values persist, other margins preserved, invalid/writable collapsing rejected', () => {
  const base: PageLayout = {
    version: 1,
    size: { preset: 'A4', widthMm: 210, heightMm: 297 },
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    columns: { count: 1, gapMm: 6 },
  };
  const m1 = validateAndApplyMargins(base, { top: '25', left: 5 });
  ok(m1.ok);
  if (!m1.ok) return;
  deepEq(m1.layout.margins, { top: 25, right: 10, bottom: 10, left: 5 });
  const bad = validateAndApplyMargins(base, { top: 61 });
  eq(bad.ok, false);
  const negative = validateAndApplyMargins(base, { left: -1 });
  eq(negative.ok, false);
  const tiny: PageLayout = {
    version: 1,
    size: { preset: 'custom', widthMm: 50, heightMm: 50 },
    orientation: 'portrait',
    margins: { top: 5, right: 5, bottom: 5, left: 5 },
    columns: { count: 1, gapMm: 6 },
  };
  const impossible = validateAndApplyMargins(tiny, { left: 60, right: 60 });
  eq(impossible.ok, false, 'margins that leave <30mm writable must be rejected');
});

check('applyNoteDesignLayout: transforms floats only on real geometry change, preserves design fields, idempotent', () => {
  const prev: NoteDesign = {
    designVersion: 2,
    border: { ...DEFAULT_BORDER_SETTINGS, headerLabel: 'درس', style: 'ornate' },
  };
  const pages = [{ id: 'p1', kind: 'framed' as PageKind }];
  const obj = makeFloat(300, 400, 120, 80);
  const floats: Record<string, Array<typeof obj>> = { p1: [obj] };
  const a5: PageLayout = {
    version: 1,
    size: { preset: 'A5', widthMm: 148, heightMm: 210 },
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    columns: { count: 1, gapMm: 6 },
  };
  const first = applyNoteDesignLayout(prev, a5, pages, floats as never);
  eq(first.changedFloatingPages.length, 1);
  ok(first.nextFloatingByPage !== floats, 'floats record must be copied');
  const moved = first.nextFloatingByPage.p1[0];
  eq(moved.id, obj.id);
  eq(moved.width, obj.width);
  eq(moved.height, obj.height);
  ok(moved.x >= 0 && moved.x + moved.width <= resolvePageGeometry(first.nextDesign, 'framed').writable.width + 0.5);
  /* design fields preserved, only layout added */
  eq(first.nextDesign.border?.headerLabel, 'درس');
  eq(first.nextDesign.border?.style, 'ornate');
  eq(first.nextDesign.designVersion, 2);
  /* idempotent: applying the SAME layout again must not move objects */
  const second = applyNoteDesignLayout(first.nextDesign, a5, pages, first.nextFloatingByPage);
  eq(second.changedFloatingPages.length, 0);
  eq(second.nextFloatingByPage, first.nextFloatingByPage);
});

/* ── Phase 4.2 — header / footer / page numbers ───────────────────────── */

function baseLayout(over: Partial<PageLayout> = {}): PageLayout {
  return {
    version: 1,
    size: { preset: 'A4', widthMm: 210, heightMm: 297 },
    orientation: 'portrait',
    margins: { top: 10, right: 10, bottom: 10, left: 10 },
    columns: { count: 1, gapMm: 6 },
    ...over,
  };
}

check('Running bands: empty/disabled reserves no space; enabled text reserves a band', () => {
  const emptyHeader = resolvePageGeometry({ layout: baseLayout({ header: { enabled: true, text: '   ', distanceMm: 6 } }) }, 'framed');
  eq(emptyHeader.headerBandPx, 0, 'empty header must not reserve space');
  eq(emptyHeader.running.headerEnabled, false);

  const disabledNums = resolvePageGeometry({ layout: baseLayout({ pageNumbers: { enabled: false, position: 'center', format: 'persian' } }) }, 'framed');
  eq(disabledNums.footerBandPx, 0, 'disabled numbering + no footer must not reserve footer band');

  const both = resolvePageGeometry({
    layout: baseLayout({
      header: { enabled: true, text: 'فصل اول', distanceMm: 8 },
      footer: { enabled: true, text: 'سمپا نوت', distanceMm: 8 },
      pageNumbers: { enabled: false, position: 'center', format: 'persian' },
    }),
  }, 'framed');
  ok(both.headerBandPx > 0);
  ok(both.footerBandPx > 0);
  eq(both.running.headerText, 'فصل اول');
  eq(both.running.footerText, 'سمپا نوت');
});

check('Page numbers: default enabled on explicit layout; disabled resolves null band', () => {
  const dflt = resolvePageGeometry({ layout: baseLayout() }, 'framed');
  ok(dflt.running.pageNumber);
  eq(dflt.running.pageNumber!.enabled, true);
  eq(dflt.running.pageNumber!.position, 'center');
  eq(dflt.running.pageNumber!.format, 'persian');

  const legacy = resolvePageGeometry(null, 'framed');
  eq(legacy.running.pageNumber, null, 'legacy geometry has no document-level numbering');
});

check('RunningHeads HTML: header/footer text, start/center/end zones, persian & latin digits', () => {
  const design = {
    layout: baseLayout({
      header: { enabled: true, text: 'عنوان <درس>', distanceMm: 8 },
      footer: { enabled: true, text: 'پاورقی', distanceMm: 8 },
      pageNumbers: { enabled: true, position: 'start', format: 'persian' },
    }),
  };
  const geom = resolvePageGeometry(design, 'framed');
  const html = runningHeadsHtml(geom, 3);
  ok(html.includes('عنوان'), 'header text rendered');
  ok(html.includes('&lt;درس&gt;'), 'header text is escaped');
  ok(html.includes('پاورقی'), 'footer text rendered');
  ok(html.includes(formatPageNumber(3, 'persian')), 'persian page number rendered');
  ok(html.includes('dir="rtl"'), 'footer is RTL-aware');

  const latinEnd = resolvePageGeometry({ layout: baseLayout({ pageNumbers: { enabled: true, position: 'end', format: 'latin' } }) }, 'framed');
  const latinHtml = runningHeadsHtml(latinEnd, 12);
  ok(latinHtml.includes('12'), 'latin page number rendered');

  const noNums = resolvePageGeometry({ layout: baseLayout({ pageNumbers: { enabled: false, position: 'center', format: 'persian' } }) }, 'framed');
  eq(runningHeadsHtml(noNums, 5), '', 'no overlay when nothing enabled');
  eq(formatPageNumber(0, 'persian'), '', 'zero is not numbered');
});

check('Running config helpers: validate distance bounds and enum values', () => {
  const base = baseLayout();
  const h = updateHeaderConfig(base, { enabled: true, text: 'x'.repeat(200), distanceMm: 10 });
  ok(h.ok);
  if (h.ok) {
    eq(h.layout.header!.text!.length, 120, 'header text capped at 120 chars');
    eq(h.layout.header!.distanceMm, 10);
  }
  eq(updateHeaderConfig(base, { distanceMm: 41 }).ok, false);
  eq(updateFooterConfig(base, { distanceMm: -1 }).ok, false);
  const f = updateFooterConfig(base, { enabled: true, text: 'پاورقی' });
  ok(f.ok);
  if (f.ok) eq(f.layout.footer!.text, 'پاورقی');

  eq(updatePageNumbers(base, { position: 'nowhere' as never }).ok, false);
  eq(updatePageNumbers(base, { format: 'roman' as never }).ok, false);
  const pn = updatePageNumbers(base, { enabled: false, position: 'end', format: 'latin' });
  ok(pn.ok);
  if (pn.ok) deepEq(pn.layout.pageNumbers, { enabled: false, position: 'end', format: 'latin' });
});

/* ── Phase 4.3 — multi-column layout ──────────────────────────────────── */

check('Columns geometry: 1..4 columns, gap, separator, per-kind support, legacy single column', () => {
  const design4 = { layout: baseLayout({ columns: { count: 4, gapMm: 5, separator: true } }) };
  const g4 = resolvePageGeometry(design4, 'framed');
  eq(g4.columns.count, 4);
  ok(g4.columns.gapPx > 0, 'gap resolves to px');
  eq(g4.columns.separator, true);
  ok(g4.columns.columnWidthPx <= Math.floor((g4.writable.width - g4.columns.gapPx * 3) / 4) + 1, 'column width accounts for gaps');

  const land = resolvePageGeometry({ layout: baseLayout({ orientation: 'landscape', columns: { count: 2, gapMm: 6 } }) }, 'framed');
  eq(land.columns.count, 2);
  ok(land.columns.columnWidthPx > g4.columns.columnWidthPx, 'landscape columns are wider');

  /* structural kinds are forced single-column regardless of stored setting */
  eq(resolvePageGeometry(design4, 'cornell').columns.count, 1);
  eq(resolvePageGeometry(design4, 'cornell').columns.separator, false);
  eq(pageKindSupportsColumns('framed'), true);
  eq(pageKindSupportsColumns('booklet'), true);
  eq(pageKindSupportsColumns('cornell'), false);
  eq(pageKindSupportsColumns('cover'), false);
  eq(pageKindSupportsColumns('toc'), false);

  /* legacy documents stay single-column */
  eq(resolvePageGeometry(null, 'framed').columns.count, 1);
});

check('Columns config: count 1..4, gap bounds, separator persistence', () => {
  const base = baseLayout();
  const c = updateColumns(base, { count: 3, gapMm: 8, separator: true });
  ok(c.ok);
  if (c.ok) deepEq(c.layout.columns, { count: 3, gapMm: 8, separator: true });
  eq(updateColumns(base, { gapMm: 31 }).ok, false, 'gap above 30mm rejected');
  eq(updateColumns(base, { gapMm: -1 }).ok, false, 'negative gap rejected');
  eq(updateColumns(base, { count: 5 as never }).ok, false, 'count 5 rejected');
});

check('Columns export: PDF sheet carries column CSS for explicit layouts', () => {
  const design = { layout: baseLayout({ columns: { count: 2, gapMm: 6, separator: true } }) };
  const res = buildPagesHtml(
    [{ id: 'p1', html: '<p>الف</p>', kind: 'framed' }],
    { title: 'آزمون' },
    { fontSize: 16, lineHeight: 1.8, noteDesign: design, border: DEFAULT_BORDER_SETTINGS },
  );
  ok(res.pagesHtml.includes('column-count:2'), 'column-count emitted');
  ok(res.pagesHtml.includes('pn-columns'), 'column class emitted');
  ok(res.pagesHtml.includes('column-rule'), 'separator rule emitted');
});

console.log(`pageLayoutPhase4.check.mts: ${passed} checks passed`);
