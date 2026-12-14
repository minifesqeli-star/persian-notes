import { Dropdown } from '@/components/Dropdown';
import { useEffect, useId, useMemo, useState, type CSSProperties } from 'react';
import { resolveNoteEduBlocks, resolveNoteTypography } from '@/utils/noteDesignCss';
import { Modal } from '@/components/ui';
import { faDigits } from '@/utils/fa';
import { DEFAULT_NOTE_PRESET_ID, NOTE_PRESETS, designFromPreset } from '@/theme/notePresets';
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
import { DEFAULT_BORDER_SETTINGS, type NoteDesign, type PageKind, type PageLayout, type PageSizePreset } from '@/types';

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

/* ════════════════════════════════════════════════════════════════════════
   LIVE PAGE PREVIEW — one renderer for the big preview and the small preset
   swatches. It reads the same NoteDesign fields the editor and print use
   (frame style, typography, educational boxes, margins, columns), so a
   preset change changes the frame and the boxes, not only the accent color.
   ════════════════════════════════════════════════════════════════════════ */

const alpha = (color: string, a: number) => `color-mix(in srgb, ${color} ${Math.round(a * 100)}%, transparent)`;

const SHEET_TEXT =
  'قلب در هر دقیقه حدود هفتاد بار می‌تپد و خون را به همهٔ اندام‌های بدن می‌رساند. این حرکت را دستگاه الکتریکی قلب با نظم کنترل می‌کند.';

export interface NoteSheetPreviewProps {
  design: NoteDesign;
  pageKind?: PageKind;
  /** tiny version used inside the preset cards */
  compact?: boolean;
}

