/* ════════════════════════════════════════════════════════════════════════
   ELEMENT ID — a stable identifier on every top-level block.

   Why a global attribute: the element override map is keyed by this id, and
   the id must survive save, reload, reordering and text edits. A value
   derived from content or array position would break on every edit, so the
   id is stored in the node attrs (TipTap JSON) and rendered as
   `data-pn-el`, which is also the CSS selector the projection uses.

   Two invariants are enforced by the plugin below, on every transaction:

   1. every top-level block has an id (legacy documents are migrated the
      first time they are opened — the id then rides the normal save path),
   2. no id appears twice in one page. A pasted or duplicated block keeps its
      source id for one transaction, then gets a fresh one — so paste never
      re-points another element's override.

   The id is never regenerated for a block that already has one, and
   `addToHistory: false` keeps migration out of the undo stack.
   ════════════════════════════════════════════════════════════════════════ */

import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { Node as ProseMirrorNode } from '@tiptap/pm/model';
import { ELEMENT_ID_PATTERN } from '../../theme/designCatalog';
import { isElementBlockType } from '../../utils/elementOverrides';

export const ELEMENT_ID_ATTR = 'elementId';

/** new id — `el-` + 14 url-safe characters from the platform CSPRNG */
export function newElementId(): string {
  const bytes = new Uint8Array(12);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  const body = Array.from(bytes, (b) => b.toString(36).padStart(2, '0')).join('').slice(0, 14);
  return `el-${body}`;
}

/** deterministic id for migration — same document, same ids, run after run */
export function deterministicElementId(pageKey: string, index: number): string {
  const input = `${pageKey}:${index}`;
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < input.length; i += 1) {
    h1 = Math.imul(h1 ^ input.charCodeAt(i), 0x01000193) >>> 0;
    h2 = Math.imul(h2 + input.charCodeAt(i), 0x85ebca6b) >>> 0;
  }
  return `el-${h1.toString(36).padStart(7, '0')}${h2.toString(36).padStart(7, '0')}`.slice(0, 17);
}

/** true when the id is well formed */
export function isValidElementId(value: unknown): value is string {
  return typeof value === 'string' && ELEMENT_ID_PATTERN.test(value);
}

export interface ElementIdOptions {
  /** salt for deterministic migration (e.g. the page id); used only when a
   *  block has no id and the caller asked for deterministic ids */
  pageKey?: string;
  /** deterministic migration instead of random ids */
  deterministic?: boolean;
}

function nodeId(node: ProseMirrorNode): string | null {
  const raw = node.attrs?.[ELEMENT_ID_ATTR];
  return isValidElementId(raw) ? raw : null;
}

/** assign missing/duplicate ids inside one page document */
export function normalizeElementIds(
  doc: ProseMirrorNode,
  options: ElementIdOptions = {},
): Array<{ pos: number; id: string }> {
  const seen = new Set<string>();
  const fixes: Array<{ pos: number; id: string }> = [];
  let offset = 0;
  doc.forEach((child, childOffset) => {
    offset = childOffset;
    if (!isElementBlockType(child.type.name)) return;
    const id = nodeId(child);
    const duplicate = id !== null && seen.has(id);
    if (id && !duplicate) {
      seen.add(id);
      return;
    }
    const next = options.deterministic
      ? deterministicElementId(options.pageKey ?? 'page', childOffset)
      : newElementId();
    const candidate = seen.has(next) || fixes.some((f) => f.id === next) ? newElementId() : next;
    seen.add(candidate);
    fixes.push({ pos: offset, id: candidate });
  });
  return fixes;
}

export const ElementId = Extension.create<ElementIdOptions>({
  name: 'elementId',

  addOptions() {
    return { pageKey: 'page', deterministic: false };
  },

  addGlobalAttributes() {
    return [
      {
        types: [
          'paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock',
          'table', 'image', 'horizontalRule', 'taskList', 'pageBreak',
          'calloutBlock', 'questionBlock', 'exampleBlock', 'keyTermBlock', 'formulaBlock',
          'comparisonTable', 'timeline', 'footnoteBlock', 'longAnswerBlock', 'highlightBox',
          'referenceBlock', 'proConBlock', 'codeOutputBlock', 'trueFalseBlock', 'mcqBlock',
          'matrixCompareBlock', 'orderStepsBlock', 'treeDiagram', 'equationBlock',
        ],
        attributes: {
          [ELEMENT_ID_ATTR]: {
            default: null,
            parseHTML: (element: HTMLElement) =>
              element.getAttribute('data-pn-el') ?? null,
            renderHTML: (attributes: Record<string, unknown>) => {
              const id = attributes[ELEMENT_ID_ATTR];
              return isValidElementId(id) ? { 'data-pn-el': id } : {};
            },
          },
        },
      },
    ];
  },

  addProseMirrorPlugins() {
    const options = this.options;
    return [
      new Plugin({
        key: new PluginKey('pnElementIds'),
        /* after any change — including a paste or a duplicate command — give
           every un-id'd or duplicated block a fresh stable id */
        appendTransaction(transactions, _oldState, newState) {
          if (!transactions.some((tr) => tr.docChanged)) return null;
          const fixes = normalizeElementIds(newState.doc, options);
          if (!fixes.length) return null;
          const tr = newState.tr;
          for (const fix of fixes) {
            tr.setNodeMarkup(fix.pos, undefined, {
              ...newState.doc.nodeAt(fix.pos)?.attrs,
              [ELEMENT_ID_ATTR]: fix.id,
            });
          }
          tr.setMeta('addToHistory', false);
          tr.setMeta('pnElementIds', true);
          return tr;
        },
      }),
    ];
  },
});

export default ElementId;
