/**
 * Tree-diagram document model, validation, immutable operations and layout.
 *
 * This module is deliberately dependency-free (no DOM, no zod, no React) so
 * the SAME implementation powers:
 *   • the interactive builder in the browser,
 *   • the TipTap node's static/export renderer,
 *   • server-side AI output validation, persistence tests and pagination.
 *
 * The stored shape is versioned and hierarchy-only: children are nested, so a
 * node cannot reference a missing parent. Every node id is unique and stable;
 * editing produces fresh objects (never in-place mutation), which keeps Yjs
 * collaboration and ProseMirror history deterministic.
 */

export const TREE_DIAGRAM_VERSION = 1 as const;

export const TREE_LIMITS = {
  maxNodes: 500,
  maxDepth: 12,
  maxChildren: 100,
  maxLabel: 300,
  maxId: 80,
  maxNodeWidth: 300,
  maxZoom: 3,
  minZoom: 0.2,
  maxWarnings: 12,
} as const;

export type TreeDirection = 'vertical' | 'horizontal';
export type TreeOrientation = 'rtl' | 'ltr';
export type TreeNodeShape = 'rounded' | 'rect' | 'pill' | 'ellipse' | 'diamond' | 'hexagon';
export type TreeConnectorStyle = 'solid' | 'dashed' | 'dotted';
export type TreeFitMode = 'page' | 'width' | 'manual';

export interface TreeNodeStyle {
  background: string;
  textColor: string;
  borderColor: string;
  borderWidth: number;
  radius: number;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
  paddingX: number;
  paddingY: number;
  shape: TreeNodeShape;
}

export interface TreeGlobalStyle extends TreeNodeStyle {
  connectorColor: string;
  connectorWidth: number;
  connectorStyle: TreeConnectorStyle;
}

export interface TreeNode {
  id: string;
  label: string;
  collapsed: boolean;
  style?: Partial<TreeNodeStyle>;
  children: TreeNode[];
}

export interface TreeLayoutSettings {
  direction: TreeDirection;
  orientation: TreeOrientation;
  gapX: number;
  gapY: number;
  maxNodeWidth: number;
}

export interface TreeViewSettings {
  zoom: number;
  panX: number;
  panY: number;
  fit: TreeFitMode;
}

export interface TreeDiagramMeta {
  source: 'manual' | 'ai';
  aiGenerated?: boolean;
  provider?: string;
  model?: string;
  chunked?: boolean;
  createdAt?: string;
  warnings?: string[];
  /** AI preview bookkeeping only; never used for access control. */
  note?: string;
}

export interface TreeDiagramData {
  version: typeof TREE_DIAGRAM_VERSION;
  root: TreeNode;
  style: TreeGlobalStyle;
  layout: TreeLayoutSettings;
  view: TreeViewSettings;
  meta?: TreeDiagramMeta;
}

export interface TreeNodeStyleInput extends Partial<TreeNodeStyle> {
  background?: string;
  textColor?: string;
  borderColor?: string;
  borderWidth?: number;
  radius?: number;
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  paddingX?: number;
  paddingY?: number;
  shape?: TreeNodeShape;
}

export interface TreeGlobalStyleInput extends TreeNodeStyleInput {
  connectorColor?: string;
  connectorWidth?: number;
  connectorStyle?: TreeConnectorStyle;
}

export interface TreeLayoutInput extends Partial<TreeLayoutSettings> {}
export interface TreeViewInput extends Partial<TreeViewSettings> {}

export interface TreeDiagramInput {
  version?: number;
  root?: unknown;
  tree?: unknown;
  style?: TreeGlobalStyleInput;
  layout?: TreeLayoutInput;
  view?: TreeViewInput;
  meta?: Partial<TreeDiagramMeta>;
}

export interface TreeMutationResult {
  data: TreeDiagramData;
  nodeId?: string;
  error?: string;
}

/* ── defaults ─────────────────────────────────────────────────────────── */

export const DEFAULT_TREE_STYLE: TreeGlobalStyle = {
  background: '#ffffff',
  textColor: '#1f2937',
  borderColor: '#1e3a5f',
  borderWidth: 1.5,
  radius: 10,
  fontFamily: 'Sahel',
  fontSize: 14,
  bold: false,
  paddingX: 13,
  paddingY: 8,
  shape: 'rounded',
  connectorColor: '#64748b',
  connectorWidth: 1.5,
  connectorStyle: 'solid',
};

export const DEFAULT_TREE_LAYOUT: TreeLayoutSettings = {
  direction: 'vertical',
  orientation: 'rtl',
  gapX: 22,
  gapY: 46,
  maxNodeWidth: 220,
};

export const DEFAULT_TREE_VIEW: TreeViewSettings = {
  zoom: 1,
  panX: 0,
  panY: 0,
  fit: 'page',
};

/** Small deterministic id generator for layouts/tests/imported docs. */
export function treeId(index = 0): string {
  return `td-${index + 1}`;
}

/** Id for a user-created node. `crypto.randomUUID` is available in browsers
 *  and Node 18+; the fallback is deterministic enough for local editing. */
export function createTreeNodeId(prefix = 'td'): string {
  const c = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (c?.randomUUID) return `${prefix}-${c.randomUUID().slice(0, 8)}`;
  return `${prefix}-${Date.now().toString(36)}-${Math.floor(Math.random() * 1e6).toString(36)}`;
}

export function makeTreeNode(label: string, id = createTreeNodeId()): TreeNode {
  return { id, label: cleanLabel(label), collapsed: false, children: [] };
}

export function createTreeDiagram(overrides: Partial<TreeDiagramData> = {}): TreeDiagramData {
  const root: TreeNode = {
    id: 'td-root',
    label: 'موضوع اصلی',
    collapsed: false,
    children: [
      { id: 'td-1', label: 'شاخهٔ اول', collapsed: false, children: [] },
      { id: 'td-2', label: 'شاخهٔ دوم', collapsed: false, children: [] },
    ],
  };
  return {
    version: TREE_DIAGRAM_VERSION,
    root: cloneNode(root),
    style: { ...DEFAULT_TREE_STYLE },
    layout: { ...DEFAULT_TREE_LAYOUT },
    view: { ...DEFAULT_TREE_VIEW },
    meta: { source: 'manual' },
    ...overrides,
  };
}

/* ── sanitizers ───────────────────────────────────────────────────────── */

