/**
 * `treeDiagram` — an atomic, editable structural-tree document element.
 *
 * The node stores plain, versioned JSON in attributes (never a screenshot or
 * flattened HTML). Every edit replaces the whole attr set via a ProseMirror
 * transaction, so Yjs collaboration/history and the existing autosave persist
 * it exactly like any other note node.
 */
import { Node, mergeAttributes, type Editor } from '@tiptap/core';
import {
  TREE_DIAGRAM_VERSION,
  normalizeTreeDiagram,
  parseTreeJson,
  treeCount,
  treeDepth,
  type TreeDiagramData,
  type TreeGlobalStyle,
  type TreeLayoutSettings,
  type TreeViewSettings,
} from '@/editor/treeDiagram';
import { renderTreeDiagramElement, renderTreeDiagramSvg, treeDiagramSummary } from '@/editor/treeDiagramRender';

export const TREE_DIAGRAM_OPEN_EVENT = 'pn:tree-diagram-open';
export const TREE_DIAGRAM_NAME = 'treeDiagram';

export interface TreeDiagramOpenDetail {
  editor: Editor;
  mode: 'insert' | 'edit';
  node?: unknown;
  getPos?: () => number | undefined;
  range?: { from: number; to: number };
  initial?: TreeDiagramData;
}

export interface TreeDiagramNodeAttrs {
  data: Partial<TreeDiagramData> | null;
  layout: Partial<TreeLayoutSettings> | null;
  style: Partial<TreeGlobalStyle> | null;
  view: Partial<TreeViewSettings> | null;
}

function jsonAttr(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  try { return JSON.stringify(value); } catch { return null; }
}

function parseObjectAttr(value: string | null): Record<string, unknown> | null {
  const parsed = parseTreeJson(value);
  return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
}

/** Rebuild the complete document from the node's separate attrs. */
export function diagramFromAttrs(attrs: Record<string, unknown>): TreeDiagramData {
  const data = attrs.data && typeof attrs.data === 'object' ? attrs.data as Record<string, unknown> : {};
  return normalizeTreeDiagram({
    ...data,
    version: TREE_DIAGRAM_VERSION,
    layout: (attrs.layout && typeof attrs.layout === 'object' ? attrs.layout : data.layout) as Partial<TreeLayoutSettings> | undefined,
    style: (attrs.style && typeof attrs.style === 'object' ? attrs.style : data.style) as Partial<TreeGlobalStyle> | undefined,
    view: (attrs.view && typeof attrs.view === 'object' ? attrs.view : data.view) as Partial<TreeViewSettings> | undefined,
    meta: data.meta,
  });
}

/** Attr payload for a transaction/insertContent call. */
export function treeDiagramAttrs(data: TreeDiagramData): TreeDiagramNodeAttrs {
  const normalized = normalizeTreeDiagram(data);
  return {
    data: normalized,
    layout: normalized.layout,
    style: normalized.style,
    view: normalized.view,
  };
}

