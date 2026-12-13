/**
 * SVG renderer for tree diagrams.
 *
 * One renderer feeds the NodeView, TipTap's `renderHTML` (HTML/PDF export),
 * and the builder preview. It is pure string generation plus DOM injection;
 * no React, no NodeView-only markup. The static output therefore survives
 * `getHTML()` → server export → print/PDF without a mounted editor.
 */
import {
  layoutTree,
  normalizeTreeDiagram,
  treeCount,
  treeDepth,
  type LaidOutTreeNode,
  type TreeDiagramData,
  type TreeLayout,
  type TreeNodeStyle,
} from '@/editor/treeDiagram';

export interface TreeRenderOptions {
  /** When set, the SVG is scaled down proportionally to fit this width and
   *  (optionally) height. It is never enlarged, and never clipped. */
  maxWidth?: number;
  maxHeight?: number;
  selectedId?: string | null;
  interactive?: boolean;
}

export interface RenderedTreeDiagram {
  svg: string;
  layout: TreeLayout;
  width: number;
  height: number;
  naturalWidth: number;
  naturalHeight: number;
  scale: number;
}

const escapeXml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const num = (n: number): string => (Math.round(n * 100) / 100).toString();

function nodeStyle(data: TreeDiagramData, nodeStyleOverride?: Partial<TreeNodeStyle>): TreeNodeStyle {
  return { ...data.style, ...(nodeStyleOverride ?? {}) };
}

function shapeMarkup(node: LaidOutTreeNode, style: TreeNodeStyle): string {
  const { x, y, width, height } = node;
  const common = `fill="${escapeXml(style.background)}" stroke="${escapeXml(style.borderColor)}" stroke-width="${num(style.borderWidth)}"`;
  if (style.shape === 'ellipse') {
    return `<ellipse cx="${num(x + width / 2)}" cy="${num(y + height / 2)}" rx="${num(width / 2)}" ry="${num(height / 2)}" ${common} />`;
  }
  if (style.shape === 'diamond') {
    const cx = x + width / 2;
    const cy = y + height / 2;
    return `<polygon points="${num(cx)},${num(y)} ${num(x + width)},${num(cy)} ${num(cx)},${num(y + height)} ${num(x)},${num(cy)}" ${common} />`;
  }
  if (style.shape === 'hexagon') {
    const inset = Math.min(width * 0.13, height * 0.42);
    const cy = y + height / 2;
    return `<polygon points="${num(x + inset)},${num(y)} ${num(x + width - inset)},${num(y)} ${num(x + width)},${num(cy)} ${num(x + width - inset)},${num(y + height)} ${num(x + inset)},${num(y + height)} ${num(x)},${num(cy)}" ${common} />`;
  }
  const radius = style.shape === 'pill'
    ? height / 2
    : style.shape === 'rect'
      ? 0
      : Math.min(style.radius, height / 2);
  return `<rect x="${num(x)}" y="${num(y)}" width="${num(width)}" height="${num(height)}" rx="${num(radius)}" ${common} />`;
}

function textMarkup(node: LaidOutTreeNode, style: TreeNodeStyle): string {
  const cx = node.x + node.width / 2;
  const lineHeight = style.fontSize * 1.55;
  const firstY = node.y + node.height / 2 - ((node.lines.length - 1) * lineHeight) / 2;
  const lines = node.lines
    .map((line, i) => `<tspan x="${num(cx)}" y="${num(firstY + i * lineHeight)}">${escapeXml(line)}</tspan>`)
    .join('');
  return `<text text-anchor="middle" dominant-baseline="central" direction="rtl" style="unicode-bidi:plaintext" font-family="${escapeXml(style.fontFamily)}" font-size="${num(style.fontSize)}" font-weight="${style.bold ? 700 : 500}" fill="${escapeXml(style.textColor)}" pointer-events="none">${lines}</text>`;
}

function collapsedBadge(node: LaidOutTreeNode, data: TreeDiagramData): string {
  if (!node.collapsed || node.hiddenCount <= 0) return '';
  const label = `+${node.hiddenCount}`;
  const x = node.x + node.width - 18;
  const y = node.y - 17;
  return `<g class="pn-tree-collapsed-badge" pointer-events="none"><rect x="${num(x)}" y="${num(y)}" width="${Math.max(28, 15 + label.length * 7)}" height="16" rx="8" fill="${escapeXml(data.style.connectorColor)}"/><text x="${num(x + Math.max(28, 15 + label.length * 7) / 2)}" y="${num(y + 8)}" text-anchor="middle" dominant-baseline="central" font-family="${escapeXml(data.style.fontFamily)}" font-size="9" font-weight="700" fill="#ffffff">${escapeXml(label)}</text></g>`;
}

function dashArray(style: string): string {
  if (style === 'dashed') return ' stroke-dasharray="7 5"';
  if (style === 'dotted') return ' stroke-dasharray="1 4" stroke-linecap="round"';
  return '';
}

