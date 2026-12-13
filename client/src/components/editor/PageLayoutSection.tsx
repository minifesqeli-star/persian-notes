import { useEffect, useState } from 'react';
import { faDigits } from '@/utils/fa';
import type { NoteDesign, PageKind, PageLayout, PageOrientation, PageSizePreset } from '@/types';
import { PAGE_KIND_STRUCTURAL_RULES, PAGE_SIZE_PRESETS_MM, pageKindSupportsColumns, resolvePageLayout } from '@/utils/pageGeometry';
import {
  selectOrientation,
  selectPageSizePreset,
  validateAndApplyCustomSize,
  validateAndApplyMargins,
  updateHeaderConfig,
  updateFooterConfig,
  updatePageNumbers,
  updateColumns,
} from '@/utils/pageLayoutState';

export interface PageLayoutSectionProps {
  noteDesign?: NoteDesign | null;
  activePageKind?: PageKind;
  onLayoutChange: (next: PageLayout) => void;
}

const SIZE_PRESETS: Array<{ value: PageSizePreset; label: string; sub: string }> = [
  { value: 'A4', label: 'A4', sub: '۲۱۰×۲۹۷' },
  { value: 'A5', label: 'A5', sub: '۱۴۸×۲۱۰' },
  { value: 'Letter', label: 'Letter', sub: '۲۱۵.۹×۲۷۹.۴' },
  { value: 'custom', label: 'سفارشی', sub: 'دلخواه' },
];

const MARGIN_FIELDS: Array<{ key: keyof PageLayout['margins']; label: string }> = [
  { key: 'top', label: 'بالا' },
  { key: 'right', label: 'راست' },
  { key: 'bottom', label: 'پایین' },
  { key: 'left', label: 'چپ' },
];

