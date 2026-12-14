import type { NoteDesign, PageKind, PageLayout, PageSizePreset } from '@/types';

/** 96 DPI CSS reference: 1 inch = 25.4 mm = 96 CSS px; 1 pt = 1/72 inch. */
export const DPI = 96;
export const MM_PER_INCH = 25.4;
export const PT_PER_INCH = 72;
export const MM_TO_PX = DPI / MM_PER_INCH;
export const PX_TO_MM = MM_PER_INCH / DPI;
export const MM_TO_PT = PT_PER_INCH / MM_PER_INCH;

export const PAGE_SIZE_PRESETS_MM: Record<Exclude<PageSizePreset, 'custom'>, { widthMm: number; heightMm: number }> = {
  A4: { widthMm: 210, heightMm: 297 },
  A5: { widthMm: 148, heightMm: 210 },
  Letter: { widthMm: 215.9, heightMm: 279.4 },
};

export const LAYOUT_LIMITS = {
  /** custom physical dimension bounds (mm) — matches the documented 50..600 contract */
  minDimMm: 50,
  maxDimMm: 600,
  minMarginMm: 0,
  maxMarginMm: 60,
  /** smallest allowed writable area (mm) used by layout validation */
  minWritableMm: 30,
  maxBandDistanceMm: 40,
  maxColumns: 4 as const,
  maxColumnGapMm: 30,
  minWritablePx: 80,
  headerBandReservedPx: 28,
  footerBandReservedPx: 28,
} as const;

/**
 * Legacy A4 pixel box preserved 1:1 for all notes without `noteDesign.layout`.
 * 210mm × 297mm at 96dpi is 793.70 × 1122.52 px; the editor has always
 * rendered 794 × 1123 px.
 */
export const LEGACY_A4_W_MM = 210;
export const LEGACY_A4_H_MM = 297;
export const LEGACY_A4_W_PX = 794;
export const LEGACY_A4_H_PX = 1123;
export const LEGACY_A4_W_PT = 595.3;
export const LEGACY_A4_H_PT = 841.9;

export interface BoxInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

/**
 * Legacy per-kind paddings (CSS px) — single source of truth shared by
 * editor `.page-*`, `pageCapacity.ts`, `PageBorder.tsx`, and `pageModelExport.ts`.
 */
export const LEGACY_KIND_PADDINGS: Record<PageKind, BoxInsets> = {
  framed: { top: 30, right: 32, bottom: 30, left: 32 },
  blank: { top: 38, right: 38, bottom: 38, left: 38 },
  notebook: { top: 38, right: 38, bottom: 38, left: 38 },
  cover: { top: 38, right: 38, bottom: 38, left: 38 },
  toc: { top: 38, right: 38, bottom: 38, left: 38 },
  booklet: { top: 34, right: 30, bottom: 34, left: 34 },
  cornell: { top: 70, right: 286, bottom: 108, left: 30 },
  grid: { top: 52, right: 52, bottom: 52, left: 42 },
  exam: { top: 118, right: 64, bottom: 60, left: 34 },
  timeline: { top: 64, right: 96, bottom: 44, left: 30 },
  planner: { top: 64, right: 104, bottom: 28, left: 30 },
};

/**
 * Decision B — Specialized Page-Kind Structural Rules:
 * When a document configures `PageLayout.margins`, general margins apply across
 * all page kinds, while specialized structural regions enforce minimum insets
 * so essential columns/headers (e.g. Cornell cue column, Exam header) are
 * never destroyed, and double-padding is avoided (`max(margin, structuralMin)`).
 */
export interface PageKindStructuralRule {
  role: 'standard' | 'specialized';
  minStructuralPx: Partial<BoxInsets>;
  description: string;
}

