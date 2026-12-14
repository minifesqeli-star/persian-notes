import { useEffect, useRef, useState, type ReactNode } from 'react';
import './phoneWriting.css';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import type { Editor } from '@tiptap/core';
import { TextSelection } from '@tiptap/pm/state';
import { useApp } from '@/store/AppProvider';
import { PenNewSquareIcon, CloseIcon, AddIcon, AlignHorizontalSpacingIcon, AltArrowDownIcon, ArrowRightIcon, Book2Icon, CalculatorMinimalisticIcon, ChatSquareIcon, CheckCircleIcon, ChecklistIcon, CircleDotIcon, CircleIcon, CodeIcon, Columns2Icon, CopyIcon, DangerCircleIcon, DiamondIcon, DisketteIcon, DocumentTextIcon, EraserIcon, FileAddIcon, FileCodeIcon, FileDownloadIcon, FileSendIcon, FileZipIcon, GalleryIcon, GalleryWideIcon, HashtagIcon, HighlighterIcon, HistoryIcon, KeyboardIcon, LayoutListIcon, LightbulbIcon, LinkIcon, ListIcon, ListIndentDecreaseIcon, ListIndentIncreaseIcon, ListOrderedIcon, MagnifierIcon, MagnifierZoomInIcon, MagnifierZoomOutIcon, MaximizeIcon, MaximizeSquare2Icon, MinusIcon, PaintBrushIcon, PaletteIcon, PanelsTopLeftIcon, PenToolIcon, PrinterIcon, QuestionCircleIcon, QuoteIcon, RectangleIcon, SeparatorHorizontalIcon, SettingsIcon, StarIcon, StarsIcon, StructureIcon, SubscriptIcon, SuperscriptIcon, TableIcon, TextAlignCenterIcon, TextAlignLeftIcon, TextAlignRightIcon, TextBoldIcon, TextCrossIcon, TextFieldIcon, TextHeadingIcon, TextItalicIcon, TextSquare2Icon, TextSquareIcon, TextUnderlineIcon, UndoLeftIcon, UndoRightIcon, WaterdropIcon } from '@/components/icons';
import { faDigits } from '@/utils/fa';
import { DEFAULT_HIGHLIGHT_COLOR, isDefaultHighlightColor } from '@/utils/highlight';
import { loadImageFile, floatDimsFor } from '@/utils/imageFile';
import { DOC_FONTS } from '@/theme/fonts';
import { TREE_DIAGRAM_OPEN_EVENT } from '@/editor/extensions/treeDiagramBlock';
import type { BorderStyle, BorderSettings, PageKind, EduBlocksSettings, SaveState } from '@/types';
import { SaveStatusBadge } from '@/components/editor/SaveStatusBadge';
import {
  RibbonGroup, RibbonSeparator, RibbonButton, RibbonColorButton,
  RibbonSelect, RibbonDropdown, RibbonMenuSection, RibbonMenuItem,
  RibbonMenuDivider, FileMenu, RibbonContextualTab,
  RibbonPanel, FontSizeCombo, anyPanelOpen, livePanelOpen, subscribePanels,
  AccountChip,
} from './RibbonUI';
import { FindPanel } from './FindPanel';
import { useContextualRibbon } from './contextual/useContextualRibbon';
import { ContextualToolRow } from './contextual/ContextualToolRow';
import { PageTypePicker } from '@/components/editor/PageTypePicker';
import { IconPicker } from '@/components/editor/IconPicker';
import { svgToDataUri } from '@/components/editor/iconAssets';
import { planTable, measureImportSpace } from '@/editor/importCapacity';
import { STORE_PAGE_TEMPLATES } from '@/editor/storeTemplates';
import { useOwnedStoreTemplates } from '@/hooks/useOwnedStoreTemplates';
import { applyBulletList, applyOrderedList, applyTaskList, alignHardBreakLines } from '@/editor/listCommands';

/* ────────────────────────────────────────────────────────────────────────
   Ribbon command layer.
   Every control below reuses an EXISTING TipTap command or an existing
   page-level callback — no fake buttons. Commands are grouped per tab so
   the Ribbon is easy to extend.
   ──────────────────────────────────────────────────────────────────────── */

/* Marks the controls that stay on the phone's single primary row; the
   wrapper is display:contents so desktop layout is byte-identical. */
function MobPrimary({ children }: { children: ReactNode }) {
  return <span className="pn-mob-primary">{children}</span>;
}
export interface RibbonProps {
  phonePen?: boolean;
  phoneTitle?: string;
  onRename?: () => void;
  phoneTools?: boolean;
  setPhoneTools?: (open: boolean) => void;
  editor: Editor | null;
  /* page-level callbacks (same handlers the old toolbar used) */
  onOpenAIPanel: () => void;
  /** whether the AI panel is currently open — drives the AI button's
      toggle state (aria-pressed + active style). Undefined = unknown. */
  aiPanelOpen?: boolean;
  onOpenPrintPreview: () => void;
  onToggleFind: () => void;
  onNewPage?: () => void;
  /** add a page of a specific visual kind (بلنک بدون قاب / نوت‌بوکی خط‌دار) */
  onAddPage: (kind: PageKind) => void;
  /** change the ACTIVE page's visual kind in place (نوع قاب dropdown:
   *  همین صفحه به خیلی سبز/نوت‌بوکی/بلنک تبدیل شود) */
  onChangePageKind?: (kind: PageKind) => void;
  onAppendPageAtEnd: () => void;
  /* floating layers of the ACTIVE page (text boxes / shapes) — moved here
     from the old PageToolbar above the workspace */
  onAddFloatingElement: (type: import('@/components/editor/FloatingLayer').FloatingElementType, init?: { src?: string; width?: number; height?: number; aspectRatio?: number }) => void;
  /* BUG-2: import modal — single source of truth for capacity. The modal
     shows what the central engine says fits; the host inserts exactly that. */
  onNavigateSettings: () => void;
  /** right sidebar (پنل کناری) open state — default closed */
  sidebarOpen?: boolean;
  onToggleSidebar?: () => void;
  onToggleFocus: () => void;
  onSave: () => void;
  onShowHistory: () => void;
  onShowShortcuts: () => void;
  onExportWord: () => void;
  onExportHtml: () => void;
  /** خروجی سمپا نوت (.pnote) — the native lossless package (§18) */
  onExportPnote: () => void;
  /** کپی صفحهٔ فعال با استایل و آیتم‌ها (print-pipeline replica → clipboard) */
  onCopyActivePage: () => void;
  /** وارد کردن فایل (.pnote / .pdf) — §10 */
  onImportFile: () => void;
  /* document-level settings (real, persisted via saveSettings) */
  wordCount: number;
  border: BorderSettings;
  onBorderChange: (patch: Partial<BorderSettings>) => void;
  zoom: number;
  onZoomChange: (z: number) => void;
  /** drop the manual zoom and go back to fit-to-width (the phone zoom chip's
   *  «تناسب با عرض صفحه»). Optional: hosts that own only a numeric zoom keep
   *  working — the item is then inert but still labelled honestly. */
  onZoomFit?: () => void;
  /** true when `zoom` is a value the USER picked (not the fitted one) — drives
   *  the chip's active state. Undefined = unknown (treated as fitted). */
  zoomIsManual?: boolean;
  /** visual style of the educational (کادر آموزشی) blocks — persisted setting.
   *  legacy string form is normalized by the AppProvider before it lands here. */
  eduBlocks: EduBlocksSettings;
  /** open the کادرهای آموزشی customization modal */
  onOpenEduBlocks: () => void;
  /** open the جلد/فهرست insert modal (item 15) */
  onOpenCoverInsert: () => void;
  /** Stage 05 — open «طراحی صفحه» as a DOCKED panel in the editor's left
      column (it replaces the Page Navigator). The host owns that state, so
      the ribbon only asks; it never renders a floating surface itself. */
  onOpenPageDesign?: () => void;
  /** whether that docked panel is currently open — drives the button state */
  pageDesignOpen?: boolean;
  /** Stage 06 — درج کادر آموزشی / سوال opens as a DOCKED panel in that same
   *  left column (host-owned), so the ribbon only asks; it never renders the
   *  floating surface nor the insertion itself. */
  onOpenBlockInsert?: (mode: 'edu' | 'question') => void;
  /** open the smart page-range modal — applies a سربرگ یا قالب to a RANGE
   *  of pages (e.g. ۱-۱۰، فرد/زوج) in one action instead of page-by-page */
  onOpenPageRange?: (mode: 'header' | 'kind') => void;
  /** the ACTIVE page's template kind — the طراحی tab hides classic-frame
   *  only controls when the page uses a self-contained template (خیلی سبز،
   *  بلنک، نوت‌بوکی، جلد، فهرست) whose look does not follow border settings */
  activePageKind?: PageKind;
  /** centralized save-state of THIS document (§6) — rendered as the subtle
   *  persistent status chip in the top bar; never another note's state */
  saveState: SaveState;
  /** collaboration presence chip (group notes only; null = personal note —
   *  a separate concern from saveState, never merged with it) */
  collabPresence?: React.ReactNode;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
}

/* ONE font catalogue (theme/fonts.ts) shared by the ribbon, the selection
   toolbar and the settings picker — the three lists used to be maintained
   separately, which is exactly how «فونت الف» differs from «فونت ب» */