export function NoteSheetPreview({ design, pageKind = 'framed', compact = false }: NoteSheetPreviewProps) {
  const border = { ...DEFAULT_BORDER_SETTINGS, ...(design.border ?? {}) };
  const geometry = useMemo(() => resolvePageGeometry(design, pageKind), [design, pageKind]);
  const layout = resolvePageLayout(design);
  const t = resolveNoteTypography(design);
  const edu = resolveNoteEduBlocks(design);
  const ink = edu.borderColor || t.accentColor;
  const thick = Math.max(0.6, border.thickness ?? 1);
  const cq = (px: number) => `${((px / geometry.widthPx) * 100).toFixed(2)}cqw`;
  const at = (px: number, total: number) => `${((px / total) * 100).toFixed(2)}%`;
  const boxPadding = cq(edu.padding > 0 ? edu.padding : 8);
  const boxShadow = edu.shadow === 'raised'
    ? `${cq(0.6)} ${cq(1)} ${cq(2.4)} rgba(15,23,42,0.16)`
    : edu.shadow === 'soft'
      ? `${cq(0.4)} ${cq(0.6)} ${cq(1.4)} rgba(15,23,42,0.1)`
      : 'none';
  const frameInset = cq(5);
  const frameBase = { position: 'absolute' as const, pointerEvents: 'none' as const, borderRadius: cq(3) };

  const corner = cq(6);
  const cornerWidth = cq(0.9) ;
  const corners = [
    { top: frameInset, left: frameInset, borderTop: `${cornerWidth} solid ${border.secondaryColor}`, borderLeft: `${cornerWidth} solid ${border.secondaryColor}` },
    { top: frameInset, right: frameInset, borderTop: `${cornerWidth} solid ${border.secondaryColor}`, borderRight: `${cornerWidth} solid ${border.secondaryColor}` },
    { bottom: frameInset, left: frameInset, borderBottom: `${cornerWidth} solid ${border.secondaryColor}`, borderLeft: `${cornerWidth} solid ${border.secondaryColor}` },
    { bottom: frameInset, right: frameInset, borderBottom: `${cornerWidth} solid ${border.secondaryColor}`, borderRight: `${cornerWidth} solid ${border.secondaryColor}` },
  ];

  const frame = border.style === 'none' ? null : border.style === 'minimal' ? (
    <div aria-hidden="true" style={{ ...frameBase, inset: frameInset, border: `${cq(0.3)} solid ${alpha(border.primaryColor, 0.5)}` }} />
  ) : border.style === 'double' ? (
    <>
      <div aria-hidden="true" style={{ ...frameBase, inset: frameInset, border: `${cq(1.4)} double ${border.primaryColor}` }} />
      <div aria-hidden="true" style={{ ...frameBase, inset: `calc(${frameInset} + ${cq(2.6)})`, border: `${cq(0.2)} solid ${alpha(border.secondaryColor, 0.85)}` }} />
    </>
  ) : border.style === 'ornate' ? (
    <>
      <div aria-hidden="true" style={{ ...frameBase, inset: frameInset, border: `${cq(0.35 * thick)} solid ${border.primaryColor}` }} />
      <div aria-hidden="true" style={{ ...frameBase, inset: `calc(${frameInset} + ${cq(2.2)})`, border: `${cq(0.16)} solid ${alpha(border.secondaryColor, 0.9)}` }} />
      {corners.map((c, i) => (
        <div key={i} aria-hidden="true" style={{ position: 'absolute', width: corner, height: corner, ...c }} />
      ))}
    </>
  ) : (
    <>
      <div aria-hidden="true" style={{ ...frameBase, inset: frameInset, border: `${cq(0.55 * thick)} solid ${border.primaryColor}` }} />
      <div aria-hidden="true" style={{ ...frameBase, inset: `calc(${frameInset} + ${cq(2)})`, border: `${cq(0.18)} solid ${alpha(border.secondaryColor, 0.9)}` }} />
    </>
  );

  const title = (
    <div
      style={{
        fontSize: cq(t.fontSize * t.h1Scale),
        fontWeight: 800,
        lineHeight: 1.22,
        color: t.headingColor,
        marginBottom: cq(t.headingSpacing),
      }}
    >
      سیکل قلبی
    </div>
  );

  const subhead = !compact && (
    <div
      style={{
        fontSize: cq(t.fontSize * t.h2Scale),
        fontWeight: 700,
        lineHeight: 1.3,
        color: t.headingColor,
        paddingBottom: cq(1.4),
        marginBottom: cq(t.headingSpacing),
        borderBottom: `${cq(0.26)} solid ${alpha(t.accentColor, 0.22)}`,
      }}
    >
      مراحل انقباض
    </div>
  );

  const paragraph = compact ? (
    <>
      {[96, 84, 68].map((w, i) => (
        <div
          key={i}
          style={{ height: cq(1.6), width: `${w}%`, margin: `${cq(2.2)} 0`, borderRadius: cq(0.8), background: t.textColor, opacity: 0.35 }}
        />
      ))}
    </>
  ) : (
    <p style={{ margin: `0 0 ${cq(t.paragraphSpacing)}`, fontSize: cq(t.fontSize), color: t.textColor }}>
      {SHEET_TEXT}
    </p>
  );

  const box = (
    <div
      style={{
        margin: `${cq(6)} 0`,
        padding: boxPadding,
        borderStyle: edu.borderStyle,
        borderWidth: cq(edu.borderWidth),
        borderColor: ink,
        borderRadius: cq(edu.radius),
        background: edu.base === 'minimal' ? 'transparent' : alpha(ink, edu.tint === 'strong' ? 0.16 : 0.08),
        boxShadow,
        borderInlineStartWidth: edu.accentBar === 'none' ? undefined : cq(Math.max(2, edu.borderWidth * 3)),
        borderInlineStartColor: edu.accentBar === 'none' ? undefined : ink,
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: cq(3),
          padding: edu.titleBar === 'none' ? 0 : `${cq(1.6)} ${cq(4)}`,
          borderRadius: cq(Math.max(0, edu.radius - 2)),
          background: edu.titleBar === 'full' ? ink : edu.titleBar === 'soft' ? alpha(ink, 0.14) : 'transparent',
          color: edu.titleBar === 'full' ? '#ffffff' : ink,
          fontWeight: edu.titleWeight >= 700 ? 700 : 600,
          fontSize: cq(t.fontSize * 0.9),
        }}
      >
        {edu.iconsVisible && (
          <span aria-hidden="true" style={{ width: cq(3), height: cq(3), borderRadius: '50%', background: 'currentColor', opacity: 0.85, flex: 'none' }} />
        )}
        نکتهٔ مهم
      </div>
      {compact ? (
        <div style={{ height: cq(1.4), width: '78%', marginTop: cq(3.4), borderRadius: cq(0.8), background: t.textColor, opacity: 0.3 }} />
      ) : (
        <p style={{ margin: `${cq(4)} 0 0`, fontSize: cq(t.fontSize * 0.94), color: t.textColor, opacity: 0.92 }}>
          بازگشت خون از سیاهرگ‌ها به دهلیز راست آغاز چرخهٔ قلبی است.
        </p>
      )}
    </div>
  );

  return (
    <div
      dir="rtl"
      data-sheet-style={border.style}
      className="pn-sheet-preview"
      style={{
        position: 'relative',
        width: '100%',
        height: '100%',
        overflow: 'hidden',
        background: '#ffffff',
        fontFamily: `'${t.fontFamily}', Vazirmatn, Tahoma, sans-serif`,
        color: t.textColor,
      }}
    >
      {frame}
      <div
        style={{
          position: 'absolute',
          left: at(geometry.writable.x, geometry.widthPx),
          top: at(geometry.writable.y, geometry.heightPx),
          width: at(geometry.writable.width, geometry.widthPx),
          height: at(geometry.writable.height, geometry.heightPx),
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          textAlign: 'justify',
        }}
      >
        {!compact && geometry.running.headerEnabled && (layout.header?.text ?? '') && (
          <div
            style={{
              flex: 'none',
              textAlign: border.style === 'minimal' ? 'start' : 'center',
              fontSize: cq(t.fontSize * 0.72),
              color: t.mutedColor,
              marginBottom: cq(6),
              paddingBottom: cq(2),
              borderBottom: border.style === 'minimal' ? 'none' : `${cq(0.16)} solid ${alpha(border.secondaryColor, 0.8)}`,
            }}
          >
            {layout.header?.text}
          </div>
        )}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'grid',
            gridTemplateColumns: `repeat(${compact ? 1 : geometry.columns.count}, minmax(0, 1fr))`,
            columnGap: cq(geometry.columns.gapPx),
            overflow: 'hidden',
          }}
        >
          {Array.from({ length: compact ? 1 : geometry.columns.count }).map((_, col) => (
            <div
              key={col}
              style={{
                minWidth: 0,
                overflow: 'hidden',
                paddingInlineStart: col > 0 ? cq(8) : undefined,
                borderInlineStart: col > 0 && geometry.columns.separator ? `${cq(0.16)} solid ${alpha(t.mutedColor, 0.4)}` : undefined,
              }}
            >
              {col === 0 && title}
              {col === 0 && subhead}
              {col === 0 && paragraph}
              {compact ? box : col > 0 ? paragraph : null}
              {!compact && col === 0 && box}
            </div>
          ))}
        </div>
        {!compact && geometry.running.footerEnabled && (layout.footer?.text ?? '') && (
          <div
            style={{
              flex: 'none',
              textAlign: border.style === 'minimal' ? 'start' : 'center',
              fontSize: cq(t.fontSize * 0.7),
              color: t.mutedColor,
              paddingTop: cq(2),
              marginTop: cq(4),
              borderTop: border.style === 'minimal' ? 'none' : `${cq(0.16)} solid ${alpha(border.secondaryColor, 0.6)}`,
            }}
          >
            {layout.footer?.text}
          </div>
        )}
        {!compact && geometry.running.pageNumber?.enabled && (
          <div
            style={{
              flex: 'none',
              fontSize: cq(t.fontSize * 0.7),
              color: t.mutedColor,
              textAlign:
                geometry.running.pageNumber.position === 'start'
                  ? 'start'
                  : geometry.running.pageNumber.position === 'end'
                    ? 'end'
                    : 'center',
            }}
          >
            {geometry.running.pageNumber.format === 'persian' ? '۱' : '1'}
          </div>
        )}
      </div>
    </div>
  );
}

