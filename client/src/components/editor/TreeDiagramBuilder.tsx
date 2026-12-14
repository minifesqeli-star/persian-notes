import { Dropdown } from '@/components/Dropdown';
import { CompactSearch } from '@/components/CompactSearch';
/**
 * Interactive tree-diagram builder + document host.
 *
 * The builder edits a pure `TreeDiagramData` value with real undo/redo,
 * structure operations, presets, per-node overrides, pan/zoom/fit and an
 * optional, explicitly-triggered AI draft. It only touches the note when the
 * user presses the insert/save button — closing or a failed AI request leaves
 * the document unchanged.
 */
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AddIcon, AltArrowDownIcon, AltArrowLeftIcon, ArrowLeftIcon, ArrowRightIcon, ArrowToDownRightIcon, CheckIcon, CloseIcon, CopyIcon, DangerTriangleIcon, FolderTreeIcon, ListVerticalIcon, LoaderIcon, MagnifierIcon, MagnifierZoomInIcon, MagnifierZoomOutIcon, MaximizeSquare2Icon, MoveIcon, RestartIcon, StarsIcon, TrashBinMinimalisticIcon, UndoLeftIcon, UndoRightIcon } from '@/components/icons';
import { Button } from '@/components/ui';
import { treeApi } from '@/api/endpoints';
import { useApp } from '@/store/AppProvider';
import {
  TREE_LIMITS,
  TREE_PRESETS,
  applyTreePreset,
  createTreeDiagram,
  flattenTree,
  normalizeTreeDiagram,
  treeAddChild,
  treeAddSibling,
  treeCount,
  treeDeleteNode,
  treeDepth,
  treeDescendantIds,
  treeDuplicateNode,
  treeFindNode,
  treeFindParent,
  treeMoveSibling,
  treePath,
  treeRenameNode,
  treeReparent,
  treeSetCollapsed,
  treeSetLayout,
  treeSetMeta,
  treeSetNodeStyle,
  treeSetStyle,
  treeSetView,
  treeToggleCollapse,
  validateTreeDiagram,
  type TreeDiagramData,
  type TreeGlobalStyleInput,
  type TreeNode,
  type TreeNodeShape,
  type TreeNodeStyle,
  type TreeOrientation,
  type TreeDirection,
} from '@/editor/treeDiagram';
import {
  TREE_DIAGRAM_OPEN_EVENT,
  diagramFromAttrs,
  treeDiagramAttrs,
  type TreeDiagramOpenDetail,
} from '@/editor/extensions/treeDiagramBlock';
import { renderTreeDiagramSvg, treeDiagramSummary } from '@/editor/treeDiagramRender';

type BuilderTab = 'node' | 'layout' | 'style' | 'structure' | 'ai';
type Camera = { zoom: number; panX: number; panY: number };

interface AiCapabilities {
  aiAvailable: boolean;
  provider: string;
  providerSource: string;
  usingUserKey: boolean;
  model: string | null;
  reason: string | null;
  limits: { maxInputChars: number; maxNodes: number; maxDepth: number; maxChunks: number };
}

interface Session {
  key: number;
  mode: 'insert' | 'edit';
  initial: TreeDiagramData;
  editor: TreeDiagramOpenDetail['editor'];
  getPos?: () => number | undefined;
  range?: { from: number; to: number };
  selectionText: string;
}

const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
const faNumber = (n: number) => n.toLocaleString('fa-IR');

function editorSelectionText(editor: TreeDiagramOpenDetail['editor']): string {
  try {
    const { from, to } = editor.state.selection;
    if (from === to) return '';
    return editor.state.doc.textBetween(from, to, ' ', ' ').slice(0, 20_000);
  } catch {
    return '';
  }
}

/* ── small presentational primitives ─────────────────────────────────── */

function TreeIconButton({
  title,
  onClick,
  disabled,
  active,
  children,
  tone = 'default',
}: {
  title: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
  children: ReactNode;
  tone?: 'default' | 'danger';
}) {
  return (
    <button
      type="button"
      className={`pn-tree-iconbtn${active ? ' is-active' : ''}${tone === 'danger' ? ' is-danger' : ''}`}
      title={title}
      aria-label={title}
      aria-pressed={active || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      {children}
    </button>
  );
}

function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <section className="pn-tree-section">
      <div className="pn-tree-section-head">
        <h3>{title}</h3>
        {hint && <span>{hint}</span>}
      </div>
      {children}
    </section>
  );
}

function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  const pickerValue = /^#[0-9a-f]{6}$/i.test(draft) ? draft : /^#[0-9a-f]{3}$/i.test(draft) ? draft : '#ffffff';
  const commit = () => {
    const next = draft.trim();
    if (next && next !== value) onChange(next);
    else if (!next) setDraft(value);
  };
  return (
    <div className="pn-tree-color-field">
      <span className="pn-tree-field-label">{label}</span>
      <div className="pn-tree-color-controls">
        <input
          type="color"
          value={pickerValue}
          aria-label={`${label} — انتخاب رنگ`}
          onChange={(e) => { setDraft(e.target.value); onChange(e.target.value); }}
        />
        <input
          dir="ltr"
          className="pn-tree-color-text"
          value={draft}
          aria-label={label}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); commit(); (e.currentTarget as HTMLInputElement).blur(); }
          }}
        />
      </div>
    </div>
  );
}