const FONTS = DOC_FONTS;
const SIZES = [12, 14, 16, 18, 20, 24, 30, 36, 48];
const BORDER_STYLES: Array<{ value: BorderStyle; label: string }> = [
  { value: 'classic', label: 'کلاسیک (موجی)' },
  { value: 'double', label: 'دوردیف' },
  { value: 'ornate', label: 'تزئینی' },
  { value: 'minimal', label: 'مینیمال' },
  { value: 'none', label: 'بدون قاب' },
];
const FILL_COLORS: Array<{ value: string; label: string }> = [
  { value: '#b8d8e8', label: 'آبی یخی (پیش‌فرض)' },
  { value: '#cfe3ec', label: 'آبی نفتی ملایم' },
  { value: '#f2d4dc', label: 'صورتی ملایم' },
  { value: '#f2e3b3', label: 'زرد ملایم' },
  { value: '#dcd3ee', label: 'بنفش ملایم' },
  { value: '#e0e0e0', label: 'خاکستری ملایم' },
  { value: 'none', label: 'بدون رنگ' },
];
const BORDER_COLORS = [
  { label: 'سرمه‌ای/طلایی (پیش‌فرض)', primary: '#1e3a5f', secondary: '#c5a24d' },
  { label: 'آبی نفتی', primary: '#175e7d', secondary: '#4490ad' },
  { label: 'بنفش', primary: '#6d28d9', secondary: '#c4b5fd' },
  { label: 'قرمز', primary: '#b91c1c', secondary: '#f59e0b' },
  { label: 'خاکستری', primary: '#343434', secondary: '#a3a3a3' },
];

const icon4 = (I: React.ComponentType<{ className?: string }>) => <I className="h-4 w-4" />;

/* ── Stage 02 — primary toolbar primitives ────────────────────────────────
   The toolbar is ONE quiet card of grouped tool tiles (icon over a small
   label), separated by hairlines. Only SAMPA's colour tokens and UI font are
   borrowed; the silhouette, proportions and states are the new art
   direction from the reference. Kept local on purpose: the contextual tool
   row must keep its own, unchanged look. */
function ToolGroup({ children }: { children: ReactNode }) {
  return <div className="flex shrink-0 items-center gap-1.5">{children}</div>;
}

function ToolDivider() {
  return <span aria-hidden="true" className="mx-1 h-7 w-px shrink-0 bg-[var(--pn-line)]" />;
}

/* ── phone scale floor ──────────────────────────────────────────────────
   The host's fit zoom has a 0.30 floor (EditorPage.tsx) so a 360–390px
   phone always sees the WHOLE A4 width without sideways page scrolling. The
   manual zoom buttons must be able to reach that same floor on a phone —
   with the old hard 0.50 the first «کوچک‌نمایی» press from a 46% fit zoom
   actually zoomed IN. Desktop keeps its 0.50 floor. */
const PHONE_MIN_ZOOM = 0.3;

/** phone breakpoint — mirrors the CSS `@media (max-width: 767px)` layer that
 *  owns every mobile rule, so the two can never disagree about the width. */
function useIsPhone() {
  const query = '(max-width: 767px)';
  const [phone, setPhone] = useState(
    () => typeof window !== 'undefined' && window.matchMedia(query).matches,
  );
  useEffect(() => {
    const mq = window.matchMedia(query);
    const onChange = () => setPhone(mq.matches);
    onChange();
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return phone;
}

/* ── ListMarker option tables (extensions/ListMarker.ts) ────────────────
   One token per row; `''` = the stock look. The glyph column previews the
   real shape; value maps to data-marker CSS tokens (editor + PDF 1:1). */
const UL_MARKER_OPTIONS = [
  { value: 'disc', glyph: '●', label: 'دایره توپر (پیش‌فرض)' },
  { value: 'circle', glyph: '○', label: 'دایره توخالی' },
  { value: 'square', glyph: '▪', label: 'مربع' },
  { value: 'diamond', glyph: '◆', label: 'لوزی' },
  { value: 'dash', glyph: '—', label: 'خط تیره' },
  { value: 'none', glyph: '⌀', label: 'بدون نشان' },
];
const OL_MARKER_OPTIONS = [
  { value: 'decimal', glyph: '1.', label: 'عدد (پیش‌فرض)' },
  { value: 'fa', glyph: '۱.', label: 'عدد فارسی' },
  { value: 'paren', glyph: '١)', label: 'عدد با پرانتز' },
  { value: 'alpha', glyph: 'a.', label: 'حرف الفبا' },
  { value: 'roman', glyph: 'I.', label: 'عدد رومی' },
  { value: 'none', glyph: '⌀', label: 'بدون شماره' },
];

/** current font size of the selection (fallback: document default) */
function currentFontSize(editor: Editor): number {
  const raw = editor.getAttributes('textStyle').fontSize as string | undefined;
  const parsed = raw ? parseInt(raw) : NaN;
  return Number.isFinite(parsed) ? parsed : 16;
}

/** insert an educational/callout block at the caret */
function insertBlock(editor: Editor, payload: Record<string, unknown>) {
  editor.chain().focus().insertContent(payload as never).run();
}

/** open the one shared tree builder at the active editor/caret */
function openTreeDiagram(editor: Editor) {
  document.dispatchEvent(new CustomEvent(TREE_DIAGRAM_OPEN_EVENT, {
    detail: { editor, mode: 'insert' },
  }));
}

/** Apply text-align — shared by the ribbon هم‌ترازی menu AND the right-click
 *  تنظیمات پاراگراف (one seam, two doors). `editor.state.selection` is the
 *  single source of truth; it is NEVER widened:
 *  • collapsed caret   → ONLY the paragraph/heading containing the caret
 *    (nodeStart < to && nodeEnd > from selects exactly that one block).
 *    One line per click — the user aligns line 5 center, line 2 left and
 *    both must stick independently. The historical selectAll() path (and a
 *    later "whole active box" variant) swept EVERY line of the page so the
 *    last click won and single-line alignment was impossible — both
 *    removed for good.
 *  • text highlighted  → every paragraph/heading INTERSECTING [from, to]
 *    and only those (a selection ending at a block boundary does not leak
 *    into the next block — pos < to, not <=).
 *  • table caret       → the walk descends into the cell, so the cell's
 *    own paragraph is the single aligned block (no leak outside the table).
 *  Document direction (dir="rtl") is never touched — only textAlign.
 */
export function setTextAlignSmart(editor: Editor, align: string) {
  /* hardBreak lines first: a Shift+Enter line aligned INSIDE a multi-line
     block must split that block (per-line text-align is otherwise
     impossible) — alignHardBreakLines returns false when the selection
     covers every line (→ whole-block markup, <br> structure kept) */
  if (alignHardBreakLines(editor, align)) return;
  const { state, view } = editor;
  const { from, to } = state.selection;
  const tr = state.tr;
  const blockTypes = ['paragraph', 'heading'];
  let changed = false;
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!blockTypes.includes(node.type.name)) return true; // descend into containers (lists, table cells)
    const nodeEnd = pos + node.nodeSize;
    if (pos < to && nodeEnd > from) {
      tr.setNodeMarkup(pos, undefined, { ...node.attrs, textAlign: align });
      changed = true;
    }
    return false; // text blocks have no nested blocks — never descend
  });
  if (changed) {
    tr.setMeta('addToHistory', true);
    view.dispatch(tr); // dispatch does NOT touch the selection — the caret stays put
  } else {
    /* node/odd selections (image, …) — native command so the button never
       silently no-ops; it can only touch the selected node's own block */
    editor.chain().focus().setTextAlign(align).run();
  }
}

