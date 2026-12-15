import { safeNoteHtml } from '@/utils/safeNoteHtml';
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { CloseIcon, DocumentTextIcon, CheckCircleIcon, AddIcon, ArrowUpIcon, ArrowDownIcon, AltArrowRightIcon, CopyIcon, DoubleAltArrowLeftIcon, DoubleAltArrowRightIcon, FileAddIcon, MenuDotsVerticalIcon, PanelLeftIcon, PenIcon, StarsIcon, TrashBinMinimalisticIcon } from '@/components/icons';
import type { IconComponent } from '@/components/icons';
import { faDigits } from '@/utils/fa';
import { PageTypePicker } from './PageTypePicker';
import { DockedPanelContext } from './DockedPanelContext';
import type { PageKind } from '@/types';
import { PageBorder, BookletChrome } from '@/components/border/PageBorder';
import { PAGE_PREVIEW_BORDER } from '@/components/editor/Page';

/* ── Thumbnail geometry ──────────────────────────────────────────────
   A4 = 794×1123. Scale ~17% → 135×191px so 3-4 pages fit at once. */
const THUMB_W = 794;
const THUMB_H = 1123;
const THUMB_SCALE = 0.17;
const BOX_W = Math.round(THUMB_W * THUMB_SCALE); // ≈135
const BOX_H = Math.round(THUMB_H * THUMB_SCALE); // ≈191
const MENU_EST_HEIGHT = 7 * 44 + 20;

/** Extract the first heading text from page HTML for a tiny title preview. */
function extractTitle(html: string): string | null {
  const m = html.match(/<(?:h[1-6])[^>]*>([^<]+)<\/(?:h[1-6])>/i);
  return m ? m[1].trim().slice(0, 30) : null;
}

export interface PageSidebarItem {
  id: string;
  pageNumber: number;
  kind: PageKind;
  html: string;
  /** item 15: cover thumbnail fields (only when kind === 'cover') */
  coverSrc?: string;
  coverFit?: 'cover' | 'contain';
  coverTitle?: string;
  coverSubtitle?: string;
}

interface Props {
  compact?: boolean;
  open: boolean;
  onToggle: () => void;
  pages: PageSidebarItem[];
  activePageId: string;
  editorFontSize: number;
  editorLineHeight: number;
  onSelect: (id: string) => void;
  onAddPage: (afterId?: string, kind?: PageKind) => void;
  onAddPageBefore?: (beforeId: string, kind?: PageKind) => void;
  onAddPageOfKind: (kind: PageKind) => void;
  /** item 15: open the جلد/فهرست insert modal */
  onOpenCoverInsert: () => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  onRename?: (id: string) => void;
  onReorder: (draggedId: string, targetId: string, before: boolean) => void;
  /* item ۹ — ONE column shared by pages + AI: when the دستیار tab is
     active the host renders the RightPanel as `aiSlot` inside this aside,
     and the header shows the two-tab switch instead of page actions. */
  aiOpen?: boolean;
  onTabChange?: (tab: 'pages' | 'ai') => void;
  aiSlot?: ReactNode;
  /* Stage 05 — STATE B: a specialized tool panel docked in this SAME column.
     When set, the page navigator is REPLACED (never overlaid, never stacked),
     and this panel's back control brings the navigator back. The host owns
     which panel is active, so switching tools is a prop change — no second
     panel can appear on top of the first. */
  panel?: {
    title: string;
    icon?: ReactNode;
    onClose: () => void;
    children: ReactNode;
  } | null;
  /** the role may navigate the note but not restructure it (reviewer /
   *  contributor): page creation, deletion, duplication and reordering are
   *  hidden instead of failing on the server later */
  readOnly?: boolean;
}

/* ── Action menu row ───────────────────────────────────────────────── */

function MenuRow({
  icon: Icon,
  label,
  onClick,
  disabled,
  danger,
}: {
  icon: IconComponent;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`mx-1 flex w-[calc(100%-8px)] items-center gap-2.5 rounded-lg px-2.5 py-2 text-[0.78125rem] leading-none transition-colors duration-100 ${
        disabled ? 'cursor-not-allowed opacity-35' : 'hover:bg-surface-3/80 dark:hover:bg-surface-3/60'
      } ${danger ? 'text-red-600 dark:text-red-400' : 'text-ink-700 dark:text-ink-200'}`}
    >
      <Icon className="h-4 w-4 shrink-0 opacity-60" />
      <span className="grow text-right">{label}</span>
    </button>
  );
}