function Toggle({
  checked,
  onChange,
  label,
  describedBy,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  describedBy?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 text-[10.5px] transition-colors ${
        checked
          ? 'border-blue-600 bg-blue-50/70 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
          : 'border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
      }`}
    >
      <span
        className={`relative h-3 w-5 shrink-0 rounded-full transition-colors ${
          checked ? 'bg-blue-600 dark:bg-blue-500' : 'bg-neutral-300 dark:bg-neutral-600'
        }`}
      >
        <span
          className={`absolute top-0.5 h-2 w-2 rounded-full bg-white transition-all ${
            checked ? 'left-2.5' : 'left-0.5'
          }`}
        />
      </span>
      <span>{checked ? 'روشن' : 'خاموش'}</span>
    </button>
  );
}

export function PageLayoutSection({
  noteDesign,
  activePageKind = 'framed',
  onLayoutChange,
}: PageLayoutSectionProps) {
  const layout = resolvePageLayout(noteDesign);
  const [error, setError] = useState<string | null>(null);

  const [customW, setCustomW] = useState(String(layout.size.widthMm));
  const [customH, setCustomH] = useState(String(layout.size.heightMm));
  const [marginDraft, setMarginDraft] = useState<Record<keyof PageLayout['margins'], string>>({
    top: String(layout.margins.top),
    right: String(layout.margins.right),
    bottom: String(layout.margins.bottom),
    left: String(layout.margins.left),
  });
  const [headerText, setHeaderText] = useState(layout.header?.text ?? '');
  const [headerDist, setHeaderDist] = useState(String(layout.header?.distanceMm ?? 6));
  const [footerText, setFooterText] = useState(layout.footer?.text ?? '');
  const [footerDist, setFooterDist] = useState(String(layout.footer?.distanceMm ?? 8));
  const [gapDraft, setGapDraft] = useState(String(layout.columns.gapMm));

  useEffect(() => {
    setCustomW(String(layout.size.widthMm));
    setCustomH(String(layout.size.heightMm));
    setMarginDraft({
      top: String(layout.margins.top),
      right: String(layout.margins.right),
      bottom: String(layout.margins.bottom),
      left: String(layout.margins.left),
    });
    setHeaderText(layout.header?.text ?? '');
    setHeaderDist(String(layout.header?.distanceMm ?? 6));
    setFooterText(layout.footer?.text ?? '');
    setFooterDist(String(layout.footer?.distanceMm ?? 8));
    setGapDraft(String(layout.columns.gapMm));
  }, [
    layout.size.widthMm,
    layout.size.heightMm,
    layout.margins.top,
    layout.margins.right,
    layout.margins.bottom,
    layout.margins.left,
    layout.header?.text,
    layout.header?.distanceMm,
    layout.footer?.text,
    layout.footer?.distanceMm,
    layout.columns.gapMm,
  ]);

  const commit = (res: ReturnType<typeof selectPageSizePreset>) => {
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setError(null);
    onLayoutChange(res.layout);
  };

  const handlePreset = (preset: PageSizePreset) => commit(selectPageSizePreset(layout, preset));
  const commitCustomSize = (wStr: string, hStr: string) =>
    commit(validateAndApplyCustomSize(layout, wStr, hStr));
  const handleOrientation = (orientation: PageOrientation) => commit(selectOrientation(layout, orientation));
  const commitMargin = (key: keyof PageLayout['margins'], valStr: string) =>
    commit(validateAndApplyMargins(layout, { [key]: valStr }));

  const pageNumbers = layout.pageNumbers ?? { enabled: true, position: 'center' as const, format: 'persian' as const };

  const structuralRule = PAGE_KIND_STRUCTURAL_RULES[activePageKind];
  const columnsSupported = pageKindSupportsColumns(activePageKind);
  const resolvedW = layout.orientation === 'landscape' ? layout.size.heightMm : layout.size.widthMm;
  const resolvedH = layout.orientation === 'landscape' ? layout.size.widthMm : layout.size.heightMm;

  const inputCls =
    'w-14 rounded border border-neutral-300 bg-white px-1.5 py-1 text-[11px] tabular-nums text-neutral-900 focus:border-blue-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100';
  const textCls =
    'w-full rounded border border-neutral-300 bg-white px-2 py-1 text-[11px] text-neutral-900 placeholder:text-neutral-400 focus:border-blue-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100 dark:placeholder:text-neutral-500';

  return (
    <details className="pn-pd-acc" dir="rtl">
      <summary className="pn-pd-acc-head">ابعاد و حاشیه صفحه</summary>
      <div className="pn-pd-acc-body space-y-3">
        {/* 1. Page Size */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-300">
            <span className="font-medium">اندازه برگه</span>
            <span dir="ltr" className="tabular-nums text-[10px] text-neutral-500">
              {faDigits(`${resolvedW} × ${resolvedH} mm`)}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {SIZE_PRESETS.map((item) => {
              const active = layout.size.preset === item.value;
              return (
                <button
                  key={item.value}
                  type="button"
                  onClick={() => handlePreset(item.value)}
                  aria-pressed={active}
                  className={`flex flex-col items-center rounded-md border px-2 py-1.5 text-center transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  <span className="text-[11px] font-semibold">{item.label}</span>
                  <span className="text-[10px] opacity-75">{item.sub}</span>
                </button>
              );
            })}
          </div>

          {layout.size.preset === 'custom' && (
            <div className="mt-2 grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1 text-[10px] text-neutral-600 dark:text-neutral-300">
                <span>عرض (mm)</span>
                <input
                  type="number"
                  min={50}
                  max={600}
                  step="0.1"
                  value={customW}
                  onChange={(e) => setCustomW(e.target.value)}
                  onBlur={() => commitCustomSize(customW, customH)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitCustomSize(customW, customH);
                  }}
                  className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-[11px] tabular-nums text-neutral-900 focus:border-blue-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                />
              </label>
              <label className="flex flex-col gap-1 text-[10px] text-neutral-600 dark:text-neutral-300">
                <span>ارتفاع (mm)</span>
                <input
                  type="number"
                  min={50}
                  max={600}
                  step="0.1"
                  value={customH}
                  onChange={(e) => setCustomH(e.target.value)}
                  onBlur={() => commitCustomSize(customW, customH)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitCustomSize(customW, customH);
                  }}
                  className="w-full rounded border border-neutral-300 bg-white px-2 py-1 text-[11px] tabular-nums text-neutral-900 focus:border-blue-500 focus:outline-none dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-100"
                />
              </label>
            </div>
          )}
        </div>

        {/* 2. Orientation */}
        <div>
          <div className="mb-1.5 text-[11px] font-medium text-neutral-600 dark:text-neutral-300">
            جهت صفحه
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {(['portrait', 'landscape'] as const).map((ori) => {
              const active = layout.orientation === ori;
              return (
                <button
                  key={ori}
                  type="button"
                  onClick={() => handleOrientation(ori)}
                  aria-pressed={active}
                  className={`rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors ${
                    active
                      ? 'border-blue-600 bg-blue-50/70 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
                      : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                  }`}
                >
                  {ori === 'portrait' ? 'عمودی' : 'افقی'}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Four Independent Margins */}
        <div>
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-neutral-600 dark:text-neutral-300">
            <span className="font-medium">حاشیه‌ها</span>
            <span className="text-[10px] text-neutral-500">میلی‌متر (mm)</span>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {MARGIN_FIELDS.map(({ key, label }) => (
              <label
                key={key}
                className="flex items-center justify-between gap-1.5 rounded border border-neutral-200 bg-white px-2 py-1 text-[11px] text-neutral-700 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-200"
              >
                <span className="shrink-0 text-[10px] text-neutral-500 dark:text-neutral-400">{label}</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  step="1"
                  aria-label={`حاشیه ${label} (mm)`}
                  value={marginDraft[key]}
                  onChange={(e) => setMarginDraft((prev) => ({ ...prev, [key]: e.target.value }))}
                  onBlur={() => commitMargin(key, marginDraft[key])}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commitMargin(key, marginDraft[key]);
                  }}
                  className="w-14 bg-transparent text-left text-[11px] tabular-nums focus:outline-none"
                />
              </label>
            ))}
          </div>
        </div>

        {/* 4. Running header */}
        <div className="rounded-md border border-neutral-200 p-2 dark:border-neutral-700">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-200">سربرگ</span>
            <Toggle
              checked={Boolean(layout.header?.enabled)}
              onChange={(v) => commit(updateHeaderConfig(layout, { enabled: v }))}
              label="فعال‌سازی سربرگ"
            />
          </div>
          {layout.header?.enabled && (
            <div className="space-y-2">
              <input
                type="text"
                maxLength={120}
                value={headerText}
                placeholder="متن سربرگ (مثلاً نام درس)"
                onChange={(e) => setHeaderText(e.target.value)}
                onBlur={() => commit(updateHeaderConfig(layout, { text: headerText }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commit(updateHeaderConfig(layout, { text: headerText }));
                }}
                className={textCls}
              />
              <label className="flex items-center justify-between gap-2 text-[10px] text-neutral-600 dark:text-neutral-300">
                <span>فاصله از لبهٔ بالا (mm)</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  step="1"
                  value={headerDist}
                  onChange={(e) => setHeaderDist(e.target.value)}
                  onBlur={() => commit(updateHeaderConfig(layout, { distanceMm: headerDist }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commit(updateHeaderConfig(layout, { distanceMm: headerDist }));
                  }}
                  className={inputCls}
                />
              </label>
              {headerText.trim() === '' && (
                <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                  تا وقتی متن سربرگ خالی است، فضایی از صفحه گرفته نمی‌شود.
                </p>
              )}
            </div>
          )}
        </div>

        {/* 5. Running footer */}
        <div className="rounded-md border border-neutral-200 p-2 dark:border-neutral-700">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-200">پاورقی</span>
            <Toggle
              checked={Boolean(layout.footer?.enabled)}
              onChange={(v) => commit(updateFooterConfig(layout, { enabled: v }))}
              label="فعال‌سازی پاورقی"
            />
          </div>
          {layout.footer?.enabled && (
            <div className="space-y-2">
              <input
                type="text"
                maxLength={120}
                value={footerText}
                placeholder="متن پاورقی (مثلاً نام جزوه)"
                onChange={(e) => setFooterText(e.target.value)}
                onBlur={() => commit(updateFooterConfig(layout, { text: footerText }))}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') commit(updateFooterConfig(layout, { text: footerText }));
                }}
                className={textCls}
              />
              <label className="flex items-center justify-between gap-2 text-[10px] text-neutral-600 dark:text-neutral-300">
                <span>فاصله از لبهٔ پایین (mm)</span>
                <input
                  type="number"
                  min={0}
                  max={40}
                  step="1"
                  value={footerDist}
                  onChange={(e) => setFooterDist(e.target.value)}
                  onBlur={() => commit(updateFooterConfig(layout, { distanceMm: footerDist }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') commit(updateFooterConfig(layout, { distanceMm: footerDist }));
                  }}
                  className={inputCls}
                />
              </label>
              {footerText.trim() === '' && (
                <p className="text-[10px] text-neutral-500 dark:text-neutral-400">
                  تا وقتی متن پاورقی خالی است، فضایی از صفحه گرفته نمی‌شود.
                </p>
              )}
            </div>
          )}
        </div>

        {/* 6. Page numbers */}
        <div className="rounded-md border border-neutral-200 p-2 dark:border-neutral-700">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-200">شمارهٔ صفحه</span>
            <Toggle
              checked={Boolean(pageNumbers.enabled)}
              onChange={(v) => commit(updatePageNumbers(layout, { enabled: v }))}
              label="فعال‌سازی شمارهٔ صفحه"
            />
          </div>
          {pageNumbers.enabled && (
            <div className="space-y-2">
              <div>
                <div className="mb-1 text-[10px] text-neutral-500 dark:text-neutral-400">موقعیت</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {([
                    { value: 'start', label: 'ابتدا' },
                    { value: 'center', label: 'وسط' },
                    { value: 'end', label: 'انتها' },
                  ] as const).map((opt) => {
                    const active = pageNumbers.position === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => commit(updatePageNumbers(layout, { position: opt.value }))}
                        className={`rounded-md border px-2 py-1 text-[10.5px] transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
                            : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <div className="mb-1 text-[10px] text-neutral-500 dark:text-neutral-400">قالب</div>
                <div className="grid grid-cols-2 gap-1.5">
                  {([
                    { value: 'persian', label: 'فارسی' },
                    { value: 'latin', label: 'لاتین' },
                  ] as const).map((opt) => {
                    const active = pageNumbers.format === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        aria-pressed={active}
                        onClick={() => commit(updatePageNumbers(layout, { format: opt.value }))}
                        className={`rounded-md border px-2 py-1 text-[10.5px] transition-colors ${
                          active
                            ? 'border-blue-600 bg-blue-50/70 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
                            : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* 7. Multi-column layout */}
        <div className="rounded-md border border-neutral-200 p-2 dark:border-neutral-700">
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-700 dark:text-neutral-200">چند ستونی</span>
            <span className="text-[10px] text-neutral-500">
              {columnsSupported ? `${faDigits(layout.columns.count)} ستون` : 'تک‌ستونی'}
            </span>
          </div>
          {!columnsSupported ? (
            <p className="text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
              این قالب ساختار ثابت دارد و تک‌ستونی می‌ماند. چیدمان چندستونی روی قالب‌های قاب‌دار، بلنک، نوت‌بوکی و جزوه اعمال می‌شود.
            </p>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-4 gap-1.5">
                {([1, 2, 3, 4] as const).map((n) => {
                  const active = layout.columns.count === n;
                  return (
                    <button
                      key={n}
                      type="button"
                      aria-pressed={active}
                      aria-label={`${n} ستون`}
                      onClick={() => commit(updateColumns(layout, { count: n }))}
                      className={`rounded-md border px-1 py-1 text-[11px] font-semibold tabular-nums transition-colors ${
                        active
                          ? 'border-blue-600 bg-blue-50/70 text-blue-700 dark:border-blue-400 dark:bg-blue-950/40 dark:text-blue-300'
                          : 'border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50 dark:border-neutral-700 dark:bg-neutral-900 dark:text-neutral-300 dark:hover:bg-neutral-800'
                      }`}
                    >
                      {faDigits(n)}
                    </button>
                  );
                })}
              </div>
              {layout.columns.count > 1 && (
                <div className="space-y-2">
                  <label className="flex items-center justify-between gap-2 text-[10px] text-neutral-600 dark:text-neutral-300">
                    <span>فاصلهٔ ستون‌ها (mm)</span>
                    <input
                      type="number"
                      min={0}
                      max={30}
                      step="1"
                      value={gapDraft}
                      onChange={(e) => setGapDraft(e.target.value)}
                      onBlur={() => commit(updateColumns(layout, { gapMm: gapDraft }))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commit(updateColumns(layout, { gapMm: gapDraft }));
                      }}
                      className={inputCls}
                    />
                  </label>
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-neutral-600 dark:text-neutral-300">خط جداکنندهٔ ستون</span>
                    <Toggle
                      checked={Boolean(layout.columns.separator)}
                      onChange={(v) => commit(updateColumns(layout, { separator: v }))}
                      label="خط جداکنندهٔ ستون‌ها"
                    />
                  </div>
                </div>
              )}
              {layout.columns.count > 1 && (
                <p className="text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
                  متن از ستون راست شروع می‌شود و به ترتیب به ستون‌های بعدی می‌رود. اگر ستون‌ها پر شوند، ادامهٔ متن به صفحهٔ بعد می‌رود.
                </p>
              )}
            </div>
          )}
        </div>

        {error && (
          <p role="alert" className="rounded bg-red-50 px-2 py-1.5 text-[10.5px] leading-relaxed text-red-700 dark:bg-red-950/40 dark:text-red-300">
            {error}
          </p>
        )}

        {structuralRule?.role === 'specialized' && (
          <p className="text-[10px] leading-relaxed text-neutral-500 dark:text-neutral-400">
            در قالب‌های تخصصی ({structuralRule.description})، نواحی ساختاری قالب همراه با حاشیهٔ کلی حفظ می‌شوند.
          </p>
        )}
      </div>
    </details>
  );
}
