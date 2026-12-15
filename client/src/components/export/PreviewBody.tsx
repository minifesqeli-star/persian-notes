import { safeNoteHtml } from '@/utils/safeNoteHtml';
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  CopyIcon,
  FileDownloadIcon,
  MaximizeSquare2Icon,
  MagnifierZoomInIcon,
  MagnifierZoomOutIcon,
  PrinterIcon,
} from '@/components/icons';
import { exportApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import { buildPagesHtml, buildPrintDocument, assertPageCount, type ExportPage } from '@/utils/pageModelExport';
import { printCss as printCssOf } from '@/utils/printCss';
import { prepareWordHtml, buildWordEduCss, buildWordHeaderFooter } from '@/utils/wordExport';
import { copyPagesToClipboard } from '@/utils/copyPage';
import { faDigits } from '@/utils/fa';
import type { PageSettings } from '@/utils/print';

interface Props {
  /** single-flow HTML — used only by the Word preview/export */
  html: string;
  /** the real page model: one ExportPage per editor page → one PDF page each */
  pages: ExportPage[];
  meta: { title: string; subject?: string; chapter?: string };
  pageSettings: PageSettings;
  preview: { html: string; count: number };
}

/** A4 in CSS px (210mm/297mm at 96dpi) — the sheet is sized in mm, so the
 *  preview wrapper uses the same unit and only scales the paint. */
const A4_W = 793.7;
const A4_H = 1122.5;
const SHEET_W = '210mm';
const SHEET_H = '297mm';
/** سقف بزرگ‌نمایی پیش‌نمایش — برگه از این بزرگ‌تر نمی‌شود (۸۵٪)؛ ۱۱۵٪
    روی نمایشگرهای عریض فقط برگه را از کادر بیرون می‌برد. */
const MAX_ZOOM = 0.85;
const MIN_ZOOM = 0.26;

/** one `<section class="pn-page">` per editor page → split them back apart so
 *  the preview can show ONE sheet at a time with a page rail beside it */
function splitPages(pagesHtml: string): string[] {
  if (!pagesHtml) return [];
  return pagesHtml
    .split(/(?=<section class="pn-page")/g)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** flat control, same language as the editor toolbar: hairline, 2px radius */
const BTN =
  'inline-flex h-7 items-center justify-center gap-1 rounded-[2px] border border-ink-200/80 px-2 text-[0.6875rem] font-medium text-ink-600 transition-colors hover:border-ink-300 hover:bg-surface-2 hover:text-ink-900 disabled:cursor-not-allowed disabled:opacity-45 dark:border-ink-700 dark:text-ink-300 dark:hover:bg-surface-3 dark:hover:text-ink-100';
const BTN_PRIMARY =
  'inline-flex h-8 items-center justify-center gap-1.5 rounded-[2px] border border-accent-700 bg-accent-700 px-3 text-[0.75rem] font-semibold text-white transition-colors hover:border-accent-800 hover:bg-accent-800 disabled:cursor-not-allowed disabled:opacity-60 dark:border-accent-600 dark:bg-accent-600 dark:hover:bg-accent-700';
const ICON_BTN =
  'flex h-6 w-6 items-center justify-center rounded-[2px] text-ink-500 transition-colors hover:bg-surface-2 hover:text-ink-900 disabled:opacity-35 dark:text-ink-400 dark:hover:bg-surface-3 dark:hover:text-ink-100';

/**
 * خروجی — workspace پیش‌نمایش
 *
 * Two outputs, two honest previews, ONE surface:
 *   • PDF — the real A4 sheets (exactly what the print pipeline renders) with
 *     a page rail, page counter and fit-width zoom. چاپ/ذخیرهٔ PDF prints the
 *     SAME document through a hidden frame: the browser's print dialog opens
 *     over the editor, no second tab, no duplicate HTML page on screen.
 *   • Word — the continuous text flow Word actually receives (words are
 *     re-flowed by Word; the frame becomes a page header, numbers a footer).
 *
 * The preview is read-only: nothing here can change the document, so it can
 * never introduce print-only distortion.
 */
export function PreviewBody({ html, pages, meta, pageSettings, preview }: Props) {
  const { toast } = useApp();
  const [mode, setMode] = useState<'pdf' | 'word'>('pdf');
  const [zoom, setZoom] = useState(0.62);
  const [autoFit, setAutoFit] = useState(true);
  const [activePage, setActivePage] = useState(1);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [copying, setCopying] = useState(false);

  const viewportRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());

  const pageList = useMemo(() => splitPages(preview.html), [preview.html]);
  const total = pageList.length || preview.count || pages.length || 1;

  /* ── تناسب با عرض — تا برگه همیشه کامل داخل پنل بماند ── */
  useEffect(() => {
    if (mode !== 'pdf') return;
    const el = viewportRef.current;
    if (!el) return;
    const compute = () => {
      if (!autoFit) return;
      const avail = el.clientWidth - 48;
      if (avail <= 0) return;
      const z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.floor((avail / A4_W) * 100) / 100));
      setZoom((prev) => (prev === z ? prev : z));
    };
    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [mode, autoFit, total]);

  const gotoPage = useCallback((n: number) => {
    const box = viewportRef.current;
    const el = pageRefs.current.get(n);
    if (!box || !el) return;
    box.scrollTo({ top: el.offsetTop - 8, behavior: 'smooth' });
    setActivePage(n);
  }, []);

  /* شمارهٔ صفحهٔ دیده‌شده — ریل کنارِ برگه‌ها با اسکرول هم‌گام می‌ماند */
  const onViewportScroll = () => {
    const box = viewportRef.current;
    if (!box) return;
    let best = activePage;
    let bestTop = -Infinity;
    pageRefs.current.forEach((el, n) => {
      const top = el.offsetTop - box.scrollTop;
      if (top <= 24 && top > bestTop) {
        bestTop = top;
        best = n;
      }
    });
    if (best !== activePage) setActivePage(best);
  };

  const zoomBy = (delta: number) => {
    setAutoFit(false);
    setZoom((z) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.round((z + delta) * 100) / 100)));
  };

  /* ── کپی صفحه با استایل و آیتم‌ها ──
     The SAME page snapshots the PDF pipeline renders → the clipboard gets the
     faithful sheet replica (قاب + notebook lines + floats + edu styles). */
  const doCopy = async () => {
    setCopying(true);
    try {
      const flavor = await copyPagesToClipboard({
        pages,
        meta,
        settings: {
          border: pageSettings.border,
          fontSize: pageSettings.fontSize,
          lineHeight: pageSettings.lineHeight,
          eduTinted: pageSettings.eduTinted,
          eduBlocks: pageSettings.eduBlocks,
        },
      });
      if (flavor === 'html') toast('صفحات با استایل و آیتم‌ها کپی شد — در هر برنامه‌ای Past کنید.', 'success');
      else if (flavor === 'plain') toast('متن صفحات کپی شد (مرورگر اجازهٔ کپی قالب نداد).', 'info');
      else toast('کپی ناموفق بود.', 'error');
    } finally {
      setCopying(false);
    }
  };

  /* ── چاپ / ذخیرهٔ PDF — بدون تب جدید ──
     The print document used to be opened in a blank TAB so the user saw the
     whole PDF a second time before the dialog. Now it is written into a
     zero-size iframe in THIS page and printed from there: the dialog opens
     over the editor, the tab stays where it is, and the preview IS the
     preview. The frame is removed once printing finishes. */
  const doPrint = () => {
    if (printing) return;
    setPrinting(true);
    const { pagesHtml, pageCount } = buildPagesHtml(pages, meta, pageSettings);
    const doc = buildPrintDocument(pagesHtml, meta, pageSettings, printCssOf(pageSettings));

    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.setAttribute('tabindex', '-1');
    frame.style.cssText = 'position:fixed;left:0;bottom:0;width:0;height:0;border:0;opacity:0;pointer-events:none';
    document.body.appendChild(frame);

    let fired = false;
    let removed = false;
    const cleanup = () => {
      setPrinting(false);
      if (removed) return;
      removed = true;
      window.setTimeout(() => frame.remove(), 800);
    };
    const fire = () => {
      if (fired) return;
      const win = frame.contentWindow;
      if (!win) {
        cleanup();
        toast('پنجرهٔ چاپ آماده نشد. دوباره تلاش کنید.', 'error');
        return;
      }
      fired = true;
      try {
        assertPageCount(win, pageCount);
      } catch {
        /* validation is diagnostics only — never block printing */
      }
      try {
        win.focus();
        win.print();
      } catch {
        /* keep the frame until afterprint; the browser may still be painting */
      }
      win.addEventListener('afterprint', cleanup, { once: true });
    };

    const win = frame.contentWindow;
    if (!win) {
      frame.remove();
      setPrinting(false);
      toast('پنجرهٔ چاپ آماده نشد. دوباره تلاش کنید.', 'error');
      return;
    }
    win.document.open();
    win.document.write(doc);
    win.document.close();
    /* print once the sheets are laid out; two bounded fallbacks cover both
       an already-complete document and a slow image/font load */
    const schedule = () => {
      window.setTimeout(fire, 120);
      window.setTimeout(fire, 900);
    };
    if (win.document.readyState === 'complete') schedule();
    else frame.addEventListener('load', schedule, { once: true });
    /* never leave the button stuck (or the frame mounted) */
    window.setTimeout(cleanup, 60000);
  };

  const doWord = async () => {
    setSaving(true);
    try {
      /* RAW editor HTML (LaTeX sources un-rendered) — prepareWordHtml turns
         every equation into native OMML Word rebuilds as editable math */
      const blob = await exportApi.docx({
        title: meta.title,
        html: prepareWordHtml(html),
        subject: meta.subject,
        chapter: meta.chapter,
        bodyFontFamily: pageSettings.fontFamily,
        fontSizePx: pageSettings.fontSize,
        lineHeight: pageSettings.lineHeight,
        eduCss: buildWordEduCss(pageSettings.eduBlocks, pageSettings.eduTinted),
        /* ornamental page frame (قاب) → VML in the Word page header */
        ...buildWordHeaderFooter(pageSettings.border, { subject: meta.subject, chapter: meta.chapter, title: meta.title }, pageSettings.noteDesign?.layout),
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${meta.title || 'note'}.doc`;
      a.click();
      URL.revokeObjectURL(url);
      toast('فایل Word دانلود شد.', 'success');
    } catch (e) {
      toast('خروجی Word ناموفق بود: ' + (e as Error).message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const pageLabel = (n: number) => `صفحهٔ ${faDigits(n)} از ${faDigits(total)}`;

  return (
    <div dir="rtl" className="flex min-h-0 flex-col gap-3">
      {/* ── نوار خروجی: حالت (PDF/Word) · مشخصات سند · بزرگ‌نمایی ── */}
      <div className="flex flex-wrap items-center gap-2 rounded-[2px] border border-ink-200/80 bg-surface-1 px-2 py-1.5 dark:border-ink-700 dark:bg-surface-2">
        <div
          role="tablist"
          aria-label="نوع خروجی"
          className="flex items-center gap-0.5 rounded-[2px] border border-ink-200/70 bg-ink-100/70 p-0.5 dark:border-ink-700 dark:bg-surface-3"
        >
          {([
            { id: 'pdf' as const, label: 'PDF' },
            { id: 'word' as const, label: 'Word' },
          ]).map((t) => {
            const on = mode === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => setMode(t.id)}
                className={`h-6 rounded-[2px] px-2.5 text-[0.6875rem] font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                  on
                    ? 'bg-surface-1 text-ink-900 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-surface-1 dark:text-ink-100'
                    : 'text-ink-500 hover:text-ink-900 dark:text-ink-400 dark:hover:text-ink-100'
                }`}
              >
                {t.label}
              </button>
            );
          })}
        </div>

        <div className="flex min-w-0 items-center gap-1.5 text-[0.6875rem] text-ink-500 dark:text-ink-400">
          <span className="max-w-[220px] truncate font-semibold text-ink-700 dark:text-ink-200">{meta.title || 'جزوهٔ بدون عنوان'}</span>
          <span aria-hidden="true">·</span>
          <span>{faDigits(total)} صفحه</span>
          {mode === 'pdf' ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">{pageLabel(activePage)}</span>
            </>
          ) : (
            <>
              <span aria-hidden="true">·</span>
              <span>{faDigits(Math.max(1, Math.round((html.replace(/<[^>]+>/g, ' ').trim().length || 1) / 3200)))} صفحهٔ تقریبی Word</span>
            </>
          )}
        </div>

        {mode === 'pdf' && (
          <div className="ms-auto flex items-center gap-0.5 rounded-[2px] border border-ink-200/70 px-0.5 dark:border-ink-700">
            <button type="button" onClick={() => zoomBy(-0.1)} disabled={zoom <= MIN_ZOOM} className={ICON_BTN} title="کوچک‌نمایی" aria-label="کوچک‌نمایی">
              <MagnifierZoomOutIcon className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="min-w-[2.75rem] text-center text-[0.6875rem] font-semibold tabular-nums text-ink-600 dark:text-ink-300">
              {faDigits(Math.round(zoom * 100))}٪
            </span>
            <button type="button" onClick={() => zoomBy(0.1)} disabled={zoom >= MAX_ZOOM} className={ICON_BTN} title="بزرگ‌نمایی" aria-label="بزرگ‌نمایی">
              <MagnifierZoomInIcon className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="mx-0.5 h-4 w-px bg-ink-200/80 dark:bg-ink-700" aria-hidden="true" />
            <button
              type="button"
              onClick={() => setAutoFit(true)}
              className={`${ICON_BTN} ${autoFit ? 'bg-accent-500/10 !text-accent-700 dark:!text-accent-300' : ''}`}
              title="تناسب با عرض"
              aria-label="تناسب با عرض"
              aria-pressed={autoFit}
            >
              <MaximizeSquare2Icon className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        )}
      </div>

      {mode === 'pdf' ? (
        /* ── PDF: ریل صفحات + برگه‌های واقعی A4 ── */
        <div className="grid min-h-0 gap-3 md:grid-cols-[104px_minmax(0,1fr)]">
          <div className="hidden max-h-[58vh] overflow-y-auto rounded-[2px] border border-ink-200/70 bg-surface-1 p-1.5 md:block dark:border-ink-700 dark:bg-surface-2">
            <div className="flex flex-col gap-1.5">
              {Array.from({ length: total }, (_, i) => i + 1).map((n) => {
                const on = n === activePage;
                const thumbHtml = pageList[n - 1];
                return (
                  <button
                    key={n}
                    type="button"
                    onClick={() => gotoPage(n)}
                    aria-current={on ? 'true' : undefined}
                    aria-label={`رفتن به صفحهٔ ${faDigits(n)}`}
                    className={`group flex flex-col items-center gap-1 rounded-[2px] border p-1 transition-colors ${
                      on
                        ? 'border-accent-600/60 bg-accent-500/5'
                        : 'border-transparent hover:border-ink-200 hover:bg-surface-2 dark:hover:border-ink-700 dark:hover:bg-surface-3'
                    }`}
                  >
                    <span
                      className="relative block overflow-hidden rounded-[1px] bg-white"
                      style={{ width: `calc(${SHEET_W} * 0.1)`, height: `calc(${SHEET_H} * 0.1)` }}
                    >
                      {thumbHtml ? (
                        <span
                          className="absolute right-0 top-0 block"
                          style={{ width: SHEET_W, transform: 'scale(0.1)', transformOrigin: 'top right', pointerEvents: 'none' }}
                          dangerouslySetInnerHTML={{ __html: safeNoteHtml(thumbHtml) }}
                        />
                      ) : null}
                    </span>
                    <span className={`text-[0.625rem] font-semibold tabular-nums ${on ? 'text-accent-700 dark:text-accent-300' : 'text-ink-500 dark:text-ink-400'}`}>
                      {faDigits(n)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div
            ref={viewportRef}
            onScroll={onViewportScroll}
            className="max-h-[58vh] overflow-auto rounded-[2px] border border-ink-200/70 bg-ink-100 p-5 dark:border-ink-700 dark:bg-surface-1"
          >
            {preview.html ? (
              pageList.map((pageHtml, i) => (
                <div
                  key={i}
                  ref={(el) => {
                    if (el) pageRefs.current.set(i + 1, el);
                    else pageRefs.current.delete(i + 1);
                  }}
                  className="mx-auto mb-5 last:mb-0"
                  style={{ width: `calc(${SHEET_W} * ${zoom})` }}
                >
                  <div className="mb-1 flex items-center justify-between text-[0.625rem] text-ink-500 dark:text-ink-400">
                    <span className="tabular-nums">صفحهٔ {faDigits(i + 1)}</span>
                    <span aria-hidden="true">A4</span>
                  </div>
                  <div
                    className="relative overflow-hidden bg-white shadow-[0_2px_10px_rgba(15,23,42,0.10)]"
                    style={{ width: `calc(${SHEET_W} * ${zoom})`, height: `calc(${SHEET_H} * ${zoom})` }}
                  >
                    <div
                      className="absolute right-0 top-0"
                      style={{ width: SHEET_W, height: SHEET_H, transform: `scale(${zoom})`, transformOrigin: 'top right' } as CSSProperties}
                      dangerouslySetInnerHTML={{ __html: safeNoteHtml(pageHtml) }}
                    />
                  </div>
                </div>
              ))
            ) : (
              <p className="py-20 text-center text-sm text-ink-500">در حال ساخت پیش‌نمایش…</p>
            )}
          </div>
        </div>
      ) : (
        /* ── Word: همان جریان متنی که Word می‌گیرد ── */
        <div className="max-h-[58vh] overflow-auto rounded-[2px] border border-ink-200/70 bg-ink-100 p-5 dark:border-ink-700 dark:bg-surface-1">
          <div className="mx-auto max-w-[720px]">
            <div className="mb-1 flex items-center justify-between text-[0.625rem] text-ink-500 dark:text-ink-400">
              <span>جریان متن — Word آن را در صفحه‌های خودش می‌چیند</span>
              <span aria-hidden="true">.doc</span>
            </div>
            <div
              dir="rtl"
              className="bg-white px-9 py-9 text-[#171717] shadow-[0_2px_10px_rgba(15,23,42,0.10)]"
              style={{ fontSize: `${pageSettings.fontSize}px`, lineHeight: pageSettings.lineHeight } as CSSProperties}
            >
              <div
                className="pn-editor ProseMirror"
                style={{ '--editor-font-size': `${pageSettings.fontSize}px`, '--editor-line-height': String(pageSettings.lineHeight) } as CSSProperties}
                dangerouslySetInnerHTML={{ __html: safeNoteHtml(html) }}
              />
            </div>
            <p className="mt-3 text-[0.625rem] leading-5 text-ink-500 dark:text-ink-400">
              معادله‌ها در فایل Word به ریاضیِ بومی و قابل‌ویرایش تبدیل می‌شوند؛ قاب صفحه در سربرگ و عنوان/فصل در پانویس سند بازسازی می‌شود.
            </p>
          </div>
        </div>
      )}

      {/* ── اقدام‌ها — فقط همان چیزی که این حالت می‌دهد ── */}
      <div className="flex flex-wrap items-center gap-2 border-t border-ink-200/70 pt-2.5 dark:border-ink-700/70">
        {mode === 'word' && (
          <p className="text-[0.625rem] leading-5 text-ink-500 dark:text-ink-400">
            خروجی Word متن را پیوسته می‌فرستد؛ جدول‌ها، کادرها و ریاضی حفظ می‌شوند.
          </p>
        )}
        <div className="ms-auto flex flex-wrap items-center justify-end gap-2">
          {mode === 'pdf' ? (
            <>
              <button type="button" onClick={() => void doCopy()} disabled={copying} className={BTN}>
                <CopyIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {copying ? 'در حال کپی…' : 'کپی با استایل'}
              </button>
              <button type="button" onClick={doPrint} disabled={printing} aria-busy={printing} className={BTN_PRIMARY}>
                <PrinterIcon className="h-3.5 w-3.5" aria-hidden="true" />
                {printing ? 'در حال آماده‌سازی…' : 'چاپ / ذخیرهٔ PDF'}
              </button>
            </>
          ) : (
            <button type="button" onClick={() => void doWord()} disabled={saving} aria-busy={saving} className={BTN_PRIMARY}>
              <FileDownloadIcon className="h-3.5 w-3.5" aria-hidden="true" />
              {saving ? 'در حال آماده‌سازی…' : 'دانلود Word (.doc)'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