/* ═══════════════════════════════════════════════════════════════════════
   PageSidebar — compact page navigator with live A4 thumbnails.
   Collapses to a slim rail with page count badge.
   ═══════════════════════════════════════════════════════════════════════ */

/** Memoized (§20): typing must not re-render the whole thumbnail strip.
 *  Its props are the §11-stable callbacks + the memoized `pages` array
 *  (new identity only when page structure or a thumbnail actually changes),
 *  so a keystroke in the editor bails out here. `activePageId` still flips
 *  the strip on real page switches. */
export const PageSidebar = memo(function PageSidebar({
  compact = false,
  open,
  onToggle,
  pages,
  activePageId,
  editorFontSize,
  editorLineHeight,
  onSelect,
  onAddPage,
  onAddPageBefore,
  onAddPageOfKind,
  onOpenCoverInsert,
  onDuplicate,
  onDelete,
  onRename,
  onReorder,
  aiOpen = false,
  onTabChange,
  aiSlot,
  panel,
  readOnly = false,
}: Props) {
  const [menu, setMenu] = useState<{ id: string; top: number; left: number } | null>(null);
  const [addMenu, setAddMenu] = useState<{ top: number; left: number } | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: string; before: boolean } | null>(null);
  const [visibleIds, setVisibleIds] = useState<Set<string>>(new Set());
  const listRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<Map<string, HTMLDivElement>>(new Map());

  /* ── Close menus on outside click / Escape / scroll ── */
  useEffect(() => {
    if (!menu && !addMenu) return;
    const close = () => { setMenu(null); setAddMenu(null); };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setMenu(null); setAddMenu(null); }
    };
    window.addEventListener('resize', close);
    document.addEventListener('click', close);
    document.addEventListener('keydown', onKey);
    const list = listRef.current;
    list?.addEventListener('scroll', close);
    return () => {
      window.removeEventListener('resize', close);
      document.removeEventListener('click', close);
      document.removeEventListener('keydown', onKey);
      list?.removeEventListener('scroll', close);
    };
  }, [menu, addMenu]);

  /* ── IntersectionObserver for lazy thumbnail rendering ── */
  useEffect(() => {
    const list = listRef.current;
    if (!list || compact) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setVisibleIds((prev) => {
          const next = new Set(prev);
          for (const entry of entries) {
            const id = entry.target.getAttribute('data-page-id');
            if (!id) continue;
            if (entry.isIntersecting) next.add(id);
            else if (!entry.intersectionRatio) next.delete(id);
          }
          return next;
        });
      },
      { root: list, rootMargin: '60px 0px', threshold: 0 },
    );
    for (const el of itemRefs.current.values()) observer.observe(el);
    return () => observer.disconnect();
  }, [pages, open, compact]);

  useEffect(() => {
    if (!compact || !open || panel || menu || addMenu) return;
    const escape = (e: KeyboardEvent) => { if (e.key === 'Escape') onToggle(); };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [compact, open, panel, menu, addMenu, onToggle]);

  /* ── Scroll active page into view ── */
  useEffect(() => {
    if (!open) return;
    const el = itemRefs.current.get(activePageId);
    el?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [activePageId, open]);

  /* ── Escape closes a specialized panel (back to the navigator) ── */
  const closePanel = panel?.onClose;
  const panelOpen = Boolean(panel);
  useEffect(() => {
    if (!panelOpen || !closePanel) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') closePanel(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [panelOpen, closePanel]);

  /* ── STATE B: specialized workspace panel ──
     Same column, same surface: the navigator's body is gone while this panel
     owns the space, so the canvas is never covered and no backdrop exists. */
  if (panel && open) {
    return (
      <aside className="pn-pages-sidebar is-panel" aria-label={panel.title} data-panel="true">
        <div className="pn-pages-header" dir="rtl">
          <span className="pn-pages-title truncate">{panel.title}</span>
          {panel.icon && (
            <span className="pn-pages-panel-icon" aria-hidden="true">{panel.icon}</span>
          )}
          <div className="pn-pages-header-spacer" />
          {/* ONE control: it closes this panel and brings the Page Navigator
              back. The column itself is never hidden behind an overlay, so a
              second "collapse" affordance would only duplicate the same act. */}
          <button
            type="button"
            onClick={panel.onClose}
            title={compact ? 'بستن' : 'بازگشت به صفحات'}
            aria-label={compact ? 'بستن' : 'بستن پنل و بازگشت به صفحات'}
            className="pn-pages-header-btn pn-pages-back-btn"
          >
            {compact ? <CloseIcon size={20} /> : <AltArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        </div>
        {/* Stage 06 — ONE frame for every tool: the panel body tells its own
            modals (بازه، جلد، کادر آموزشی، وارد کردن فایل، درج بلوک) that the
            column is already their frame, so they render body-only instead of
            opening a floating panel on top of the canvas. */}
        <div className="pn-pages-panel">
          <DockedPanelContext.Provider value>{panel.children}</DockedPanelContext.Provider>
        </div>
      </aside>
    );
  }

  /* ── Collapsed rail ── */
  if (!open) {
    return (
      <aside className="pn-pages-rail" aria-label="پنل صفحات جمع‌شده">
        <button
          type="button"
          onClick={onToggle}
          title="نمایش صفحات"
          aria-label="نمایش صفحات"
          className="pn-pages-rail-btn"
        >
          <DoubleAltArrowRightIcon className="h-4 w-4" aria-hidden="true" />
        </button>
        {!readOnly && (
          <button
            type="button"
            onClick={() => onAddPage(activePageId)}
            title="افزودن صفحه جدید"
            aria-label="افزودن صفحه جدید"
            className="pn-pages-rail-btn mt-auto"
          >
            <AddIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </aside>
    );
  }

  /* ── Expanded sidebar ── */
  return (
    <aside className="pn-pages-sidebar" data-ai-open={aiOpen ? 'true' : undefined}>
      {/* ── Panel Header: clean title + compact icon controls (no occlusion at 176px) ── */}
      <div className="pn-pages-header">
        {aiOpen ? (
          <div className="flex min-w-0 items-center gap-1.5">
            <StarsIcon className="h-3.5 w-3.5 shrink-0 text-accent-700 dark:text-accent-300" aria-hidden="true" />
            <span className="pn-pages-title truncate">دستیار</span>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-1.5">
            <span className="pn-pages-title">صفحات{compact && ' · ' + faDigits(pages.length)}</span>
          </div>
        )}
        <div className="pn-pages-header-spacer" />
        <div className="flex shrink-0 items-center gap-1">
          {!compact && onTabChange && (
            <button
              type="button"
              onClick={() => onTabChange(aiOpen ? 'pages' : 'ai')}
              title={aiOpen ? 'بازگشت به صفحات' : 'دستیار هوش مصنوعی'}
              aria-label={aiOpen ? 'بازگشت به صفحات' : 'دستیار هوش مصنوعی'}
              aria-pressed={aiOpen}
              className={`pn-pages-header-btn ${aiOpen ? '!border-accent-600/30 !bg-accent-100 !text-accent-800 dark:!bg-accent-900/40 dark:!text-accent-200' : ''}`}
            >
              {aiOpen ? <PanelLeftIcon className="h-3.5 w-3.5" aria-hidden="true" /> : <StarsIcon className="h-3.5 w-3.5" aria-hidden="true" />}
            </button>
          )}
          <button
            type="button"
            onClick={onToggle}
            title="بستن پنل صفحات"
            aria-label={compact ? 'بستن' : 'بستن پنل صفحات'}
            className="pn-pages-header-btn"
          >
            {compact ? <CloseIcon size={20} /> : <DoubleAltArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* ── AI slot (item ۹): when the دستیار tab is active, the host's
          RightPanel renders HERE — one column, one shared surface; the
          page thumbnails (and their footer + menus) stay unmounted. ── */}
      {aiOpen && aiSlot}

      {/* ── Pages body — hidden (not unmounted-off) while the AI tab is
          active; conditional render keeps the sidebar honest about which
          tab owns the space. ── */}
      {/* ── Thumbnail list ── */}
      <div ref={listRef} className="pn-pages-list" style={aiOpen ? { display: 'none' } : undefined}>
        {pages.map((p) => {
          const isActive = p.id === activePageId;
          const isDragged = dragId === p.id;
          const showLine = dropTarget?.id === p.id;
          const isVisible = visibleIds.has(p.id);
          const title = compact ? null : extractTitle(p.html);
          return (
            <div
              key={p.id}
              ref={(el) => { if (el) itemRefs.current.set(p.id, el); else itemRefs.current.delete(p.id); }}
              data-page-id={p.id}
              className={`pn-page-item ${isActive ? 'is-active' : ''} ${isDragged ? 'is-dragged' : ''}`}
              draggable={!readOnly && !compact}
              onDragStart={(e) => {
                if (readOnly) { e.preventDefault(); return; }
                setDragId(p.id);
                setDropTarget(null);
                e.dataTransfer.effectAllowed = 'move';
                e.dataTransfer.setData('text/plain', p.id);
              }}
              onDragEnd={() => { setDragId(null); setDropTarget(null); }}
              onDragOver={(e) => {
                if (!dragId || dragId === p.id) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = 'move';
                const r = e.currentTarget.getBoundingClientRect();
                const before = e.clientY < r.top + r.height / 2;
                setDropTarget((prev) => (prev?.id === p.id && prev.before === before ? prev : { id: p.id, before }));
              }}
              onDragLeave={(e) => {
                if (e.currentTarget.contains(e.relatedTarget as Node)) return;
                setDropTarget((prev) => (prev?.id === p.id ? null : prev));
              }}
              onDrop={(e) => {
                e.preventDefault();
                const before = dropTarget?.before ?? false;
                if (dragId && dragId !== p.id) onReorder(dragId, p.id, before);
                setDragId(null);
                setDropTarget(null);
              }}
            >
              {/* Drag insertion line */}
              {showLine && (
                <span
                  className="pn-page-drop-line"
                  style={dropTarget!.before
                    ? { top: -2, height: 2 }
                    : { bottom: -2, height: 2 }}
                />
              )}

              {/* Optional heading title above thumbnail */}
              {title && (
                <div className="pn-page-meta">
                  <span className="pn-page-title">{title}</span>
                </div>
              )}

              {/* Thumbnail */}
              <div className={compact ? 'pn-phone-page' : 'pn-page-thumb-wrap'}>
                {compact ? (
                  <button type="button" className="pn-phone-page-link" onClick={() => onSelect(p.id)}
                    aria-current={isActive ? 'page' : undefined} aria-label={`رفتن به صفحه ${faDigits(p.pageNumber)}`}>
                    <DocumentTextIcon size={19} aria-hidden="true" />
                    {p.kind === 'cover' ? 'جلد' : p.kind === 'toc' ? 'فهرست' : 'صفحه'} {faDigits(p.pageNumber)}
                    {isActive && <CheckCircleIcon size={17} aria-hidden="true" />}
                  </button>
                ) : (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); onSelect(p.id); }}
                  onContextMenu={(e) => {
                    if (readOnly) return;
                    e.preventDefault();
                    e.stopPropagation();
                    const r = e.currentTarget.getBoundingClientRect();
                    setMenu({
                      id: p.id,
                      top: Math.max(8, Math.min(r.top, window.innerHeight - MENU_EST_HEIGHT - 8)),
                      left: Math.max(8, Math.min(r.right + 4, window.innerWidth - 208)),
                    });
                  }}
                  aria-label={`رفتن به صفحه ${faDigits(p.pageNumber)}`}
                  className={`pn-page-thumb ${isActive ? 'is-active' : ''}`}
                >
                  <span
                    className={`pn-page-corner-num ${isActive ? 'is-active' : ''}`}
                    aria-hidden="true"
                  >
                    {faDigits(p.pageNumber)}
                  </span>
                  {isVisible && p.html ? (
                    <div className="pn-page-thumb-inner">
                      <div
                        className={`page-paper${p.kind !== 'framed' ? ` page-${p.kind}` : ''}`}
                        style={{ margin: 0 } as CSSProperties}
                      >
                        {p.kind === 'framed' && (
                          <PageBorder settings={PAGE_PREVIEW_BORDER} pageNumber={p.pageNumber} totalPages={0} />
                        )}
                        {p.kind === 'booklet' && (
                          <BookletChrome settings={PAGE_PREVIEW_BORDER} pageNumber={p.pageNumber} />
                        )}
                        {p.kind === 'notebook' && (
                          <div
                            className="page-notebook-lines"
                            aria-hidden="true"
                            style={{
                              '--editor-font-size': `${editorFontSize}px`,
                              '--editor-line-height': String(editorLineHeight),
                            } as CSSProperties}
                          />
                        )}
                        {/* item 15: cover/toc thumbnails — static mini layers */}
                        {p.kind === 'cover' && (
                          <div className="page-cover-layer">
                            {p.coverSrc
                              ? <img src={p.coverSrc} alt="" className="absolute inset-0 h-full w-full" style={{ objectFit: p.coverFit === 'contain' ? 'contain' : 'cover' }} />
                              : <div className="absolute inset-0 bg-gradient-to-b from-ink-50 to-white dark:from-ink-900 dark:to-ink-950" />}
                            {(p.coverTitle || p.coverSubtitle) && (
                              <div className="absolute inset-x-0 bottom-6 flex flex-col items-center gap-1 px-6 text-center">
                                {p.coverTitle && <span className="max-w-full truncate rounded-md bg-black/60 px-3 py-1 text-[0.6875rem] font-extrabold text-white">{p.coverTitle}</span>}
                                {p.coverSubtitle && <span className="max-w-full truncate rounded bg-black/45 px-2 py-0.5 text-[0.5625rem] text-white/90">{p.coverSubtitle}</span>}
                              </div>
                            )}
                          </div>
                        )}
                        {p.kind === 'toc' && (
                          <div className="page-toc-layer"><div className="page-toc-heading">فهرست مطالب</div><div className="page-toc-lines">
                            {Array.from({ length: 12 }, (_, i) => (<div className="page-toc-row" key={i}><span className="page-toc-title" /><span className="page-toc-dots" /><span className="page-toc-num" /></div>))}
                          </div></div>
                        )}
                        <div className="page-content">
                          <div
                            className="pn-editor-wrap"
                            style={{
                              '--editor-font-size': `${editorFontSize}px`,
                              '--editor-line-height': String(editorLineHeight),
                            } as CSSProperties}
                          >
                            <div
                              className="pn-editor focus:outline-none ProseMirror"
                              dir="rtl"
                              dangerouslySetInnerHTML={{ __html: safeNoteHtml(p.html) }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>
                  ) : (
                    <span className="pn-page-thumb-empty">
                      {p.html ? '…' : '—'}
                    </span>
                  )}
                </button>
                )}

                {/* ⋮ menu — visible on hover or active (mutation menu) */}
                {!readOnly && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    if (menu?.id === p.id) { setMenu(null); return; }
                    const r = e.currentTarget.getBoundingClientRect();
                    setMenu({
                      id: p.id,
                      top: Math.max(8, Math.min(r.top, window.innerHeight - MENU_EST_HEIGHT - 8)),
                      left: Math.max(8, Math.min(r.right + 4, window.innerWidth - 208)),
                    });
                  }}
                  title="عملیات صفحه"
                  aria-label={`عملیات صفحه ${faDigits(p.pageNumber)}`}
                  className={`pn-page-dots ${isActive || menu?.id === p.id ? 'visible' : ''}`}
                >
                  <MenuDotsVerticalIcon className="h-3 w-3" />
                </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {/* ── New page button — hidden while the دستیار tab owns the column ── */}
      <div className="pn-pages-footer" style={aiOpen || readOnly ? { display: 'none' } : undefined}>
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            if (addMenu) { setAddMenu(null); return; }
            const r = e.currentTarget.getBoundingClientRect();
            /* pass the BUTTON's top; PageTypePickerFloating measures the real
               panel height after mount and lifts the box only as far as it
               must to stay inside the viewport (no guessed -160 offset). */
            setAddMenu({ top: r.top, left: r.left });
          }}
          className="pn-pages-add-btn"
        >
          <AddIcon className="h-3.5 w-3.5" aria-hidden="true" />
          <span>افزودن صفحه</span>
        </button>
      </div>

      {/* ── Add-page type picker ──
          Measured clamping: the old `r.top - 160` guess placed the panel
          half off-screen whenever the + button sat near the bottom of the
          sidebar. After mount we know the real height, so the panel is
          re-anchored to the button (opens upward) and clamped inside the
          viewport — never clipped, like the other popovers. */}
      {addMenu && (
        <PageTypePickerFloating top={addMenu.top} left={addMenu.left}>
          <PageTypePicker compact={compact}
            onPick={(kind) => {
              onAddPageOfKind(kind);
              setAddMenu(null);
            }}
            onPickSpecial={onOpenCoverInsert}
          />
        </PageTypePickerFloating>
      )}

      {/* ── Per-page action menu ── */}
      {menu && (() => {
        const index = pages.findIndex((x) => x.id === menu.id);
        const p = pages[index];
        if (!p || readOnly) return null;
        const move = (offset: -1 | 1) => {
          const neighbour = pages[index + offset];
          if (neighbour) onReorder(p.id, neighbour.id, offset === -1);
          setMenu(null);
        };
        return (
          <div
            className="pn-page-actions pn-glass-panel fixed z-50 w-48 overflow-y-auto overscroll-contain rounded-lg py-1 pn-shadow-popover"
            style={{ top: compact ? undefined : menu.top, left: compact ? undefined : menu.left, animation: 'pn-scale-in 0.1s ease-out' }}
            onClick={(e) => e.stopPropagation()}
          >
            {pages.length > 1 && <>
              <MenuRow icon={ArrowUpIcon} label="انتقال به بالا" disabled={index === 0} onClick={() => move(-1)} />
              <MenuRow icon={ArrowDownIcon} label="انتقال به پایین" disabled={index === pages.length - 1} onClick={() => move(1)} />
            </>}
            {onAddPageBefore && (
              <MenuRow icon={FileAddIcon} label="افزودن صفحه قبل" onClick={() => { onAddPageBefore(p.id, p.kind); setMenu(null); }} />
            )}
            <MenuRow icon={FileAddIcon} label="افزودن صفحه بعد" onClick={() => { onAddPage(p.id, p.kind); setMenu(null); }} />
            <MenuRow icon={CopyIcon} label="تکثیر صفحه" onClick={() => { onDuplicate(p.id); setMenu(null); }} />
            {onRename && (
              <MenuRow icon={PenIcon} label="تغییر نام" onClick={() => { onRename(p.id); setMenu(null); }} />
            )}
            <div className="my-0.5 mx-2 h-px bg-black/[.06] dark:bg-white/[.08]" />
            <MenuRow
              icon={TrashBinMinimalisticIcon}
              label="حذف صفحه"
              danger
              disabled={pages.length <= 1}
              onClick={() => {
                if (window.confirm(`صفحه ${faDigits(p.pageNumber)} حذف شود؟`)) onDelete(p.id);
                setMenu(null);
              }}
            />
          </div>
        );
      })()}
    </aside>
  );
});

/**
 * Floating wrapper for the add-page type picker — MINIMAL reposition: the
 * panel keeps its natural spot just above the anchor button, lifted ONLY by
 * the few pixels needed to stay inside the viewport (previously the guessed
 * -160px offset cut the preview pages in half; a full flip-up moved it too
 * far). After mount the real height is known, so the clamp is exact.
 */
function PageTypePickerFloating({ top, left, children }: { top: number; left: number; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const m = 8;
    const w = el.offsetWidth;
    const h = el.offsetHeight;
    /* natural spot: just above the anchor (the footer + button). If that
       would clip the top edge, slide DOWN only as much as needed to fit. */
    const natural = top - h - 6;
    const t = natural < m ? Math.min(top + 6, m) : natural;
    const clampedT = Math.min(Math.max(m, t), Math.max(m, window.innerHeight - h - m));
    const l = Math.min(Math.max(m, left), Math.max(m, window.innerWidth - w - m));
    setPos({ top: clampedT, left: l });
  }, [top, left]);

  return (
    <div
      ref={ref}
      className="pn-page-picker pn-glass-panel fixed z-50 overflow-y-auto overscroll-contain rounded-xl p-0 pn-shadow-popover"
      style={pos ? { top: pos.top, left: pos.left, animation: 'pn-scale-in 0.1s ease-out' } : { top: -9999, left: -9999, visibility: 'hidden' }}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  );
}
