/**
 * TableEscape — the Enter/Shift+Enter contract for tables + «خروج از جدول».
 *
 * THE CONTRACT (what a Word/Docs user expects, and what the app promises):
 *
 *   Enter        → a NEW LINE inside the CURRENT CELL. Plain Enter never
 *                  leaves the table and never touches its structure; the
 *                  cell simply grows another paragraph (stock SplitBlock).
 *                  The former Space+Enter and «empty last block» escapes are
 *                  GONE: «فاصله بزن و اینتر» at the end of a line — the most
 *                  common typing rhythm — silently teleported the caret out
 *                  of the table, which is exactly the reported bug.
 *   Shift+Enter  → when the caret is in the LAST ROW of the table: EXIT the
 *                  table — a paragraph is created right AFTER it and the
 *                  caret continues there in ordinary text. In every other
 *                  row it stays the stock soft line-break inside the cell.
 *   ArrowDown    → caret at the very end of the last cell's last block: the
 *                  same exit, without needing a modifier (keyboard path).
 *   Backspace    → at the START of the empty paragraph right AFTER a table:
 *                  the caret returns INSIDE the table's last cell.
 *   Tap / click  → phones and tablets have no Shift key: tapping the empty
 *                  area BELOW a table that ends the page creates the
 *                  paragraph and puts the caret in it («زیر جدول بنویس»).
 *   Ribbon button→ the جدول contextual tab exposes the same exit as an
 *                  explicit tool (see exitTableFromCaret), so touch devices
 *                  always have a visible, discoverable way out of any cell.
 *
 * WHY the paragraph is created AFTER the table instead of growing the table:
 * a paragraph that follows the table is ordinary flowing text, so if the
 * table sits at the page bottom only the paragraph overflows to the next
 * page — the table itself never teleports.
 *
 * Ordering: registered LAST, so its handleKeyDown runs after the stock table
 * plugins (which no-op on these cases) and before ProseMirror's default
 * SplitBlock fallback — returning true intercepts exactly these cases and
 * leaves every other key behavior untouched.
 */

import { Extension } from '@tiptap/core';
import type { Editor } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import type { EditorView } from '@tiptap/pm/view';
import type { Node as PMNode, ResolvedPos } from 'prosemirror-model';
import { TextSelection } from 'prosemirror-state';

const key = new PluginKey('tableEscape');

/** Is the textblock `node` empty (no inline content at all)? */
function isEmptyTextblock(node: PMNode): boolean {
  return node.isTextblock && node.content.size === 0;
}

interface TableContext {
  /** the table node containing $pos */
  table: PMNode;
  /** doc position right AFTER the table (where a following paragraph goes) */
  tableEnd: number;
  /** the table's depth in the doc (for index/childCount checks) */
  tableDepth: number;
}

/**
 * Resolve the table context for a caret that sits in a cell:
 * doc > table > row > cell > … > textblock (the textblock may be nested one
 * level deeper — a list inside a cell — so depth is climbed generically).
 * Returns null when the caret is not inside a table cell.
 */
function tableContext($pos: ResolvedPos): TableContext | null {
  let tableDepth = $pos.depth;
  while (tableDepth > 0 && $pos.node(tableDepth).type.name !== 'table') tableDepth--;
  if (tableDepth === 0) return null;

  const rowDepth = tableDepth + 1;
  const cellDepth = tableDepth + 2;
  if ($pos.depth < cellDepth) return null;
  if ($pos.node(rowDepth).type.name !== 'tableRow') return null;
  const cell = $pos.node(cellDepth);
  if (cell.type.name !== 'tableCell' && cell.type.name !== 'tableHeader') return null;

  return { table: $pos.node(tableDepth), tableEnd: $pos.after(tableDepth), tableDepth };
}

/** the context when the caret sits anywhere in the table's LAST ROW */
function lastRowContext($pos: ResolvedPos): TableContext | null {
  const ctx = tableContext($pos);
  if (!ctx) return null;
  if ($pos.index(ctx.tableDepth) !== ctx.table.childCount - 1) return null;
  return ctx;
}