export const PAGE_KIND_STRUCTURAL_RULES: Record<PageKind, PageKindStructuralRule> = {
  framed: { role: 'standard', minStructuralPx: {}, description: 'Standard ornamental framed page' },
  blank: { role: 'standard', minStructuralPx: {}, description: 'Unframed blank sheet' },
  notebook: { role: 'standard', minStructuralPx: {}, description: 'Ruled notebook sheet' },
  cover: { role: 'standard', minStructuralPx: {}, description: 'Document cover page' },
  toc: { role: 'standard', minStructuralPx: {}, description: 'Table of contents page' },
  booklet: {
    role: 'specialized',
    minStructuralPx: { top: 34, right: 30, bottom: 34, left: 34 },
    description: 'Booklet chrome header band (top 76px) + subtle frame',
  },
  cornell: {
    role: 'specialized',
    minStructuralPx: { top: 70, right: 286, bottom: 108, left: 30 },
    description: 'Cornell cue column (right 286px) + summary footer (bottom 108px)',
  },
  grid: {
    role: 'specialized',
    minStructuralPx: { top: 52, right: 52, bottom: 52, left: 42 },
    description: 'Engineering graph paper outer trim',
  },
  exam: {
    role: 'specialized',
    minStructuralPx: { top: 118, right: 64, bottom: 60, left: 34 },
    description: 'Exam header block (top 118px) + score/margin band',
  },
  timeline: {
    role: 'specialized',
    minStructuralPx: { top: 64, right: 96, bottom: 44, left: 30 },
    description: 'Timeline axis rail (right 96px)',
  },
  planner: {
    role: 'specialized',
    minStructuralPx: { top: 64, right: 104, bottom: 28, left: 30 },
    description: 'Planner schedule rail (right 104px)',
  },
};

/** Page kinds that can host genuine multi-column document flow. Structural
 *  kinds (cover/toc/cornell/grid/exam/timeline/planner) stay single-column
 *  by design: their columns/rails are the page structure itself. */
export const COLUMN_CAPABLE_KINDS: ReadonlySet<PageKind> = new Set<PageKind>([
  'framed',
  'blank',
  'notebook',
  'booklet',
]);

export function pageKindSupportsColumns(kind: PageKind): boolean {
  return COLUMN_CAPABLE_KINDS.has(kind);
}

export const DEFAULT_PAGE_LAYOUT: PageLayout = {
  version: 1,
  size: { preset: 'A4', widthMm: 210, heightMm: 297 },
  orientation: 'portrait',
  margins: { top: 10, right: 10, bottom: 10, left: 10 },
  columns: { count: 1, gapMm: 6 },
};

export interface PageGeometry {
  isLegacy: boolean;
  kind: PageKind;
  layout: PageLayout;
  widthMm: number;
  heightMm: number;
  widthPx: number;
  heightPx: number;
  widthPt: number;
  heightPt: number;
  /** Physical mm per editor px (used by printCss / pageModelExport). */
  mmPerPx: number;
  marginsPx: BoxInsets;
  paddingPx: BoxInsets;
  headerBandPx: number;
  footerBandPx: number;
  writable: {
    x: number;
    y: number;
    width: number;
    height: number;
  };
  columns: {
    count: 1 | 2 | 3 | 4;
    gapPx: number;
    columnWidthPx: number;
    separator: boolean;
  };
  /** Phase 4.2 — resolved document-level running header/footer/page-number */
  running: {
    headerEnabled: boolean;
    footerEnabled: boolean;
    headerText: string;
    footerText: string;
    /** distance from the physical top edge to the header line (px) */
    headerTopPx: number;
    /** distance from the physical bottom edge to the footer line (px) */
    footerBottomPx: number;
    pageNumber: {
      enabled: boolean;
      position: 'start' | 'center' | 'end';
      format: 'latin' | 'persian';
    } | null;
  };
}

export function mmToPx(mm: number): number {
  return Math.round(mm * MM_TO_PX);
}

export function pxToMm(px: number): number {
  return Math.round(px * PX_TO_MM * 100) / 100;
}