export const TreeDiagramBlock = Node.create({
  name: TREE_DIAGRAM_NAME,
  group: 'block',
  atom: true,
  selectable: true,
  draggable: true,
  isolating: true,
  defining: true,

  addAttributes() {
    return {
      data: {
        default: null,
        parseHTML: (element: HTMLElement) => parseObjectAttr(element.getAttribute('data-tree')),
        renderHTML: (attributes: Record<string, unknown>) => {
          const value = jsonAttr(attributes.data);
          return value ? { 'data-tree': value } : {};
        },
      },
      layout: {
        default: null,
        parseHTML: (element: HTMLElement) => parseObjectAttr(element.getAttribute('data-tree-layout')),
        renderHTML: (attributes: Record<string, unknown>) => {
          const value = jsonAttr(attributes.layout);
          return value ? { 'data-tree-layout': value } : {};
        },
      },
      style: {
        default: null,
        parseHTML: (element: HTMLElement) => parseObjectAttr(element.getAttribute('data-tree-style')),
        renderHTML: (attributes: Record<string, unknown>) => {
          const value = jsonAttr(attributes.style);
          return value ? { 'data-tree-style': value } : {};
        },
      },
      view: {
        default: null,
        parseHTML: (element: HTMLElement) => parseObjectAttr(element.getAttribute('data-tree-view')),
        renderHTML: (attributes: Record<string, unknown>) => {
          const value = jsonAttr(attributes.view);
          return value ? { 'data-tree-view': value } : {};
        },
      },
    };
  },

  parseHTML() {
    return [{ tag: 'div[data-type="tree-diagram"]' }];
  },

  renderHTML({ node, HTMLAttributes }) {
    const data = diagramFromAttrs(node.attrs as Record<string, unknown>);
    const attrs = mergeAttributes(HTMLAttributes, {
      'data-type': 'tree-diagram',
      'data-tree-version': String(TREE_DIAGRAM_VERSION),
      class: 'tree-diagram-block tree-diagram-export',
      dir: 'rtl',
      role: 'group',
      'aria-label': treeDiagramSummary(data),
    });
    return ['div', attrs, renderTreeDiagramElement(data, { maxWidth: 760, maxHeight: 980 })];
  },

  addNodeView() {
    return ({ node, editor, getPos }: { node: any; editor: Editor; getPos: () => number | undefined }) => {
      let current = node;
      const dom = document.createElement('div');
      dom.className = 'tree-diagram-block tree-diagram-live';
      dom.setAttribute('data-type', 'tree-diagram');
      dom.setAttribute('dir', 'rtl');
      dom.setAttribute('role', 'group');

      const toolbar = document.createElement('div');
      toolbar.className = 'tree-diagram-toolbar';
      toolbar.setAttribute('contenteditable', 'false');

      const title = document.createElement('span');
      title.className = 'tree-diagram-title';
      title.innerHTML = '<span class="tree-diagram-glyph" aria-hidden="true">⌘</span><span>نمودار درختی</span>';

      const meta = document.createElement('span');
      meta.className = 'tree-diagram-meta';

      const badge = document.createElement('span');
      badge.className = 'tree-diagram-ai-badge';
      badge.textContent = 'AI';
      badge.title = 'این نمودار با هوش مصنوعی پیش‌نویس شده است';

      const warning = document.createElement('span');
      warning.className = 'tree-diagram-warning-mark';
      warning.textContent = '!';
      warning.setAttribute('role', 'img');

      const edit = document.createElement('button');
      edit.type = 'button';
      edit.className = 'tree-diagram-edit-btn';
      edit.textContent = 'ویرایش';
      edit.setAttribute('aria-label', 'ویرایش نمودار درختی');
      edit.title = 'ویرایش کامل نمودار، ظاهر، چیدمان و تولید با هوش مصنوعی';

      const actions = document.createElement('span');
      actions.className = 'tree-diagram-actions';
      actions.append(badge, warning, edit);
      toolbar.append(title, meta, actions);

      const body = document.createElement('div');
      body.className = 'tree-diagram-canvas';
      body.setAttribute('contenteditable', 'false');

      const hint = document.createElement('div');
      hint.className = 'tree-diagram-hint';
      hint.textContent = 'برای ویرایش روی دکمهٔ ویرایش یا روی نمودار دوبار کلیک کنید.';

      dom.append(toolbar, body, hint);

      const openBuilder = (event?: Event) => {
        event?.preventDefault();
        event?.stopPropagation();
        document.dispatchEvent(new CustomEvent<TreeDiagramOpenDetail>(TREE_DIAGRAM_OPEN_EVENT, {
          detail: {
            editor,
            mode: 'edit',
            node: current,
            getPos: typeof getPos === 'function' ? getPos : undefined,
          },
        }));
      };
      const onEditMouseDown = (event: MouseEvent) => {
        event.preventDefault();
        event.stopPropagation();
      };
      const onEditClick = (event: MouseEvent) => {
        event.stopPropagation();
        openBuilder(event);
      };

      const paint = () => {
        const data = diagramFromAttrs(current.attrs as Record<string, unknown>);
        body.innerHTML = renderTreeDiagramSvg(data, { maxWidth: 760, maxHeight: 980 }).svg;
        const count = treeCount(data.root);
        const levels = treeDepth(data.root) + 1;
        meta.textContent = `${count.toLocaleString('fa-IR')} گره · ${levels.toLocaleString('fa-IR')} سطح`;
        badge.hidden = data.meta?.aiGenerated !== true;
        const warnings = data.meta?.warnings ?? [];
        warning.hidden = warnings.length === 0;
        warning.title = warnings.join('\n');
        const hasLarge = count > 120 || levels > 8;
        const hasTruncated = renderTreeDiagramSvg(data, { maxWidth: 760, maxHeight: 980 }).layout.nodes.some((n) => n.truncated);
        hint.textContent = hasLarge
          ? 'نمودار بزرگ است؛ برای پیمایش و بزرگ‌نمایی، ویرایشگر نمودار را باز کنید. برای درج در A4 نمودار به‌طور خودکار متناسب می‌شود.'
          : hasTruncated
            ? 'برچسب‌های بلند در پیش‌نمایش کوتاه شده‌اند؛ در ویرایشگر می‌توانید آن‌ها را کوتاه کنید.'
            : 'برای ویرایش روی دکمهٔ ویرایش یا روی نمودار دوبار کلیک کنید.';
      };
      paint();

      edit.addEventListener('mousedown', onEditMouseDown);
      edit.addEventListener('click', onEditClick);
      dom.addEventListener('dblclick', openBuilder);
      /* A single click on the SVG is left to ProseMirror so the atom node
         gets selected/deleted like an image; double-click opens the editor. */

      return {
        dom,
        update(updated: any) {
          if (updated.type.name !== TREE_DIAGRAM_NAME) return false;
          current = updated;
          paint();
          return true;
        },
        stopEvent(event: Event) {
          if (toolbar.contains(event.target as globalThis.Node)) return true;
          if (event.type === 'dblclick') return true;
          return false;
        },
        ignoreMutation() {
          return true;
        },
        destroy() {
          edit.removeEventListener('mousedown', onEditMouseDown);
          edit.removeEventListener('click', onEditClick);
          dom.removeEventListener('dblclick', openBuilder);
        },
      };
    };
  },
});