/** the context when the caret sits in the last block of the last cell of the
 *  last row (the «پایان جدول» position — ArrowDown's escape point) */
function lastCellContext($pos: ResolvedPos): TableContext | null {
  const ctx = lastRowContext($pos);
  if (!ctx) return null;
  const row = $pos.node(ctx.tableDepth + 1);
  const cell = $pos.node(ctx.tableDepth + 2);
  if ($pos.index(ctx.tableDepth + 1) !== row.childCount - 1) return null;
  if ($pos.index(ctx.tableDepth + 2) !== cell.childCount - 1) return null;
  return ctx;
}

/**
 * Move the caret to a textblock right AFTER the table at `tableEnd`, creating
 * an empty paragraph there when the next node is not already a textblock.
 * Returns false when the schema has no paragraph (nothing we can do).
 */
export function caretAfterTable(view: EditorView, tableEnd: number): boolean {
  const { state } = view;
  const tr = state.tr;
  try {
    const after = state.doc.nodeAt(tableEnd);
    if (after && after.isTextblock) {
      /* an existing paragraph below the table: just move the caret into it */
      tr.setSelection(TextSelection.create(state.doc, tableEnd + 1));
    } else {
      const para = state.schema.nodes.paragraph.create();
      tr.insert(tableEnd, para);
      tr.setSelection(TextSelection.create(tr.doc, tableEnd + 1));
    }
    tr.scrollIntoView();
    view.dispatch(tr);
    return true;
  } catch {
    return false;
  }
}

/**
 * PUBLIC COMMAND — «خروج از جدول» for the contextual ribbon (and any other
 * explicit trigger). Works from ANY cell, because the user deliberately
 * asked for it: on phones/tablets the Shift key does not exist, so this is
 * the guaranteed, visible way out of a table.
 */
export function exitTableFromCaret(editor: Editor): boolean {
  try {
    const ctx = tableContext(editor.state.selection.$from);
    if (!ctx) return false;
    return caretAfterTable(editor.view, ctx.tableEnd);
  } catch {
    return false;
  }
}

