import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { faDigits } from '@/utils/fa';
import type { BorderStyle, BorderSettings, NoteDesign, PageKind, PageLayout } from '@/types';
import { PageLayoutSection } from '@/components/editor/PageLayoutSection';
import { pageBorderSvgString, bookletSvgString } from '@/components/border/PageBorder';
import { StoreTemplateMini } from '@/components/editor/StorePageChrome';
import { STORE_PAGE_TEMPLATES, isStorePageKind } from '@/editor/storeTemplates';
import { useOwnedStoreTemplates } from '@/hooks/useOwnedStoreTemplates';
import { AddIcon, GalleryWideIcon, LockIcon, MinusIcon, RepeatOneIcon, ShopIcon } from '@/components/icons';

/* ────────────────────────────────────────────────────────────────────────
   «طراحی صفحه» — docked workspace panel body (Stage 05)

   This is NOT a modal any more: it renders inside the editor's left column,
   in the same surface the Page Navigator owns, and the navigator comes back
   when the header's back control is used. The host (PageSidebar) owns the
   frame, header and scrolling; this component owns only the content.

   Layout grammar for a narrow inspector column (RTL):
     1. قالب صفحه — a gallery of REAL rendered chrome (no fake thumbnails),
        one tap each; the ACTIVE template is marked in place, so a separate
        large preview only repeated what these tiles already show.
     2. Collapsible setting groups — only the groups that apply to the
        selected template are rendered; progressive disclosure instead of a
        wall of greyed-out rows.
     3. Quiet, low-frequency actions at the bottom.

   Single source of truth is untouched: every edit writes through the SAME
   onBorderChange / onChangePageKind paths the ribbon uses, so autosave,
   collaboration announce and PDF export behave exactly as before.
   ──────────────────────────────────────────────────────────────────────── */

const FRAME_COLORS = [
  { label: 'سرمه‌ای/طلایی', primary: '#1e3a5f', secondary: '#c5a24d' },
  { label: 'آبی نفتی', primary: '#175e7d', secondary: '#4490ad' },
  { label: 'بنفش', primary: '#6d28d9', secondary: '#c4b5fd' },
  { label: 'قرمز', primary: '#b91c1c', secondary: '#f59e0b' },
  { label: 'خاکستری', primary: '#343434', secondary: '#a3a3a3' },
];

/* رنگ‌های پیشنهادی قالب — انتخاب نهایی با خود کاربر است؛ همین رنگ در
   خطوط/ستون/شبکهٔ کروم و در قاب PDF به کار می‌رود. */
const TEMPLATE_COLORS: Array<{ value: string; label: string }> = [
  { value: '#1f7396', label: 'آبی نفتی' },
  { value: '#1e3a5f', label: 'سرمه‌ای' },
  { value: '#2f6b4f', label: 'سبز مهندسی' },
  { value: '#7a2e2e', label: 'قرمز آزمون' },
  { value: '#6d28d9', label: 'بنفش' },
  { value: '#a16207', label: 'عنبری' },
  { value: '#343434', label: 'خاکستری' },
  { value: '#0f766e', label: 'سبزآبی' },
];

const BAND_COLORS: Array<{ value: string; label: string }> = [
  { value: '#b8d8e8', label: 'آبی یخی' },
  { value: '#cfe3ec', label: 'نفتی ملایم' },
  { value: '#f2d4dc', label: 'صورتی' },
  { value: '#f2e3b3', label: 'زرد' },
  { value: '#dcd3ee', label: 'بنفش' },
  { value: '#e0e0e0', label: 'خاکستری' },
  { value: 'none', label: 'بدون رنگ' },
];

type ActiveTemplate = 'classic' | 'booklet' | 'notebook' | 'none';

function resolveActive(activePageKind: PageKind | undefined, border: BorderSettings): ActiveTemplate {
  if (activePageKind === 'booklet') return 'booklet';
  if (activePageKind === 'notebook') return 'notebook';
  if (activePageKind === 'blank' || activePageKind === 'cover' || activePageKind === 'toc') return 'none';
  if (!border.enabled || border.style === 'none') return 'none';
  return 'classic';
}

const svgUri = (svg: string) => `url("data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}")`;