const POSITION_LABELS: Array<{ id: 'start' | 'center' | 'end'; label: string }> = [
  { id: 'start', label: 'راست' },
  { id: 'center', label: 'وسط' },
  { id: 'end', label: 'چپ' },
];

/* ════════════════════════════════════════════════════════════════════════
   PRESET PICKER — a compact chooser, not a wall of tiny pages. Each row
   shows the real typeface, the real frame color and the real line rhythm of
   the preset; the result itself is shown on the live page right next to it.
   ════════════════════════════════════════════════════════════════════════ */

export function PresetPicker({ design, onSelect }: { design: NoteDesign; onSelect: (id: string) => void }) {
  return (
    <div className="luna-presets">
      {NOTE_PRESETS.map((p) => {
        const t = resolveNoteTypography(p.design);
        const b = { ...DEFAULT_BORDER_SETTINGS, ...(p.design.border ?? {}) };
        const selected = design.preset === p.id;
        return (
          <button
            key={p.id}
            type="button"
            className="luna-preset"
            aria-pressed={selected}
            onClick={() => onSelect(p.id)}
            title={p.description}
          >
            <span
              aria-hidden="true"
              className="luna-preset-sample"
              style={{
                border: `${clampBorder(b.thickness)}px ${b.style === 'double' ? 'double' : 'solid'} ${alpha(b.primaryColor, b.style === 'none' ? 0.15 : 0.9)}`,
                borderRadius: b.style === 'ornate' ? 8 : b.style === 'minimal' ? 2 : 5,
                fontFamily: `'${t.fontFamily}', Vazirmatn, Tahoma, sans-serif`,
                color: t.headingColor,
              }}
            >
              <span>آ</span>
            </span>
            <span className="luna-preset-copy">
              <strong>{p.label}</strong>
              <small>{p.description}</small>
            </span>
          </button>
        );
      })}
    </div>
  );
}