export const TableEscape = Extension.create({
  name: 'tableEscape',

  addProseMirrorPlugins() {
    return [
      new Plugin({
        key,
        view: (view: EditorView) => {
          /* ── TOUCH PATH: tap the empty sheet area under a table that ends
             the document → a paragraph is created after it and the caret
             lands there («زیر جدول بنویس» without a Shift key).

             WHY the DOCUMENT, not the sheet element: at plugin-view
             construction TipTap has built the EditorView but React has not
             mounted it yet, so `view.dom.closest('.page-paper')` is null and
             a listener attached to it NEVER existed — the touch escape
             silently did nothing on every device (measured: tap 30 px under
             the table → no paragraph, no caret). Capture on the document is
             independent of mount timing and still runs BEFORE the row-resize
             strip's own handlers (.pn-row-resize-handle covers exactly that
             band of empty paper), so the tap belongs to the user's intent.
             Only a CLICK is handled: a real resize drag never fires one.
             Each page editor filters by its OWN sheet (`.page-paper`
             containment), so multi-page documents never cross-trigger. */
          let destroyed = false;
          /* a real TAP, not a drag release: the ⋮⋮ block drag ends with a
             mouseup/click under the table — that click is the END of a
             drag gesture and must never be read as «زیر جدول بنویس»
             (measured: reordering the table under its own drop point
             appended a stray paragraph after it). */
          let downAt: { x: number; y: number; t: number } | null = null;
          const onDown = (event: Event) => {
            const e = event as MouseEvent;
            downAt = { x: e.clientX, y: e.clientY, t: Date.now() };
          };
          const isTap = (event: MouseEvent) => {
            if (event.detail === 0) return false; // keyboard-generated click
            if (!downAt) return false;
            const fresh = Date.now() - downAt.t < 900;
            const still = Math.hypot(event.clientX - downAt.x, event.clientY - downAt.y) <= 6;
            downAt = null;
            return fresh && still;
          };
          const onCaptureClick = (event: MouseEvent) => {
            if (destroyed || view.isDestroyed) return;
            const dom = view.dom;
            /* the sheet, not just the editor wrapper: the editor root ends at
               its last block, so the empty paper below the table belongs to
               `.page-paper` — that is where a finger lands. */
            const host = dom.closest('.page-paper');
            if (!host) return;
            const target = event.target as Element | null;
            if (!target || !host.contains(target)) return; // another page's tap
            if (!isTap(event)) return; // drag release / programmatic click
            const doc = view.state.doc;
            const last = doc.lastChild;
            if (!last || last.type.name !== 'table') return;
            const lastEl = dom.lastElementChild as HTMLElement | null;
            if (!lastEl) return;
            const rect = lastEl.getBoundingClientRect();
            /* at or below the table's bottom edge, and on this editor's sheet */
            if (event.clientY < rect.bottom - 1) return;
            if (event.clientY < dom.getBoundingClientRect().top) return;
            if (caretAfterTable(view, doc.content.size)) {
              event.preventDefault();
              event.stopPropagation();
            }
          };
          document.addEventListener('pointerdown', onDown, true);
          document.addEventListener('click', onCaptureClick, true);

          return {
            destroy() {
              destroyed = true;
              document.removeEventListener('pointerdown', onDown, true);
              document.removeEventListener('click', onCaptureClick, true);
            },
          };
        },

        props: {
          handleKeyDown: (view, event) => {
            const { state } = view;
            const { $from, empty } = state.selection;
            if (!empty) return false;

            /* ── Shift+Enter in the LAST ROW → leave the table ──
               (any cell of the last row: that is where the user finishes
               writing and expects the document to continue below) */
            if (event.key === 'Enter' && event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
              const ctx = lastRowContext($from);
              if (!ctx) return false; // stock soft break inside the cell
              return caretAfterTable(view, ctx.tableEnd);
            }

            /* ── plain Enter: NEVER escapes — a new line inside the cell.
                  Returning false lets the stock SplitBlock do exactly that,
                  so the cell grows a paragraph and the table structure is
                  untouched (the reported «Enter باید خط بعدی تو سلول»). ── */
            if (event.key === 'Enter' && !event.shiftKey && !event.ctrlKey && !event.metaKey && !event.altKey) {
              return false;
            }

            /* ── ArrowDown: caret at the END of the last cell's last block —
               escape without requiring an empty paragraph first ── */
            if (event.key === 'ArrowDown' && !event.shiftKey) {
              const block = $from.parent;
              if ($from.parentOffset !== block.content.size) return false;
              if (isEmptyTextblock(block)) return false;
              const ctx = lastCellContext($from);
              if (!ctx) return false;
              return caretAfterTable(view, ctx.tableEnd);
            }

            /* ── Backspace: caret at the START of the empty paragraph right
               after a table → caret returns INSIDE the table's last cell ── */
            if (event.key === 'Backspace') {
              if ($from.parentOffset !== 0) return false;
              if (!isEmptyTextblock($from.parent)) return false;
              if ($from.depth < 1) return false;
              const beforePos = $from.before(); // start of the parent block
              const nodeBefore = state.doc.nodeAt(beforePos);
              if (!nodeBefore || nodeBefore.type.name !== 'table') return false;

              try {
                // just inside the table's end — near(…, -1) walks BACKWARD to
                // the nearest text-caret position = end of the last cell
                const $inside = state.doc.resolve(beforePos - 1);
                const tr = state.tr;
                tr.setSelection(TextSelection.near($inside, -1));
                tr.scrollIntoView();
                view.dispatch(tr);
                return true;
              } catch {
                return false;
              }
            }

            return false;
          },
        },
      }),
    ];
  },
});