export function Ribbon({
  phoneTitle, phonePen, onRename, phoneTools: toolsOpen = false, setPhoneTools: setToolsOpen = () => {},
  editor, onOpenAIPanel, aiPanelOpen, onOpenPrintPreview, onToggleFind,
  onNewPage, onAddPage, onChangePageKind, onAppendPageAtEnd, onAddFloatingElement,
  onNavigateSettings, onToggleSidebar,
  onToggleFocus, onSave, onShowHistory, onShowShortcuts, onExportWord, onExportHtml, onExportPnote, onImportFile, onCopyActivePage,
  wordCount, border, onBorderChange, zoom, onZoomChange, onZoomFit, zoomIsManual,
  eduBlocks, onOpenEduBlocks, onOpenCoverInsert, onOpenPageDesign, pageDesignOpen, onOpenBlockInsert, onOpenPageRange, activePageKind, saveState, collabPresence, activeTab: controlledTab, onTabChange,
}: RibbonProps) {
  const isPhone = useIsPhone();
  const ribbonRootRef = useRef<HTMLDivElement | null>(null);
  const trayRef = useRef<HTMLDivElement | null>(null);
  /* the fitted scale is recomputed by the host; a manual choice replaces it.
     The chip only needs to SAY which one is active. */
  const manualZoomFixed = Boolean(zoomIsManual);
  const { toast, user, online, settings } = useApp();
  const navigate = useNavigate();
  /* re-render on every transaction so active states + contextual tabs track selection */
  const [, bump] = useState(0);
  const [internalTab, setInternalTab] = useState<string>('home');
  const tab = controlledTab ?? internalTab;
  const setTab = (next: string) => { setInternalTab(next); onTabChange?.(next); };
  const [fileOpen, setFileOpen] = useState(false);
  /* any open ribbon panel (equation pickers, search panel, …) blocks the
     contextual auto-switch below AND freezes the resolved context —
     editing the equation between symbol picks must never unmount the open
     picker (item ۴/14). panelTick makes the panel registry reactive. */
  const [panelTick, bumpPanels] = useState(0);
  useEffect(() => subscribePanels(() => bumpPanels((n) => n + 1)), []);
  /* درج کادر/سوال — Stage 06: the picker lives in the editor's docked left
     column (host state via onOpenBlockInsert); the ribbon only asks. */
  /* «طراحی صفحه» — Stage 05: the design surface is a DOCKED panel in the
     editor's left column (host-owned state via onOpenPageDesign), not a
     modal mounted here. */
  /* جستجو و جایگزینی lives in a dropdown panel opened by the persistent
     toolbar search icon (top bar) — no more floating search box.
     findReplace: the panel opens with its جایگزینی row expanded (Ctrl+H). */
  const [findOpen, setFindOpen] = useState(false);
  const [findReplace, setFindReplace] = useState(false);
  useEffect(() => {
    if (!editor) return;
    const h = () => bump((n) => n + 1);
    editor.on('transaction', h);
    return () => { editor.off('transaction', h); };
  }, [editor]);

  /* ── contextual ribbon — resolved from the LIVE selection ── */
  const { ctx } = useContextualRibbon(editor);
  /* while a panel is open, FREEZE the resolved context — each equation edit
     is a transaction that can disturb the selection, and a context swap
     would unmount the tool row — closing the open symbols/structures picker
     mid-flow. Word freezes the ribbon the same way while a dialog is open.
     Panels close via their own toggle button, Escape or a direct tab click —
     then the live context resumes.
     EXCEPTION (live formatting panels, §2/§3): object formatting panels
     re-render from the CURRENT selection on every change — freezing them
     served a stale element snapshot so consecutive patches overwrote each
     other and live preview never reached the object. If the open panel set
     contains at least one non-live panel, the freeze stays on; live panels
     alone never freeze. */
  const panelOpenNow = anyPanelOpen();
  const frozenByNonLivePanel = panelOpenNow && !livePanelOpen();
  const lastLiveCtxRef = useRef(ctx);
  if (!frozenByNonLivePanel) lastLiveCtxRef.current = ctx;
  const liveCtx = frozenByNonLivePanel ? (lastLiveCtxRef.current ?? ctx) : ctx;
  /* the contextual tab the user is actually viewing (sticky while the
     selection keeps the same tab set, restored when it collapses) */
  const [contextTab, setContextTab] = useState('');
  /* custom table size state for the visual-grid insert picker — must live
     ABOVE the `if (!editor)` early return: hooks run unconditionally or
     React kills the component with "Rendered more hooks" on editor load. */
  /* قالب‌های اختصاصی فروشگاه که کاربر خریده — این hook باید بالای
     `if (!editor) return null` باشد، وگرنه رندر دوم یکی بیشتر می‌شود و
     React کل نوار را با «Rendered more hooks» می‌کشد (کرش پنل جزوه). */
  const { ownedKeys: ownedStoreTemplateKeys } = useOwnedStoreTemplates();
  const [rows, setRows] = useState(3);
  const [cols, setCols] = useState(3);
  const contextualTabs = liveCtx?.tabs.filter((t) => !t.mergesWith) ?? [];
  const contextualIds = contextualTabs.map((t) => t.id);
  const viewingContextual = contextualIds.includes(contextTab);
  const effectiveTab = viewingContextual ? contextTab : tab;

  /* Word behavior: when a context appears (or switches object family), its
     first tab activates; when it disappears the standard tab resumes on its
     own — `tab` is never touched while a context is active, so there is
     nothing to restore. Reactions run on the resolved context itself.
     DEFERRED while any ribbon panel is open: editing the equation through
     an open symbols/structures picker changes the selection (each commit is
     a transaction) — auto-switching then would remount the picker mid-flow
     (item ۴/14: the modal must never close while the user edits). */
  const prevCtxKey = useRef('');
  useEffect(() => {
    if (anyPanelOpen()) return;
    const key = contextualIds.join('|');
    if (key === prevCtxKey.current) return;
    prevCtxKey.current = key;
    setContextTab(contextualTabs[0]?.id ?? '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contextualIds.join('|'), panelTick]);

  // The keyboard, floating pickers and the selection belong to the same editing session.
  useEffect(() => {
    if (!isPhone || !toolsOpen) return;
    const onDown = (event: PointerEvent) => {
      const target = event.target as Element;
      if (ribbonRootRef.current?.contains(target) ||
          target.closest('#pn-tools-trigger, .pn-phone-back, [data-color-palette], [data-select-popover], [data-phone-picker], .mq-picker-panel')) return;
      if (!anyPanelOpen()) setToolsOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape' || anyPanelOpen() || findOpen ||
          document.querySelector('[data-color-palette], [data-select-popover]')) return;
      setToolsOpen(false);
      document.getElementById('pn-tools-trigger')?.focus({ preventScroll: true });
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [isPhone, toolsOpen, setToolsOpen, findOpen]);

  useEffect(() => {
    if (isPhone && toolsOpen) trayRef.current?.scrollTo(0, 0);
  }, [isPhone, toolsOpen, effectiveTab]);

  useEffect(() => {
    if (!isPhone || !editor || !toolsOpen || effectiveTab !== 'insert') return;
    const finishInsert = () => {
      if (!document.querySelector('[data-phone-picker] [data-keep-open]:not(input)')) setToolsOpen(false);
    };
    editor.on('update', finishInsert);
    return () => { editor.off('update', finishInsert); };
  }, [editor, effectiveTab, isPhone, toolsOpen, setToolsOpen]);

  /* Ctrl+F opens the toolbar search panel; Ctrl+H opens it with the
     جایگزینی row expanded. Esc closes it. Alt+S toggles the right sidebar. */
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        setFindOpen(true);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'h') {
        e.preventDefault();
        setFindReplace(true);
        setFindOpen(true);
      } else if (e.key === 'Escape') {
        setFindOpen(false);
      } else if (e.altKey && !e.ctrlKey && e.key.toLowerCase() === 's') {
        e.preventDefault();
        onToggleSidebar?.();
      }
    };
    window.addEventListener('keydown', handler);
    /* the right-click menu's جستجو/جایگزینی در متن opens this same panel
       through a window event (the panel state lives inside the Ribbon);
       detail.replace expands the panel's جایگزینی row */
    const onOpenFind = (e: Event) => {
      const replace = (e as CustomEvent<{ replace?: boolean }>).detail?.replace === true;
      if (replace) setFindReplace(true);
      setFindOpen(true);
    };
    window.addEventListener('pn:open-find', onOpenFind);
    return () => {
      window.removeEventListener('keydown', handler);
      window.removeEventListener('pn:open-find', onOpenFind);
    };
  }, [onToggleSidebar]);

  if (!editor) return null;

  /* ⚠️ TipTap executes chained commands the moment they are CALLED, not on
     .run() — so a render-time `editor.chain().focus()` queued the focus
     command on EVERY re-render, and its internal requestAnimationFrame
     stole focus back to the document from any ribbon <input> the user was
     typing in (متن قاب / any future field). Create the chain lazily inside
     each click handler instead, where focusing the editor is intended. */
  const ch = () => editor.chain().focus();
  const fontSize = currentFontSize(editor);
  /* size options always include the CURRENT size, so a custom value stays
     visible and re-selectable (the old <select> injected it as an extra
     <option> when it wasn't in the fixed list) */
  const sizeOptions = Array.from(new Set([fontSize, ...SIZES]))
    .sort((a, b) => a - b)
    .map((s) => ({ value: String(s), label: faDigits(s) }));
  const inTable = editor.isActive('table');
  const inLink = editor.isActive('link');

  /* current paragraph/heading indent level (0–4) for stepping */
  const indentLevel = (() => {
    const attrs = editor.getAttributes(editor.isActive('heading') ? 'heading' : 'paragraph');
    return Math.max(0, Math.min(4, Number(attrs.indent) || 0));
  })();

  /* ── ListMarker state: the ACTIVE list's node type + current token ── */
  const listType: 'bulletList' | 'orderedList' | null = editor.isActive('bulletList')
    ? 'bulletList'
    : editor.isActive('orderedList')
      ? 'orderedList'
      : null;
  const inList = listType !== null;
  const currentMarker = inList ? ((editor.getAttributes(listType).marker as string) ?? '') : '';
  const listMarkerOptions = listType === 'orderedList' ? OL_MARKER_OPTIONS : UL_MARKER_OPTIONS;

  /* ── تصویر خالی — floating image via file picker. بدون محدودیت حجم:
     loadImageFile خودش تصاویر بزرگ را به کیفیت چاپ می‌رساند (auto-fit)،
     سپس کادر با نسبت واقعی و حداکثر عرض محتوا شروع می‌شود ── */
  const insertFloatingImage = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) return;
      loadImageFile(file)
        .then((img) => {
          const { width, height } = floatDimsFor(img);
          onAddFloatingElement('image', { src: img.src, width, height, aspectRatio: img.aspectRatio });
        })
        .catch(() => {
          /* never block the user on a decode edge-case — inert box */
          onAddFloatingElement('image', { src: '', width: 320, height: 240 });
        });
    };
    input.click();
  };

  const setLink = () => {
    const prev = (editor.getAttributes('link').href as string) || '';
    const url = window.prompt('آدرس لینک (خالی = حذف):', prev);
    if (url === null) return;
    if (url === '') { editor.chain().focus().extendMarkRange('link').unsetLink().run(); return; }
    editor.chain().focus().extendMarkRange('link').setLink({ href: url }).run();
  };

  const textColor = (editor.getAttributes('textStyle').color as string) || '#171717';
  /* #171717 is the default marker: CSS resolves it against the active theme
     (utils/highlight.ts); every explicit swatch keeps its own colour. */
  const highlightColor = editor.isActive('highlight')
    ? ((editor.getAttributes('highlight').color as string) || DEFAULT_HIGHLIGHT_COLOR)
    : DEFAULT_HIGHLIGHT_COLOR;

  const pageKindLabel =
    activePageKind === 'blank' ? 'صفحه ساده'
    : activePageKind === 'notebook' ? 'دفترچه‌ای'
    : activePageKind === 'booklet' ? 'جزوه کلاسیک'
    : activePageKind === 'cover' ? 'جلد'
    : activePageKind === 'toc' ? 'فهرست'
    : activePageKind === 'cornell' ? 'کورنل'
    : activePageKind === 'grid' ? 'شبکهٔ مهندسی'
    : activePageKind === 'exam' ? 'پاسخ‌نامه'
    : 'حاشیه‌دار';

  /* فقط قالب‌های خریداری‌شده در نوار قالب ظاهر می‌شوند؛ بقیه در پنل
     «طراحی صفحه» با حالت قفل و مسیر خرید هستند. */
  const ownedStoreTemplates = STORE_PAGE_TEMPLATES.filter((tpl) =>
    ownedStoreTemplateKeys.has(tpl.id)
  );

  const shapeMenuItems = (
    <>
      <RibbonMenuSection label="اشکال هندسی" />
      <RibbonMenuItem icon={icon4(RectangleIcon)} label="مستطیل" onClick={() => onAddFloatingElement('rect')} />
      <RibbonMenuItem icon={icon4(RectangleIcon)} label="مستطیل گرد" onClick={() => onAddFloatingElement('roundedRect')} />
      <RibbonMenuItem icon={icon4(CircleIcon)} label="دایره" onClick={() => onAddFloatingElement('circle')} />
      <RibbonMenuItem icon={icon4(CircleIcon)} label="بیضی" onClick={() => onAddFloatingElement('ellipse')} />
      <RibbonMenuItem icon={icon4(DiamondIcon)} label="لوزی" onClick={() => onAddFloatingElement('diamond')} />
      <RibbonMenuItem icon={icon4(ArrowRightIcon)} label="فلش" onClick={() => onAddFloatingElement('arrow')} />
      <RibbonMenuItem icon={icon4(ChatSquareIcon)} label="حباب گفتار" onClick={() => onAddFloatingElement('callout')} />
      <RibbonMenuDivider />
      <RibbonMenuItem icon={icon4(TextFieldIcon)} label="جعبه متن" onClick={() => onAddFloatingElement('textBox')} />
    </>
  );

  /* ═══════════════ TAB: خانه — Logical UX Priority & Grouping ═══════════════ */
  const homeTab = (
    <>
      {/* 1. Typography: Unified Font + Size compound pill */}
      <RibbonGroup label="تایپوگرافی">
        <div className="flex h-8 items-center rounded-xl border border-ink-200/75 bg-surface-2/60 px-0.5 dark:border-ink-700/70 dark:bg-surface-2/50">
          <RibbonSelect
            title="فونت"
            width={78}
            value={editor.getAttributes('textStyle').fontFamily || 'Sahel'}
            onChange={(v) => ch().setFontFamily(v).run()}
            options={FONTS.map((f) => ({ value: f.value, label: f.label, style: { fontFamily: f.value } }))}
          />
          <span className="h-4 w-px bg-ink-200/80 dark:bg-ink-700" aria-hidden="true" />
          <MobPrimary>
            <FontSizeCombo
              title="اندازه فونت"
              phone={isPhone}
              width={42}
              value={fontSize}
              onChange={(v) => ch().setFontSize(`${v}px`).run()}
              options={sizeOptions}
            />
          </MobPrimary>
        </div>
      </RibbonGroup>
      <RibbonSeparator />

      {/* 2. Character Style: Strictly B / I / U / S together */}
      <RibbonGroup label="سبک متن">
        <div className="pn-style-options flex h-8 items-center gap-0.5 rounded-xl bg-surface-2/60 px-1 dark:bg-surface-2/40">
          <MobPrimary><RibbonButton title="بولد (Ctrl+B)" label={isPhone ? 'ضخیم' : undefined} active={editor.isActive('bold')} icon={<TextBoldIcon className="h-4 w-4 font-black" />} onClick={() => ch().toggleBold().run()} /></MobPrimary>
          <MobPrimary><RibbonButton title="ایتالیک (Ctrl+I)" label={isPhone ? 'مورب' : undefined} active={editor.isActive('italic')} icon={<TextItalicIcon className="h-4 w-4" />} onClick={() => ch().toggleItalic().run()} /></MobPrimary>
          <MobPrimary><RibbonButton title="زیرخط (Ctrl+U)" label={isPhone ? 'زیرخط' : undefined} active={editor.isActive('underline')} icon={<TextUnderlineIcon className="h-4 w-4" />} onClick={() => ch().toggleUnderline().run()} /></MobPrimary>
          <RibbonButton title="خط‌خورده" label={isPhone ? 'خط‌خورده' : undefined} active={editor.isActive('strike')} icon={icon4(TextCrossIcon)} onClick={() => ch().toggleStrike().run()} />
        </div>
      </RibbonGroup>
      <RibbonSeparator />

      {/* 3. Color & Highlight */}
      <RibbonGroup label="رنگ">
        <RibbonColorButton
          title="رنگ متن"
          icon={<span className="text-[0.6875rem] font-black">A</span>}
          value={textColor === '#171717' ? '#171717' : textColor}
          onChange={(v) => (v ? ch().setColor(v).run() : ch().unsetColor().run())}
        />
        <RibbonColorButton
          title="هایلایت"
          icon={<HighlighterIcon className="h-4 w-4" />}
          value={highlightColor}
          previewColor={isDefaultHighlightColor(highlightColor) ? 'var(--pn-mark-bg)' : highlightColor}
          onChange={(v) => (v ? ch().toggleHighlight({ color: v }).run() : ch().unsetHighlight().run())}
        />
        <RibbonButton title="پاک کردن رنگ‌ها" label={isPhone ? 'پاک کردن' : undefined} icon={icon4(EraserIcon)} onClick={() => ch().unsetColor().unsetHighlight().run()} />
      </RibbonGroup>
      <RibbonSeparator />

      {/* 4. Paragraph, Lists & Inline Structures (Link / QuoteIcon / CodeIcon belong here, not inside B/I/U!) */}
      <RibbonGroup label="پاراگراف و ساختار">
        <div className="hidden items-center gap-0.5 xl:flex" role="group" aria-label="هم‌ترازی پاراگراف">
          <RibbonButton title="راست‌چین" active={editor.isActive({ textAlign: 'right' })} icon={icon4(TextAlignRightIcon)} onClick={() => setTextAlignSmart(editor, 'right')} />
          <RibbonButton title="وسط‌چین" active={editor.isActive({ textAlign: 'center' })} icon={icon4(TextAlignCenterIcon)} onClick={() => setTextAlignSmart(editor, 'center')} />
          <RibbonButton title="چپ‌چین" active={editor.isActive({ textAlign: 'left' })} icon={icon4(TextAlignLeftIcon)} onClick={() => setTextAlignSmart(editor, 'left')} />
          <RibbonButton title="هم‌تراز (justify)" active={editor.isActive({ textAlign: 'justify' })} icon={icon4(AlignHorizontalSpacingIcon)} onClick={() => setTextAlignSmart(editor, 'justify')} />
        </div>
        <div className="xl:hidden">
          <RibbonDropdown
            button={{ icon: icon4(TextAlignCenterIcon), label: isPhone ? 'چینش' : undefined, title: 'هم‌ترازی پاراگراف', active: !!editor.isActive({ textAlign: 'right' }) || !!editor.isActive({ textAlign: 'center' }) || !!editor.isActive({ textAlign: 'left' }) || !!editor.isActive({ textAlign: 'justify' }) }}
            width={190}
          >
            <RibbonMenuSection label="هم‌ترازی" />
            <RibbonMenuItem icon={icon4(TextAlignRightIcon)} label="راست‌چین" active={editor.isActive({ textAlign: 'right' })} onClick={() => setTextAlignSmart(editor, 'right')} />
            <RibbonMenuItem icon={icon4(TextAlignCenterIcon)} label="وسط‌چین" active={editor.isActive({ textAlign: 'center' })} onClick={() => setTextAlignSmart(editor, 'center')} />
            <RibbonMenuItem icon={icon4(TextAlignLeftIcon)} label="چپ‌چین" active={editor.isActive({ textAlign: 'left' })} onClick={() => setTextAlignSmart(editor, 'left')} />
            <RibbonMenuItem icon={icon4(AlignHorizontalSpacingIcon)} label="هم‌تراز (justify)" active={editor.isActive({ textAlign: 'justify' })} onClick={() => setTextAlignSmart(editor, 'justify')} />
          </RibbonDropdown>
        </div>

        <MobPrimary>
          <RibbonDropdown
            button={{ icon: icon4(ListIcon), label: isPhone ? 'فهرست‌ها' : undefined, title: 'فهرست‌ها و تورفتگی', active: editor.isActive('bulletList') || editor.isActive('orderedList') || editor.isActive('taskList') }}
            width={210}
          >
          <RibbonMenuSection label="فهرست‌ها" />
          <RibbonMenuItem icon={icon4(ListIcon)} label="فهرست نقطه‌ای" active={editor.isActive('bulletList')} onClick={() => applyBulletList(editor)} />
          <RibbonMenuItem icon={icon4(ListOrderedIcon)} label="فهرست شماره‌دار" active={editor.isActive('orderedList')} onClick={() => applyOrderedList(editor)} />
          <RibbonMenuItem icon={icon4(ChecklistIcon)} label="چک‌لیست" active={editor.isActive('taskList')} onClick={() => applyTaskList(editor)} />
          {inList && (
            <>
              <RibbonMenuDivider />
              <RibbonMenuSection label="نماد فهرست" />
              {listMarkerOptions.map((m) => (
                <RibbonMenuItem
                  key={m.value || 'stock'}
                  icon={<span className="min-w-5 text-center text-[0.8125rem]" style={{ fontWeight: m.value === 'dash' ? 600 : 400 }}>{m.glyph}</span>}
                  label={m.label}
                  active={currentMarker === m.value}
                  onClick={() => { if (listType) ch().updateAttributes(listType, { marker: m.value }).run(); }}
                />
              ))}
            </>
          )}
          <RibbonMenuDivider />
          <RibbonMenuSection label="تورفتگی" />
          <RibbonMenuItem icon={icon4(ListIndentIncreaseIcon)} label="افزایش تورفتگی" onClick={() => ch().setIndent(Math.min(4, indentLevel + 1)).run()} />
          <RibbonMenuItem icon={icon4(ListIndentDecreaseIcon)} label="کاهش تورفتگی" onClick={() => ch().setIndent(Math.max(0, indentLevel - 1)).run()} />
          <RibbonMenuDivider />
          <RibbonMenuSection label="سرتیترها" />
          <RibbonMenuItem icon={icon4(TextHeadingIcon)} label="تیتر ۱" active={editor.isActive('heading', { level: 1 })} onClick={() => ch().toggleHeading({ level: 1 }).run()} />
          <RibbonMenuItem icon={icon4(TextSquareIcon)} label="تیتر ۲" active={editor.isActive('heading', { level: 2 })} onClick={() => ch().toggleHeading({ level: 2 }).run()} />
          <RibbonMenuItem icon={icon4(TextSquare2Icon)} label="تیتر ۳" active={editor.isActive('heading', { level: 3 })} onClick={() => ch().toggleHeading({ level: 3 }).run()} />
          <RibbonMenuDivider />
          <RibbonMenuItem icon={icon4(SuperscriptIcon)} label="بالانویس" active={editor.isActive('superscript')} onClick={() => ch().toggleSuperscript().run()} />
          <RibbonMenuItem icon={icon4(SubscriptIcon)} label="زیرنویس" active={editor.isActive('subscript')} onClick={() => ch().toggleSubscript().run()} />
          </RibbonDropdown>
        </MobPrimary>

        <div className="flex items-center gap-0.5 rounded-xl bg-surface-2/60 p-0.5 dark:bg-surface-2/40" role="group" aria-label="پیوند و بلوک متن">
          <span className="pn-mob-primary pn-mob-primary--narrow-hide">
            <RibbonButton title="درج لینک (Ctrl+K)" label={isPhone ? 'پیوند' : undefined} active={inLink} icon={icon4(LinkIcon)} onClick={setLink} />
          </span>
          <RibbonButton title="نقل‌قول" label={isPhone ? 'نقل‌قول' : undefined} active={editor.isActive('blockquote')} icon={icon4(QuoteIcon)} onClick={() => ch().toggleBlockquote().run()} />
          <RibbonButton title="بلوک کد" active={editor.isActive('codeBlock')} icon={icon4(CodeIcon)} onClick={() => ch().toggleCodeBlock().run()} />
        </div>
      </RibbonGroup>
    </>
  );

  /* ═══════════════ TAB: افزودن (insert) ═══════════════ */
  const insertTab = (
    <>
      <RibbonGroup label="صفحات">
        <MobPrimary>
          <RibbonDropdown
            button={{ icon: icon4(FileAddIcon), label: isPhone ? 'صفحه جدید' : 'افزودن صفحه جدید', title: 'افزودن صفحه بلنک (بدون قاب) یا نوت‌بوکی (خط‌دار)' }}
            width={260}
          >
            <PageTypePicker compact={isPhone} onPick={onAddPage} onPickSpecial={onOpenCoverInsert} />
          </RibbonDropdown>
        </MobPrimary>
      </RibbonGroup>
      <RibbonSeparator />

      <RibbonGroup label="جدول">
        <MobPrimary>
          <RibbonDropdown button={{ icon: icon4(TableIcon), label: 'جدول', title: 'درج جدول' }} width={320}>
          {/* ManualFixedPagePolicy §15–17: the modal knows the ACTIVE page's
              remaining capacity BEFORE insertion. Cells beyond the maximum
              fitting rows×cols are visibly disabled (muted design tokens,
              no new colors) — the user can never pick a size that would
              obviously overflow the sheet. Computed lazily here: dropdown
              children render only while the panel is open, so the live
              measurement runs exactly when the user is choosing a size. */}
          {(() => {
            /* SINGLE SOURCE OF TRUTH: the table capacity shown here is the
               SAME engine the insert path uses (importCapacity.planTable),
               so the picker can never promise what the sheet cannot hold. */
            const plan = planTable(measureImportSpace(editor));
            const cap = { rows: Math.max(1, Math.min(plan.rows, 8)), cols: Math.max(1, Math.min(plan.cols, 10)) };
            const clamp = (n: number, max: number) => Math.max(1, Math.min(n, max));
            return (
          <div className="px-2 pt-2">
            <div className="mb-1 flex items-center justify-between">
              <span className="text-[0.5625rem] font-bold uppercase tracking-widest text-ink-300 dark:text-ink-600">انتخاب اندازه</span>
              <span className="text-[0.6875rem] font-semibold text-ink-600 dark:text-ink-300">
                {faDigits(rows)} × {faDigits(cols)}
              </span>
            </div>
            {/* 10 ستون × ۸ ردیف مربع — هاور روی هر مربع، اندازه را تعیین می‌کند */}
            <div className="grid grid-cols-10 gap-[3px] rounded-md border border-ink-100 bg-ink-50 p-1.5 dark:border-ink-800 dark:bg-surface-2">
              {Array.from({ length: 80 }).map((_, idx) => {
                const r = Math.floor(idx / 10);
                const c = idx % 10;
                const active = r < rows && c < cols;
                const beyond = r >= cap.rows || c >= cap.cols; // beyond the current page capacity
                return (
                  <button
                    key={idx}
                    type="button"
                    disabled={beyond}
                    aria-label={beyond
                      ? `فراتر از ظرفیت صفحه — حداکثر ${faDigits(cap.rows)} ردیف و ${faDigits(cap.cols)} ستون`
                      : `${faDigits(r + 1)} ردیف، ${faDigits(c + 1)} ستون`}
                    title={beyond ? 'از ظرفیت باقی‌مانده صفحه بیشتر است' : undefined}
                    className={`h-[22px] w-[22px] rounded-[3px] border transition-colors ${
                      beyond
                        ? 'cursor-not-allowed border-ink-100 bg-ink-100 opacity-60 dark:border-ink-800 dark:bg-surface-3'
                        : active
                          ? 'border-accent-500 bg-accent-500/80'
                          : 'border-ink-200 bg-white hover:border-accent-300 dark:border-ink-700 dark:bg-surface-3'
                    }`}
                    onMouseEnter={() => { if (!beyond) { setRows(r + 1); setCols(c + 1); } }}
                    onClick={() => { /* درج همان plan مرکزی را clamp می‌کند — بدون محاسبه‌ی موازی */ ch().insertTable({ rows: r + 1, cols: c + 1 }).run(); }}
                  />
                );
              })}
            </div>
            <div className="mt-1.5 text-center text-[0.625rem] text-ink-400">
              جدولی با {faDigits(rows)} ردیف و {faDigits(cols)} ستون درج می‌شود
              {(cap.rows < 8 || cap.cols < 10) && (
                <span className="mr-2 text-ink-300 dark:text-ink-600">
                  (ظرفیت این صفحه: حداکثر {faDigits(cap.rows)} × {faDigits(cap.cols)})
                </span>
              )}
            </div>
          </div>
            );
          })()}
          <RibbonMenuDivider />
          {/* Custom size input: for large or small tables — clamped to the
              page's remaining capacity so «درج» can never obviously overflow */}
          <div className="px-1.5 pb-1.5">
            <div className="text-[0.5625rem] font-bold uppercase tracking-widest text-ink-300 dark:text-ink-600 pb-1">اندازه دلخواه</div>
            <div className="flex items-center gap-2">
              <input data-keep-open={isPhone ? '' : undefined} onFocus={isPhone ? e => e.target.select() : undefined} type="number" min="1" max="20" value={rows} onChange={(e) => { const n = parseInt(e.target.value, 10); if (Number.isFinite(n) && n >= 1 && n <= 20) setRows(n); }}
                className="h-7 w-16 rounded-md border border-ink-200 bg-white px-2 text-center text-[0.75rem] font-medium text-ink-700 outline-none focus:border-accent-400 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-200"
                aria-label="تعداد ردیف" />
              <span className="text-[0.6875rem] text-ink-400">×</span>
              <input data-keep-open={isPhone ? '' : undefined} onFocus={isPhone ? e => e.target.select() : undefined} type="number" min="1" max="20" value={cols} onChange={(e) => { const n = parseInt(e.target.value, 10); if (Number.isFinite(n) && n >= 1 && n <= 20) setCols(n); }}
                className="h-7 w-16 rounded-md border border-ink-200 bg-white px-2 text-center text-[0.75rem] font-medium text-ink-700 outline-none focus:border-accent-400 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-200"
                aria-label="تعداد ستون" />
              <button type="button" title="درج جدول با ابعاد دلخواه"                onClick={() => {
                  /* SINGLE SOURCE OF TRUTH: re-plan at click time (space may
                     have changed while the dropdown stayed open) and clamp —
                     «درج» can never obviously overflow the sheet. */
                  const cap2 = planTable(measureImportSpace(editor));
                  ch().insertTable({ rows: Math.min(rows, Math.max(1, cap2.rows)), cols: Math.min(cols, Math.max(1, cap2.cols)) }).run();
                }}
                className="ml-auto h-7 min-w-[72px] rounded-md border border-accent-500 bg-accent-500 px-2 text-[0.6875rem] font-semibold text-white hover:bg-accent-600 active:scale-95 transition-colors">
                درج
              </button>
            </div>
          </div>
          </RibbonDropdown>
        </MobPrimary>
      </RibbonGroup>
      <RibbonSeparator />

      {/* icon box — premium vector picker (Twemoji artwork + famous-app
          brand logos). Picks are inserted as INLINE SVG icons so they flow
          with the text and print/export identically everywhere. لینک moved
          to the خانه tab's font group (item ۵). */}
      <RibbonGroup label="آیکون">
        <RibbonDropdown button={{ icon: icon4(StarsIcon), label: 'آیکون', title: 'درج آیکون و لوگو' }} width={360}>
          <IconPicker
            onPick={({ svg, name }) => {
              ch()
                .insertContent({
                  type: 'inlineIcon',
                  attrs: { src: svgToDataUri(svg), alt: name, title: name },
                } as never)
                .run();
              /* cursor AFTER the icon, not on it: TipTap leaves a NodeSelection
                 on the inserted atomic node, so the next keystroke REPLACED the
                 icon and it felt like a shape. With a text caret parked after
                 it, typing continues the sentence — icons behave like text. */
              const { state, view } = editor;
              const pos = Math.min(state.selection.to, state.doc.content.size);
              view.dispatch(state.tr.setSelection(TextSelection.create(state.doc, pos)));
              view.focus();
            }}
          />
        </RibbonDropdown>
      </RibbonGroup>
      <RibbonSeparator />

      {/* floating shapes — previously the PageToolbar above the workspace;
          now lives in the افزودن tab so the page area stays clean.
          §1: shapes are ONE family — هر شکل می‌تواند متن داخلی داشته باشد
          (double-click / Enter). The standalone TextBox was removed from the
          UX. آیتم ۸: خط افقی (جداکنندهٔ سند) به این منو منتقل شد. */}
      <RibbonGroup label="لایه‌های شناور">
        <RibbonDropdown button={{ icon: icon4(CircleIcon), label: 'شکل', title: 'شکل‌ها — هر شکل می‌تواند متن داشته باشد' }} width={240}>
          {shapeMenuItems}
        </RibbonDropdown>
        <MobPrimary>
          <RibbonButton label="تصویر" title="تصویر — با کلیک فایل تصویر را انتخاب کنید؛ بعد از درج با درگ جابه‌جا و با دستگیره‌ها اندازه‌اش را تغییر دهید" icon={icon4(GalleryIcon)} onClick={insertFloatingImage} />
        </MobPrimary>
      </RibbonGroup>
      <RibbonSeparator />

      <RibbonGroup label="عناصر">
        {/* معادله — INLINE at the caret (Word behavior): the box appears in
            the sentence and auto-activates. Its dropdown stays open
            (persistent, data-keep-open): «معادله نمایشی» inserts a display
            equation without closing the panel, so users can insert several.
            The old standalone فرمول (LaTeX) button is removed. */}
        <RibbonDropdown button={{ icon: icon4(CalculatorMinimalisticIcon), label: 'معادله', title: 'درج معادله' }} width={210}>
          <div data-keep-open>
            <RibbonMenuItem icon={icon4(CalculatorMinimalisticIcon)} label="معادله درون‌خطی" hint="در دل متن" onClick={() => ch().insertEquation({ display: false }).run()} />
            <RibbonMenuItem icon={icon4(CalculatorMinimalisticIcon)} label="معادله نمایشی" hint="خط مستقل وسط‌چین" onClick={() => ch().insertEquation({ display: true }).run()} />
          </div>
        </RibbonDropdown>
        <RibbonButton
          title="افزودن کادر آموزشی — با پیش‌نمایش زنده"
          label="کادر آموزشی"
          icon={icon4(Book2Icon)}
          onClick={() => onOpenBlockInsert?.('edu')}
        />
        <RibbonButton
          title="افزودن سوال — کوتاه، تشریحی، درست/نادرست، چهارگزینه‌ای"
          label="سوال"
          icon={icon4(QuestionCircleIcon)}
          onClick={() => onOpenBlockInsert?.('question')}
        />
        <RibbonButton
          title="درج نمودار درختی — ساختار سلسله‌مراتبی قابل ویرایش با چیدمان و ظاهر دلخواه"
          label="نمودار درختی"
          icon={icon4(StructureIcon)}
          onClick={() => openTreeDiagram(editor)}
        />
        {/* item 15: جلد اول/دوم/آخر + فهرست — moved to the طراحی tab (item
            from user feedback). The quick-insert dropdowns were removed —
            the modals are the only entry point now. */}
      </RibbonGroup>
    </>
  );

  /** wrapper that dims a dropdown's items with an explanatory hint — used
   *  by the طراحی tab when the active page's template ignores classic-frame
   *  settings (the controls stay visible, only inert) */
  const DisabledHint = ({ show, text, children }: { show: boolean; text: string; children: React.ReactNode }) =>
    show ? (
      <div className="px-1 py-1.5 text-[0.6875rem] leading-5 text-ink-400">{text}</div>
    ) : (
      <>{children}</>
    );

  /* ═══════════════ TAB: طراحی — بازطراحی اساسی (user request) ═══════════════
     The old flat row (a <select> + two color dropdowns + steppers + two
     text inputs squeezed beside each other) fought for attention and showed
     classic-only controls greyed-out. The ENTIRE surface moved into the
     «طراحی صفحه» modal: a visual template gallery (real rendered chrome per
     card), a live A4 preview, and settings sections that show ONLY what the
     selected template supports — the user works in the most comfortable
     layout. The ribbon keeps one entry point + the unrelated edu-boxes.
     All state flows through the SAME onBorderChange/onChangePageKind paths
     the old controls used — autosave, collab and PDF export untouched. */
  const PAGE_KIND_PRESETS: Array<{ id: PageKind; label: string }> = [
    { id: 'framed', label: 'حاشیه‌دار' },
    { id: 'notebook', label: 'دفترچه‌ای' },
    { id: 'blank', label: 'ساده' },
    { id: 'booklet', label: 'کلاسیک' },
  ];

  const designTab = (
    <>
      {onChangePageKind && (
        <>
          <RibbonGroup label="قالب صفحه">
            <div
              role="group"
              aria-label="انتخاب سریع قالب صفحه"
              className="flex h-8 items-center gap-0.5 rounded-xl border border-ink-200/75 bg-ink-100/70 p-0.5 dark:border-ink-700/75 dark:bg-surface-2"
            >
              {PAGE_KIND_PRESETS.map((preset) => {
                const isActive = activePageKind === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangePageKind(preset.id)}
                    aria-pressed={isActive}
                    className={`h-7 rounded-[8px] px-2.5 text-[0.75rem] transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                      isActive
                        ? 'bg-surface-1 font-bold text-accent-800 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-surface-3 dark:text-accent-200'
                        : 'font-medium text-ink-600 hover:bg-surface-1/70 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-surface-3'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </RibbonGroup>
          {activePageKind === 'grid' && (
            <>
              <RibbonSeparator />
              <RibbonGroup label="فاصلهٔ گراف">
                <div
                  role="group"
                  aria-label="فاصلهٔ گراف برگهٔ مهندسی"
                  className="flex h-8 items-center gap-0.5 rounded-xl border border-ink-200/75 bg-ink-100/70 p-0.5 dark:border-ink-700/75 dark:bg-surface-2"
                >
                  {[3, 5, 7, 10].map((mm) => {
                    const isActive = (border.gridSizeMm ?? 5) === mm;
                    return (
                      <button
                        key={mm}
                        type="button"
                        onClick={() => onBorderChange({ gridSizeMm: mm })}
                        aria-pressed={isActive}
                        title={`شبکهٔ ${mm} میلی‌متری`}
                        className={`h-7 rounded-[8px] px-2.5 text-[0.75rem] transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                          isActive
                            ? 'bg-surface-1 font-bold text-accent-800 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-surface-3 dark:text-accent-200'
                            : 'font-medium text-ink-600 hover:bg-surface-1/70 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-surface-3'
                        }`}
                      >
                        {mm.toLocaleString('fa-IR')}
                      </button>
                    );
                  })}
                </div>
              </RibbonGroup>
            </>
          )}
          {ownedStoreTemplates.length > 0 && (
            <>
              <RibbonSeparator />
              <RibbonGroup label="قالب‌های من">
                <div
                  role="group"
                  aria-label="قالب‌های خریداری‌شدهٔ فروشگاه"
                  className="flex h-8 items-center gap-0.5 rounded-xl border border-ink-200/75 bg-ink-100/70 p-0.5 dark:border-ink-700/75 dark:bg-surface-2"
                >
                  {ownedStoreTemplates.map((tpl) => {
                    const isActive = activePageKind === tpl.pageKind;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() => onChangePageKind(tpl.pageKind)}
                        aria-pressed={isActive}
                        title={tpl.structure}
                        className={`h-7 rounded-[8px] px-2.5 text-[0.75rem] transition-[background-color,color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/45 ${
                          isActive
                            ? 'bg-surface-1 font-bold text-accent-800 shadow-[0_1px_2px_rgba(0,0,0,0.06)] dark:bg-surface-3 dark:text-accent-200'
                            : 'font-medium text-ink-600 hover:bg-surface-1/70 hover:text-ink-900 dark:text-ink-300 dark:hover:bg-surface-3'
                        }`}
                      >
                        {tpl.label}
                      </button>
                    );
                  })}
                </div>
              </RibbonGroup>
            </>
          )}
          <RibbonSeparator />
        </>
      )}
      <RibbonGroup label="صفحه">
        <MobPrimary>
          <RibbonButton
            title="قالب، رنگ قاب، سربرگ درس و بازهٔ صفحات — در پنل کنار صفحه"
            label="طراحی صفحه…"
            icon={icon4(PanelsTopLeftIcon)}
            active={pageDesignOpen}
            onClick={() => { onOpenPageDesign?.(); }}
          />
        </MobPrimary>
        <MobPrimary>
          <RibbonButton
            title="افزودن جلد اول/دوم/آخر یا صفحهٔ فهرست"
            label="جلد / فهرست"
            icon={icon4(GalleryWideIcon)}
            onClick={onOpenCoverInsert}
          />
        </MobPrimary>
      </RibbonGroup>
      <RibbonSeparator />
      <RibbonGroup label="کادرهای آموزشی">
        <MobPrimary>
          <RibbonButton
            title="شخصی‌سازی کادرهای آموزشی — استایل و رنگ"
            icon={icon4(PaintBrushIcon)}
            label={`کادرها: ${eduBlocks.base === 'minimal' ? 'حداقلی' : 'رنگی'}`}
            onClick={onOpenEduBlocks}
          />
        </MobPrimary>
      </RibbonGroup>
    </>
  );

  /* ═══════════════ TAB: مراجع ═══════════════
     (نقل‌قول اینجا نبود — تکراری؛ در تب خانه و راست‌کلیک موجود است) */
  const refsTab = (
    <>
      <RibbonGroup label="درج مرجع">
        <MobPrimary>
          <RibbonButton title="یادداشت پاورقی" label="پاورقی" icon={icon4(DocumentTextIcon)} onClick={() => insertBlock(editor, { type: 'footnoteBlock', content: [{ type: 'paragraph' }] })} />
        </MobPrimary>
        <MobPrimary>
          <RibbonButton title="منبع آکادمیک" label="منبع" icon={icon4(Book2Icon)} onClick={() => insertBlock(editor, { type: 'referenceBlock', attrs: { authors: '', year: '', title: '', url: '' }, content: [{ type: 'paragraph' }] })} />
        </MobPrimary>
      </RibbonGroup>
    </>
  );

  /* ═══════════════ TAB: بازبینی — نمایش (بزرگ‌نمایی) ادغام‌شده اینجا
     (آیتم ۱۵: تب مستقل «نمایش» حذف شد تا ریبون جمع‌وجورتر شود) ═══════════════ */
  const reviewTab = (
    <>
      <RibbonGroup label="بزرگ‌نمایی">
        <MobPrimary>
          <RibbonButton title="کوچک‌نمایی" icon={icon4(MagnifierZoomOutIcon)} onClick={() => onZoomChange(Math.max(isPhone ? PHONE_MIN_ZOOM : 0.5, Math.round((zoom - 0.1) * 100) / 100))} />
          <span className="flex h-8 min-w-14 items-center justify-center text-[0.75rem] font-semibold tabular-nums text-ink-600 dark:text-ink-300">{faDigits(Math.round(zoom * 100))}٪</span>
          <RibbonButton title="بزرگ‌نمایی" icon={icon4(MagnifierZoomInIcon)} onClick={() => onZoomChange(Math.min(1.5, Math.round((zoom + 0.1) * 100) / 100))} />
        </MobPrimary>
        <RibbonButton title="اندازه ۱۰۰٪" label="۱۰۰٪" onClick={() => onZoomChange(1)} />
      </RibbonGroup>
      <RibbonSeparator />
      <RibbonGroup label="متن">
        <span
          title="شمارش کلمات سند"
          className="flex h-8 min-w-14 items-center justify-center gap-1 rounded-md px-2 text-[0.75rem] font-medium text-ink-600 dark:text-ink-300"
        >
          <TextFieldIcon className="h-4 w-4" />
          {faDigits(wordCount)} کلمه
        </span>
      </RibbonGroup>
      <RibbonSeparator />
      <RibbonGroup label="نسخه‌ها">
        <MobPrimary>
          <RibbonButton title="ثبت نسخه از تغییرات فعلی" label="ثبت نسخه" icon={icon4(HistoryIcon)} onClick={onShowHistory} />
        </MobPrimary>
      </RibbonGroup>
    </>
  );

  /* ═══════════════ TAB: فایل (منوی سند) ═══════════════ */
  const fileMenuItems = (
    <>
      {isPhone && <>
        <div className="truncate px-3 py-2 text-sm font-bold">{phoneTitle || 'جزوه بدون عنوان'}</div>
        {onRename && <RibbonMenuItem icon={icon4(PenNewSquareIcon)} label="تغییر نام جزوه" onClick={onRename} />}
        <RibbonMenuItem icon={icon4(PanelsTopLeftIcon)} label="داشبورد سمپا" onClick={() => navigate('/')} />
      </>}
      <RibbonMenuSection label="سند" />
      <RibbonMenuItem icon={icon4(DisketteIcon)} label="ذخیره" hint="Ctrl+S" onClick={onSave} />
      <RibbonMenuItem icon={icon4(HistoryIcon)} label="ثبت نسخه" onClick={onShowHistory} />
      <RibbonMenuDivider />
      <RibbonMenuSection label="خروجی" />
      <RibbonMenuItem icon={icon4(PrinterIcon)} label="چاپ / ذخیره PDF" hint="Ctrl+P" onClick={onOpenPrintPreview} />
      <RibbonMenuItem icon={icon4(FileDownloadIcon)} label="خروجی Word" onClick={onExportWord} />
      <RibbonMenuItem icon={icon4(FileCodeIcon)} label="خروجی HTML" onClick={onExportHtml} />
      <RibbonMenuItem icon={icon4(FileZipIcon)} label="خروجی سمپا نوت (.pnote)" hint="فرمت بومی" onClick={onExportPnote} />
      <RibbonMenuDivider />
      <RibbonMenuSection label="کلیپ‌بورد" />
      <RibbonMenuItem icon={icon4(CopyIcon)} label="کپی صفحهٔ فعال با استایل و آیتم‌ها" hint="قاب + کادرها + آیتم‌های شناور" onClick={onCopyActivePage} />
      <RibbonMenuDivider />
      <RibbonMenuSection label="وارد کردن" />
      <RibbonMenuItem icon={icon4(FileSendIcon)} label="وارد کردن فایل" hint=".pnote / .pdf" onClick={onImportFile} />
      <RibbonMenuDivider />
      <RibbonMenuSection label="سیستم" />
      <RibbonMenuItem icon={icon4(KeyboardIcon)} label="میانبرها" hint="Ctrl+/" onClick={onShowShortcuts} />
      <RibbonMenuItem icon={icon4(SettingsIcon)} label="تنظیمات" onClick={onNavigateSettings} />
    </>
  );

  /* quick-access cluster: undo/redo next to فایل. The ⋯ more-menu's former
     items moved out: نقل‌قول/کد now live in the خانه tab's font group
     (item ۶), خط افقی joined the shape menu (item ۸) and اصلاح نیم‌فاصله
     was removed entirely (item ۷) — so the more-menu itself is gone. */

  /* map active tab → tool row. A contextual tab renders ONLY the selected
     object's tools; a standard tab renders its own row plus any context
     groups explicitly merged into it (e.g. text → خانه). */
  const activeContextual = contextualTabs.find((t) => t.id === effectiveTab);
  const mergedTabs = activeContextual ? [] : (liveCtx?.tabs ?? []).filter((t) => t.mergesWith === effectiveTab);
  /* single source of truth for the standard tool row — no separate viewTab
     (آیتم ۱۵: نمایش merged into بازبینی) */
  const standardRow = tab === 'home' ? homeTab
    : tab === 'insert' ? insertTab
    : tab === 'design' ? designTab
    : tab === 'refs' ? refsTab
    : reviewTab;
  const toolRow = activeContextual ? (
    <ContextualToolRow tab={activeContextual} />
  ) : (
    <>
      {standardRow}
      {mergedTabs.map((t) => (
        <ContextualToolRow key={t.id} tab={t} />
      ))}
    </>
  );

  if (isPhone) {
    const choose = (id: string) => {
      setContextTab('');
      setTab(id);
      setToolsOpen(true);
    };
    const tabs = [
      ['home', 'متن', TextFieldIcon], ['insert', 'افزودن', AddIcon],
      ['design', 'طراحی', PaletteIcon], ['refs', 'مراجع', Book2Icon],
      ['review', 'بازبینی', MagnifierIcon],
    ] as const;
    return (
      <div ref={ribbonRootRef} className="pn-phone-writing" data-ribbon-root dir="rtl">
        <div className="pn-writing-quick" role="toolbar" aria-label="ابزارهای سریع">
          <FileMenu icon={icon4(DocumentTextIcon)} items={fileMenuItems} open={fileOpen}
            onToggle={() => { setToolsOpen(false); setFileOpen(!fileOpen); }} onClose={() => setFileOpen(false)} />
          {phonePen ? <>
            <SaveStatusBadge state={saveState} />
            <RibbonButton title="حالت تمرکز" icon={icon4(MaximizeIcon)} onClick={onToggleFocus} />
          </> : <>
            <RibbonButton title="برگردان (Ctrl+Z)" icon={icon4(UndoLeftIcon)} onClick={() => ch().undo().run()} />
            <RibbonButton title="بازگردانی (Ctrl+Shift+Z)" icon={icon4(UndoRightIcon)} onClick={() => ch().redo().run()} />
            {activeContextual ? (
              <button type="button" className="pn-current-object" onMouseDown={e => e.preventDefault()}
                onClick={() => setToolsOpen(true)}>{activeContextual.label}</button>
            ) : <>
              <RibbonButton title="بولد (Ctrl+B)" active={editor.isActive('bold')} icon={icon4(TextBoldIcon)} onClick={() => ch().toggleBold().run()} />
              <RibbonButton title="هایلایت" active={editor.isActive('highlight')} icon={icon4(HighlighterIcon)}
                onClick={() => ch().toggleHighlight({ color: DEFAULT_HIGHLIGHT_COLOR }).run()} />
            </>}
          </>}
          <RibbonDropdown
            width={200}
            button={{
              title: `اندازه نمایش صفحه — الان ${faDigits(Math.round(zoom * 100))}٪`,
              label: `${faDigits(Math.round(zoom * 100))}٪`,
            }}
          >
            <RibbonMenuSection label="اندازه صفحه" />
            <RibbonMenuItem
              icon={icon4(PanelsTopLeftIcon)}
              label="تناسب با عرض صفحه"
              hint={`${faDigits(Math.round(zoom * 100))}٪`}
              active={!manualZoomFixed}
              onClick={() => onZoomFit?.()}
            />
            {[0.5, 0.65, 0.8, 1].map((z) => (
              <RibbonMenuItem
                key={z}
                icon={icon4(MagnifierIcon)}
                label={`${faDigits(Math.round(z * 100))}٪`}
                active={manualZoomFixed && Math.abs(zoom - z) < 0.005}
                onClick={() => onZoomChange(z)}
              />
            ))}
            <RibbonMenuDivider />
            <RibbonMenuItem
              icon={icon4(MagnifierZoomOutIcon)}
              label="کوچک‌تر"
              disabled={zoom <= PHONE_MIN_ZOOM}
              onClick={() => onZoomChange(Math.max(PHONE_MIN_ZOOM, Math.round((zoom - 0.1) * 100) / 100))}
            />
            <RibbonMenuItem
              icon={icon4(MagnifierZoomInIcon)}
              label="بزرگ‌تر"
              onClick={() => onZoomChange(Math.min(1.5, Math.round((zoom + 0.1) * 100) / 100))}
            />
          </RibbonDropdown>
          <RibbonButton title="خروجی و چاپ" icon={icon4(PrinterIcon)} onClick={onOpenPrintPreview} />
          {!phonePen && <button className="pn-quick-add" type="button" aria-label="افزودن" aria-expanded={toolsOpen && effectiveTab === 'insert'}
            onMouseDown={e => e.preventDefault()} onClick={() => toolsOpen && effectiveTab === 'insert' ? setToolsOpen(false) : choose('insert')}>
            <AddIcon aria-hidden="true" />
          </button>}
        </div>
        {findOpen && <div className="pn-phone-find">
          <button type="button" aria-label="بستن جستجو" onClick={() => setFindOpen(false)}><CloseIcon /></button>
          <FindPanel editor={editor} onClose={() => setFindOpen(false)} showReplace={findReplace} onShowReplaceChange={setFindReplace} />
        </div>}
        {toolsOpen && (
          <section id="pn-phone-tools" className="pn-phone-tools" aria-label="ابزارهای نوشتن">
            <div className="pn-tray-heading">
              <strong>ابزارهای نوشتن</strong>
              <SaveStatusBadge state={saveState} />
              <RibbonButton icon={icon4(MaximizeIcon)} title="حالت تمرکز" onClick={() => { setToolsOpen(false); onToggleFocus?.(); }} />
              <RibbonButton icon={icon4(CloseIcon)} title="بستن فهرست ابزارها" onClick={() => setToolsOpen(false)} />
            </div>
            <div className="pn-tray-tabs" role="group" aria-label="دسته‌های ابزار">
              {tabs.map(([id, label, Icon]) => (
                <button key={id} type="button" aria-pressed={effectiveTab === id}
                  onMouseDown={e => e.preventDefault()} onClick={() => choose(id)}>
                  <Icon aria-hidden="true" />{label}
                </button>
              ))}
            </div>
            {contextualTabs.length > 0 && <div className="pn-tray-objects">
              {contextualTabs.map(t => <button key={t.id} type="button" aria-pressed={effectiveTab === t.id}
                onMouseDown={e => e.preventDefault()} onClick={() => setContextTab(t.id)}>{t.label}</button>)}
            </div>}
            <div className="pn-tray-content" data-category={effectiveTab} ref={trayRef}>
              {effectiveTab === 'review' && (
                <RibbonGroup label="نمایش و جستجو">
                  <RibbonButton icon={icon4(MagnifierIcon)} label="جستجو و جایگزینی" title="جستجو و جایگزینی"
                    onClick={() => { setToolsOpen(false); setFindOpen(true); }} />
                </RibbonGroup>
              )}
              {toolRow}
              {effectiveTab === 'insert' && <RibbonGroup label="درج سریع">
                <RibbonButton icon={icon4(TextSquareIcon)} title="جعبه متن" label="جعبه متن" onClick={() => { setToolsOpen(false); onAddFloatingElement('textBox'); }} />
                <RibbonButton icon={icon4(TableIcon)} title="جدول ۳×۳" label="جدول ۳×۳" onClick={() => { setToolsOpen(false); ch().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run(); }} />
                <RibbonButton icon={icon4(CalculatorMinimalisticIcon)} title="فرمول ریاضی" label="فرمول ریاضی" onClick={() => { setToolsOpen(false); ch().insertEquation({ display: false }).run(); }} />
              </RibbonGroup>}
            </div>
          </section>
        )}
      </div>
    );
  }

  return (
    <div ref={ribbonRootRef} data-ribbon-root className="shrink-0">
      <div className="pn-ribbon-tools-wrap">
        <div
          className="pn-ribbon-tools pn-hscroll flex w-full items-center gap-0.5 border-b border-ink-200/70 bg-surface-1/90 px-2.5 py-1 md:h-[46px] md:min-h-[46px] md:px-3.5 md:py-0 dark:border-ink-800/80"
          style={{ minHeight: 'var(--pn-ribbon-tools-h, 46px)' }}
        >
          {!isPhone && (
            <>
              {/* Visual Studio Quick Insert Popover */}
              <div className="flex shrink-0 items-center gap-1">
                <RibbonDropdown
                  width={296}
                  button={{
                    title: 'درج سریع عناصر روی صفحه',
                    icon: icon4(AddIcon),
                    label: (
                      <span className="flex items-center gap-1 font-semibold text-accent-800 dark:text-accent-200">
                        درج
                        <AltArrowDownIcon className="h-3 w-3 opacity-60" aria-hidden="true" />
                      </span>
                    ),
                    active: false,
                  }}
                >
                  <div className="p-2" dir="rtl">
                    <div className="mb-1.5 px-1 text-[0.6875rem] font-bold text-ink-400">درج سریع روی صفحه</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => onAddFloatingElement('textBox')}
                        className="flex items-center gap-2 rounded-xl border border-ink-200/70 bg-surface-2/50 p-2 text-right transition-colors hover:border-accent-500/35 hover:bg-accent-500/8 dark:border-ink-700/70 dark:bg-surface-2"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent-500/12 text-accent-700 dark:text-accent-300">
                          <TextFieldIcon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[0.75rem] font-semibold text-ink-800 dark:text-ink-100">جعبه متن</span>
                          <span className="block truncate text-[0.625rem] text-ink-400">متن شناور</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={insertFloatingImage}
                        className="flex items-center gap-2 rounded-xl border border-ink-200/70 bg-surface-2/50 p-2 text-right transition-colors hover:border-accent-500/35 hover:bg-accent-500/8 dark:border-ink-700/70 dark:bg-surface-2"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/12 text-sky-700 dark:text-sky-300">
                          <GalleryIcon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[0.75rem] font-semibold text-ink-800 dark:text-ink-100">تصویر</span>
                          <span className="block truncate text-[0.625rem] text-ink-400">افزودن عکس</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onAddFloatingElement('rect')}
                        className="flex items-center gap-2 rounded-xl border border-ink-200/70 bg-surface-2/50 p-2 text-right transition-colors hover:border-accent-500/35 hover:bg-accent-500/8 dark:border-ink-700/70 dark:bg-surface-2"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/12 text-amber-700 dark:text-amber-300">
                          <CircleIcon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[0.75rem] font-semibold text-ink-800 dark:text-ink-100">شکل</span>
                          <span className="block truncate text-[0.625rem] text-ink-400">کادر و هندسه</span>
                        </span>
                      </button>
                      <button
                        type="button"
                        onClick={() => ch().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
                        className="flex items-center gap-2 rounded-xl border border-ink-200/70 bg-surface-2/50 p-2 text-right transition-colors hover:border-accent-500/35 hover:bg-accent-500/8 dark:border-ink-700/70 dark:bg-surface-2"
                      >
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                          <TableIcon className="h-4 w-4" />
                        </span>
                        <span className="min-w-0">
                          <span className="block text-[0.75rem] font-semibold text-ink-800 dark:text-ink-100">جدول ۳×۳</span>
                          <span className="block truncate text-[0.625rem] text-ink-400">ساختار جدولی</span>
                        </span>
                      </button>
                    </div>

                    <div className="my-2 h-px bg-ink-200/70 dark:bg-ink-700/70" />
                    <div className="mb-1 px-1 text-[0.6875rem] font-bold text-ink-400">بلوک‌های آموزشی و علمی</div>
                    <div className="flex flex-col gap-1">
                      <button
                        type="button"
                        onClick={() => onOpenBlockInsert?.('edu')}
                        className="flex items-center justify-between rounded-xl px-2 py-1.5 text-right transition-colors hover:bg-surface-2 dark:hover:bg-surface-3"
                      >
                        <span className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/12 text-violet-700 dark:text-violet-300">
                            <StarsIcon className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-[0.75rem] font-semibold text-ink-800 dark:text-ink-100">کادر آموزشی</span>
                        </span>
                        <span className="text-[0.625rem] text-ink-400">نکته، تعریف، مثال</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenBlockInsert?.('question')}
                        className="flex items-center justify-between rounded-xl px-2 py-1.5 text-right transition-colors hover:bg-surface-2 dark:hover:bg-surface-3"
                      >
                        <span className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-rose-500/12 text-rose-700 dark:text-rose-300">
                            <QuestionCircleIcon className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-[0.75rem] font-semibold text-ink-800 dark:text-ink-100">سؤال و آزمون</span>
                        </span>
                        <span className="text-[0.625rem] text-ink-400">تستی، تشریحی، صحیح/غلط</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => ch().insertContent({ type: 'mathEquation' }).run()}
                        className="flex items-center justify-between rounded-xl px-2 py-1.5 text-right transition-colors hover:bg-surface-2 dark:hover:bg-surface-3"
                      >
                        <span className="flex items-center gap-2">
                          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-500/12 text-teal-700 dark:text-teal-300">
                            <CalculatorMinimalisticIcon className="h-3.5 w-3.5" />
                          </span>
                          <span className="text-[0.75rem] font-semibold text-ink-800 dark:text-ink-100">فرمول ریاضی</span>
                        </span>
                        <span className="text-[0.625rem] text-ink-400">معادله LaTeX</span>
                      </button>
                    </div>
                  </div>
                </RibbonDropdown>
              </div>

              <RibbonSeparator />
            </>
          )}

          {!isPhone && contextualTabs.length > 0 && (
            <div className="flex shrink-0 items-center gap-1">
              {contextualTabs.map((t) => (
                <RibbonContextualTab
                  key={t.id}
                  label={t.label}
                  icon={t.icon}
                  onClick={() => setContextTab(activeContextual?.id === t.id ? '' : t.id)}
                />
              ))}
              <RibbonSeparator />
            </div>
          )}

          {toolRow}

          {/* Quiet HistoryIcon Utility Pair anchored at the far left edge (spans Bar 2 cleanly) */}
          {!isPhone && (
            <div className="ms-auto flex shrink-0 items-center gap-0.5 ps-2">
              <span className="me-1 h-4 w-px bg-ink-200/75 dark:bg-ink-700/75" aria-hidden="true" />
              <RibbonButton title="برگردان (Ctrl+Z)" icon={icon4(UndoLeftIcon)} onClick={() => ch().undo().run()} />
              <RibbonButton title="بازگردانی (Ctrl+Shift+Z)" icon={icon4(UndoRightIcon)} onClick={() => ch().redo().run()} />
            </div>
          )}
        </div>
      </div>
      {/* Stage 06 — درج کادر آموزشی / سوال is a DOCKED panel in the editor's
          left column now (host-owned via onOpenBlockInsert), so nothing floats
          over the canvas from inside the ribbon. */}
    </div>
  );
}