export function mmToPt(mm: number): number {
  return Math.round(mm * MM_TO_PT * 100) / 100;
}

function clamp(n: number, min: number, max: number): number {
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

export function resolvePageLayout(design?: Pick<NoteDesign, 'layout'> | null): PageLayout {
  const raw = design?.layout;
  if (!raw) return DEFAULT_PAGE_LAYOUT;

  const preset: PageSizePreset =
    raw.size?.preset && ['A4', 'A5', 'Letter', 'custom'].includes(raw.size.preset)
      ? raw.size.preset
      : 'A4';

  const baseDims =
    preset === 'custom'
      ? {
          widthMm: clamp(Number(raw.size?.widthMm ?? 210), LAYOUT_LIMITS.minDimMm, LAYOUT_LIMITS.maxDimMm),
          heightMm: clamp(Number(raw.size?.heightMm ?? 297), LAYOUT_LIMITS.minDimMm, LAYOUT_LIMITS.maxDimMm),
        }
      : PAGE_SIZE_PRESETS_MM[preset];

  const orientation = raw.orientation === 'landscape' ? 'landscape' : 'portrait';
  const margins = {
    top: clamp(Number(raw.margins?.top ?? 10), LAYOUT_LIMITS.minMarginMm, LAYOUT_LIMITS.maxMarginMm),
    right: clamp(Number(raw.margins?.right ?? 10), LAYOUT_LIMITS.minMarginMm, LAYOUT_LIMITS.maxMarginMm),
    bottom: clamp(Number(raw.margins?.bottom ?? 10), LAYOUT_LIMITS.minMarginMm, LAYOUT_LIMITS.maxMarginMm),
    left: clamp(Number(raw.margins?.left ?? 10), LAYOUT_LIMITS.minMarginMm, LAYOUT_LIMITS.maxMarginMm),
  };

  const colCount: 1 | 2 | 3 | 4 =
    raw.columns?.count === 2 || raw.columns?.count === 3 || raw.columns?.count === 4
      ? raw.columns.count
      : 1;
  const gapMm = clamp(Number(raw.columns?.gapMm ?? 6), 0, LAYOUT_LIMITS.maxColumnGapMm);
  const separator = Boolean(raw.columns?.separator);

  return {
    version: 1,
    size: { preset, widthMm: baseDims.widthMm, heightMm: baseDims.heightMm },
    orientation,
    margins,
    columns: { count: colCount, gapMm, separator },
    ...(raw.header
      ? {
          header: {
            enabled: Boolean(raw.header.enabled),
            ...(typeof raw.header.text === 'string' ? { text: raw.header.text.slice(0, 120) } : {}),
            distanceMm: clamp(Number(raw.header.distanceMm ?? 6), 0, LAYOUT_LIMITS.maxBandDistanceMm),
          },
        }
      : {}),
    ...(raw.footer
      ? {
          footer: {
            enabled: Boolean(raw.footer.enabled),
            ...(typeof raw.footer.text === 'string' ? { text: raw.footer.text.slice(0, 120) } : {}),
            distanceMm: clamp(Number(raw.footer.distanceMm ?? 6), 0, LAYOUT_LIMITS.maxBandDistanceMm),
          },
        }
      : {}),
    ...(raw.pageNumbers
      ? {
          pageNumbers: {
            enabled: Boolean(raw.pageNumbers.enabled),
            position:
              raw.pageNumbers.position === 'start' || raw.pageNumbers.position === 'center' || raw.pageNumbers.position === 'end'
                ? raw.pageNumbers.position
                : 'end',
            format: raw.pageNumbers.format === 'latin' ? 'latin' : 'persian',
          },
        }
      : {}),
  };
}

/**
 * Clamp horizontal or vertical insets so writable dimension never drops below `minWritablePx`.
 */
function clampInsets(rawA: number, rawB: number, totalPx: number, minWritablePx: number): [number, number] {
  const maxSum = Math.max(0, totalPx - minWritablePx);
  const a = Math.max(0, Math.round(rawA));
  const b = Math.max(0, Math.round(rawB));
  if (a + b <= maxSum) return [a, b];
  if (a + b === 0) return [0, 0];
  const scale = maxSum / (a + b);
  return [Math.floor(a * scale), Math.floor(b * scale)];
}

export function resolvePageGeometry(
  design?: Pick<NoteDesign, 'layout'> | null,
  kind: PageKind = 'framed',
): PageGeometry {
  const hasExplicitLayout = Boolean(design?.layout);
  const layout = resolvePageLayout(design);

  if (!hasExplicitLayout) {
    const pad = LEGACY_KIND_PADDINGS[kind] ?? LEGACY_KIND_PADDINGS.framed;
    return {
      isLegacy: true,
      kind,
      layout,
      widthMm: LEGACY_A4_W_MM,
      heightMm: LEGACY_A4_H_MM,
      widthPx: LEGACY_A4_W_PX,
      heightPx: LEGACY_A4_H_PX,
      widthPt: LEGACY_A4_W_PT,
      heightPt: LEGACY_A4_H_PT,
      mmPerPx: LEGACY_A4_W_MM / LEGACY_A4_W_PX,
      marginsPx: { ...pad },
      paddingPx: { ...pad },
      headerBandPx: 0,
      footerBandPx: 0,
      writable: {
        x: pad.left,
        y: pad.top,
        width: LEGACY_A4_W_PX - pad.left - pad.right,
        height: LEGACY_A4_H_PX - pad.top - pad.bottom,
      },
      columns: {
        count: 1,
        gapPx: 0,
        columnWidthPx: LEGACY_A4_W_PX - pad.left - pad.right,
        separator: false,
      },
      running: {
        headerEnabled: false,
        footerEnabled: false,
        headerText: '',
        footerText: '',
        headerTopPx: 0,
        footerBottomPx: 0,
        pageNumber: null,
      },
    };
  }

  const orientedW = layout.orientation === 'landscape' ? layout.size.heightMm : layout.size.widthMm;
  const orientedH = layout.orientation === 'landscape' ? layout.size.widthMm : layout.size.heightMm;

  const widthPx = Math.max(LAYOUT_LIMITS.minWritablePx, mmToPx(orientedW));
  const heightPx = Math.max(LAYOUT_LIMITS.minWritablePx, mmToPx(orientedH));

  const marginsPx: BoxInsets = {
    top: mmToPx(layout.margins.top),
    right: mmToPx(layout.margins.right),
    bottom: mmToPx(layout.margins.bottom),
    left: mmToPx(layout.margins.left),
  };

  /* Phase 4.2 — a band is reserved ONLY when there is actual content to draw
     (enabled AND non-empty text), so empty/disabled settings never consume
     writable space. Page numbers reserve the footer band even without text. */
  const headerEnabled = Boolean(layout.header?.enabled && (layout.header.text ?? '').trim());
  const headerText = headerEnabled ? (layout.header?.text ?? '').trim() : '';
  const footerEnabled = Boolean(layout.footer?.enabled && (layout.footer.text ?? '').trim());
  const footerText = footerEnabled ? (layout.footer?.text ?? '').trim() : '';
  const headerDistanceMm = layout.header?.distanceMm ?? 6;
  const footerDistanceMm = footerEnabled ? (layout.footer?.distanceMm ?? 8) : 8;
  /* An explicit layout keeps numbering unless the user turns it off; when
     pageNumbers is absent we default to enabled/center/persian so a Phase 4.1
     document that only changed its size keeps showing page numbers. */
  const pageNumber = layout.pageNumbers
    ? {
        enabled: Boolean(layout.pageNumbers.enabled),
        position: layout.pageNumbers.position,
        format: layout.pageNumbers.format,
      }
    : { enabled: true, position: 'center' as const, format: 'persian' as const };
  const headerBandPx = headerEnabled
    ? Math.max(LAYOUT_LIMITS.headerBandReservedPx, mmToPx(headerDistanceMm))
    : 0;
  const footerBandPx = footerEnabled || pageNumber.enabled
    ? Math.max(LAYOUT_LIMITS.footerBandReservedPx, mmToPx(footerDistanceMm))
    : 0;

  const rule = PAGE_KIND_STRUCTURAL_RULES[kind] ?? PAGE_KIND_STRUCTURAL_RULES.framed;
  const rawTop = Math.max(marginsPx.top + headerBandPx, rule.minStructuralPx.top ?? 0);
  const rawRight = Math.max(marginsPx.right, rule.minStructuralPx.right ?? 0);
  const rawBottom = Math.max(marginsPx.bottom + footerBandPx, rule.minStructuralPx.bottom ?? 0);
  const rawLeft = Math.max(marginsPx.left, rule.minStructuralPx.left ?? 0);

  const [left, right] = clampInsets(rawLeft, rawRight, widthPx, LAYOUT_LIMITS.minWritablePx);
  const [top, bottom] = clampInsets(rawTop, rawBottom, heightPx, LAYOUT_LIMITS.minWritablePx);

  const writableW = Math.max(LAYOUT_LIMITS.minWritablePx, widthPx - left - right);
  const writableH = Math.max(LAYOUT_LIMITS.minWritablePx, heightPx - top - bottom);

  /* Some page kinds are structurally single-column (Cue column, rails,
     cover/toc artwork); they always resolve to one column regardless of the
     stored setting, so the UI can never claim unsupported behaviour. */
  const columnsSupported = pageKindSupportsColumns(kind);
  const effectiveColumnCount = columnsSupported ? layout.columns.count : 1;
  const gapPx = effectiveColumnCount > 1 ? mmToPx(layout.columns.gapMm) : 0;
  const colW = Math.max(
    40,
    Math.floor((writableW - gapPx * (effectiveColumnCount - 1)) / effectiveColumnCount),
  );

  return {
    isLegacy: false,
    kind,
    layout,
    widthMm: orientedW,
    heightMm: orientedH,
    widthPx,
    heightPx,
    widthPt: mmToPt(orientedW),
    heightPt: mmToPt(orientedH),
    mmPerPx: orientedW / widthPx,
    marginsPx,
    paddingPx: { top, right, bottom, left },
    headerBandPx,
    footerBandPx,
    writable: { x: left, y: top, width: writableW, height: writableH },
    columns: {
      count: effectiveColumnCount,
      gapPx,
      columnWidthPx: colW,
      separator: effectiveColumnCount > 1 && Boolean(layout.columns.separator),
    },
    running: {
      headerEnabled,
      footerEnabled,
      headerText,
      footerText,
      headerTopPx: headerEnabled ? mmToPx(headerDistanceMm) : 0,
      footerBottomPx: footerEnabled || pageNumber.enabled ? mmToPx(footerDistanceMm) : 0,
      pageNumber,
    },
  };
}

export function pageSizeCssVars(geom: PageGeometry): Record<string, string> {
  return {
    '--pn-page-w': `${geom.widthPx}px`,
    '--pn-page-h': `${geom.heightPx}px`,
    '--pn-page-pad-top': `${geom.paddingPx.top}px`,
    '--pn-page-pad-right': `${geom.paddingPx.right}px`,
    '--pn-page-pad-bottom': `${geom.paddingPx.bottom}px`,
    '--pn-page-pad-left': `${geom.paddingPx.left}px`,
  };
}

/** Multicol belongs on the fixed-height writing area in every renderer. */
export function columnStyle({ columns }: PageGeometry) {
  return columns.count > 1 ? {
    columnCount: columns.count,
    columnGap: columns.gapPx + 'px',
    columnFill: 'auto' as const,
    columnRule: columns.separator ? '1px solid var(--page-line, rgba(0,0,0,0.12))' : undefined,
  } : {};
}
