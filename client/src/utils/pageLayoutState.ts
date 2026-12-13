import type { NoteDesign, PageKind, PageLayout, PageOrientation, PageSizePreset } from '@/types';
import type { FloatingElement } from '@/components/editor/FloatingLayer';
import {
  LAYOUT_LIMITS,
  PAGE_SIZE_PRESETS_MM,
  resolvePageGeometry,
  resolvePageLayout,
} from '@/utils/pageGeometry';
import { samePageGeometry, transformFloatingElements } from '@/utils/floatingTransform';

/** Minimal page identity needed for the layout update (DocPage lives in EditorPage). */
interface LayoutPageRef {
  id: string;
  kind: PageKind;
}

export type LayoutValidationResult =
  | { ok: true; layout: PageLayout }
  | { ok: false; error: string };

function orientedDims(layout: PageLayout): { widthMm: number; heightMm: number } {
  return layout.orientation === 'landscape'
    ? { widthMm: layout.size.heightMm, heightMm: layout.size.widthMm }
    : { widthMm: layout.size.widthMm, heightMm: layout.size.heightMm };
}

function checkWritableArea(layout: PageLayout): string | null {
  const { widthMm, heightMm } = orientedDims(layout);
  const wWritable = widthMm - layout.margins.left - layout.margins.right;
  const hWritable = heightMm - layout.margins.top - layout.margins.bottom;
  if (wWritable < LAYOUT_LIMITS.minWritableMm || hWritable < LAYOUT_LIMITS.minWritableMm) {
    return `با این ابعاد و حاشیه‌ها فضای نوشتن کافی باقی نمی‌ماند (حداقل ${LAYOUT_LIMITS.minWritableMm} میلی‌متر).`;
  }
  return null;
}

/** Switch preset ('A4' | 'A5' | 'Letter' | 'custom') while preserving orientation & margins. */
export function selectPageSizePreset(current: PageLayout, preset: PageSizePreset): LayoutValidationResult {
  const nextSize =
    preset === 'custom'
      ? {
          preset: 'custom' as const,
          widthMm: current.size.widthMm,
          heightMm: current.size.heightMm,
        }
      : {
          preset,
          widthMm: PAGE_SIZE_PRESETS_MM[preset].widthMm,
          heightMm: PAGE_SIZE_PRESETS_MM[preset].heightMm,
        };

  const candidate: PageLayout = {
    ...current,
    version: 1,
    size: nextSize,
  };
  const err = checkWritableArea(candidate);
  if (err) return { ok: false, error: err };
  return { ok: true, layout: candidate };
}

/** Validate and apply custom physical dimensions (50..600 mm) without silently converting preset. */
export function validateAndApplyCustomSize(
  current: PageLayout,
  rawWidth: string | number,
  rawHeight: string | number,
): LayoutValidationResult {
  const w = typeof rawWidth === 'number' ? rawWidth : Number(String(rawWidth).trim());
  const h = typeof rawHeight === 'number' ? rawHeight : Number(String(rawHeight).trim());
  if (!Number.isFinite(w) || !Number.isFinite(h)) {
    return { ok: false, error: 'عرض و ارتفاع باید عدد معتبر باشند.' };
  }
  if (
    w < LAYOUT_LIMITS.minDimMm ||
    w > LAYOUT_LIMITS.maxDimMm ||
    h < LAYOUT_LIMITS.minDimMm ||
    h > LAYOUT_LIMITS.maxDimMm
  ) {
    return {
      ok: false,
      error: `ابعاد سفارشی باید بین ${LAYOUT_LIMITS.minDimMm} تا ${LAYOUT_LIMITS.maxDimMm} میلی‌متر باشد.`,
    };
  }
  const candidate: PageLayout = {
    ...current,
    version: 1,
    size: {
      preset: 'custom',
      widthMm: Math.round(w * 100) / 100,
      heightMm: Math.round(h * 100) / 100,
    },
  };
  const err = checkWritableArea(candidate);
  if (err) return { ok: false, error: err };
  return { ok: true, layout: candidate };
}

