export type PageSizePreset = 'A4' | 'A5' | 'Letter' | 'custom';
export type PageOrientation = 'portrait' | 'landscape';
export type PageNumberPosition = 'start' | 'center' | 'end';
export type PageNumberFormat = 'latin' | 'persian';

export interface PageLayout {
  version: 1;
  size: {
    preset: PageSizePreset;
    widthMm: number;
    heightMm: number;
  };
  orientation: PageOrientation;
  margins: {
    top: number;
    right: number;
    bottom: number;
    left: number;
  };
  columns: {
    count: 1 | 2 | 3 | 4;
    gapMm: number;
    separator?: boolean;
  };
  header?: {
    enabled: boolean;
    text?: string;
    distanceMm: number;
  };
  footer?: {
    enabled: boolean;
    text?: string;
    distanceMm: number;
  };
  pageNumbers?: {
    enabled: boolean;
    position: PageNumberPosition;
    format: PageNumberFormat;
  };
}

const PRESETS: Record<Exclude<PageSizePreset, 'custom'>, { widthMm: number; heightMm: number }> = {
  A4: { widthMm: 210, heightMm: 297 },
  A5: { widthMm: 148, heightMm: 210 },
  Letter: { widthMm: 215.9, heightMm: 279.4 },
};

const MIN_DIM_MM = 50;
const MAX_DIM_MM = 600;
const MIN_MARGIN_MM = 0;
const MAX_MARGIN_MM = 60;
const MIN_WRITABLE_MM = 30;
const MAX_BAND_DISTANCE_MM = 40;
const MAX_COL_GAP_MM = 30;

function numIn(v: unknown, min: number, max: number, fallback: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n * 100) / 100));
}

function clampMarginPair(a: number, b: number, totalMm: number): [number, number] {
  const maxSum = Math.max(0, totalMm - MIN_WRITABLE_MM);
  if (a + b <= maxSum) return [a, b];
  if (a + b === 0) return [0, 0];
  const scale = maxSum / (a + b);
  return [Math.floor(a * scale * 100) / 100, Math.floor(b * scale * 100) / 100];
}

export function sanitizePageLayout(raw: unknown): PageLayout | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const src = raw as Record<string, unknown>;

  const rawSize = (src.size && typeof src.size === 'object' && !Array.isArray(src.size))
    ? (src.size as Record<string, unknown>)
    : {};
  const rawPreset = rawSize.preset;
  const preset: PageSizePreset =
    rawPreset === 'A4' || rawPreset === 'A5' || rawPreset === 'Letter' || rawPreset === 'custom'
      ? rawPreset
      : 'A4';

  const dims = preset === 'custom'
    ? {
        widthMm: numIn(rawSize.widthMm, MIN_DIM_MM, MAX_DIM_MM, 210),
        heightMm: numIn(rawSize.heightMm, MIN_DIM_MM, MAX_DIM_MM, 297),
      }
    : PRESETS[preset];

  const orientation: PageOrientation = src.orientation === 'landscape' ? 'landscape' : 'portrait';
  const orientedW = orientation === 'landscape' ? dims.heightMm : dims.widthMm;
  const orientedH = orientation === 'landscape' ? dims.widthMm : dims.heightMm;

  const rawMargins = (src.margins && typeof src.margins === 'object' && !Array.isArray(src.margins))
    ? (src.margins as Record<string, unknown>)
    : {};
  const mTop = numIn(rawMargins.top, MIN_MARGIN_MM, MAX_MARGIN_MM, 10);
  const mRight = numIn(rawMargins.right, MIN_MARGIN_MM, MAX_MARGIN_MM, 10);
  const mBottom = numIn(rawMargins.bottom, MIN_MARGIN_MM, MAX_MARGIN_MM, 10);
  const mLeft = numIn(rawMargins.left, MIN_MARGIN_MM, MAX_MARGIN_MM, 10);

  const [left, right] = clampMarginPair(mLeft, mRight, orientedW);
  const [top, bottom] = clampMarginPair(mTop, mBottom, orientedH);

  const rawCols = (src.columns && typeof src.columns === 'object' && !Array.isArray(src.columns))
    ? (src.columns as Record<string, unknown>)
    : {};
  const colCount: 1 | 2 | 3 | 4 =
    rawCols.count === 2 || rawCols.count === 3 || rawCols.count === 4 ? rawCols.count : 1;
  const gapMm = numIn(rawCols.gapMm, 0, MAX_COL_GAP_MM, 6);
  const separator = Boolean(rawCols.separator);

  const out: PageLayout = {
    version: 1,
    size: { preset, widthMm: dims.widthMm, heightMm: dims.heightMm },
    orientation,
    margins: { top, right, bottom, left },
    columns: { count: colCount, gapMm, separator },
  };

  if (src.header && typeof src.header === 'object' && !Array.isArray(src.header)) {
    const h = src.header as Record<string, unknown>;
    out.header = {
      enabled: Boolean(h.enabled),
      ...(typeof h.text === 'string' && h.text.trim() ? { text: h.text.trim().slice(0, 120) } : {}),
      distanceMm: numIn(h.distanceMm, 0, MAX_BAND_DISTANCE_MM, 6),
    };
  }

  if (src.footer && typeof src.footer === 'object' && !Array.isArray(src.footer)) {
    const f = src.footer as Record<string, unknown>;
    out.footer = {
      enabled: Boolean(f.enabled),
      ...(typeof f.text === 'string' && f.text.trim() ? { text: f.text.trim().slice(0, 120) } : {}),
      distanceMm: numIn(f.distanceMm, 0, MAX_BAND_DISTANCE_MM, 6),
    };
  }

  if (src.pageNumbers && typeof src.pageNumbers === 'object' && !Array.isArray(src.pageNumbers)) {
    const pn = src.pageNumbers as Record<string, unknown>;
    const pos = pn.position === 'start' || pn.position === 'center' || pn.position === 'end' ? pn.position : 'end';
    const fmt = pn.format === 'latin' ? 'latin' : 'persian';
    out.pageNumbers = { enabled: Boolean(pn.enabled), position: pos, format: fmt };
  }

  return out;
}
