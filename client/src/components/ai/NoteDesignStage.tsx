import { useEffect, useId, useMemo, useState } from 'react';
import { resolveNoteTypography } from '@/utils/noteDesignCss';
import { faDigits } from '@/utils/fa';
import { DEFAULT_NOTE_PRESET_ID, NOTE_PRESETS, designFromPreset, notePresetById } from '@/theme/notePresets';
import { mergePreset } from '@/utils/presetMerge';
import {
  LAYOUT_LIMITS,
  pageKindSupportsColumns,
  resolvePageGeometry,
  resolvePageLayout,
} from '@/utils/pageGeometry';
import {
  selectOrientation,
  selectPageSizePreset,
  updateColumns,
  updateFooterConfig,
  updateHeaderConfig,
  updatePageNumbers,
  validateAndApplyCustomSize,
  validateAndApplyMargins,
  type LayoutValidationResult,
} from '@/utils/pageLayoutState';
import type { NoteDesign, PageKind, PageLayout, PageSizePreset } from '@/types';

/* ════════════════════════════════════════════════════════════════════════
   Shared design stage — ONE component used by both AI note creation modes
   (audio and text/topic). It edits the real NoteDesign.layout object through
   the Phase 4 validation helpers; it never invents a parallel model.
   ════════════════════════════════════════════════════════════════════════ */

const SIZE_LABELS: Array<{ id: Exclude<PageSizePreset, 'custom'>; label: string }> = [
  { id: 'A4', label: 'A4' },
  { id: 'A5', label: 'A5' },
  { id: 'Letter', label: 'Letter' },
];

const POSITION_LABELS: Array<{ id: 'start' | 'center' | 'end'; label: string }> = [
  { id: 'start', label: 'راست' },
  { id: 'center', label: 'وسط' },
  { id: 'end', label: 'چپ' },
];

export function initialWizardDesign(saved?: NoteDesign | null): NoteDesign {
  const base = saved?.preset ? saved : { ...designFromPreset(DEFAULT_NOTE_PRESET_ID), ...saved };
  const layout = resolvePageLayout(base);
  return {
    ...base,
    designVersion: base.designVersion ?? 2,
    layout: {
      ...layout,
      pageNumbers: layout.pageNumbers ?? { enabled: base.border?.showPageNumbers ?? true, position: 'center', format: 'persian' },
    },
  };
}

export interface NoteDesignStageProps {
  onValidityChange: (valid: boolean) => void;
  design: NoteDesign;
  onChange: (next: NoteDesign) => void;
  /** page kind used for the live preview and column restrictions */
  pageKind?: PageKind;
  /** hide the preset grid when the host already renders it */
  showPresets?: boolean;
  /** hide the live preview when the host has its own page preview */
  showPreview?: boolean;
}