/** Switch orientation ('portrait' | 'landscape') without mutating physical size.widthMm/heightMm. */
export function selectOrientation(current: PageLayout, orientation: PageOrientation): LayoutValidationResult {
  const candidate: PageLayout = {
    ...current,
    version: 1,
    orientation,
  };
  const err = checkWritableArea(candidate);
  if (err) return { ok: false, error: err };
  return { ok: true, layout: candidate };
}

/** Validate and apply one or more margin inputs (mm), keeping other margins intact. */
export function validateAndApplyMargins(
  current: PageLayout,
  rawPatch: Partial<Record<keyof PageLayout['margins'], string | number>>,
): LayoutValidationResult {
  const nextMargins = { ...current.margins };
  const keys: Array<keyof PageLayout['margins']> = ['top', 'right', 'bottom', 'left'];
  for (const k of keys) {
    if (rawPatch[k] === undefined) continue;
    const val = typeof rawPatch[k] === 'number' ? rawPatch[k] : Number(String(rawPatch[k]).trim());
    if (!Number.isFinite(val) || val < 0 || val > LAYOUT_LIMITS.maxMarginMm) {
      return {
        ok: false,
        error: `هر حاشیه باید بین ۰ تا ${LAYOUT_LIMITS.maxMarginMm} میلی‌متر باشد.`,
      };
    }
    nextMargins[k] = Math.round(val * 100) / 100;
  }

  const candidate: PageLayout = {
    ...current,
    version: 1,
    margins: nextMargins,
  };
  const err = checkWritableArea(candidate);
  if (err) return { ok: false, error: err };
  return { ok: true, layout: candidate };
}

/**
 * Atomic layout update helper:
 * - Updates NoteDesign.layout while preserving all other NoteDesign fields
 *   (border, theme, eduBlocks, overrides, constraints, locks, designMeta).
 * - Transforms floating elements per-page ONLY when that page's resolved
 *   geometry actually changes (Decision B: proportional + clamp, no scaling,
 *   deterministic & idempotent).
 */
export function applyNoteDesignLayout(
  prevDesign: NoteDesign | null,
  nextLayout: PageLayout,
  pages: ReadonlyArray<LayoutPageRef>,
  floatingByPage: Record<string, FloatingElement[]>,
): {
  nextDesign: NoteDesign;
  nextFloatingByPage: Record<string, FloatingElement[]>;
  changedFloatingPages: string[];
} {
  const nextDesign: NoteDesign = {
    ...(prevDesign ?? {}),
    designVersion: 2,
    layout: nextLayout,
  };

  let nextFloatingByPage = floatingByPage;
  const changedFloatingPages: string[] = [];

  for (const page of pages) {
    const els = floatingByPage[page.id];
    if (!els || els.length === 0) continue;
    const oldGeom = resolvePageGeometry(prevDesign, page.kind);
    const newGeom = resolvePageGeometry(nextDesign, page.kind);
    if (samePageGeometry(oldGeom, newGeom)) continue;
    const transformed = transformFloatingElements(els, oldGeom, newGeom);
    if (transformed !== els) {
      if (nextFloatingByPage === floatingByPage) {
        nextFloatingByPage = { ...floatingByPage };
      }
      nextFloatingByPage[page.id] = transformed;
      changedFloatingPages.push(page.id);
    }
  }

  return { nextDesign, nextFloatingByPage, changedFloatingPages };
}

/* ── Phase 4.2 — document-level header / footer / page numbers ─────────── */

export type RunningTextPatch = { enabled?: boolean; text?: string; distanceMm?: number | string };

function parseDistance(raw: number | string): number | null {
  const d = typeof raw === 'number' ? raw : Number(String(raw).trim());
  if (!Number.isFinite(d) || d < 0 || d > LAYOUT_LIMITS.maxBandDistanceMm) return null;
  return Math.round(d * 100) / 100;
}