export interface PageDesignPanelProps {
  themes?: React.ReactNode;
  /** document-level border settings (single source of truth) */
  border: BorderSettings;
  onBorderChange: (patch: Partial<BorderSettings>) => void;
  /** the ACTIVE page's template kind — drives which groups are shown */
  activePageKind?: PageKind;
  onChangePageKind: (kind: PageKind) => void;
  /** open the smart range modal (سربرگ/قالب روی ۱-۱۰، ۱۸-۳۱، فرد/زوج) */
  onOpenPageRange?: (mode: 'header' | 'kind') => void;
  /** open the جلد/فهرست insert modal */
  onOpenCoverInsert?: () => void;
  /** Phase 4.1: document-level page layout (size, orientation, margins) */
  noteDesign?: NoteDesign | null;
  onLayoutChange?: (next: PageLayout) => void;
}

export function PageDesignPanel({
  themes,
  border,
  onBorderChange,
  activePageKind,
  onChangePageKind,
  onOpenPageRange,
  onOpenCoverInsert,
  noteDesign,
  onLayoutChange,
}: PageDesignPanelProps) {
  const active = resolveActive(activePageKind, border);
  /* قالب‌های اختصاصی فروشگاه: مالکیت از سرور می‌آید؛ بدون خرید، کاشی
     قفل است و به فروشگاه می‌رود (هیچ دسترسی‌ای محلی حدس زده نمی‌شود). */
  const { ownedKeys, ready: ownedReady } = useOwnedStoreTemplates();
  const storeTemplates = useMemo(
    () => STORE_PAGE_TEMPLATES.map((tpl) => ({ ...tpl, owned: ownedKeys.has(tpl.id) })),
    [ownedKeys]
  );
  const showFrameDecor = active === 'classic';
  /* booklet shares the header-label feature with classic */
  const showHeader = active === 'classic' || active === 'booklet';

  const gallery = useMemo(() => {
    const classicSet: Array<{ value: BorderStyle; label: string }> = [
      { value: 'classic', label: 'کلاسیک' },
      { value: 'double', label: 'دوردیف' },
      { value: 'ornate', label: 'تزئینی' },
      { value: 'minimal', label: 'مینیمال' },
    ];
    return [
      ...classicSet.map((s) => ({
        key: s.value,
        label: s.label,
        isActive: active === 'classic' && border.enabled && border.style === s.value,
        uri: svgUri(pageBorderSvgString({ ...border, enabled: true, style: s.value }, undefined, undefined, 1, 1)),
        /* the ACTIVE page may render a page-kind template whose chrome IGNORES
           border.style; picking a classic card must first return the page to
           the framed kind, then apply the style — otherwise the tap looks
           dead. */
        pick: () => {
          if (activePageKind && activePageKind !== 'framed' && activePageKind !== 'cover' && activePageKind !== 'toc') {
            onChangePageKind('framed');
          }
          onBorderChange({ style: s.value, enabled: true });
        },
      })),
      {
        key: 'booklet',
        label: 'خیلی سبز',
        isActive: active === 'booklet',
        uri: svgUri(bookletSvgString(border, 1)),
        pick: () => onChangePageKind('booklet'),
      },
      {
        key: 'notebook',
        label: 'نوت‌بوکی',
        isActive: active === 'notebook',
        uri: '',
        pick: () => onChangePageKind('notebook'),
      },
      {
        key: 'none',
        label: 'بدون قاب',
        isActive: active === 'none',
        uri: '',
        pick: () => {
          if (activePageKind && activePageKind !== 'framed' && activePageKind !== 'cover' && activePageKind !== 'toc') {
            onChangePageKind('framed');
          }
          onBorderChange({ style: 'none', enabled: false });
        },
      },
    ];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [border, active, activePageKind]);

  return (
    <div className="pn-pd">
      {themes}
      {/* ── 1. template gallery ─────────────────────────────────────────── */}
      <section className="pn-pd-section">
        <h3 className="pn-pd-label">قالب صفحه</h3>
        <div className="pn-pd-gallery" role="group" aria-label="انتخاب قالب صفحه">
          {gallery.map((g) => (
            <button
              key={g.key}
              type="button"
              onClick={g.pick}
              aria-pressed={g.isActive}
              className={`pn-pd-tile ${g.isActive ? 'is-active' : ''}`}
            >
              <span
                className="pn-pd-tile-sheet"
                style={
                  g.key === 'notebook'
                    ? { backgroundImage: 'repeating-linear-gradient(transparent 0, transparent 11px, rgba(0,0,0,0.10) 11px, rgba(0,0,0,0.10) 12px)' }
                    : g.uri
                      ? { backgroundImage: g.uri }
                      : undefined
                }
              />
              <span className="pn-pd-tile-label">{g.label}</span>
            </button>
          ))}
        </div>
      </section>

      {/* ── 1b. قالب‌های اختصاصی فروشگاه ─────────────────────────────────
          خریداری‌شده‌ها این‌جا قابل استفاده‌اند (همان‌های موجود در فروشگاه
          → /store/templates)؛ بقیه قفل‌اند و مسیر خرید را نشان می‌دهند. */}
      <section className="pn-pd-section">
        <h3 className="pn-pd-label flex items-center justify-between gap-2">
          <span className="flex items-center gap-1.5">
            <ShopIcon className="h-3.5 w-3.5 text-accent-600 dark:text-accent-300" aria-hidden="true" />
            قالب‌های فروشگاه
          </span>
          <Link
            to="/store/templates"
            className="text-[0.625rem] font-medium text-accent-700 hover:underline dark:text-accent-300"
          >
            فروشگاه
          </Link>
        </h3>

        <div className="grid grid-cols-3 gap-2">
          {storeTemplates.map((tpl) => {
            const isActive = activePageKind === tpl.pageKind;
            const body = (
              <>
                <span className="relative block w-full overflow-hidden rounded-[2px] pn-shadow-border">
                  <StoreTemplateMini id={tpl.id} />
                  {!tpl.owned && (
                    <span className="absolute inset-0 flex items-center justify-center bg-white/55 backdrop-blur-[1px] dark:bg-black/45">
                      <LockIcon className="h-4 w-4 text-ink-600 dark:text-ink-200" aria-hidden="true" />
                    </span>
                  )}
                </span>
                <span className="mt-1 block text-center text-[0.625rem] leading-4 text-ink-600 dark:text-ink-300">
                  {tpl.label}
                </span>
                <span className="block text-center text-[0.5625rem] leading-4 text-ink-400 dark:text-ink-500">
                  {tpl.owned ? (isActive ? 'فعال' : 'استفاده') : 'خرید'}
                </span>
              </>
            );

            if (!tpl.owned) {
              return (
                <Link
                  key={tpl.id}
                  to="/store/templates"
                  title={`${tpl.tagline} — ${tpl.structure}`}
                  aria-label={`خرید قالب ${tpl.label}`}
                  className="group rounded-md p-1 transition-colors hover:bg-surface-2 dark:hover:bg-white/5"
                >
                  {body}
                </Link>
              );
            }
            return (
              <button
                key={tpl.id}
                type="button"
                title={`${tpl.tagline} — ${tpl.structure}`}
                aria-pressed={isActive}
                onClick={() => {
                  onChangePageKind(tpl.pageKind);
                  if (tpl.border) onBorderChange(tpl.border);
                }}
                className={`rounded-md p-1 text-right transition-colors hover:bg-surface-2 dark:hover:bg-white/5 ${
                  isActive ? 'bg-accent-600/10 ring-1 ring-inset ring-accent-600/35' : ''
                }`}
              >
                {body}
              </button>
            );
          })}
        </div>

        {!ownedReady && (
          <p className="pn-pd-hint mt-1.5">در حال بررسی دارایی‌های خریداری‌شده…</p>
        )}

        {isStorePageKind(activePageKind ?? 'framed') && (
          <div className="mt-3 border-t-[0.5px] border-line pt-3">
            <div className="pn-pd-field">
              <span className="pn-pd-sublabel">رنگ قالب</span>
              <div className="pn-pd-swatches">
                {TEMPLATE_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    aria-label={`رنگ قالب ${c.label}`}
                    data-compact=""
                    onClick={() => onBorderChange({ primaryColor: c.value, enabled: true })}
                    className={`pn-pd-swatch ${
                      border.primaryColor?.toLowerCase() === c.value ? 'is-active' : ''
                    }`}
                    style={{ background: c.value }}
                  />
                ))}
              </div>
            </div>

            <div className="pn-pd-field mt-2">
              <span className="pn-pd-sublabel">رنگ مکمل</span>
              <div className="pn-pd-swatches">
                {TEMPLATE_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    aria-label={`رنگ مکمل ${c.label}`}
                    data-compact=""
                    onClick={() => onBorderChange({ secondaryColor: c.value })}
                    className={`pn-pd-swatch ${
                      border.secondaryColor?.toLowerCase() === c.value ? 'is-active' : ''
                    }`}
                    style={{ background: c.value }}
                  />
                ))}
              </div>
            </div>

            <div className="pn-pd-field mt-2">
              <span className="pn-pd-sublabel">رنگ دلخواه (انتخاب آزاد)</span>
              <div className="flex items-center gap-2">
                <label className="flex items-center gap-1.5 text-[0.625rem] text-ink-600 dark:text-ink-300">
                  <input
                    type="color"
                    aria-label="انتخاب رنگ قالب"
                    title="انتخاب رنگ قالب"
                    value={(border.primaryColor || '#1f7396').toLowerCase()}
                    onChange={(e) => onBorderChange({ primaryColor: e.target.value, enabled: true })}
                    className="h-6 w-6 cursor-pointer rounded-[3px] border-[0.5px] border-line bg-transparent p-0"
                  />
                  اصلی
                </label>
                <label className="flex items-center gap-1.5 text-[0.625rem] text-ink-600 dark:text-ink-300">
                  <input
                    type="color"
                    aria-label="انتخاب رنگ مکمل قالب"
                    title="انتخاب رنگ مکمل قالب"
                    value={(border.secondaryColor || '#1e3a5f').toLowerCase()}
                    onChange={(e) => onBorderChange({ secondaryColor: e.target.value })}
                    className="h-6 w-6 cursor-pointer rounded-[3px] border-[0.5px] border-line bg-transparent p-0"
                  />
                  مکمل
                </label>
              </div>
            </div>

            {activePageKind === 'grid' && (
              <div className="pn-pd-field mt-3 border-t-[0.5px] border-line pt-3">
                <span className="pn-pd-sublabel">فاصلهٔ گراف (میلی‌متر)</span>
                <div className="mt-1 flex items-center gap-1">
                  {[3, 5, 7, 10].map((mm) => (
                    <button
                      key={mm}
                      type="button"
                      data-compact=""
                      aria-pressed={(border.gridSizeMm ?? 5) === mm}
                      onClick={() => onBorderChange({ gridSizeMm: mm })}
                      className={`min-h-7 rounded-md px-2 text-[0.6875rem] font-medium transition-colors ${
                        (border.gridSizeMm ?? 5) === mm
                          ? 'bg-accent-600/12 text-accent-800 ring-1 ring-inset ring-accent-600/35 dark:text-accent-200'
                          : 'text-ink-600 hover:bg-surface-2 dark:text-ink-300 dark:hover:bg-white/5'
                      }`}
                    >
                      {mm.toLocaleString('fa-IR')}
                    </button>
                  ))}
                </div>
              </div>
            )}

            <p className="pn-pd-hint mt-1.5">
              هر رنگی از پالت یا کالر‌پیکر آزاد است؛ رنگ ستون کلید، شبکه و نوار
              شمارهٔ سؤال از همین انتخاب می‌آید — روی برگه و در PDF یکسان است.
            </p>
          </div>
        )}
      </section>

      {/* ── 3a. frame decoration (classic only) ─────────────────────────── */}
      {showFrameDecor && (
        <details className="pn-pd-acc" open>
          <summary className="pn-pd-acc-head">تزئین قاب</summary>
          <div className="pn-pd-acc-body">
            <div className="pn-pd-field">
              <span className="pn-pd-sublabel">رنگ قاب</span>
              <div className="pn-pd-swatches">
                {FRAME_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    data-compact=""
                    onClick={() => onBorderChange({ primaryColor: c.primary, secondaryColor: c.secondary, enabled: true })}
                    className={`pn-pd-duo ${
                      border.primaryColor?.toLowerCase() === c.primary ? 'is-active' : ''
                    }`}
                  >
                    <span style={{ background: c.primary }} />
                    <span style={{ background: c.secondary }} />
                  </button>
                ))}
              </div>
            </div>

            <div className="pn-pd-field">
              <span className="pn-pd-sublabel">رنگ خط میانی</span>
              <div className="pn-pd-swatches">
                {BAND_COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    data-compact=""
                    onClick={() => onBorderChange({ fillColor: c.value })}
                    className={`pn-pd-swatch ${(border.fillColor || 'none') === c.value ? 'is-active' : ''} ${
                      c.value === 'none' ? 'is-empty' : ''
                    }`}
                    style={c.value === 'none' ? undefined : { background: c.value }}
                  />
                ))}
              </div>
            </div>

            <div className="pn-pd-field">
              <span className="pn-pd-sublabel">ضخامت خطوط</span>
              <div className="pn-pd-stepper" role="group" aria-label="ضخامت خطوط">
                <button
                  type="button"
                  data-compact=""
                  aria-label="ضخامت کمتر"
                  onClick={() => onBorderChange({ thickness: Math.max(0.5, border.thickness - 0.5) })}
                >
                  <MinusIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span className="pn-pd-stepper-value">{faDigits(border.thickness)}</span>
                <button
                  type="button"
                  data-compact=""
                  aria-label="ضخامت بیشتر"
                  onClick={() => onBorderChange({ thickness: Math.min(3, border.thickness + 0.5) })}
                >
                  <AddIcon className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            <label className="pn-pd-field">
              <span className="pn-pd-sublabel">متن عمودی قاب</span>
              <input
                type="text"
                value={border.sideLabel ?? ''}
                placeholder="پیش‌فرض"
                dir="rtl"
                onChange={(e) => onBorderChange({ sideLabel: e.target.value })}
                className="pn-pd-input"
              />
            </label>
          </div>
        </details>
      )}

      {/* ── 3b. booklet colours ─────────────────────────────────────────── */}
      {active === 'booklet' && (
        <details className="pn-pd-acc" open>
          <summary className="pn-pd-acc-head">رنگ قالب خیلی سبز</summary>
          <div className="pn-pd-acc-body">
            <div className="pn-pd-field">
              <span className="pn-pd-sublabel">رنگ قاب</span>
              <div className="pn-pd-swatches">
                {FRAME_COLORS.map((c) => (
                  <button
                    key={c.label}
                    type="button"
                    title={c.label}
                    aria-label={c.label}
                    data-compact=""
                    onClick={() => onBorderChange({ primaryColor: c.primary, secondaryColor: c.secondary })}
                    className={`pn-pd-duo ${border.primaryColor?.toLowerCase() === c.primary ? 'is-active' : ''}`}
                  >
                    <span style={{ background: c.primary }} />
                    <span style={{ background: c.secondary }} />
                  </button>
                ))}
              </div>
            </div>
            <p className="pn-pd-hint">خط دوم قاب، نسخهٔ ملایم‌شدهٔ همین رنگ است و خودکار هماهنگ می‌ماند.</p>
          </div>
        </details>
      )}

      {/* ── 3c. lesson header ───────────────────────────────────────────── */}
      {showHeader && (
        <details className="pn-pd-acc" open>
          <summary className="pn-pd-acc-head">سربرگ درس</summary>
          <div className="pn-pd-acc-body">
            <label className="pn-pd-field">
              <span className="pn-pd-sublabel">عنوان درس</span>
              <input
                type="text"
                value={border.headerLabel ?? ''}
                placeholder="مثلاً: فصل ۳ — سیستم‌های دیجیتال"
                dir="rtl"
                onChange={(e) => onBorderChange({ headerLabel: e.target.value })}
                className="pn-pd-input"
              />
            </label>
            <div className="pn-pd-inline">
              <span className="pn-pd-hint">در شکاف بالای قاب می‌نشیند.</span>
              {onOpenPageRange && (
                <button type="button" className="pn-pd-link" onClick={() => onOpenPageRange('header')}>
                  بازه‌ای…
                </button>
              )}
            </div>
          </div>
        </details>
      )}

      {active === 'notebook' && (
        <p className="pn-pd-note">
          قالب نوت‌بوکی فقط خطوط دفترچه دارد؛ رنگ و تزئین قاب به آن اعمال نمی‌شود. برای تزئین، قالب کلاسیک یا خیلی سبز را
          انتخاب کنید.
        </p>
      )}
      {active === 'none' && (
        <p className="pn-pd-note">
          این صفحه بدون قاب است. یکی از قالب‌های بالا را انتخاب کنید تا تزئین و سربرگ فعال شود.
        </p>
      )}

      {/* ── 3b. Phase 4.1: Page Size, Orientation & Margins ─────────────── */}
      {onLayoutChange && (
        <PageLayoutSection
          noteDesign={noteDesign}
          activePageKind={activePageKind}
          onLayoutChange={onLayoutChange}
        />
      )}

      {/* ── 4. quiet, low-frequency actions ─────────────────────────────── */}
      {(onOpenPageRange || onOpenCoverInsert) && (
        <section className="pn-pd-section pn-pd-actions">
          <h3 className="pn-pd-label">اعمال روی چند صفحه</h3>
          {onOpenPageRange && (
            <button type="button" className="pn-pd-action" onClick={() => onOpenPageRange('kind')}>
              <RepeatOneIcon className="h-3.5 w-3.5" aria-hidden="true" />
              قالب یا سربرگ بازه‌ای…
            </button>
          )}
          {onOpenCoverInsert && (
            <button type="button" className="pn-pd-action" onClick={onOpenCoverInsert}>
              <GalleryWideIcon className="h-3.5 w-3.5" aria-hidden="true" />
              جلد اول/دوم/آخر یا فهرست…
            </button>
          )}
        </section>
      )}
    </div>
  );
}