function clampBorder(thickness: number | undefined): number {
  return Math.min(3, Math.max(1, thickness ?? 1));
}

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
  const [inspect, setInspect] = useState(false);
  const [selectionError, setSelectionError] = useState('');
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

  const sheet = (
    <div
      className="pn-sheet-wrap mx-auto w-full overflow-hidden rounded-md border border-black/10 bg-white shadow-card"
      style={{
        width: '100%',
        aspectRatio: `${geometry.widthMm} / ${geometry.heightMm}`,
        containerType: 'inline-size',
      } as CSSProperties}
      aria-label="پیش‌نمایش صفحه"
    >
      <NoteSheetPreview design={design} pageKind={pageKind} />
    </div>
  );

  return (
    <div className="space-y-4 [&_:focus-visible]:outline [&_:focus-visible]:outline-2 [&_:focus-visible]:outline-accent-500">
      <div className={showPreview ? 'luna-layout' : ''}>
        <div className="space-y-4">
          {showPresets && (
            <section aria-labelledby={id + '-stage-preset'}>
              <h3 id={id + '-stage-preset'} className="mb-1.5 text-[0.84375rem] font-bold text-ink-900 dark:text-ink-100">۱. سبک جزوه</h3>
              <PresetPicker
                design={design}
                onSelect={(presetId) => {
                  onChange(mergePreset(design, designFromPreset(presetId)).design);
                  setSelectionError('');
                }}
              />
              <p className="mt-1.5 text-[0.65625rem] leading-5 text-ink-400">
                نتیجهٔ هر سبک همان لحظه روی پیش‌نمایش صفحه دیده می‌شود.
              </p>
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
                          selected ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900' : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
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
                      layout.size.preset === 'custom' ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900' : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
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
                          selected ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900' : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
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
                      <Dropdown
                        value={layout.pageNumbers?.position ?? 'center'}
                        onChange={(e) => settle(updatePageNumbers(layout, { position: e.target.value as 'start' | 'center' | 'end' }))}
                        className="min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                      >
                        {POSITION_LABELS.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                      </Dropdown>
                    </label>
                    <label className="block">
                      <span className="mb-1 block text-[0.6875rem] text-ink-500 dark:text-ink-400">قالب رقم</span>
                      <Dropdown
                        value={layout.pageNumbers?.format ?? 'persian'}
                        onChange={(e) => settle(updatePageNumbers(layout, { format: e.target.value as 'latin' | 'persian' }))}
                        className="min-h-9 rounded-lg bg-white px-2 text-[0.75rem] pn-shadow-input dark:bg-surface-1 dark:text-gray-200"
                      >
                        <option value="persian">فارسی</option>
                        <option value="latin">لاتین</option>
                      </Dropdown>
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
                      selected ? 'bg-ink-900 text-white dark:bg-white dark:text-ink-900' : 'bg-surface-2 text-ink-600 hover:bg-surface-3 dark:bg-surface-3 dark:text-ink-300'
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
            <h3 id={id + '-stage-preview'} className="text-[0.78125rem] font-bold text-ink-800 dark:text-ink-100">پیش‌نمایش</h3>
            <button type="button" className="luna-inspect" aria-haspopup="dialog" onClick={() => setInspect(true)}>
              <span>مشاهدهٔ پیش‌نمایش</span>
              <bdi dir="ltr">{faDigits(geometry.widthMm)} × {faDigits(geometry.heightMm)} mm</bdi>
            </button>
            {sheet}
            <Modal open={inspect} onClose={() => setInspect(false)} title="پیش‌نمایش صفحه">
              {sheet}
            </Modal>
            <p className="text-center text-[0.65625rem] text-ink-400">قاب، قلم و کادرها با انتخاب سبک عوض می‌شوند.</p>
          </section>
        )}
      </div>
    </div>
  );
}