function RangeField({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="pn-tree-range-field">
      <span className="pn-tree-field-label">
        {label}
        <b>{faNumber(value)}{suffix ? ` ${suffix}` : ''}</b>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

function TabButton({ active, onClick, children, count }: { active: boolean; onClick: () => void; children: ReactNode; count?: number }) {
  return (
    <button type="button" role="tab" aria-selected={active} className={`pn-tree-tab${active ? ' is-active' : ''}`} onClick={onClick}>
      {children}
      {count !== undefined && <span className="pn-tree-tab-count">{faNumber(count)}</span>}
    </button>
  );
}

function PresetCard({ preset, active, onClick }: { preset: (typeof TREE_PRESETS)[number]; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      className={`pn-tree-preset${active ? ' is-active' : ''}`}
      onClick={onClick}
      title={preset.description}
    >
      <span className={`pn-tree-preset-swatch is-${preset.id}`} aria-hidden="true">
        <i /><i /><i />
      </span>
      <b>{preset.label}</b>
      <small>{preset.description}</small>
      {active && <CheckIcon className="pn-tree-preset-check" />}
    </button>
  );
}

/* ── the modal ────────────────────────────────────────────────────────── */

export function TreeDiagramBuilderModal({
  initial,
  mode,
  selectionText,
  onClose,
  onSave,
}: {
  initial: TreeDiagramData;
  mode: 'insert' | 'edit';
  selectionText: string;
  onClose: () => void;
  onSave: (data: TreeDiagramData) => void;
}) {
  const [data, setData] = useState<TreeDiagramData>(() => normalizeTreeDiagram(initial));
  const [selectedId, setSelectedId] = useState<string>(() => data.root.id);
  const [tab, setTab] = useState<BuilderTab>('node');
  const [historyTick, setHistoryTick] = useState(0);
  const [search, setSearch] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<TreeNode | null>(null);
  const [labelDraft, setLabelDraft] = useState('');
  const [camera, setCamera] = useState<Camera>(() => ({
    zoom: normalizeTreeDiagram(initial).view.zoom,
    panX: normalizeTreeDiagram(initial).view.panX,
    panY: normalizeTreeDiagram(initial).view.panY,
  }));
  const [aiSource, setAiSource] = useState(selectionText);
  const [aiLanguage, setAiLanguage] = useState<'auto' | 'fa' | 'en'>('auto');
  const [aiInstruction, setAiInstruction] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiError, setAiError] = useState('');
  const [aiInfo, setAiInfo] = useState<AiCapabilities | null>(null);
  const [aiMeta, setAiMeta] = useState<{ provider?: string; model?: string | null; chunked?: boolean; warnings?: string[] } | null>(null);

  const stageRef = useRef<HTMLDivElement>(null);
  const labelRef = useRef<HTMLInputElement>(null);
  const historyRef = useRef<{ past: TreeDiagramData[]; future: TreeDiagramData[] }>({ past: [], future: [] });
  const mergeRef = useRef<{ key: string; at: number } | null>(null);
  const dragRef = useRef<{ active: boolean; x: number; y: number } | null>(null);
  const initialSerialized = useRef(JSON.stringify(normalizeTreeDiagram(initial)));

  const selected = useMemo(() => treeFindNode(data.root, selectedId) ?? data.root, [data, selectedId]);
  const selectedParent = useMemo(() => treeFindParent(data.root, selected.id), [data.root, selected.id]);
  const count = useMemo(() => treeCount(data.root), [data.root]);
  const levels = useMemo(() => treeDepth(data.root) + 1, [data.root]);
  const path = useMemo(() => treePath(data.root, selected.id), [data.root, selected.id]);

  useEffect(() => setLabelDraft(selected.label), [selected.id, selected.label]);

  useEffect(() => {
    initialSerialized.current = JSON.stringify(normalizeTreeDiagram(initial));
  }, [initial]);

  const pushTick = useCallback(() => setHistoryTick((n) => n + 1), []);

  /** Apply an immutable document update. `mergeKey` coalesces continuous
   *  slider/text edits into one undo step; everything else is atomic. */
  const apply = useCallback((next: TreeDiagramData | ((prev: TreeDiagramData) => TreeDiagramData), mergeKey?: string) => {
    setData((prev) => {
      const value = typeof next === 'function' ? next(prev) : next;
      if (value === prev) return prev;
      const now = Date.now();
      const merged = !!mergeKey && mergeRef.current?.key === mergeKey && now - mergeRef.current.at < 900;
      if (!merged) {
        historyRef.current.past.push(prev);
        if (historyRef.current.past.length > 80) historyRef.current.past.shift();
        historyRef.current.future = [];
      }
      mergeRef.current = mergeKey ? { key: mergeKey, at: now } : null;
      return value;
    });
    pushTick();
  }, [pushTick]);

  const undo = useCallback(() => {
    setData((prev) => {
      const previous = historyRef.current.past.pop();
      if (!previous) return prev;
      historyRef.current.future.push(prev);
      mergeRef.current = null;
      return previous;
    });
    pushTick();
  }, [pushTick]);

  const redo = useCallback(() => {
    setData((prev) => {
      const next = historyRef.current.future.pop();
      if (!next) return prev;
      historyRef.current.past.push(prev);
      mergeRef.current = null;
      return next;
    });
    pushTick();
  }, [pushTick]);

  const canUndo = historyRef.current.past.length > 0;
  const canRedo = historyRef.current.future.length > 0;
  void historyTick;

  const rendered = useMemo(
    () => renderTreeDiagramSvg(data, { interactive: true, selectedId: selected.id }),
    [data, selected.id],
  );

  /* fit the diagram into the available stage once (and on explicit request) */
  const fitView = useCallback(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const width = Math.max(120, stage.clientWidth - 32);
    const height = Math.max(120, stage.clientHeight - 32);
    const zoom = clamp(Math.min(width / rendered.naturalWidth, height / rendered.naturalHeight), TREE_LIMITS.minZoom, 1.35);
    setCamera({ zoom, panX: 0, panY: 0 });
  }, [rendered.naturalHeight, rendered.naturalWidth]);

  useEffect(() => {
    const id = window.requestAnimationFrame(() => fitView());
    return () => window.cancelAnimationFrame(id);
    // Intentionally only on mount/session: later data edits must not yank the
    // user's camera. `fitView` itself is available as an explicit action.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* native wheel listener so preventDefault is allowed (React's synthetic
     wheel handler is passive on some browsers) */
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const onWheel = (e: WheelEvent) => {
      if (!(e.target as HTMLElement)?.closest('.pn-tree-stage-inner')) return;
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setCamera((prev) => ({ ...prev, zoom: clamp(prev.zoom * factor, TREE_LIMITS.minZoom, TREE_LIMITS.maxZoom) }));
    };
    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => stage.removeEventListener('wheel', onWheel);
  }, []);

  /* keyboard: undo/redo/escape + tree-list navigation shortcuts */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const typing = !!target?.closest('input,textarea,select,[contenteditable="true"]');
      if (target instanceof HTMLOptionElement || target?.closest('.pn-compact-search[data-open=true]')) return;
      if (e.key === 'Escape' && !aiBusy) {
        e.preventDefault();
        if (deleteTarget) setDeleteTarget(null);
        else onClose();
      }
      if (typing) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !e.shiftKey) { e.preventDefault(); undo(); }
      else if (mod && (e.key.toLowerCase() === 'y' || (e.key.toLowerCase() === 'z' && e.shiftKey))) { e.preventDefault(); redo(); }
      else if (e.key === 'F2' && selected) { e.preventDefault(); labelRef.current?.focus(); labelRef.current?.select(); }
      else if (e.key === 'Insert' && selected) { e.preventDefault(); addChild(); }
      else if (e.key === 'Delete' && selected && selected.id !== data.root.id) { e.preventDefault(); setDeleteTarget(selected); }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  useEffect(() => {
    let cancelled = false;
    treeApi.capabilities()
      .then((cap) => { if (!cancelled) setAiInfo(cap); })
      .catch((error) => {
        if (!cancelled) {
          setAiInfo(null);
          setAiError(error instanceof Error ? error.message : 'وضعیت هوش مصنوعی دریافت نشد.');
        }
      });
    return () => { cancelled = true; };
  }, []);

  const addChild = useCallback(() => {
    const result = treeAddChild(data, selected.id);
    if (result.error) return;
    apply(result.data);
    if (result.nodeId) setSelectedId(result.nodeId);
    setTab('node');
    requestAnimationFrame(() => labelRef.current?.select());
  }, [apply, data, selected.id]);

  const addSibling = useCallback(() => {
    const result = treeAddSibling(data, selected.id);
    if (result.error) return;
    apply(result.data);
    if (result.nodeId) setSelectedId(result.nodeId);
    setTab('node');
    requestAnimationFrame(() => labelRef.current?.select());
  }, [apply, data, selected.id]);

  const duplicate = useCallback(() => {
    const result = treeDuplicateNode(data, selected.id);
    if (result.error) return;
    apply(result.data);
    if (result.nodeId) setSelectedId(result.nodeId);
  }, [apply, data, selected.id]);

  const confirmDelete = useCallback(() => {
    if (!deleteTarget) return;
    const parent = treeFindParent(data.root, deleteTarget.id);
    const result = treeDeleteNode(data, deleteTarget.id);
    if (!result.error) {
      apply(result.data);
      setSelectedId(parent?.id ?? data.root.id);
    }
    setDeleteTarget(null);
  }, [apply, data.root, deleteTarget]);

  const commitLabel = useCallback(() => {
    if (labelDraft.trim() && labelDraft !== selected.label) apply(treeRenameNode(data, selected.id, labelDraft));
  }, [apply, data, labelDraft, selected.id, selected.label]);

  const selectRow = useCallback((id: string, expand = false) => {
    if (expand) {
      const chain = treePath(data.root, id).slice(0, -1);
      let next = data;
      for (const ancestor of chain) if (ancestor.collapsed) next = treeToggleCollapse(next, ancestor.id);
      if (next !== data) apply(next, `expand:${id}`);
    }
    setSelectedId(id);
  }, [apply, data]);

  const generate = useCallback(async () => {
    const text = aiSource.trim();
    if (text.length < 10) { setAiError('برای تولید خودکار، متن منبع را وارد کنید (حداقل ۱۰ نویسه).'); return; }
    setAiBusy(true);
    setAiError('');
    setAiMeta(null);
    try {
      const result = await treeApi.generate({
        text,
        language: aiLanguage,
        instruction: aiInstruction.trim() || undefined,
        // keep a little headroom below the server cap so manual refinements fit
        maxNodes: Math.min(120, TREE_LIMITS.maxNodes - 10),
      });
      const validation = validateTreeDiagram(result.data);
      if (!validation.ok) {
        setAiError(`پاسخ هوش مصنوعی ساختار معتبری نداشت: ${validation.errors.slice(0, 2).join(' ')}`);
        return;
      }
      let next = normalizeTreeDiagram(result.data);
      next = treeSetMeta(next, {
        source: 'ai',
        aiGenerated: true,
        provider: result.meta.provider,
        model: result.meta.model ?? undefined,
        chunked: result.meta.chunked,
        warnings: result.meta.warnings,
        createdAt: new Date().toISOString(),
      });
      apply(next);
      setSelectedId(next.root.id);
      setTab('structure');
      setAiMeta({
        provider: result.meta.provider,
        model: result.meta.model,
        chunked: result.meta.chunked,
        warnings: result.meta.warnings,
      });
      /* frame the newly generated tree */
      requestAnimationFrame(() => {
        const stage = stageRef.current;
        if (!stage) return;
        const width = Math.max(120, stage.clientWidth - 32);
        const height = Math.max(120, stage.clientHeight - 32);
        const svg = renderTreeDiagramSvg(next);
        setCamera({
          zoom: clamp(Math.min(width / svg.naturalWidth, height / svg.naturalHeight), TREE_LIMITS.minZoom, 1.25),
          panX: 0,
          panY: 0,
        });
      });
    } catch (error) {
      setAiError(error instanceof Error ? error.message : 'تولید نمودار انجام نشد.');
    } finally {
      setAiBusy(false);
    }
  }, [aiInstruction, aiLanguage, aiSource, apply]);

  const handleSave = useCallback(() => {
    let next = data;
    /* a label typed but not blurred is still part of what the user sees */
    if (labelDraft.trim() && labelDraft !== selected.label) next = treeRenameNode(next, selected.id, labelDraft);
    next = treeSetView(next, { ...camera, fit: 'manual' });
    onSave(normalizeTreeDiagram(next));
  }, [camera, data, labelDraft, onSave, selected.id, selected.label]);

  const changed = useMemo(() => JSON.stringify(data) !== initialSerialized.current, [data]);

  /* search/list rows */
  const allRows = useMemo(() => flattenTree(data.root, { includeCollapsedChildren: true }), [data.root]);
  const visibleRows = useMemo(() => {
    if (!search.trim()) return flattenTree(data.root);
    const needle = search.trim().toLowerCase();
    return allRows.filter((row) => row.node.label.toLowerCase().includes(needle));
  }, [allRows, data.root, search]);
  const selectedRowIndex = visibleRows.findIndex((r) => r.node.id === selected.id);

  const moveSelectionBy = (delta: number) => {
    if (!visibleRows.length) return;
    const index = selectedRowIndex < 0 ? (delta > 0 ? 0 : visibleRows.length - 1) : clamp(selectedRowIndex + delta, 0, visibleRows.length - 1);
    setSelectedId(visibleRows[index].node.id);
  };

  const onTreeListKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); moveSelectionBy(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); moveSelectionBy(-1); }
    else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      if (selected.children.length) apply(treeToggleCollapse(data, selected.id), `toggle:${selected.id}`);
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      if (selected.collapsed) apply(treeToggleCollapse(data, selected.id), `toggle:${selected.id}`);
    } else if (e.key === 'Home') { e.preventDefault(); moveSelectionBy(-visibleRows.length); }
    else if (e.key === 'End') { e.preventDefault(); moveSelectionBy(visibleRows.length); }
  };

  const stylePatch = (patch: TreeGlobalStyleInput, mergeKey: string) => apply((prev) => treeSetStyle(prev, patch), mergeKey);
  const nodeStylePatch = (patch: Partial<TreeNodeStyle>, mergeKey: string) => apply((prev) => treeSetNodeStyle(prev, selected.id, { ...treeFindNode(prev.root, selected.id)?.style, ...patch }), mergeKey);

  const dialog = (
    <div
      className="pn-tree-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'insert' ? 'درج نمودار درختی' : 'ویرایش نمودار درختی'}
      onMouseDown={(e) => { if (e.target === e.currentTarget && !aiBusy) onClose(); }}
    >
      <div className="pn-tree-dialog" dir="rtl" onMouseDown={(e) => e.stopPropagation()}>
        <header className="pn-tree-header">
          <div className="pn-tree-header-title">
            <span className="pn-tree-header-icon"><FolderTreeIcon /></span>
            <div>
              <h2>{mode === 'insert' ? 'درج نمودار درختی' : 'ویرایش نمودار درختی'}</h2>
              <p>{treeDiagramSummary(data)}</p>
            </div>
          </div>
          <div className="pn-tree-header-actions">
            <span className={`pn-tree-saved-state${changed ? ' is-changed' : ''}`}>
              {changed ? 'تغییرات ذخیره‌نشده' : 'بدون تغییر'}
            </span>
            <TreeIconButton title="بستن بدون درج" onClick={onClose} disabled={aiBusy}><CloseIcon /></TreeIconButton>
            <Button size="sm" variant="secondary" onClick={onClose} disabled={aiBusy}>انصراف</Button>
            <Button size="sm" onClick={handleSave} disabled={aiBusy}>
              {mode === 'insert' ? 'درج در صفحه' : 'ذخیرهٔ تغییرات'}
            </Button>
          </div>
        </header>

        <div className="pn-tree-workspace">
          <main className="pn-tree-main">
            <div className="pn-tree-toolbar" role="toolbar" aria-label="ابزارهای نمودار">
              <div className="pn-tree-tool-group">
                <TreeIconButton title="واگرد" onClick={undo} disabled={!canUndo}><UndoLeftIcon /></TreeIconButton>
                <TreeIconButton title="جلوگیری از واگرد" onClick={redo} disabled={!canRedo}><UndoRightIcon /></TreeIconButton>
              </div>
              <div className="pn-tree-tool-group">
                <TreeIconButton title="افزودن فرزند (Insert)" onClick={addChild}><AddIcon /></TreeIconButton>
                <TreeIconButton title="افزودن گرهٔ خواهر" onClick={addSibling} disabled={!selectedParent}><ArrowToDownRightIcon /></TreeIconButton>
                <TreeIconButton title="تکثیر زیردرخت" onClick={duplicate}><CopyIcon /></TreeIconButton>
                <TreeIconButton title="حذف گره با تأیید" onClick={() => setDeleteTarget(selected)} disabled={selected.id === data.root.id} tone="danger"><TrashBinMinimalisticIcon /></TreeIconButton>
              </div>
              <div className="pn-tree-tool-group">
                <TreeIconButton
                  title={selected.collapsed ? 'بازکردن شاخه' : 'جمع‌کردن شاخه'}
                  onClick={() => apply(treeToggleCollapse(data, selected.id), `toggle:${selected.id}`)}
                  disabled={!selected.children.length}
                  active={selected.collapsed}
                >
                  {selected.collapsed ? <AltArrowLeftIcon /> : <AltArrowDownIcon />}
                </TreeIconButton>
                <TreeIconButton title="جابه‌جایی گره به قبل" onClick={() => apply(treeMoveSibling(data, selected.id, -1))} disabled={!selectedParent}><ArrowRightIcon /></TreeIconButton>
                <TreeIconButton title="جابه‌جایی گره به بعد" onClick={() => apply(treeMoveSibling(data, selected.id, 1))} disabled={!selectedParent}><ArrowLeftIcon /></TreeIconButton>
              </div>
              <div className="pn-tree-tool-spacer" />
              <div className="pn-tree-tool-group pn-tree-zoom-tools">
                <TreeIconButton title="کوچک‌نمایی" onClick={() => setCamera((p) => ({ ...p, zoom: clamp(p.zoom / 1.16, TREE_LIMITS.minZoom, TREE_LIMITS.maxZoom) }))}><MagnifierZoomOutIcon /></TreeIconButton>
                <span className="pn-tree-zoom-label" aria-live="polite">{faNumber(Math.round(camera.zoom * 100))}٪</span>
                <TreeIconButton title="بزرگ‌نمایی" onClick={() => setCamera((p) => ({ ...p, zoom: clamp(p.zoom * 1.16, TREE_LIMITS.minZoom, TREE_LIMITS.maxZoom) }))}><MagnifierZoomInIcon /></TreeIconButton>
                <TreeIconButton title="تناسب با صفحه" onClick={fitView}><MaximizeSquare2Icon /></TreeIconButton>
                <TreeIconButton title="بازنشانی نما" onClick={() => setCamera({ zoom: 1, panX: 0, panY: 0 })}><RestartIcon /></TreeIconButton>
              </div>
            </div>

            <div
              ref={stageRef}
              className="pn-tree-stage"
              aria-label="پیش‌نمایش نمودار. با کشیدن فضای خالی جابه‌جا کنید و برای بزرگ‌نمایی از چرخ ماوس استفاده کنید."
              onClick={(e) => {
                const nodeEl = (e.target as HTMLElement).closest('[data-tree-node]') as HTMLElement | null;
                if (nodeEl?.dataset.treeNode) selectRow(nodeEl.dataset.treeNode, true);
              }}
              onDoubleClick={(e) => {
                const nodeEl = (e.target as HTMLElement).closest('[data-tree-node]') as HTMLElement | null;
                if (!nodeEl?.dataset.treeNode) return;
                selectRow(nodeEl.dataset.treeNode, true);
                setTab('node');
                requestAnimationFrame(() => { labelRef.current?.focus(); labelRef.current?.select(); });
              }}
              onPointerDown={(e) => {
                if ((e.target as HTMLElement).closest('[data-tree-node]')) return;
                if (e.button !== 0) return;
                dragRef.current = { active: true, x: e.clientX, y: e.clientY };
                (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
                (e.currentTarget as HTMLElement).classList.add('is-panning');
              }}
              onPointerMove={(e) => {
                const drag = dragRef.current;
                if (!drag?.active) return;
                const dx = e.clientX - drag.x;
                const dy = e.clientY - drag.y;
                drag.x = e.clientX;
                drag.y = e.clientY;
                setCamera((prev) => ({ ...prev, panX: prev.panX + dx, panY: prev.panY + dy }));
              }}
              onPointerUp={(e) => {
                if (dragRef.current) dragRef.current = null;
                (e.currentTarget as HTMLElement).classList.remove('is-panning');
              }}
              onPointerCancel={() => { dragRef.current = null; stageRef.current?.classList.remove('is-panning'); }}
            >
              <div
                className="pn-tree-stage-inner"
                style={{
                  width: rendered.width,
                  height: rendered.height,
                  transform: `translate(${camera.panX}px, ${camera.panY}px) scale(${camera.zoom})`,
                }}
                dangerouslySetInnerHTML={{ __html: rendered.svg }}
              />
              <div className="pn-tree-stage-badge" aria-hidden="true">
                <MoveIcon /> جابه‌جایی با کشیدن
              </div>
            </div>

            <div className="pn-tree-statusbar">
              <span><b>{faNumber(count)}</b> گره</span>
              <span><b>{faNumber(levels)}</b> سطح</span>
              <span>جهت: {data.layout.direction === 'vertical' ? 'بالا به پایین' : 'افقی'} · {data.layout.orientation === 'rtl' ? 'راست‌به‌چپ' : 'چپ‌به‌راست'}</span>
              {selected && <span className="pn-tree-status-selected">انتخاب: <b>{selected.label}</b></span>}
            </div>
          </main>

          <aside className="pn-tree-sidebar" dir="rtl">
            <div className="pn-tree-tabs" role="tablist" aria-label="بخش‌های ویرایش نمودار">
              <TabButton active={tab === 'node'} onClick={() => setTab('node')}>گره</TabButton>
              <TabButton active={tab === 'layout'} onClick={() => setTab('layout')}>چیدمان</TabButton>
              <TabButton active={tab === 'style'} onClick={() => setTab('style')}>ظاهر</TabButton>
              <TabButton active={tab === 'structure'} onClick={() => setTab('structure')}>ساختار</TabButton>
              <TabButton active={tab === 'ai'} onClick={() => setTab('ai')}>AI</TabButton>
            </div>

            <div className="pn-tree-sidebar-body">
              {tab === 'node' && (
                <>
                  <Section title="متن گره" hint="برچسب فقط در مدل داده ذخیره می‌شود">
                    <input
                      ref={labelRef}
                      className="pn-tree-label-input"
                      value={labelDraft}
                      maxLength={TREE_LIMITS.maxLabel}
                      aria-label="برچسب گره"
                      onChange={(e) => setLabelDraft(e.target.value)}
                      onBlur={commitLabel}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') { e.preventDefault(); commitLabel(); (e.currentTarget as HTMLInputElement).blur(); }
                      }}
                    />
                    <div className="pn-tree-path" title="مسیر گره">
                      {path.map((n, i) => (
                        <span key={n.id}>
                          {i > 0 && <AltArrowLeftIcon />}
                          <button type="button" onClick={() => setSelectedId(n.id)}>{n.label}</button>
                        </span>
                      ))}
                    </div>
                    <div className="pn-tree-node-actions">
                      <Button size="sm" variant="secondary" onClick={addChild}><AddIcon className="h-4 w-4" /> فرزند</Button>
                      <Button size="sm" variant="secondary" onClick={addSibling} disabled={!selectedParent}><ArrowToDownRightIcon className="h-4 w-4" /> خواهر</Button>
                      <Button size="sm" variant="secondary" onClick={duplicate}><CopyIcon className="h-4 w-4" /> تکثیر</Button>
                      <Button size="sm" variant="danger" onClick={() => setDeleteTarget(selected)} disabled={selected.id === data.root.id}><TrashBinMinimalisticIcon className="h-4 w-4" /> حذف</Button>
                    </div>
                  </Section>

                  {selectedParent && (
                    <Section title="انتقال زیردرخت" hint="جابه‌جایی به والد دیگر، بدون ساختن چرخه">
                      <label className="pn-tree-field-label" htmlFor="tree-parent-select">والد جدید</label>
                      <Dropdown
                        id="tree-parent-select"
                        className="pn-tree-select"
                        value={selectedParent.id}
                        onChange={(e) => {
                          if (e.target.value === selectedParent.id) return;
                          const result = treeReparent(data, selected.id, e.target.value);
                          if (!result.error) apply(result.data);
                        }}
                      >
                        {allRows
                          .filter((row) => row.node.id !== selected.id && !treeDescendantIds(selected).includes(row.node.id))
                          .map((row) => <option key={row.node.id} value={row.node.id}>{'— '.repeat(row.depth)}{row.node.label}</option>)}
                      </Dropdown>
                      <p className="pn-tree-fineprint">انتقال با حفظ کل زیردرخت انجام می‌شود؛ گره نمی‌تواند زیرمجموعهٔ خودش شود.</p>
                    </Section>
                  )}

                  <Section title="جمع‌شدن شاخه" hint="در خروجی و PDF هم اعمال می‌شود">
                    <label className="pn-tree-check">
                      <input
                        type="checkbox"
                        checked={selected.collapsed}
                        disabled={!selected.children.length}
                        onChange={() => apply(treeToggleCollapse(data, selected.id), `toggle:${selected.id}`)}
                      />
                      <span>فرزندان این گره جمع شوند {selected.children.length ? `(${faNumber(selected.children.length)} فرزند)` : ''}</span>
                    </label>
                  </Section>

                  <Section title="استایل این گره" hint="فقط روی همین گره اعمال می‌شود">
                    <div className="pn-tree-grid2">
                      <ColorField label="پس‌زمینه" value={selected.style?.background ?? data.style.background} onChange={(v) => nodeStylePatch({ background: v }, `node.bg:${selected.id}`)} />
                      <ColorField label="متن" value={selected.style?.textColor ?? data.style.textColor} onChange={(v) => nodeStylePatch({ textColor: v }, `node.text:${selected.id}`)} />
                      <ColorField label="حاشیه" value={selected.style?.borderColor ?? data.style.borderColor} onChange={(v) => nodeStylePatch({ borderColor: v }, `node.border:${selected.id}`)} />
                      <label className="pn-tree-inline-select">
                        <span className="pn-tree-field-label">شکل</span>
                        <Dropdown
                          value={selected.style?.shape ?? data.style.shape}
                          onChange={(e) => nodeStylePatch({ shape: e.target.value as TreeNodeShape }, `node.shape:${selected.id}`)}
                        >
                          <option value="rounded">گرد</option>
                          <option value="rect">مستطیل</option>
                          <option value="pill">قرصی</option>
                          <option value="ellipse">بیضی</option>
                          <option value="diamond">لوزی</option>
                          <option value="hexagon">شش‌ضلعی</option>
                        </Dropdown>
                      </label>
                    </div>
                    <div className="pn-tree-node-actions">
                      <Button size="sm" variant="ghost" onClick={() => apply(treeSetNodeStyle(data, selected.id, null))}>پاک‌کردن استایل گره</Button>
                    </div>
                  </Section>
                </>
              )}

              {tab === 'layout' && (
                <>
                  <Section title="جهت نمودار" hint="چیدمان در همهٔ نماها بازمحاسبه می‌شود">
                    <div className="pn-tree-segmented" role="group" aria-label="جهت چیدمان">
                      {(['vertical', 'horizontal'] as TreeDirection[]).map((direction) => (
                        <button
                          key={direction}
                          type="button"
                          className={data.layout.direction === direction ? 'is-active' : ''}
                          onClick={() => apply(treeSetLayout(data, { direction }))}
                        >
                          {direction === 'vertical' ? 'بالا به پایین' : 'افقی'}
                        </button>
                      ))}
                    </div>
                    <div className="pn-tree-segmented" role="group" aria-label="جهت متن">
                      {(['rtl', 'ltr'] as TreeOrientation[]).map((orientation) => (
                        <button
                          key={orientation}
                          type="button"
                          className={data.layout.orientation === orientation ? 'is-active' : ''}
                          onClick={() => apply(treeSetLayout(data, { orientation }))}
                        >
                          {orientation === 'rtl' ? 'راست‌به‌چپ' : 'چپ‌به‌راست'}
                        </button>
                      ))}
                    </div>
                  </Section>
                  <Section title="فاصله‌ها" hint="برای درخت‌های بزرگ، فاصلهٔ کمتر نمودار جمع‌وجورتری می‌سازد">
                    <RangeField label="فاصلهٔ افقی" value={data.layout.gapX} min={8} max={90} suffix="px" onChange={(v) => apply(treeSetLayout(data, { gapX: v }), 'layout.gapX')} />
                    <RangeField label="فاصلهٔ عمودی" value={data.layout.gapY} min={16} max={120} suffix="px" onChange={(v) => apply(treeSetLayout(data, { gapY: v }), 'layout.gapY')} />
                    <RangeField label="حداکثر عرض گره" value={data.layout.maxNodeWidth} min={140} max={TREE_LIMITS.maxNodeWidth} suffix="px" onChange={(v) => apply(treeSetLayout(data, { maxNodeWidth: v }), 'layout.maxWidth')} />
                  </Section>
                  <Section title="پیش‌تنظیم‌های هماهنگ" hint="رنگ و تایپوگرافی را یکجا هماهنگ می‌کند">
                    <div className="pn-tree-presets">
                      {TREE_PRESETS.map((preset) => (
                        <PresetCard
                          key={preset.id}
                          preset={preset}
                          active={false}
                          onClick={() => apply(applyTreePreset(data, preset.id))}
                        />
                      ))}
                    </div>
                  </Section>
                  <Section title="جمع‌کردن همه">
                    <div className="pn-tree-node-actions">
                      <Button size="sm" variant="secondary" onClick={() => apply(treeSetCollapsed(data, true))}>جمع‌کردن همه</Button>
                      <Button size="sm" variant="secondary" onClick={() => apply(treeSetCollapsed(data, false))}>بازکردن همه</Button>
                    </div>
                  </Section>
                </>
              )}

              {tab === 'style' && (
                <>
                  <Section title="رنگ‌ها">
                    <div className="pn-tree-grid2">
                      <ColorField label="پس‌زمینهٔ گره" value={data.style.background} onChange={(v) => stylePatch({ background: v }, 'style.bg')} />
                      <ColorField label="متن" value={data.style.textColor} onChange={(v) => stylePatch({ textColor: v }, 'style.text')} />
                      <ColorField label="حاشیه" value={data.style.borderColor} onChange={(v) => stylePatch({ borderColor: v }, 'style.border')} />
                      <ColorField label="خط اتصال" value={data.style.connectorColor} onChange={(v) => stylePatch({ connectorColor: v }, 'style.connector')} />
                    </div>
                  </Section>
                  <Section title="اندازه‌ها">
                    <RangeField label="ضخامت حاشیه" value={data.style.borderWidth} min={0} max={8} step={0.5} suffix="px" onChange={(v) => stylePatch({ borderWidth: v }, 'style.borderWidth')} />
                    <RangeField label="گوشه‌های گرد" value={data.style.radius} min={0} max={48} suffix="px" onChange={(v) => stylePatch({ radius: v }, 'style.radius')} />
                    <RangeField label="اندازهٔ قلم" value={data.style.fontSize} min={9} max={30} suffix="px" onChange={(v) => stylePatch({ fontSize: v }, 'style.fontSize')} />
                    <RangeField label="فاصلهٔ داخلی افقی" value={data.style.paddingX} min={4} max={34} suffix="px" onChange={(v) => stylePatch({ paddingX: v }, 'style.paddingX')} />
                    <RangeField label="فاصلهٔ داخلی عمودی" value={data.style.paddingY} min={3} max={26} suffix="px" onChange={(v) => stylePatch({ paddingY: v }, 'style.paddingY')} />
                    <RangeField label="ضخامت خط" value={data.style.connectorWidth} min={0.5} max={8} step={0.5} suffix="px" onChange={(v) => stylePatch({ connectorWidth: v }, 'style.connectorWidth')} />
                  </Section>
                  <Section title="تایپوگرافی و شکل">
                    <label className="pn-tree-inline-select">
                      <span className="pn-tree-field-label">قلم</span>
                      <Dropdown value={data.style.fontFamily} onChange={(e) => stylePatch({ fontFamily: e.target.value }, 'style.fontFamily')}>
                        <option value="Sahel">ساحل</option>
                        <option value="Vazirmatn">وزیرمتن</option>
                        <option value="Tahoma">Tahoma</option>
                        <option value="Arial">Arial</option>
                      </Dropdown>
                    </label>
                    <label className="pn-tree-inline-select">
                      <span className="pn-tree-field-label">شکل گره</span>
                      <Dropdown value={data.style.shape} onChange={(e) => stylePatch({ shape: e.target.value as TreeNodeShape }, 'style.shape')}>
                        <option value="rounded">گرد</option>
                        <option value="rect">مستطیل</option>
                        <option value="pill">قرصی</option>
                        <option value="ellipse">بیضی</option>
                        <option value="diamond">لوزی</option>
                        <option value="hexagon">شش‌ضلعی</option>
                      </Dropdown>
                    </label>
                    <label className="pn-tree-inline-select">
                      <span className="pn-tree-field-label">سبک خط اتصال</span>
                      <Dropdown value={data.style.connectorStyle} onChange={(e) => stylePatch({ connectorStyle: e.target.value as 'solid' | 'dashed' | 'dotted' }, 'style.connectorStyle')}>
                        <option value="solid">پیوسته</option>
                        <option value="dashed">خط‌چین</option>
                        <option value="dotted">نقطه‌چین</option>
                      </Dropdown>
                    </label>
                    <label className="pn-tree-check">
                      <input type="checkbox" checked={data.style.bold} onChange={(e) => stylePatch({ bold: e.target.checked }, 'style.bold')} />
                      <span>متن گره‌ها ضخیم باشد</span>
                    </label>
                  </Section>
                </>
              )}

              {tab === 'structure' && (
                <>
                  <Section title="پیمایش ساختار" hint="با کلیدهای جهت‌دار حرکت کنید؛ F2 تغییر نام، Insert فرزند">
                    <div className="pn-tree-search">
                      <MagnifierIcon aria-hidden="true" />
                      <CompactSearch
                        onClear={() => setSearch('')}
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder="جست‌وجوی گره…"
                        aria-label="جست‌وجوی گره"
                      />
                    </div>
                    <div
                      className="pn-tree-list"
                      role="tree"
                      aria-label="ساختار درخت"
                      onKeyDown={onTreeListKeyDown}
                    >
                      {visibleRows.map((row) => {
                        const active = row.node.id === selected.id;
                        const hasChildren = row.node.children.length > 0;
                        const expanded = !row.node.collapsed;
                        return (
                          <div
                            key={row.node.id}
                            role="treeitem"
                            aria-level={row.depth + 1}
                            aria-expanded={hasChildren ? expanded : undefined}
                            aria-selected={active}
                            tabIndex={active ? 0 : -1}
                            className={`pn-tree-row${active ? ' is-active' : ''}${row.hidden ? ' is-hidden-node' : ''}`}
                            style={{ paddingInlineStart: 8 + row.depth * 16 }}
                            onClick={() => selectRow(row.node.id, true)}
                            onDoubleClick={() => { setSelectedId(row.node.id); setTab('node'); requestAnimationFrame(() => labelRef.current?.focus()); }}
                          >
                            <button
                              type="button"
                              className={`pn-tree-row-chevron${hasChildren ? '' : ' is-empty'}`}
                              aria-label={expanded ? 'جمع‌کردن' : 'بازکردن'}
                              tabIndex={-1}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (hasChildren) apply(treeToggleCollapse(data, row.node.id), `toggle:${row.node.id}`);
                              }}
                            >
                              {hasChildren ? (expanded ? <AltArrowDownIcon /> : <AltArrowLeftIcon />) : null}
                            </button>
                            <span className="pn-tree-row-dot" aria-hidden="true" />
                            <span className="pn-tree-row-label">{row.node.label}</span>
                            {row.node.id === data.root.id && <span className="pn-tree-row-tag">ریشه</span>}
                            {row.node.collapsed && hasChildren && <span className="pn-tree-row-tag">{faNumber(row.node.children.length)}+</span>}
                          </div>
                        );
                      })}
                      {!visibleRows.length && <p className="pn-tree-empty">گره‌ای با این جست‌وجو پیدا نشد.</p>}
                    </div>
                  </Section>
                  <Section title="آمار و کنترل">
                    <div className="pn-tree-stats">
                      <span><b>{faNumber(count)}</b> گره</span>
                      <span><b>{faNumber(levels)}</b> سطح</span>
                      <span><b>{faNumber(Math.max(0, allRows.length - visibleRows.length))}</b> نتیجهٔ پنهان</span>
                    </div>
                    <div className="pn-tree-node-actions">
                      <Button size="sm" variant="secondary" onClick={() => setSearch('')}>پاک‌کردن جست‌وجو</Button>
                    </div>
                  </Section>
                </>
              )}

              {tab === 'ai' && (
                <>
                  <Section title="تولید پیش‌نویس با هوش مصنوعی" hint="فقط از متن منبع؛ بدون ساختن یادداشت یا رابطهٔ ساختگی">
                    {aiInfo && !aiInfo.aiAvailable ? (
                      <div className="pn-tree-ai-unavailable">
                        <DangerTriangleIcon />
                        <div>
                          <b>سرویس هوش مصنوعی در دسترس نیست.</b>
                          <p>{aiInfo.reason || 'کلید یا تنظیمات مدل را در تنظیمات هوش مصنوعی بررسی کنید. نمودار دستی همچنان کامل کار می‌کند.'}</p>
                        </div>
                      </div>
                    ) : aiInfo ? (
                      <div className="pn-tree-ai-provider">
                        <StarsIcon /> <b>{aiInfo.provider}</b>
                        {aiInfo.model && <span dir="ltr">{aiInfo.model}</span>}
                        {aiInfo.usingUserKey && <span>کلید شخصی</span>}
                      </div>
                    ) : (
                      <p className="pn-tree-fineprint">در حال بررسی وضعیت سرویس…</p>
                    )}
                    {selectionText.trim() && aiSource.trim() !== selectionText.trim() && (
                      <Button size="sm" variant="secondary" onClick={() => setAiSource(selectionText.slice(0, 20_000))}>
                        درج متن انتخاب‌شده از صفحه
                      </Button>
                    )}
                    <label className="pn-tree-field-label" htmlFor="tree-ai-source">متن منبع</label>
                    <textarea
                      id="tree-ai-source"
                      className="pn-tree-textarea"
                      value={aiSource}
                      onChange={(e) => setAiSource(e.target.value)}
                      placeholder="متن درس، جزوه یا فهرست مطالب را اینجا بچسبانید…"
                      rows={8}
                      maxLength={aiInfo?.limits.maxInputChars ?? 40_000}
                    />
                    <div className="pn-tree-ai-options">
                      <label>
                        <span className="pn-tree-field-label">زبان</span>
                        <Dropdown value={aiLanguage} onChange={(e) => setAiLanguage(e.target.value as 'auto' | 'fa' | 'en')}>
                          <option value="auto">همان زبان منبع</option>
                          <option value="fa">فارسی</option>
                          <option value="en">انگلیسی</option>
                        </Dropdown>
                      </label>
                      <span className="pn-tree-char-count">{faNumber(aiSource.length)} / {faNumber(aiInfo?.limits.maxInputChars ?? 40_000)}</span>
                    </div>
                    <label className="pn-tree-field-label" htmlFor="tree-ai-instruction">راهنمای اختیاری</label>
                    <input
                      id="tree-ai-instruction"
                      className="pn-tree-label-input"
                      value={aiInstruction}
                      onChange={(e) => setAiInstruction(e.target.value)}
                      placeholder="مثلاً: فقط سرفصل‌های اصلی و دو سطح"
                      maxLength={500}
                    />
                    <Button
                      size="sm"
                      onClick={generate}
                      disabled={aiBusy || aiSource.trim().length < 10 || aiInfo?.aiAvailable === false}
                      className="mt-2 w-full"
                    >
                      {aiBusy ? <LoaderIcon className="h-4 w-4 animate-spin" /> : <StarsIcon className="h-4 w-4" />}
                      {aiBusy ? 'در حال تولید نمودار…' : 'تولید پیش‌نمایش نمودار'}
                    </Button>
                    {aiError && <div role="alert" className="pn-tree-error">{aiError}</div>}
                    {aiMeta && (
                      <div className="pn-tree-ai-result">
                        <b><CheckIcon /> پیش‌نویس آماده است.</b>
                        <p>نمودار در بوم قابل ویرایش است؛ پیش از درج، ساختار و برچسب‌ها را بازبینی کنید.</p>
                        {aiMeta.chunked && <p>متن به چند بخش تقسیم شد؛ ارتباط بخش‌ها خودکار ساخته نشده است.</p>}
                        {!!aiMeta.warnings?.length && (
                          <ul>{aiMeta.warnings.map((w, i) => <li key={i}>{w}</li>)}</ul>
                        )}
                      </div>
                    )}
                    <p className="pn-tree-fineprint">
                      تولید فقط پیش‌نویس می‌سازد. تا زمانی که «درج در صفحه» را نزنید، هیچ تغییری در یادداشت ایجاد نمی‌شود.
                    </p>
                  </Section>
                  <Section title="ایمنی و حریم خصوصی">
                    <p className="pn-tree-fineprint">
                      از تنظیمات ارائه‌دهندهٔ همین حساب استفاده می‌شود؛ کلید API هرگز به این صفحه فرستاده یا نمایش داده نمی‌شود.
                      متن منبع فقط برای همین درخواست به سرویس انتخابی شما می‌رود.
                    </p>
                  </Section>
                </>
              )}
            </div>
          </aside>
        </div>

        <footer className="pn-tree-footer">
          <div className="pn-tree-footer-hint">
            <ListVerticalIcon />
            <span>درخت واقعی با شناسه‌های پایدار؛ همهٔ ویرایش‌ها با تاریخچهٔ واگرد و ذخیرهٔ خودکار یادداشت سازگارند.</span>
          </div>
          <div className="pn-tree-footer-actions">
            <Button size="sm" variant="secondary" onClick={onClose} disabled={aiBusy}>انصراف</Button>
            <Button size="sm" onClick={handleSave} disabled={aiBusy}>
              {mode === 'insert' ? 'درج در صفحه' : 'ذخیرهٔ تغییرات'}
            </Button>
          </div>
        </footer>
      </div>

      {deleteTarget && (
        <div className="pn-tree-confirm-overlay" role="alertdialog" aria-modal="true" aria-label="تأیید حذف گره">
          <div className="pn-tree-confirm">
            <div className="pn-tree-confirm-icon"><DangerTriangleIcon /></div>
            <h3>حذف «{deleteTarget.label}»؟</h3>
            <p>
              {deleteTarget.children.length
                ? `این گره و ${faNumber(treeCount(deleteTarget) - 1)} گرهٔ زیرمجموعه حذف می‌شوند. این عمل با دکمهٔ واگرد قابل بازگشت است.`
                : 'این گره از نمودار حذف می‌شود. این عمل با دکمهٔ واگرد قابل بازگشت است.'}
            </p>
            <div className="pn-tree-confirm-actions">
              <Button size="sm" variant="secondary" onClick={() => setDeleteTarget(null)}>انصراف</Button>
              <Button size="sm" variant="danger" onClick={confirmDelete}>حذف گره</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );

  return createPortal(dialog, document.body);
}