const COLOR_RE =
  /^(?:#[0-9a-f]{3,8}|(?:rgb|rgba|hsl|hsla)\(\s*[-+0-9.%\s,/]+\)|transparent|currentColor|[a-zA-Z]{3,24})$/i;

/** CSS-color whitelist. Values become SVG presentation attributes (fill /
 *  stroke), never raw style text, but rejecting arbitrary strings keeps a
 *  hand-crafted note payload from smuggling markup through attributes. */
export function safeColor(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const v = value.trim().slice(0, 48);
  return COLOR_RE.test(v) ? v : fallback;
}

/** font-family whitelist: letters, numbers, spaces, commas, quotes, hyphen. */
export function safeFontFamily(value: unknown, fallback: string): string {
  if (typeof value !== 'string') return fallback;
  const v = value.replace(/[^\p{L}\p{N}\s,'"-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);
  return v || fallback;
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function cleanLabel(value: unknown, fallback = 'شاخه'): string {
  const text = typeof value === 'string' ? value : '';
  const clean = text
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, TREE_LIMITS.maxLabel);
  return clean || fallback;
}

function cleanId(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const id = value.trim().slice(0, TREE_LIMITS.maxId);
  return /^[A-Za-z0-9_-]+$/.test(id) ? id : null;
}

function cleanStyle(input: TreeNodeStyleInput | undefined, base: TreeNodeStyle): TreeNodeStyle {
  const shape = input?.shape;
  return {
    background: safeColor(input?.background, base.background),
    textColor: safeColor(input?.textColor, base.textColor),
    borderColor: safeColor(input?.borderColor, base.borderColor),
    borderWidth: clampNumber(input?.borderWidth, 0, 8, base.borderWidth),
    radius: clampNumber(input?.radius, 0, 48, base.radius),
    fontFamily: safeFontFamily(input?.fontFamily, base.fontFamily),
    fontSize: clampNumber(input?.fontSize, 9, 30, base.fontSize),
    bold: typeof input?.bold === 'boolean' ? input.bold : base.bold,
    paddingX: clampNumber(input?.paddingX, 4, 34, base.paddingX),
    paddingY: clampNumber(input?.paddingY, 3, 26, base.paddingY),
    shape: shape === 'rect' || shape === 'pill' || shape === 'ellipse' || shape === 'diamond' || shape === 'hexagon'
      ? shape
      : shape === 'rounded' ? 'rounded' : base.shape,
  };
}

function cleanGlobalStyle(input: TreeGlobalStyleInput | undefined): TreeGlobalStyle {
  const base = cleanStyle(input, DEFAULT_TREE_STYLE);
  return {
    ...base,
    connectorColor: safeColor(input?.connectorColor, DEFAULT_TREE_STYLE.connectorColor),
    connectorWidth: clampNumber(input?.connectorWidth, 0.5, 8, DEFAULT_TREE_STYLE.connectorWidth),
    connectorStyle:
      input?.connectorStyle === 'dashed' || input?.connectorStyle === 'dotted'
        ? input.connectorStyle
        : 'solid',
  };
}

function cleanLayout(input: TreeLayoutInput | undefined): TreeLayoutSettings {
  return {
    direction: input?.direction === 'horizontal' ? 'horizontal' : 'vertical',
    orientation: input?.orientation === 'ltr' ? 'ltr' : 'rtl',
    gapX: clampNumber(input?.gapX, 8, 90, DEFAULT_TREE_LAYOUT.gapX),
    gapY: clampNumber(input?.gapY, 16, 120, DEFAULT_TREE_LAYOUT.gapY),
    maxNodeWidth: clampNumber(input?.maxNodeWidth, 140, TREE_LIMITS.maxNodeWidth, DEFAULT_TREE_LAYOUT.maxNodeWidth),
  };
}

function cleanView(input: TreeViewInput | undefined): TreeViewSettings {
  return {
    zoom: clampNumber(input?.zoom, TREE_LIMITS.minZoom, TREE_LIMITS.maxZoom, DEFAULT_TREE_VIEW.zoom),
    panX: clampNumber(input?.panX, -8000, 8000, DEFAULT_TREE_VIEW.panX),
    panY: clampNumber(input?.panY, -8000, 8000, DEFAULT_TREE_VIEW.panY),
    fit: input?.fit === 'width' || input?.fit === 'manual' ? input.fit : 'page',
  };
}

function cleanMeta(input: Partial<TreeDiagramMeta> | undefined, fallback: TreeDiagramMeta = { source: 'manual' }): TreeDiagramMeta {
  if (!input || typeof input !== 'object') return { ...fallback };
  const warnings = Array.isArray(input.warnings)
    ? input.warnings
        .filter((w): w is string => typeof w === 'string' && !!w.trim())
        .slice(0, TREE_LIMITS.maxWarnings)
        .map((w) => w.trim().slice(0, 500))
    : undefined;
  return {
    source: input.source === 'ai' ? 'ai' : 'manual',
    aiGenerated: input.aiGenerated === true,
    provider: typeof input.provider === 'string' ? input.provider.slice(0, 80) : undefined,
    model: typeof input.model === 'string' ? input.model.slice(0, 120) : undefined,
    chunked: input.chunked === true,
    createdAt: typeof input.createdAt === 'string' ? input.createdAt.slice(0, 40) : fallback.createdAt,
    warnings: warnings?.length ? warnings : undefined,
    note: typeof input.note === 'string' ? input.note.slice(0, 300) : undefined,
  };
}

export function cloneNode(node: TreeNode): TreeNode {
  return {
    id: node.id,
    label: node.label,
    collapsed: node.collapsed === true,
    ...(node.style ? { style: { ...node.style } } : {}),
    children: node.children.map(cloneNode),
  };
}

export function cloneTree(data: TreeDiagramData): TreeDiagramData {
  return {
    version: TREE_DIAGRAM_VERSION,
    root: cloneNode(data.root),
    style: { ...data.style },
    layout: { ...data.layout },
    view: { ...data.view },
    ...(data.meta ? { meta: { ...data.meta, ...(data.meta.warnings ? { warnings: [...data.meta.warnings] } : {}) } } : {}),
  };
}

/* ── parse/normalize/validate ─────────────────────────────────────────── */

function normalizeNode(
  input: unknown,
  parentId: string | null,
  depth: number,
  state: { count: number; used: Set<string>; objects: WeakSet<object> },
): TreeNode | null {
  if (!input || typeof input !== 'object') return null;
  if (depth > TREE_LIMITS.maxDepth || state.count >= TREE_LIMITS.maxNodes) return null;
  const raw = input as Record<string, unknown>;
  if (state.objects.has(raw)) return null; // cyclic JS input (defensive)
  state.objects.add(raw);

  const parentRef = raw.parentId;
  if (parentRef !== undefined && parentRef !== null && String(parentRef) !== (parentId ?? '')) {
    // A mismatched parent reference is an orphan. The nested shape is the
    // source of truth; ignore the stale field rather than creating an edge
    // that does not exist in the actual hierarchy.
  }

  let id = cleanId(raw.id);
  if (!id || state.used.has(id)) {
    let suffix = state.count + 1;
    do { id = treeId(suffix++); } while (state.used.has(id));
  }
  state.used.add(id);
  state.count += 1;

  const childrenRaw = Array.isArray(raw.children) ? raw.children.slice(0, TREE_LIMITS.maxChildren) : [];
  const children: TreeNode[] = [];
  for (const child of childrenRaw) {
    if (state.count >= TREE_LIMITS.maxNodes) break;
    const parsed = normalizeNode(child, id, depth + 1, state);
    if (parsed) children.push(parsed);
  }

  const style = raw.style && typeof raw.style === 'object'
    ? cleanPartialNodeStyle(raw.style as TreeNodeStyleInput)
    : undefined;

  return {
    id,
    label: cleanLabel(raw.label, depth === 0 ? 'موضوع اصلی' : 'شاخه'),
    collapsed: raw.collapsed === true,
    ...(style && Object.keys(style).length ? { style } : {}),
    children,
  };
}

/** Keep only explicitly supplied, valid node overrides. */
function cleanPartialNodeStyle(input: TreeNodeStyleInput): Partial<TreeNodeStyle> {
  const out: Partial<TreeNodeStyle> = {};
  if (input.background !== undefined) out.background = safeColor(input.background, DEFAULT_TREE_STYLE.background);
  if (input.textColor !== undefined) out.textColor = safeColor(input.textColor, DEFAULT_TREE_STYLE.textColor);
  if (input.borderColor !== undefined) out.borderColor = safeColor(input.borderColor, DEFAULT_TREE_STYLE.borderColor);
  if (input.borderWidth !== undefined) out.borderWidth = clampNumber(input.borderWidth, 0, 8, DEFAULT_TREE_STYLE.borderWidth);
  if (input.radius !== undefined) out.radius = clampNumber(input.radius, 0, 48, DEFAULT_TREE_STYLE.radius);
  if (input.fontFamily !== undefined) out.fontFamily = safeFontFamily(input.fontFamily, DEFAULT_TREE_STYLE.fontFamily);
  if (input.fontSize !== undefined) out.fontSize = clampNumber(input.fontSize, 9, 30, DEFAULT_TREE_STYLE.fontSize);
  if (input.bold !== undefined) out.bold = input.bold === true;
  if (input.paddingX !== undefined) out.paddingX = clampNumber(input.paddingX, 4, 34, DEFAULT_TREE_STYLE.paddingX);
  if (input.paddingY !== undefined) out.paddingY = clampNumber(input.paddingY, 3, 26, DEFAULT_TREE_STYLE.paddingY);
  if (input.shape !== undefined) {
    const shape = cleanStyle({ shape: input.shape }, DEFAULT_TREE_STYLE).shape;
    out.shape = shape;
  }
  return out;
}

export function parseTreeJson(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const text = raw.trim();
  if (!text) return null;
  try { return JSON.parse(text); } catch { return null; }
}

/** Accepts a stored doc, an AI `{root}`, a raw node or a JSON string and
 *  returns a complete, bounded document. Never throws on hostile input. */
export function normalizeTreeDiagram(input: unknown): TreeDiagramData {
  let raw = parseTreeJson(input);
  if (!raw || typeof raw !== 'object') {
    return createTreeDiagram();
  }
  const obj = raw as Record<string, unknown>;
  const candidate =
    (obj.root && typeof obj.root === 'object' ? obj.root : null) ??
    (obj.tree && typeof obj.tree === 'object' ? obj.tree : null) ??
    (Array.isArray(obj.children) || typeof obj.label === 'string' ? obj : null);

  const state = { count: 0, used: new Set<string>(), objects: new WeakSet<object>() };
  let root = normalizeNode(candidate, null, 0, state);
  if (!root) root = createTreeDiagram().root;

  return {
    version: TREE_DIAGRAM_VERSION,
    root,
    style: cleanGlobalStyle(obj.style as TreeGlobalStyleInput | undefined),
    layout: cleanLayout(obj.layout as TreeLayoutInput | undefined),
    view: cleanView(obj.view as TreeViewInput | undefined),
    meta: cleanMeta(obj.meta as Partial<TreeDiagramMeta> | undefined, {
      source: obj.version === undefined && candidate !== null ? 'manual' : 'manual',
      ...(obj.createdAt ? { createdAt: String(obj.createdAt) } : {}),
    }),
  };
}

export interface TreeValidation {
  ok: boolean;
  errors: string[];
}

function validateNode(
  input: unknown,
  parentId: string | null,
  depth: number,
  state: { count: number; ids: Set<string>; objects: WeakSet<object>; errors: string[] },
): void {
  if (!input || typeof input !== 'object') {
    state.errors.push('گره باید یک شیء باشد.');
    return;
  }
  if (depth > TREE_LIMITS.maxDepth) {
    state.errors.push(`عمق درخت از حد مجاز (${TREE_LIMITS.maxDepth}) بیشتر است.`);
    return;
  }
  state.count += 1;
  if (state.count > TREE_LIMITS.maxNodes) {
    state.errors.push(`تعداد گره‌ها از حد مجاز (${TREE_LIMITS.maxNodes}) بیشتر است.`);
    return;
  }
  const raw = input as Record<string, unknown>;
  if (state.objects.has(raw)) {
    state.errors.push('چرخه در ساختار درخت دیده شد.');
    return;
  }
  state.objects.add(raw);

  const id = cleanId(raw.id);
  if (!id) state.errors.push('شناسهٔ گره نامعتبر است.');
  else if (state.ids.has(id)) state.errors.push(`شناسهٔ تکراری: ${id}`);
  else state.ids.add(id);

  if (typeof raw.label !== 'string' || !raw.label.trim()) state.errors.push('برچسب گره نمی‌تواند خالی باشد.');
  else if (raw.label.length > TREE_LIMITS.maxLabel) state.errors.push('برچسب گره بیش از حد طولانی است.');

  if (raw.parentId !== undefined && raw.parentId !== null && String(raw.parentId) !== (parentId ?? '')) {
    state.errors.push(`ارجاع والد نامعتبر برای گره ${id ?? '?'}.`);
  }

  if (raw.children !== undefined && !Array.isArray(raw.children)) {
    state.errors.push('فرزندان گره باید آرایه باشند.');
    return;
  }
  const children = Array.isArray(raw.children) ? raw.children : [];
  if (children.length > TREE_LIMITS.maxChildren) state.errors.push('تعداد فرزندان یک گره بیش از حد مجاز است.');
  for (const child of children) validateNode(child, id ?? null, depth + 1, state);
}

export function validateTreeDiagram(input: unknown): TreeValidation {
  const raw = parseTreeJson(input);
  const errors: string[] = [];
  if (!raw || typeof raw !== 'object') return { ok: false, errors: ['دادهٔ نمودار نامعتبر است.'] };
  const obj = raw as Record<string, unknown>;
  if (obj.version !== undefined && obj.version !== TREE_DIAGRAM_VERSION) errors.push('نسخهٔ دادهٔ نمودار پشتیبانی نمی‌شود.');
  const root = (obj.root ?? (obj.label ? obj : undefined)) as unknown;
  if (!root) errors.push('ریشهٔ نمودار وجود ندارد.');
  else validateNode(root, null, 0, { count: 0, ids: new Set(), objects: new WeakSet(), errors });
  return { ok: errors.length === 0, errors: errors.slice(0, 20) };
}

/* ── query helpers ────────────────────────────────────────────────────── */

export function treeFindNode(root: TreeNode, id: string): TreeNode | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = treeFindNode(child, id);
    if (found) return found;
  }
  return null;
}

export function treeFindParent(root: TreeNode, id: string): TreeNode | null {
  if (root.children.some((c) => c.id === id)) return root;
  for (const child of root.children) {
    const found = treeFindParent(child, id);
    if (found) return found;
  }
  return null;
}

export function treePath(root: TreeNode, id: string): TreeNode[] {
  const path: TreeNode[] = [];
  const walk = (node: TreeNode): boolean => {
    path.push(node);
    if (node.id === id) return true;
    for (const child of node.children) if (walk(child)) return true;
    path.pop();
    return false;
  };
  return walk(root) ? path : [];
}

export function treeDescendantIds(node: TreeNode): string[] {
  const out: string[] = [];
  const walk = (n: TreeNode) => {
    for (const child of n.children) { out.push(child.id); walk(child); }
  };
  walk(node);
  return out;
}

export interface FlatTreeNode {
  node: TreeNode;
  depth: number;
  parentId: string | null;
  path: string;
  index: number;
  hidden: boolean;
  hiddenCount: number;
}

export function flattenTree(root: TreeNode, opts: { includeCollapsedChildren?: boolean } = {}): FlatTreeNode[] {
  const out: FlatTreeNode[] = [];
  const walk = (node: TreeNode, depth: number, parentId: string | null, path: string, index: number, hidden: boolean) => {
    out.push({ node, depth, parentId, path, index, hidden, hiddenCount: node.children.length });
    if (node.collapsed && !opts.includeCollapsedChildren) return;
    node.children.forEach((child, i) => walk(child, depth + 1, node.id, `${path}-${i}`, i, hidden || node.collapsed));
  };
  walk(root, 0, null, '0', 0, false);
  return out;
}

export function treeCount(root: TreeNode): number {
  return 1 + root.children.reduce((sum, c) => sum + treeCount(c), 0);
}

export function treeDepth(root: TreeNode): number {
  return root.children.length ? 1 + Math.max(...root.children.map(treeDepth)) : 0;
}

export function treePlainText(data: TreeDiagramData | unknown): string {
  const normalized = data && typeof data === 'object' && 'root' in (data as object)
    ? normalizeTreeDiagram(data)
    : normalizeTreeDiagram(data);
  const labels: string[] = [];
  const walk = (n: TreeNode) => { labels.push(n.label); n.children.forEach(walk); };
  walk(normalized.root);
  return labels.join(' ');
}

/** Deep clone a subtree with fresh, unique ids. */
function cloneWithFreshIds(node: TreeNode, used: Set<string>, labelSuffix: string): TreeNode {
  let id = createTreeNodeId();
  let n = 2;
  while (used.has(id)) id = `${id}-${n++}`;
  used.add(id);
  return {
    id,
    label: `${node.label}${labelSuffix}`.slice(0, TREE_LIMITS.maxLabel),
    collapsed: false,
    ...(node.style ? { style: { ...node.style } } : {}),
    children: node.children.map((child) => cloneWithFreshIds(child, used, '')),
  };
}

/* ── immutable operations ─────────────────────────────────────────────── */

function mapNode(node: TreeNode, id: string, fn: (n: TreeNode) => TreeNode): TreeNode {
  if (node.id === id) return fn(node);
  return { ...node, children: node.children.map((child) => mapNode(child, id, fn)) };
}

function mapAll(node: TreeNode, fn: (n: TreeNode, depth: number) => TreeNode, depth = 0): TreeNode {
  const mapped = fn(node, depth);
  return { ...mapped, children: mapped.children.map((child) => mapAll(child, fn, depth + 1)) };
}

function withRoot(data: TreeDiagramData, root: TreeNode): TreeDiagramData {
  return { ...data, root };
}

export function treeAddChild(data: TreeDiagramData, parentId: string, label = 'شاخهٔ تازه'): TreeMutationResult {
  if (!treeFindNode(data.root, parentId)) return { data, error: 'گرهٔ والد یافت نشد.' };
  if (treeCount(data.root) >= TREE_LIMITS.maxNodes) return { data, error: 'ظرفیت نمودار پر است.' };
  const nodeId = createTreeNodeId();
  const root = mapNode(data.root, parentId, (n) => ({
    ...n,
    collapsed: false,
    children: [...n.children, makeTreeNode(label, nodeId)],
  }));
  return { data: withRoot(data, root), nodeId };
}

export function treeAddSibling(data: TreeDiagramData, siblingId: string, label = 'شاخهٔ تازه'): TreeMutationResult {
  const parent = treeFindParent(data.root, siblingId);
  if (!parent) return { data, error: 'برای ریشه نمی‌توان گرهٔ خواهر ساخت.' };
  if (treeCount(data.root) >= TREE_LIMITS.maxNodes) return { data, error: 'ظرفیت نمودار پر است.' };
  const nodeId = createTreeNodeId();
  const root = mapNode(data.root, parent.id, (n) => {
    const index = n.children.findIndex((c) => c.id === siblingId);
    const children = [...n.children];
    children.splice(index < 0 ? children.length : index + 1, 0, makeTreeNode(label, nodeId));
    return { ...n, collapsed: false, children };
  });
  return { data: withRoot(data, root), nodeId };
}

export function treeRenameNode(data: TreeDiagramData, id: string, label: string): TreeDiagramData {
  return withRoot(data, mapNode(data.root, id, (n) => ({ ...n, label: cleanLabel(label, n.label) })));
}

export function treeSetNodeStyle(data: TreeDiagramData, id: string, style: Partial<TreeNodeStyle> | null): TreeDiagramData {
  return withRoot(data, mapNode(data.root, id, (n) => {
    if (!style) {
      const { style: _removed, ...rest } = n;
      return rest;
    }
    const cleaned = cleanPartialNodeStyle(style);
    return { ...n, style: Object.keys(cleaned).length ? cleaned : undefined };
  }));
}

export function treeDeleteNode(data: TreeDiagramData, id: string): TreeMutationResult {
  if (id === data.root.id) return { data, error: 'ریشهٔ نمودار را نمی‌توان حذف کرد.' };
  let removed = false;
  const remove = (n: TreeNode): TreeNode => {
    const children = n.children.filter((c) => c.id !== id);
    if (children.length !== n.children.length) removed = true;
    return { ...n, children: children.map(remove) };
  };
  if (!treeFindNode(data.root, id)) return { data, error: 'گره یافت نشد.' };
  return { data: withRoot(data, remove(data.root)), ...(removed ? {} : { error: 'گره یافت نشد.' }) };
}

export function treeDuplicateNode(data: TreeDiagramData, id: string): TreeMutationResult {
  const node = treeFindNode(data.root, id);
  if (!node) return { data, error: 'گره یافت نشد.' };
  if (treeCount(data.root) >= TREE_LIMITS.maxNodes) return { data, error: 'ظرفیت نمودار پر است.' };
  const used = new Set<string>();
  const collect = (n: TreeNode) => { used.add(n.id); n.children.forEach(collect); };
  collect(data.root);
  const copy = cloneWithFreshIds(node, used, ' (کپی)');
  const parent = treeFindParent(data.root, id);
  if (!parent) return { data, error: 'ریشهٔ نمودار را نمی‌توان تکثیر کرد.' };
  const root = mapNode(data.root, parent.id, (n) => {
    const index = n.children.findIndex((c) => c.id === id);
    const children = [...n.children];
    children.splice(index < 0 ? children.length : index + 1, 0, copy);
    return { ...n, collapsed: false, children };
  });
  return { data: withRoot(data, root), nodeId: copy.id };
}

export function treeMoveSibling(data: TreeDiagramData, id: string, delta: number): TreeDiagramData {
  const parent = treeFindParent(data.root, id);
  if (!parent) return data;
  const index = parent.children.findIndex((c) => c.id === id);
  const next = index + delta;
  if (index < 0 || next < 0 || next >= parent.children.length) return data;
  return withRoot(data, mapNode(data.root, parent.id, (n) => {
    const children = [...n.children];
    [children[index], children[next]] = [children[next], children[index]];
    return { ...n, children };
  }));
}

/** Move a subtree under another parent. A node can never become its own
 *  ancestor, so the operation rejects self and descendant targets. */
export function treeReparent(data: TreeDiagramData, id: string, newParentId: string, index?: number): TreeMutationResult {
  if (id === data.root.id) return { data, error: 'ریشهٔ نمودار قابل انتقال نیست.' };
  if (id === newParentId) return { data, error: 'گره نمی‌تواند والد خودش باشد.' };
  const node = treeFindNode(data.root, id);
  const parent = treeFindParent(data.root, id);
  const newParent = treeFindNode(data.root, newParentId);
  if (!node || !parent || !newParent) return { data, error: 'گره یا والد مقصد یافت نشد.' };
  if (treeDescendantIds(node).includes(newParentId)) return { data, error: 'انتقال به زیرشاخهٔ خود گره مجاز نیست.' };

  const remove = (n: TreeNode): TreeNode => ({ ...n, children: n.children.filter((c) => c.id !== id).map(remove) });
  const detached = remove(data.root);
  const targetIndex = index === undefined ? treeFindNode(detached, newParentId)?.children.length ?? 0 : index;
  const inserted = mapNode(detached, newParentId, (n) => {
    const children = [...n.children];
    const i = Math.max(0, Math.min(children.length, targetIndex));
    children.splice(i, 0, node);
    return { ...n, collapsed: false, children };
  });
  return { data: withRoot(data, inserted) };
}

export function treeToggleCollapse(data: TreeDiagramData, id: string): TreeDiagramData {
  return withRoot(data, mapNode(data.root, id, (n) => ({ ...n, collapsed: !n.collapsed })));
}

export function treeSetCollapsed(data: TreeDiagramData, collapsed: boolean): TreeDiagramData {
  return withRoot(data, mapAll(data.root, (n) => ({ ...n, collapsed })));
}

export function treeSetStyle(data: TreeDiagramData, patch: TreeGlobalStyleInput): TreeDiagramData {
  return { ...data, style: cleanGlobalStyle({ ...data.style, ...patch }) };
}

export function treeSetLayout(data: TreeDiagramData, patch: TreeLayoutInput): TreeDiagramData {
  return { ...data, layout: cleanLayout({ ...data.layout, ...patch }) };
}

export function treeSetView(data: TreeDiagramData, patch: TreeViewInput): TreeDiagramData {
  return { ...data, view: cleanView({ ...data.view, ...patch }) };
}

export function treeSetMeta(data: TreeDiagramData, patch: Partial<TreeDiagramMeta>): TreeDiagramData {
  return { ...data, meta: cleanMeta({ ...(data.meta ?? { source: 'manual' }), ...patch }) };
}

/* ── presets ──────────────────────────────────────────────────────────── */

export type TreePresetId = 'classic' | 'minimal' | 'colored' | 'medical' | 'pastel';

export interface TreePreset {
  id: TreePresetId;
  label: string;
  description: string;
}

export const TREE_PRESETS: TreePreset[] = [
  { id: 'classic', label: 'دانشگاهی کلاسیک', description: 'کادرهای سپید، خطوط سرمه‌ای و تایپوگرافی رسمی' },
  { id: 'minimal', label: 'مینیمال', description: 'خطوط نازک خاکستری، فضای باز و آرام' },
  { id: 'colored', label: 'سلسله‌مراتب رنگی', description: 'رنگ هر سطح برای مرور سریع شاخه‌ها' },
  { id: 'medical', label: 'مطالعهٔ پزشکی', description: 'سبزآبی و صورتی ملایم برای جزوه‌های علوم پزشکی' },
  { id: 'pastel', label: 'پاستل نرم', description: 'پس‌زمینه‌های پاستلی و گوشه‌های گرد' },
];

const DEPTH_PALETTES: Record<'colored' | 'medical' | 'pastel', Array<{ bg: string; border: string; text: string }>> = {
  colored: [
    { bg: '#eff6ff', border: '#2563eb', text: '#1e3a8a' },
    { bg: '#f5f3ff', border: '#7c3aed', text: '#4c1d95' },
    { bg: '#ecfdf5', border: '#059669', text: '#064e3b' },
    { bg: '#fff7ed', border: '#ea580c', text: '#7c2d12' },
    { bg: '#fdf2f8', border: '#db2777', text: '#831843' },
  ],
  medical: [
    { bg: '#f0fdfa', border: '#0f766e', text: '#134e4a' },
    { bg: '#fff1f2', border: '#e11d48', text: '#881337' },
    { bg: '#fffbeb', border: '#d97706', text: '#78350f' },
    { bg: '#eef2ff', border: '#4f46e5', text: '#312e81' },
    { bg: '#f0fdf4', border: '#16a34a', text: '#14532d' },
  ],
  pastel: [
    { bg: '#f8fafc', border: '#cbd5e1', text: '#334155' },
    { bg: '#eff6ff', border: '#bfdbfe', text: '#1e40af' },
    { bg: '#fdf2f8', border: '#fbcfe8', text: '#9d174d' },
    { bg: '#ecfdf5', border: '#bbf7d0', text: '#166534' },
    { bg: '#fffbeb', border: '#fde68a', text: '#92400e' },
  ],
};

export function applyTreePreset(data: TreeDiagramData, preset: TreePresetId): TreeDiagramData {
  const base: TreeGlobalStyle = preset === 'minimal'
    ? {
        ...DEFAULT_TREE_STYLE,
        background: '#ffffff',
        textColor: '#171717',
        borderColor: '#d4d4d8',
        borderWidth: 1,
        radius: 6,
        fontFamily: 'Sahel',
        fontSize: 13,
        bold: false,
        paddingX: 14,
        paddingY: 9,
        shape: 'rounded',
        connectorColor: '#a1a1aa',
        connectorWidth: 1,
        connectorStyle: 'solid',
      }
    : preset === 'medical'
      ? {
          ...DEFAULT_TREE_STYLE,
          background: '#f0fdfa',
          textColor: '#134e4a',
          borderColor: '#0f766e',
          borderWidth: 1.5,
          radius: 14,
          fontFamily: 'Sahel',
          fontSize: 14,
          bold: false,
          paddingX: 14,
          paddingY: 9,
          shape: 'rounded',
          connectorColor: '#5eead4',
          connectorWidth: 1.6,
          connectorStyle: 'solid',
        }
      : preset === 'pastel'
        ? {
            ...DEFAULT_TREE_STYLE,
            background: '#f8fafc',
            textColor: '#334155',
            borderColor: '#cbd5e1',
            borderWidth: 1.2,
            radius: 18,
            fontFamily: 'Sahel',
            fontSize: 14,
            bold: false,
            paddingX: 15,
            paddingY: 10,
            shape: 'rounded',
            connectorColor: '#cbd5e1',
            connectorWidth: 1.5,
            connectorStyle: 'solid',
          }
        : preset === 'colored'
          ? {
              ...DEFAULT_TREE_STYLE,
              background: '#ffffff',
              textColor: '#1e3a8a',
              borderColor: '#2563eb',
              borderWidth: 1.5,
              radius: 10,
              fontFamily: 'Sahel',
              fontSize: 14,
              bold: false,
              paddingX: 14,
              paddingY: 9,
              shape: 'rounded',
              connectorColor: '#93c5fd',
              connectorWidth: 1.6,
              connectorStyle: 'solid',
            }
          : { ...DEFAULT_TREE_STYLE };

  const root = mapAll(data.root, (node, depth) => {
    if (preset === 'classic') {
      const { style: _removed, ...rest } = node;
      return rest;
    }
    const palette = DEPTH_PALETTES[preset as 'colored' | 'medical' | 'pastel'];
    if (!palette) return { ...node, style: undefined };
    const color = palette[depth % palette.length];
    return { ...node, style: { background: color.bg, borderColor: color.border, textColor: color.text } };
  });

  return {
    ...data,
    root,
    style: base,
    layout: {
      ...data.layout,
      direction: preset === 'medical' ? 'vertical' : data.layout.direction,
    },
    meta: data.meta,
  };
}

/* ── text / wrapping / layout ─────────────────────────────────────────── */

/* The server tsconfig has no DOM lib (this module also runs in the browser),
   so the 2D-context surface used here is described structurally instead of
   pulling the whole DOM lib into the server build. */
interface TextMeasureContext {
  font: string;
  measureText(text: string): { width: number };
}
interface CanvasHost {
  createElement(tag: 'canvas'): { getContext(kind: '2d'): TextMeasureContext | null };
}

let measureCanvas: TextMeasureContext | null | undefined;
const widthCache = new Map<string, number>();

function canvasContext(): TextMeasureContext | null {
  if (measureCanvas !== undefined) return measureCanvas;
  try {
    const host = (globalThis as { document?: CanvasHost }).document;
    if (!host) { measureCanvas = null; return null; }
    measureCanvas = host.createElement('canvas').getContext('2d');
  } catch { measureCanvas = null; }
  return measureCanvas;
}

function charWidthEm(ch: string): number {
  if (/\s/u.test(ch)) return 0.27;
  if (/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF]/u.test(ch)) return 0.49;
  if (/[0-9\u06F0-\u06F9]/u.test(ch)) return 0.55;
  if (/[A-Za-z]/u.test(ch)) return 0.54;
  if (/[.,:;!?()\[\]{}<>«»"'\-–—/\\]/u.test(ch)) return 0.30;
  return 0.52;
}

export function measureTextWidth(text: string, fontSize: number, fontFamily: string): number {
  const key = `${fontSize}|${fontFamily}|${text}`;
  const cached = widthCache.get(key);
  if (cached !== undefined) return cached;
  const ctx = canvasContext();
  let width: number;
  if (ctx) {
    ctx.font = `${fontSize}px ${fontFamily}`;
    width = ctx.measureText(text).width;
  } else {
    let em = 0;
    for (const ch of text.replace(/[\u200B-\u200F\u202A-\u202E\u2060\uFEFF]/g, '')) em += charWidthEm(ch);
    width = em * fontSize;
  }
  if (widthCache.size > 2500) widthCache.clear();
  widthCache.set(key, width);
  return width;
}

export interface WrappedLabel {
  lines: string[];
  width: number;
  truncated: boolean;
}

/** Word-aware wrapping with hard splitting for very long tokens. */
export function wrapTreeLabel(
  label: string,
  fontSize: number,
  fontFamily: string,
  maxTextWidth: number,
  maxLines = 9,
): WrappedLabel {
  const clean = String(label ?? '').replace(/\s+/g, ' ').trim() || '—';
  const limit = Math.max(24, maxTextWidth);
  const lines: string[] = [];
  let truncated = false;

  const pushWord = (word: string) => {
    if (measureTextWidth(word, fontSize, fontFamily) <= limit) return [word];
    const chunks: string[] = [];
    let chunk = '';
    for (const ch of Array.from(word)) {
      const next = chunk + ch;
      if (chunk && measureTextWidth(next, fontSize, fontFamily) > limit) {
        chunks.push(chunk);
        chunk = ch;
      } else {
        chunk = next;
      }
    }
    if (chunk) chunks.push(chunk);
    return chunks;
  };

  for (const paragraph of clean.split(/\n+/)) {
    const words = paragraph.split(/\s+/).filter(Boolean).flatMap(pushWord);
    let current = '';
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (current && measureTextWidth(candidate, fontSize, fontFamily) > limit) {
        lines.push(current);
        current = word;
      } else {
        current = candidate;
      }
      if (lines.length >= maxLines) break;
    }
    if (current && lines.length < maxLines) lines.push(current);
    if (lines.length >= maxLines) break;
  }

  if (lines.length > maxLines) { lines.length = maxLines; truncated = true; }
  if (!lines.length) lines.push('—');

  let width = 0;
  for (const line of lines) width = Math.max(width, measureTextWidth(line, fontSize, fontFamily));
  return {
    lines,
    width: Math.min(limit, Math.ceil(width)),
    truncated: truncated || lines.some((l) => /…$/.test(l)) || clean.length > lines.join(' ').length + 2,
  };
}

export interface LaidOutTreeNode {
  node: TreeNode;
  depth: number;
  x: number;
  y: number;
  width: number;
  height: number;
  lines: string[];
  hiddenCount: number;
  collapsed: boolean;
  truncated: boolean;
}

export interface LaidOutEdge {
  from: string;
  to: string;
  path: string;
  depth: number;
}

export interface TreeLayout {
  nodes: LaidOutTreeNode[];
  edges: LaidOutEdge[];
  width: number;
  height: number;
  contentWidth: number;
  contentHeight: number;
  direction: TreeDirection;
  orientation: TreeOrientation;
}

interface WorkingNode {
  node: TreeNode;
  depth: number;
  width: number;
  height: number;
  lines: string[];
  truncated: boolean;
  children: WorkingNode[];
  subtree: number;
  hiddenCount: number;
  x: number;
  y: number;
}

function resolveNodeStyle(data: TreeDiagramData, node: TreeNode): TreeNodeStyle {
  return {
    ...data.style,
    ...(node.style ?? {}),
  };
}

function nodeMetrics(data: TreeDiagramData, node: TreeNode): { width: number; height: number; lines: string[]; truncated: boolean } {
  const style = resolveNodeStyle(data, node);
  const maxText = Math.max(60, data.layout.maxNodeWidth - style.paddingX * 2 - 8);
  const wrapped = wrapTreeLabel(node.label, style.fontSize, style.fontFamily, maxText);
  let width = Math.min(data.layout.maxNodeWidth, Math.max(104, wrapped.width + style.paddingX * 2 + 8));
  let height = Math.max(38, wrapped.lines.length * style.fontSize * 1.55 + style.paddingY * 2 + style.borderWidth * 2);
  if (style.shape === 'diamond') {
    width = Math.min(data.layout.maxNodeWidth + 46, width * 1.42 + 24);
    height = height * 1.35 + 10;
  } else if (style.shape === 'ellipse') {
    width = Math.min(data.layout.maxNodeWidth + 24, width * 1.12 + 12);
    height = height * 1.12 + 8;
  } else if (style.shape === 'pill') {
    width = Math.max(width, height * 2.2);
    height = Math.max(height, 42);
  }
  return { width: Math.ceil(width), height: Math.ceil(height), lines: wrapped.lines, truncated: wrapped.truncated };
}

function buildWorking(data: TreeDiagramData, node: TreeNode, depth: number): WorkingNode {
  const metrics = nodeMetrics(data, node);
  const children = node.collapsed ? [] : node.children.map((child) => buildWorking(data, child, depth + 1));
  return {
    node,
    depth,
    ...metrics,
    children,
    subtree: 0,
    hiddenCount: node.collapsed ? treeCount(node) - 1 : 0,
    x: 0,
    y: 0,
  };
}

function computeDepthExtents(root: WorkingNode, direction: TreeDirection): { extents: number[]; total: number; gap: number } {
  const extents: number[] = [];
  const walk = (n: WorkingNode) => {
    const size = direction === 'vertical' ? n.height : n.width;
    extents[n.depth] = Math.max(extents[n.depth] ?? 0, size);
    n.children.forEach(walk);
  };
  walk(root);
  return { extents, total: 0, gap: 0 };
}

function computeSubtreeVertical(n: WorkingNode, gap: number): number {
  if (!n.children.length) { n.subtree = n.width; return n.subtree; }
  let sum = 0;
  for (const child of n.children) sum += computeSubtreeVertical(child, gap);
  sum += gap * (n.children.length - 1);
  n.subtree = Math.max(n.width, sum);
  return n.subtree;
}

function placeVertical(n: WorkingNode, left: number, depthY: number[]): void {
  const center = left + n.subtree / 2;
  n.x = center - n.width / 2;
  n.y = depthY[n.depth] ?? 0;
  if (!n.children.length) return;
  let childSum = 0;
  for (const child of n.children) childSum += child.subtree;
  childSum += 0; // gaps handled below with each child's position
  const gap = n.children.length > 1 ? (n.subtree - childSum) / (n.children.length - 1) : 0;
  let cursor = left + (n.subtree - childSum - gap * (n.children.length - 1)) / 2;
  for (const child of n.children) {
    placeVertical(child, cursor, depthY);
    cursor += child.subtree + gap;
  }
}

function computeSubtreeHorizontal(n: WorkingNode, gap: number): number {
  if (!n.children.length) { n.subtree = n.height; return n.subtree; }
  let sum = 0;
  for (const child of n.children) sum += computeSubtreeHorizontal(child, gap);
  sum += gap * (n.children.length - 1);
  n.subtree = Math.max(n.height, sum);
  return n.subtree;
}

function placeHorizontal(n: WorkingNode, top: number, depthX: number[]): void {
  const center = top + n.subtree / 2;
  n.y = center - n.height / 2;
  n.x = depthX[n.depth] ?? 0;
  if (!n.children.length) return;
  let childSum = 0;
  for (const child of n.children) childSum += child.subtree;
  const gap = n.children.length > 1 ? (n.subtree - childSum) / (n.children.length - 1) : 0;
  let cursor = top + (n.subtree - childSum - gap * (n.children.length - 1)) / 2;
  for (const child of n.children) {
    placeHorizontal(child, cursor, depthX);
    cursor += child.subtree + gap;
  }
}

function edgePath(parent: LaidOutTreeNode, child: LaidOutTreeNode, direction: TreeDirection, orientation: TreeOrientation): string {
  if (direction === 'vertical') {
    const sx = parent.x + parent.width / 2;
    const sy = parent.y + parent.height;
    const ex = child.x + child.width / 2;
    const ey = child.y;
    const mid = sy + Math.max(8, (ey - sy) / 2);
    return `M ${round(sx)} ${round(sy)} V ${round(mid)} H ${round(ex)} V ${round(ey)}`;
  }
  const sy = parent.y + parent.height / 2;
  const ey = child.y + child.height / 2;
  if (orientation === 'rtl') {
    const sx = parent.x;
    const ex = child.x + child.width;
    const mid = sx + (ex - sx) / 2;
    return `M ${round(sx)} ${round(sy)} H ${round(mid)} V ${round(ey)} H ${round(ex)}`;
  }
  const sx = parent.x + parent.width;
  const ex = child.x;
  const mid = sx + (ex - sx) / 2;
  return `M ${round(sx)} ${round(sy)} H ${round(mid)} V ${round(ey)} H ${round(ex)}`;
}

function round(n: number): number {
  return Math.round(n * 10) / 10;
}

/** Top-to-bottom or start-to-end tidy layout. It never overlaps nodes: each
 *  subtree gets its own horizontal/vertical strip and the parent is centered
 *  over its children. RTL mirrors the x axis so the first child sits on the
 *  right, while the connector geometry is recomputed from the final boxes. */
export function layoutTree(data: TreeDiagramData, padding = 16): TreeLayout {
  const root = buildWorking(data, data.root, 0);
  const { extents } = computeDepthExtents(root, data.layout.direction);
  const gap = data.layout.gapY;
  const depthPositions: number[] = [];
  let cursor = 0;
  for (let i = 0; i < extents.length; i += 1) {
    depthPositions[i] = cursor;
    cursor += (extents[i] ?? 0) + gap;
  }
  let contentWidth: number;
  let contentHeight: number;

  if (data.layout.direction === 'vertical') {
    computeSubtreeVertical(root, data.layout.gapX);
    placeVertical(root, 0, depthPositions);
    contentWidth = root.subtree;
    contentHeight = Math.max(0, cursor - gap);
  } else {
    computeSubtreeHorizontal(root, data.layout.gapY);
    const xExtents = extents;
    const xPositions: number[] = [];
    let xCursor = 0;
    for (let i = 0; i < xExtents.length; i += 1) {
      xPositions[i] = xCursor;
      xCursor += (xExtents[i] ?? 0) + data.layout.gapX;
    }
    placeHorizontal(root, 0, xPositions);
    contentWidth = Math.max(0, xCursor - data.layout.gapX);
    contentHeight = root.subtree;
  }

  // Account for a level whose nodes are wider/taller than the computed strip.
  const allWorking: WorkingNode[] = [];
  const collect = (n: WorkingNode) => { allWorking.push(n); n.children.forEach(collect); };
  collect(root);
  for (const n of allWorking) {
    contentWidth = Math.max(contentWidth, n.x + n.width);
    contentHeight = Math.max(contentHeight, n.y + n.height);
  }

  if (data.layout.orientation === 'rtl') {
    for (const n of allWorking) n.x = contentWidth - n.x - n.width;
  }

  const nodes: LaidOutTreeNode[] = allWorking.map((n) => ({
    node: n.node,
    depth: n.depth,
    x: n.x + padding,
    y: n.y + padding,
    width: n.width,
    height: n.height,
    lines: n.lines,
    hiddenCount: n.hiddenCount,
    collapsed: n.node.collapsed,
    truncated: n.truncated,
  }));
  const byId = new Map(nodes.map((n) => [n.node.id, n]));

  const edges: LaidOutEdge[] = [];
  const walkEdges = (n: WorkingNode) => {
    const parent = byId.get(n.node.id);
    if (!parent) return;
    for (const child of n.children) {
      const laid = byId.get(child.node.id);
      if (!laid) continue;
      edges.push({
        from: parent.node.id,
        to: child.node.id,
        path: edgePath(parent, laid, data.layout.direction, data.layout.orientation),
        depth: n.depth,
      });
      walkEdges(child);
    }
  };
  walkEdges(root);

  return {
    nodes,
    edges,
    width: Math.ceil(contentWidth + padding * 2),
    height: Math.ceil(contentHeight + padding * 2),
    contentWidth: Math.ceil(contentWidth),
    contentHeight: Math.ceil(contentHeight),
    direction: data.layout.direction,
    orientation: data.layout.orientation,
  };
}

/** Conservative A4 height for server-side pagination. Uses the same node
 *  wrapping as the browser, then scales to the usable width. */
export function estimateTreeDiagramHeight(data: TreeDiagramData, usableWidth = 730): number {
  const layout = layoutTree(data);
  if (layout.width <= 0 || layout.height <= 0) return 80;
  const scale = Math.min(1, Math.max(1, usableWidth) / layout.width);
  return Math.min(1400, Math.ceil(layout.height * scale) + 28);
}

export function treeRectangleOverlaps(layout: TreeLayout): Array<[string, string]> {
  const overlaps: Array<[string, string]> = [];
  for (let i = 0; i < layout.nodes.length; i += 1) {
    const a = layout.nodes[i];
    for (let j = i + 1; j < layout.nodes.length; j += 1) {
      const b = layout.nodes[j];
      if (a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y) {
        overlaps.push([a.node.id, b.node.id]);
      }
    }
  }
  return overlaps;
}

/** A plain, semantic hierarchy for Word's HTML import. It is not shown in
 *  the browser (the SVG is), but gives Word/LibreOffice a real nested table
 *  that survives when SVG is unsupported. `wordExport.ts` uses this. */
export function treeDiagramNestedList(data: TreeDiagramData): string {
  const normalized = normalizeTreeDiagram(data);
  const esc = (s: string) => s
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
  const walk = (node: TreeNode, depth: number): string => {
    const style = resolveNodeStyle(normalized, node);
    const cell = `<span style="display:inline-block;padding:3px 8px;border:1px solid ${style.borderColor};background:${style.background};color:${style.textColor};border-radius:4px;font-weight:${style.bold ? 700 : 500}">${esc(node.label)}</span>`;
    const children = node.children.length
      ? `<ul style="margin:3px 18px 3px 0;padding:0;list-style:none">${node.children.map((c) => `<li style="margin:2px 0">${walk(c, depth + 1)}</li>`).join('')}</ul>`
      : '';
    return `<div style="margin:2px 0">${cell}${children}</div>`;
  };
  return `<div dir="rtl" style="font-family:${safeFontFamily(normalized.style.fontFamily, 'Sahel')},Tahoma;direction:rtl">${walk(normalized.root, 0)}</div>`;
}