/** Update the document-level running header (enable, text, distance from edge). */
export function updateHeaderConfig(current: PageLayout, patch: RunningTextPatch): LayoutValidationResult {
  const base = current.header ?? { enabled: false, distanceMm: 6 };
  let distanceMm = base.distanceMm;
  if (patch.distanceMm !== undefined) {
    const d = parseDistance(patch.distanceMm);
    if (d === null) {
      return { ok: false, error: `فاصلهٔ سربرگ باید بین ۰ تا ${LAYOUT_LIMITS.maxBandDistanceMm} میلی‌متر باشد.` };
    }
    distanceMm = d;
  }
  const text = typeof patch.text === 'string' ? patch.text.slice(0, 120) : base.text;
  const header = {
    enabled: patch.enabled ?? base.enabled,
    ...(text !== undefined ? { text } : {}),
    distanceMm,
  };
  return { ok: true, layout: { ...current, version: 1, header } };
}

/** Update the document-level running footer (enable, text, distance from edge). */
export function updateFooterConfig(current: PageLayout, patch: RunningTextPatch): LayoutValidationResult {
  const base = current.footer ?? { enabled: false, distanceMm: 8 };
  let distanceMm = base.distanceMm;
  if (patch.distanceMm !== undefined) {
    const d = parseDistance(patch.distanceMm);
    if (d === null) {
      return { ok: false, error: `فاصلهٔ پاورقی باید بین ۰ تا ${LAYOUT_LIMITS.maxBandDistanceMm} میلی‌متر باشد.` };
    }
    distanceMm = d;
  }
  const text = typeof patch.text === 'string' ? patch.text.slice(0, 120) : base.text;
  const footer = {
    enabled: patch.enabled ?? base.enabled,
    ...(text !== undefined ? { text } : {}),
    distanceMm,
  };
  return { ok: true, layout: { ...current, version: 1, footer } };
}

/** Update document-level page numbering (enable, start/center/end, latin/persian). */
export function updatePageNumbers(
  current: PageLayout,
  patch: { enabled?: boolean; position?: 'start' | 'center' | 'end'; format?: 'latin' | 'persian' },
): LayoutValidationResult {
  const base = current.pageNumbers ?? { enabled: true, position: 'center' as const, format: 'persian' as const };
  const position = patch.position ?? base.position;
  const format = patch.format ?? base.format;
  if (position !== 'start' && position !== 'center' && position !== 'end') {
    return { ok: false, error: 'موقعیت شمارهٔ صفحه نامعتبر است.' };
  }
  if (format !== 'latin' && format !== 'persian') {
    return { ok: false, error: 'قالب شمارهٔ صفحه نامعتبر است.' };
  }
  return {
    ok: true,
    layout: {
      ...current,
      version: 1,
      pageNumbers: { enabled: patch.enabled ?? base.enabled, position, format },
    },
  };
}

/** Update multi-column settings (count 1..4, gap mm, optional separator). */
export function updateColumns(
  current: PageLayout,
  patch: { count?: 1 | 2 | 3 | 4; gapMm?: number | string; separator?: boolean },
): LayoutValidationResult {
  const base = current.columns ?? { count: 1 as const, gapMm: 6 };
  let gapMm = base.gapMm;
  if (patch.gapMm !== undefined) {
    const g = typeof patch.gapMm === 'number' ? patch.gapMm : Number(String(patch.gapMm).trim());
    if (!Number.isFinite(g) || g < 0 || g > LAYOUT_LIMITS.maxColumnGapMm) {
      return { ok: false, error: `فاصلهٔ ستون‌ها باید بین ۰ تا ${LAYOUT_LIMITS.maxColumnGapMm} میلی‌متر باشد.` };
    }
    gapMm = Math.round(g * 100) / 100;
  }
  const count = patch.count ?? base.count;
  if (count !== 1 && count !== 2 && count !== 3 && count !== 4) {
    return { ok: false, error: 'تعداد ستون‌ها نامعتبر است.' };
  }
  return {
    ok: true,
    layout: {
      ...current,
      version: 1,
      columns: { count, gapMm, separator: patch.separator ?? base.separator ?? false },
    },
  };
}

export function getResolvedLayoutForUi(design?: NoteDesign | null): PageLayout {
  return resolvePageLayout(design);
}