/* ── host: listens for insert/edit requests and owns the document write ─ */

export function TreeDiagramHost() {
  const { toast } = useApp();
  const [session, setSession] = useState<Session | null>(null);
  const sessionKey = useRef(0);

  useEffect(() => {
    const onOpen = (event: Event) => {
      const detail = (event as CustomEvent<TreeDiagramOpenDetail>).detail;
      if (!detail?.editor) return;
      sessionKey.current += 1;
      let initial: TreeDiagramData;
      if (detail.mode === 'edit' && detail.node) {
        const attrs = (detail.node as { attrs?: Record<string, unknown> }).attrs ?? {};
        initial = diagramFromAttrs(attrs);
      } else {
        initial = detail.initial ? normalizeTreeDiagram(detail.initial) : createTreeDiagram();
      }
      setSession({
        key: sessionKey.current,
        mode: detail.mode,
        initial,
        editor: detail.editor,
        getPos: detail.getPos,
        range: detail.range,
        selectionText: detail.mode === 'insert' ? editorSelectionText(detail.editor) : '',
      });
    };
    document.addEventListener(TREE_DIAGRAM_OPEN_EVENT, onOpen);
    return () => document.removeEventListener(TREE_DIAGRAM_OPEN_EVENT, onOpen);
  }, []);

  const save = useCallback((next: TreeDiagramData) => {
    if (!session) return;
    const attrs = treeDiagramAttrs(next);
    try {
      if (session.mode === 'edit') {
        const pos = session.getPos?.();
        if (typeof pos !== 'number' || !session.editor.state.doc.nodeAt(pos)) {
          toast('گرهٔ نمودار در سند پیدا نشد؛ تغییرات اعمال نشد.', 'error');
          setSession(null);
          return;
        }
        const tr = session.editor.state.tr.setNodeMarkup(pos, undefined, attrs as never);
        session.editor.view.dispatch(tr);
        session.editor.chain().focus().setNodeSelection(pos).run();
        toast('نمودار درختی به‌روزرسانی شد.', 'success');
      } else {
        const chain = session.editor.chain().focus();
        if (session.range) {
          const from = clamp(session.range.from, 0, session.editor.state.doc.content.size);
          const to = clamp(session.range.to, from, session.editor.state.doc.content.size);
          chain.deleteRange({ from, to });
        }
        const ok = chain.insertContent({ type: 'treeDiagram', attrs } as never).run();
        if (!ok) toast('درج نمودار انجام نشد.', 'error');
        else toast('نمودار درختی در صفحه درج شد.', 'success');
      }
      setSession(null);
    } catch (error) {
      toast(error instanceof Error ? error.message : 'درج نمودار انجام نشد.', 'error');
    }
  }, [session, toast]);

  if (!session) return null;
  return (
    <TreeDiagramBuilderModal
      key={session.key}
      initial={session.initial}
      mode={session.mode}
      selectionText={session.selectionText}
      onClose={() => setSession(null)}
      onSave={save}
    />
  );
}