function nodeAriaLabel(node: LaidOutTreeNode): string {
  const parts = [node.node.label];
  if (node.depth > 0) parts.push(`سطح ${node.depth + 1}`);
  if (node.collapsed && node.hiddenCount) parts.push(`${node.hiddenCount} گرهٔ پنهان`);
  return parts.join('، ');
}

/**
 * Render a complete SVG. With `maxWidth`/`maxHeight`, the viewBox still holds
 * the full natural tree and only the output dimensions shrink — nothing is
 * cut off. This is how an oversized diagram is kept on an A4 page.
 */
export function renderTreeDiagramSvg(dataInput: TreeDiagramData, options: TreeRenderOptions = {}): RenderedTreeDiagram {
  const data = normalizeTreeDiagram(dataInput);
  const layout = layoutTree(data, 24);
  const naturalWidth = Math.max(1, layout.width);
  const naturalHeight = Math.max(1, layout.height);
  const widthScale = options.maxWidth ? Math.min(1, options.maxWidth / naturalWidth) : 1;
  const heightScale = options.maxHeight ? Math.min(1, options.maxHeight / naturalHeight) : 1;
  const scale = Math.max(0.02, Math.min(widthScale, heightScale));
  const width = Math.max(1, Math.floor(naturalWidth * scale));
  const height = Math.max(1, Math.floor(naturalHeight * scale));
  const count = treeCount(data.root);
  const depth = treeDepth(data.root);
  const summary = `نمودار درختی «${data.root.label}» با ${count} گره و ${depth + 1} سطح`;
  const selectedId = options.interactive ? options.selectedId ?? null : null;

  const edgeMarkup = layout.edges
    .map((edge) => `<path class="pn-tree-edge" d="${edge.path}" fill="none" stroke="${escapeXml(data.style.connectorColor)}" stroke-width="${num(data.style.connectorWidth)}" stroke-linejoin="round" stroke-linecap="round"${dashArray(data.style.connectorStyle)} data-edge-from="${escapeXml(edge.from)}" data-edge-to="${escapeXml(edge.to)}"/>`)
    .join('');

  const nodeMarkup = layout.nodes
    .map((node) => {
      const style = nodeStyle(data, node.node.style);
      const selected = node.node.id === selectedId;
      const ring = selected
        ? `<rect x="${num(node.x - 5)}" y="${num(node.y - 5)}" width="${num(node.width + 10)}" height="${num(node.height + 10)}" rx="${num(Math.min(style.radius + 4, (node.height + 10) / 2))}" fill="none" stroke="#0ea5e9" stroke-width="2.5" stroke-dasharray="5 3" pointer-events="none"/>`
        : '';
      const attrs = options.interactive
        ? ` tabindex="-1" role="button" aria-label="${escapeXml(nodeAriaLabel(node))}" style="cursor:pointer"`
        : '';
      return `<g class="pn-tree-node${selected ? ' is-selected' : ''}" data-tree-node="${escapeXml(node.node.id)}" data-tree-depth="${node.depth}" data-tree-collapsed="${node.collapsed ? '1' : '0'}"${attrs}>${shapeMarkup(node, style)}${textMarkup(node, style)}${collapsedBadge(node, data)}${ring}</g>`;
    })
    .join('');

  const svg = [
    `<svg xmlns="http://www.w3.org/2000/svg" class="pn-tree-svg" width="${width}" height="${height}" viewBox="0 0 ${naturalWidth} ${naturalHeight}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeXml(summary)}" style="display:block;width:100%;height:auto;max-width:${width}px;overflow:visible">`,
    `<title>${escapeXml(data.root.label)}</title>`,
    `<desc>${escapeXml(summary)}</desc>`,
    `<g class="pn-tree-edges">${edgeMarkup}</g>`,
    `<g class="pn-tree-nodes">${nodeMarkup}</g>`,
    `</svg>`,
  ].join('');

  return { svg, layout, width, height, naturalWidth, naturalHeight, scale };
}

/** A DOM wrapper used by `renderHTML` and the NodeView. */
export function renderTreeDiagramElement(data: TreeDiagramData, options: TreeRenderOptions = {}): HTMLElement {
  const rendered = renderTreeDiagramSvg(data, { maxWidth: 760, maxHeight: 980, ...options });
  const wrapper = document.createElement('div');
  wrapper.className = 'tree-diagram-static';
  wrapper.setAttribute('dir', 'rtl');
  wrapper.setAttribute('role', 'group');
  wrapper.setAttribute('aria-label', `نمودار درختی ${normalizeTreeDiagram(data).root.label}`);
  wrapper.innerHTML = rendered.svg;
  return wrapper;
}

/** Human/ARIA summary reused by the node and the builder. */
export function treeDiagramSummary(data: TreeDiagramData): string {
  const normalized = normalizeTreeDiagram(data);
  return `«${normalized.root.label}» — ${treeCount(normalized.root)} گره، ${treeDepth(normalized.root) + 1} سطح`;
}