export default function NoteDesignStage({
  design,
  onChange,
  onValidityChange,
  pageKind = 'framed',
  showPresets = true,
  showPreview = true,
}: NoteDesignStageProps) {
  const id = useId();
  const layout = resolvePageLayout(design);
  const geometry = useMemo(() => resolvePageGeometry(design, pageKind), [design, pageKind]);
  const columnsAllowed = pageKindSupportsColumns(pageKind);
  // Only unfinished numeric edits live outside NoteDesign.
  const [pending, setPending] = useState<Record<string, { value: string; error: string }>>({});
  const [selectionError, setSelectionError] = useState('');
  const typography = resolveNoteTypography(design);
  const accent = typography.accentColor;
  const { columns, writable } = geometry;
  const gapError = columns.count * columns.columnWidthPx + (columns.count - 1) * columns.gapPx > writable.width
    ? 'فاصلهٔ ستون‌ها را کم کنید یا صفحهٔ بزرگ‌تری انتخاب کنید.' : '';
  const bandError = layout.header?.enabled && !layout.header.text?.trim()
    ? 'متن سربرگ را بنویسید یا سربرگ را خاموش کنید.'
    : layout.footer?.enabled && !layout.footer.text?.trim()
      ? 'متن پابرگ را بنویسید یا پابرگ را خاموش کنید.' : '';
  const error = Object.values(pending)[0]?.error || gapError || bandError || selectionError;
  useEffect(() => onValidityChange(!error), [error, onValidityChange]);

  const settle = (result: LayoutValidationResult, field?: string, value = '') => {
    if (field && (!result.ok || !value.trim())) {
      const message = result.ok ? 'مقدار عددی را وارد کنید.' : result.error;
      setPending((prev) => ({ ...prev, [field]: { value, error: message } }));
      return;
    }
    if (!result.ok) {
      setSelectionError(result.error);
      return;
    }
    setSelectionError('');
    const next = result.layout;
    setPending((prev) => {
      const rest = { ...prev };
      if (field) delete rest[field];
      if (next.size.preset !== 'custom') {
        delete rest.width;
        delete rest.height;
      }
      if (next.columns.count === 1) delete rest.gap;
      return rest;
    });
    onChange({ ...design, designVersion: design.designVersion ?? 2, layout: next });
  };

  const activePreset = notePresetById(design.preset);

  const pct = (value: number, total: number) => `${total > 0 ? (value / total) * 100 : 0}%`;

  return (
    <div className="space-y-4 [&_:focus-visible]:outline [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-accent-500">
      <div className={showPreview ? 'luna-layout' : ''}>
        <div className="space-y-4">
          {showPresets && (
            <section aria-labelledby={id + '-stage-preset'}>
              <h3 id={id + '-stage-preset'} className="mb-1 text-[0.84375rem] font-bold text-ink-900 dark:text-ink-100">۱. سبک جزوه</h3>
              <p className="mb-2.5 text-[0.71875rem] text-ink-500 dark:text-ink-400">
                سبک، رنگ‌ها و قالب کادرها را تعیین می‌کند. بعداً در ویرایشگر هم قابل تغییر است.
              </p>
              <div className="luna-presets">
                {NOTE_PRESETS.map((p) => {
                  const selected = design.preset === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        onChange(mergePreset(design, designFromPreset(p.id)).design);
                        setSelectionError('');
                      }}
                      className={`rounded-xl border p-3 text-right transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent-500 ${
                        selected
                          ? 'border-accent-500 bg-accent-600/10'
                          : 'border-line bg-surface-1 hover:bg-surface-2/60 dark:bg-surface-2/40'
                      }`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="text-[0.78rem] font-bold text-ink-900 dark:text-ink-100">{p.label}</span>
                        <span className="flex items-center gap-1" aria-hidden="true">
                          <span className="h-3 w-3 rounded-full border border-black/10" style={{ background: p.design.border?.primaryColor }} />
                          <span className="h-3 w-3 rounded-full border border-black/10" style={{ background: p.design.eduBlocks?.borderColor ?? p.design.border?.secondaryColor }} />
                          <span className="h-3 w-3 rounded-full border border-black/10" style={{ background: p.design.typography?.accentColor }} />
                        </span>
                      </span>
                      <span aria-hidden="true" className="mt-2 block rounded border-r-2 px-2 py-1 text-[10px]" style={{ borderColor: p.design.border?.primaryColor, color: p.design.typography?.headingColor, background: '#fff', fontFamily: p.design.typography?.fontFamily }}>
                        <strong>نکتهٔ مهم</strong>
                        <span className="mt-1 block h-0.5 w-2/3" style={{ background: p.design.typography?.accentColor }} />
                      </span>
                      <span className="mt-1 block text-[0.67rem] leading-5 text-ink-500">{p.description}</span>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          <section aria-labelledby={id + '-stage-page'}>
            <h3 id={id + '-stage-page'} className="mb-1 text-[0.84375rem] font-bold text-ink-900 dark:text-ink-100">
              {showPresets ? '۲. اندازه و ساختار صفحه' : 'اندازه و ساختار صفحه'}
            </h3>
            <div className="flex flex-wrap gap-4">
              <div>
                <span className="mb-1.5 block text-[0.75rem] font-medium text-ink-700 dark:text-ink-300">اندازهٔ کاغذ</span>
                <div className="flex flex-wrap gap-1.5">
                  {SIZE_LABELS.map((s) => {
                    const selected = layout.size.preset === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => settle(selectPageSizePreset(layout, s.id))}
                        className={`min-h-9 rounded-lg px-3 text-[0.75rem] font-semibold transition ${
                          selected ? 'bg-accent-600 text-white' : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
                        }`}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    aria-pressed={layout.size.preset === 'custom'}
                    onClick={() => settle(selectPageSizePreset(layout, 'custom'))}
                    className={`min-h-9 rounded-lg px-3 text-[0.75rem] font-semibold transition ${
                      layout.size.preset === 'custom' ? 'bg-accent-600 text-white' : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
                    }`}
                  >
                    سفارشی
                  </button>
                </div>
              </div>
              <div>
                <span className="mb-1.5 block text-[0.75rem] font-medium text-ink-700 dark:text-ink-300">جهت صفحه</span>
                <div className="flex gap-1.5">
                  {([
                    { id: 'portrait' as const, label: 'عمودی' },
                    { id: 'landscape' as const, label: 'افقی' },
                  ]).map((o) => {
                    const selected = layout.orientation === o.id;
                    return (
                      <button
                        key={o.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => settle(selectOrientation(layout, o.id))}
                        className={`min-h-9 rounded-lg px-3 text-[0.75rem] font-semibold transition ${
                          selected ? 'bg-accent-600 text-white' : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
                        }`}
                      >
                        {o.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {layout.size.preset === 'custom' && (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <label className="block">
                  <span className="mb-1 block text-[0.71875rem] text-ink-600 dark:text-ink-300">عرض (میلی‌متر)</span>
                  <input
                    type="number"
                    min={LAYOUT_LIMITS.minDimMm}
                    max={LAYOUT_LIMITS.maxDimMm}
                    step="0.01"
                    aria-invalid={Boolean(pending.width)}
                    value={pending.width?.value ?? layout.size.widthMm}
                    onChange={(e) => settle(validateAndApplyCustomSize(layout, e.target.value, layout.size.heightMm), 'width', e.target.value)}
                    className="min-h-9 w-full rounded-lg bg-white px-3 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                  />
                </label>
                <label className="block">
                  <span className="mb-1 block text-[0.71875rem] text-ink-600 dark:text-ink-300">ارتفاع (میلی‌متر)</span>
                  <input
                    type="number"
                    min={LAYOUT_LIMITS.minDimMm}
                    max={LAYOUT_LIMITS.maxDimMm}
                    step="0.01"
                    aria-invalid={Boolean(pending.height)}
                    value={pending.height?.value ?? layout.size.heightMm}
                    onChange={(e) => settle(validateAndApplyCustomSize(layout, layout.size.widthMm, e.target.value), 'height', e.target.value)}
                    className="min-h-9 w-full rounded-lg bg-white px-3 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                  />
                </label>
              </div>
            )}

          </section>

          <details className="rounded-xl bg-surface-2/60 px-3.5 py-2.5 dark:bg-surface-3/40">
            <summary className="cursor-pointer text-[0.78125rem] font-semibold text-ink-800 dark:text-ink-100">حاشیه‌ها (میلی‌متر)</summary>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {([
                { key: 'top' as const, label: 'بالا' },
                { key: 'bottom' as const, label: 'پایین' },
                { key: 'right' as const, label: 'راست' },
                { key: 'left' as const, label: 'چپ' },
              ]).map((m) => (
                <label key={m.key} className="block">
                  <span className="mb-1 block text-[0.6875rem] text-ink-500 dark:text-ink-400">{m.label}</span>
                  <input
                    type="number"
                    min={LAYOUT_LIMITS.minMarginMm}
                    max={LAYOUT_LIMITS.maxMarginMm}
                    step="0.01"
                    aria-invalid={Boolean(pending[m.key])}
                    value={pending[m.key]?.value ?? layout.margins[m.key]}
                    onChange={(e) => settle(validateAndApplyMargins(layout, { [m.key]: e.target.value }), m.key, e.target.value)}
                    className="min-h-9 w-full rounded-lg bg-white px-2.5 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                  />
                </label>
              ))}
            </div>
            <p className="mt-2 text-[0.6875rem] text-ink-500 dark:text-ink-400">حاشیه‌های بالا و پایین جای سربرگ و پابرگ را هم تعیین می‌کنند.</p>
          </details>

          <details className="rounded-xl bg-surface-2/60 px-3.5 py-2.5 dark:bg-surface-3/40">
            <summary className="cursor-pointer text-[0.78125rem] font-semibold text-ink-800 dark:text-ink-100">
              سربرگ، پابرگ و شمارهٔ صفحه
            </summary>
            <div className="mt-3 space-y-3">
              <div>
                <label className="flex items-center gap-2 text-[0.75rem] font-medium text-ink-700 dark:text-ink-300">
                  <input
                    type="checkbox"
                    checked={Boolean(layout.header?.enabled)}
                    onChange={(e) => settle(updateHeaderConfig(layout, { enabled: e.target.checked }))}
                  />
                  سربرگ فعال باشد
                </label>
                {layout.header?.enabled && (
                  <input
                    aria-label="متن سربرگ"
                    value={layout.header.text ?? ''}
                    maxLength={120}
                    onChange={(e) => settle(updateHeaderConfig(layout, { text: e.target.value }))}
                    placeholder="مثلاً: فیزیولوژی — فصل ۲"
                    className="mt-1.5 min-h-9 w-full rounded-lg bg-white px-3 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                  />
                )}
              </div>
              <div>
                <label className="flex items-center gap-2 text-[0.75rem] font-medium text-ink-700 dark:text-ink-300">
                  <input
                    type="checkbox"
                    checked={Boolean(layout.footer?.enabled)}
                    onChange={(e) => settle(updateFooterConfig(layout, { enabled: e.target.checked }))}
                  />
                  پابرگ فعال باشد
                </label>
                {layout.footer?.enabled && (
                  <input
                    aria-label="متن پابرگ"
                    value={layout.footer.text ?? ''}
                    maxLength={120}
                    onChange={(e) => settle(updateFooterConfig(layout, { text: e.target.value }))}
                    placeholder="مثلاً: جزوهٔ درس — نیم‌سال اول"
                    className="mt-1.5 min-h-9 w-full rounded-lg bg-white px-3 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                  />
                )}
              </div>
              <div className="flex flex-wrap items-end gap-3">
                <label className="flex items-center gap-2 text-[0.75rem] font-medium text-ink-700 dark:text-ink-300">
                  <input
                    type="checkbox"
                    checked={layout.pageNumbers?.enabled ?? true}
                    onChange={(e) => settle(updatePageNumbers(layout, { enabled: e.target.checked }))}
                  />
                  شمارهٔ صفحه
                </label>
                {(layout.pageNumbers?.enabled ?? true) && (
                  <>
                    <label className="block">
                      <span className="mb-1 block text-[0.6875rem] text-ink-500 dark:text-ink-400">جای شماره</span>
                      <select
                        value={layout.pageNumbers?.position ?? 'center'}
                        onChange={(e) => settle(updatePageNumbers(layout, { position: e.target.value as 'start' | 'center' | 'end' }))}
                        className="min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                      >
                        {POSITION_LABELS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                      </select>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[0.6875rem] text-ink-500 dark:text-ink-400">قالب رقم</span>
                      <select
                        value={layout.pageNumbers?.format ?? 'persian'}
                        onChange={(e) => settle(updatePageNumbers(layout, { format: e.target.value as 'latin' | 'persian' }))}
                        className="min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                      >
                        <option value="persian">فارسی</option>
                        <option value="latin">لاتین</option>
                      </select>
                    </label>
                  </>
                )}
              </div>
            </div>
          </details>

          <details className="mt-3 rounded-xl bg-surface-2/60 px-3.5 py-2.5">
            <summary className="cursor-pointer text-[0.78125rem] font-semibold mb-2">ستون‌ها (خواندن راست‌به‌چپ)</summary>
            <div className="flex flex-wrap items-center gap-1.5">
              {([1, 2, 3, 4] as const).map((n) => {
                const selected = columns.count === n;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={!columnsAllowed}
                    aria-pressed={selected}
                    onClick={() => settle(updateColumns(layout, { count: n }))}
                    className={`min-h-9 rounded-lg px-3 text-[0.75rem] font-semibold transition disabled:cursor-not-allowed disabled:opacity-40 ${
                      selected ? 'bg-accent-600 text-white' : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
                    }`}
                  >
                    {faDigits(n)} ستون
                  </button>
                );
              })}
            </div>
            {!columnsAllowed && (
              <p className="mt-1.5 text-[0.6875rem] leading-5 text-amber-700 dark:text-amber-300">
                این نوع صفحه ساختار ستونی خودش را دارد و تک‌ستونی می‌ماند.
              </p>
            )}
            {columnsAllowed && layout.columns.count > 1 && (
              <div className="mt-2 flex flex-wrap items-end gap-3">
                <label className="block">
                  <span className="mb-1 block text-[0.6875rem] text-ink-500 dark:text-ink-400">فاصلهٔ ستون (میلی‌متر)</span>
                  <input
                    type="number"
                    min={0}
                    max={LAYOUT_LIMITS.maxColumnGapMm}
                    step="0.01"
                    aria-invalid={Boolean(pending.gap)}
                    value={pending.gap?.value ?? layout.columns.gapMm}
                    onChange={(e) => settle(updateColumns(layout, { gapMm: e.target.value }), 'gap', e.target.value)}
                    className="min-h-9 w-24 rounded-lg bg-white px-2.5 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                  />
                </label>
                <label className="flex min-h-9 items-center gap-2 text-[0.71875rem] text-ink-600 dark:text-ink-300">
                  <input
                    type="checkbox"
                    checked={Boolean(layout.columns.separator)}
                    onChange={(e) => settle(updateColumns(layout, { separator: e.target.checked }))}
                  />
                  خط جداکنندهٔ ستون‌ها
                </label>
                <p className="text-xs leading-6">ترتیب خواندن از راست است. بلوک‌ها بین ستون‌ها تقسیم نمی‌شوند و متن خودکار به صفحهٔ قبل برنمی‌گردد. خروجی Word تک‌ستونی است.</p>
              </div>
            )}
          </details>
          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[0.78125rem] leading-6 text-red-700 dark:bg-red-950/50 dark:text-red-200">
              {error}
            </p>
          )}

        </div>
        {showPreview && (
          <section aria-labelledby={id + '-stage-preview'} className="luna-proof">
            <div>
              <h3 id={id + '-stage-preview'} className="mb-2 text-[0.78125rem] font-bold text-ink-800 dark:text-ink-100">پیش‌نمایش ساختار</h3>
              <div
                dir="rtl"
                className="relative mx-auto w-full max-w-[240px] overflow-hidden rounded-md border border-black/10 bg-white shadow-card"
                style={{ fontFamily: typography.fontFamily, maxWidth: Math.min(240, 340 * geometry.widthMm / geometry.heightMm), aspectRatio: `${geometry.widthMm} / ${geometry.heightMm}` }}
                aria-label="پیش‌نمایش تقریبی چیدمان صفحه"
              >
                {geometry.running.headerEnabled && (layout.header?.text ?? '') && (
                  <div
                    className="absolute inset-x-0 truncate px-[6%] text-center text-[0.4rem] text-ink-400"
                    style={{ top: pct(geometry.running.headerTopPx, geometry.heightPx) }}
                  >
                    {layout.header?.text}
                  </div>
                )}
                <div
                  className="absolute overflow-hidden outline outline-1 outline-dashed outline-black/15"
                  style={{
                    left: pct(geometry.writable.x, geometry.widthPx),
                    top: pct(geometry.writable.y, geometry.heightPx),
                    width: pct(geometry.writable.width, geometry.widthPx),
                    height: pct(geometry.writable.height, geometry.heightPx),
                  }}
                >
                  <div
                    className="grid h-full"
                    style={{
                      gridTemplateColumns: `repeat(${geometry.columns.count}, minmax(0, 1fr))`,
                      columnGap: pct(geometry.columns.gapPx, geometry.writable.width),
                    }}
                  >
                    {Array.from({ length: geometry.columns.count }).map((_, i) => (
                      <div
                        key={i}
                        className={geometry.columns.separator && i > 0 ? 'h-full border-r border-dashed border-black/15 pr-[6%]' : 'h-full'}
                      >
                        <div className="truncate font-bold" style={{ fontSize: typography.fontSize * 0.53, color: typography.headingColor, lineHeight: typography.lineHeight }}>
                          {faDigits(i + 1)}. نکتهٔ درس
                        </div>
                        <div className="mb-1 h-[3px] w-3/4 rounded-sm" style={{ background: accent }} />
                        <div className="mb-1 h-[2px] w-1/2 rounded-sm bg-black/25" />
                        {[90, 100, 82, 96, 70].map((w, j) => (
                          <div key={j} className="mb-[3px] h-[2px] rounded-sm opacity-40" style={{ background: typography.textColor, width: `${w}%` }} />
                        ))}
                        <div className="my-2 rounded p-1.5" style={{ background: accent + '16', borderRight: '2px solid ' + accent }}>
                          <strong className="block truncate text-[8px]" style={{ color: accent }}>مثال</strong>
                          <div className="mt-1 h-[2px] w-3/4 opacity-60" style={{ background: accent }} />
                        </div>
                        {[0, 1, 2].map((section) => (
                          <div className="mt-4" key={section}>
                            <div className="mb-2 h-[3px] w-2/5 rounded-sm" style={{ background: typography.headingColor }} />
                            {[94, 88, 99, 76, 80].map((w, j) => (
                              <div key={j} className="mb-[4px] h-[2px] rounded-sm opacity-30" style={{ background: typography.textColor, width: `${w}%` }} />
                            ))}
                          </div>
                        ))}
                      </div>
                    ))}
                  </div>
                </div>
                {geometry.running.footerEnabled && (layout.footer?.text ?? '') && (
                  <div
                    className="absolute inset-x-0 truncate px-[6%] text-center text-[0.4rem] text-ink-400"
                    style={{ bottom: `calc(${pct(geometry.running.footerBottomPx, geometry.heightPx)} + 0.55rem)` }}
                  >
                    {layout.footer?.text}
                  </div>
                )}
                {geometry.running.pageNumber?.enabled && (
                  <div
                    className={`absolute inset-x-0 flex px-[6%] text-[0.4rem] text-ink-400 ${
                      geometry.running.pageNumber.position === 'start'
                        ? 'justify-start'
                        : geometry.running.pageNumber.position === 'center'
                          ? 'justify-center'
                          : 'justify-end'
                    }`}
                    style={{ bottom: pct(geometry.running.footerBottomPx, geometry.heightPx) }}
                  >
                    {geometry.running.pageNumber.format === 'persian' ? '۱' : '1'}
                  </div>
                )}
              </div>
              <p className="mt-2 text-center text-[0.6875rem] text-ink-500 dark:text-ink-400">
                پیش‌نمایش تقریبی ساختار — محتوا هنوز تولید نشده است.
              </p>
            </div>
            <div className="space-y-2 self-center text-[0.71875rem] leading-6 text-ink-600 dark:text-ink-300">
              <p className="font-semibold text-ink-800 dark:text-ink-100">سبک: {activePreset.label}</p>
              <p>
                صفحه: {geometry.widthMm}×{geometry.heightMm} میلی‌متر — {layout.orientation === 'landscape' ? 'افقی' : 'عمودی'}
              </p>
              <p>
                حاشیه‌ها (میلی‌متر) · بالا {faDigits(layout.margins.top)}، پایین {faDigits(layout.margins.bottom)}، راست {faDigits(layout.margins.right)}، چپ {faDigits(layout.margins.left)}
              </p>
              <p>
                ستون‌ها: {faDigits(geometry.columns.count)}{columns.count > 1 && <> — فاصلهٔ {faDigits(layout.columns.gapMm)} میلی‌متر</>}
                {columns.count > 1 && geometry.columns.separator ? ' — با خط جداکننده' : ''}
              </p>
              <p className="text-ink-500 dark:text-ink-400">
                سربرگ {geometry.running.headerEnabled ? 'فعال' : 'خاموش'} · پابرگ {geometry.running.footerEnabled ? 'فعال' : 'خاموش'} · شمارهٔ صفحه{' '}
                {layout.pageNumbers?.enabled ? 'فعال' : 'خاموش'}
              </p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/** Compact review of the real configuration — shared by both AI modes. */
export function DesignSummary({ design }: { design: NoteDesign }) {
  const layout = resolvePageLayout(design);
  const preset = notePresetById(design.preset);
  const size = layout.size.preset === 'custom' ? 'سفارشی' : layout.size.preset;
  const header = layout.header?.enabled ? 'روشن' : 'خاموش';
  const footer = layout.footer?.enabled ? 'روشن' : 'خاموش';
  const numbers = layout.pageNumbers?.enabled ? 'روشن' : 'خاموش';
  return (
    <dl className="grid gap-x-4 gap-y-1.5 text-[0.71875rem] leading-6 text-ink-600 dark:text-ink-300 sm:grid-cols-2">
      <div className="flex justify-between gap-2 sm:block"><dt className="font-semibold text-ink-800 dark:text-ink-100">سبک</dt><dd>{preset.label}</dd></div>
      <div className="flex justify-between gap-2 sm:block"><dt className="font-semibold text-ink-800 dark:text-ink-100">صفحه</dt><dd>{size} · {layout.orientation === 'landscape' ? 'افقی' : 'عمودی'} · {faDigits(layout.size.widthMm)}×{faDigits(layout.size.heightMm)} میلی‌متر</dd></div>
      <div className="flex justify-between gap-2 sm:block"><dt className="font-semibold text-ink-800 dark:text-ink-100">حاشیه‌ها</dt><dd>بالا {faDigits(layout.margins.top)} · پایین {faDigits(layout.margins.bottom)} · راست {faDigits(layout.margins.right)} · چپ {faDigits(layout.margins.left)}</dd></div>
      <div className="flex justify-between gap-2 sm:block"><dt className="font-semibold text-ink-800 dark:text-ink-100">سربرگ و پابرگ</dt><dd>{header} / {footer}</dd></div>
      <div className="flex justify-between gap-2 sm:block"><dt className="font-semibold text-ink-800 dark:text-ink-100">شمارهٔ صفحه</dt><dd>{numbers}</dd></div>
      <div className="flex justify-between gap-2 sm:block"><dt className="font-semibold text-ink-800 dark:text-ink-100">ستون‌ها</dt><dd>{faDigits(layout.columns.count)}{layout.columns.count > 1 ? ` · فاصلهٔ ${faDigits(layout.columns.gapMm)} میلی‌متر` : ''}{layout.columns.count > 1 && layout.columns.separator ? ' · با جداکننده' : ''}</dd></div>
    </dl>
  );
}
