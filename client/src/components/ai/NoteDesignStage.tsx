import { useEffect, useMemo, useState } from 'react';
import { faDigits } from '@/utils/fa';
import { NOTE_PRESETS, designFromPreset, notePresetById } from '@/theme/notePresets';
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

export interface NoteDesignStageProps {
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
  pageKind = 'framed',
  showPresets = true,
  showPreview = true,
}: NoteDesignStageProps) {
  const layout = resolvePageLayout(design);
  const geometry = useMemo(() => resolvePageGeometry(design, pageKind), [design, pageKind]);
  const columnsAllowed = pageKindSupportsColumns(pageKind);
  const [error, setError] = useState<string | null>(null);

  const [marginDraft, setMarginDraft] = useState({
    top: String(layout.margins.top),
    right: String(layout.margins.right),
    bottom: String(layout.margins.bottom),
    left: String(layout.margins.left),
  });
  const [sizeDraft, setSizeDraft] = useState({
    width: String(layout.size.widthMm),
    height: String(layout.size.heightMm),
  });

  /* external changes (preset switch, reset) re-seed the text inputs */
  useEffect(() => {
    setMarginDraft({
      top: String(layout.margins.top),
      right: String(layout.margins.right),
      bottom: String(layout.margins.bottom),
      left: String(layout.margins.left),
    });
    setSizeDraft({ width: String(layout.size.widthMm), height: String(layout.size.heightMm) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [layout.size.preset, layout.size.widthMm, layout.size.heightMm, layout.orientation]);

  const apply = (next: PageLayout) => {
    onChange({ ...design, designVersion: design.designVersion ?? 2, layout: next });
  };
  const settle = (result: LayoutValidationResult) => {
    if (result.ok) {
      setError(null);
      apply(result.layout);
    } else {
      setError(result.error);
    }
  };

  const commitMargin = (key: 'top' | 'right' | 'bottom' | 'left') => {
    settle(validateAndApplyMargins(layout, { [key]: marginDraft[key] }));
  };

  const commitSize = () => {
    settle(validateAndApplyCustomSize(layout, sizeDraft.width, sizeDraft.height));
  };

  const accent = design.typography?.accentColor ?? design.border?.primaryColor ?? '#0f766e';
  const activePreset = notePresetById(design.preset);

  const pct = (value: number, total: number) => `${total > 0 ? (value / total) * 100 : 0}%`;

  return (
    <div className="space-y-4">
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-[0.78125rem] leading-6 text-red-700 dark:bg-red-950/50 dark:text-red-200">
          {error}
        </p>
      )}

      {showPresets && (
        <section aria-labelledby="stage-preset">
          <h3 id="stage-preset" className="mb-1 text-[0.84375rem] font-bold text-ink-900 dark:text-ink-100">۱. سبک جزوه</h3>
          <p className="mb-2.5 text-[0.71875rem] text-ink-500 dark:text-ink-400">
            سبک، رنگ‌ها و قالب کادرها را تعیین می‌کند. بعداً در ویرایشگر هم قابل تغییر است.
          </p>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {NOTE_PRESETS.map((p) => {
              const selected = design.preset === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    onChange(mergePreset(design, designFromPreset(p.id)).design);
                    setError(null);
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
                  <span className="mt-1 block text-[0.67rem] leading-5 text-ink-500">{p.description}</span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <section aria-labelledby="stage-page">
        <h3 id="stage-page" className="mb-1 text-[0.84375rem] font-bold text-ink-900 dark:text-ink-100">
          {showPresets ? '۲. اندازه و ساختار صفحه' : 'اندازه و ساختار صفحه'}
        </h3>
        <div className="grid gap-3 sm:grid-cols-2">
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
                value={sizeDraft.width}
                onChange={(e) => setSizeDraft((s) => ({ ...s, width: e.target.value }))}
                onBlur={commitSize}
                className="min-h-9 w-full rounded-lg bg-white px-3 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
              />
            </label>
            <label className="block">
              <span className="mb-1 block text-[0.71875rem] text-ink-600 dark:text-ink-300">ارتفاع (میلی‌متر)</span>
              <input
                type="number"
                min={LAYOUT_LIMITS.minDimMm}
                max={LAYOUT_LIMITS.maxDimMm}
                value={sizeDraft.height}
                onChange={(e) => setSizeDraft((s) => ({ ...s, height: e.target.value }))}
                onBlur={commitSize}
                className="min-h-9 w-full rounded-lg bg-white px-3 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
              />
            </label>
          </div>
        )}

        <div className="mt-3">
          <span className="mb-1.5 block text-[0.75rem] font-medium text-ink-700 dark:text-ink-300">حاشیه‌ها (میلی‌متر)</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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
                  value={marginDraft[m.key]}
                  onChange={(e) => setMarginDraft((s) => ({ ...s, [m.key]: e.target.value }))}
                  onBlur={() => commitMargin(m.key)}
                  className="min-h-9 w-full rounded-lg bg-white px-2.5 text-[0.8rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                />
              </label>
            ))}
          </div>
        </div>

        <div className="mt-3">
          <span className="mb-1.5 block text-[0.75rem] font-medium text-ink-700 dark:text-ink-300">ستون‌ها (خواندن راست‌به‌چپ)</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {([1, 2, 3, 4] as const).map((n) => {
              const selected = layout.columns.count === n;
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
                  value={layout.columns.gapMm}
                  onChange={(e) => settle(updateColumns(layout, { gapMm: e.target.value }))}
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
            </div>
          )}
        </div>
      </section>

      <details className="rounded-xl bg-surface-2/60 px-3.5 py-2.5 dark:bg-surface-3/40">
        <summary className="cursor-pointer text-[0.78125rem] font-semibold text-ink-800 dark:text-ink-100">
          {showPresets ? '۳. سربرگ و پابرگ' : 'سربرگ، پابرگ و شمارهٔ صفحه'}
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
                checked={layout.pageNumbers?.enabled ?? false}
                onChange={(e) => settle(updatePageNumbers(layout, { enabled: e.target.checked }))}
              />
              شمارهٔ صفحه
            </label>
            {(layout.pageNumbers?.enabled ?? false) && (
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

      {showPreview && (
        <section aria-labelledby="stage-preview" className="grid gap-4 sm:grid-cols-[minmax(0,220px)_1fr]">
          <div>
            <h3 id="stage-preview" className="mb-2 text-[0.78125rem] font-bold text-ink-800 dark:text-ink-100">پیش‌نمایش ساختار</h3>
            <div
              dir="rtl"
              className="relative mx-auto w-full overflow-hidden rounded-md border border-black/10 bg-white shadow-card"
              style={{ aspectRatio: `${geometry.widthMm} / ${geometry.heightMm}` }}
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
                className="absolute overflow-hidden"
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
                      <div className="mb-1 h-[3px] w-3/4 rounded-sm" style={{ background: accent }} />
                      <div className="mb-1 h-[2px] w-1/2 rounded-sm bg-black/25" />
                      {[90, 100, 82, 96, 70].map((w, j) => (
                        <div key={j} className="mb-[3px] h-[2px] rounded-sm bg-black/10" style={{ width: `${w}%` }} />
                      ))}
                      {i === 0 && (
                        <>
                          <div className="mb-1 mt-2 h-[2px] w-2/5 rounded-sm bg-black/20" />
                          {[94, 88, 99, 76].map((w, j) => (
                            <div key={`b${j}`} className="mb-[3px] h-[2px] rounded-sm bg-black/10" style={{ width: `${w}%` }} />
                          ))}
                        </>
                      )}
                    </div>
                  ))}
                </div>
              </div>
              {geometry.running.footerEnabled && (layout.footer?.text ?? '') && (
                <div
                  className="absolute inset-x-0 truncate px-[6%] text-center text-[0.4rem] text-ink-400"
                  style={{ bottom: `calc(${pct(geometry.running.footerBottomPx, geometry.heightPx)} + 0.1rem)` }}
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
              ناحیهٔ نوشتن: {Math.round(geometry.writable.width)}×{Math.round(geometry.writable.height)} پیکسل
            </p>
            <p>
              ستون‌ها: {faDigits(geometry.columns.count)} — فاصلهٔ {faDigits(layout.columns.gapMm)} میلی‌متر
              {geometry.columns.separator ? ' — با خط جداکننده' : ''}
            </p>
            <p className="text-ink-500 dark:text-ink-400">
              سربرگ {layout.header?.enabled ? 'فعال' : 'خاموش'} · پابرگ {layout.footer?.enabled ? 'فعال' : 'خاموش'} · شمارهٔ صفحه{' '}
              {layout.pageNumbers?.enabled ? 'فعال' : 'خاموش'}
            </p>
          </div>
        </section>
      )}
    </div>
  );
}
