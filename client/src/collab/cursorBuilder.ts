/* ═══════════════════════════════════════════════════════════════════════
   cursorBuilder — how a REMOTE collaborator's caret looks in the sheet.

   y-prosemirror's yCursorPlugin renders one widget per peer cursor plus an
   inline decoration for the peer's SELECTION. Both are pure ProseMirror
   decorations: they never become document nodes, never generate yjs ops and
   are ignored by autosave/export — which is exactly why remote presence can
   be drawn inside the editable surface safely.

   The caret is a thin bar in the peer's identity colour with a small name
   pill above it (RTL), so four people typing at once stay distinguishable
   at a glance. Everything is pointer-events:none + user-select:none so a
   remote caret can never steal a click, a selection or a drag.
   ═══════════════════════════════════════════════════════════════════════ */

import { Extension } from '@tiptap/core';
import type { Awareness } from 'y-protocols/awareness';
import { yCursorPlugin } from 'y-prosemirror';
import { PRESENCE_FALLBACK_COLOR, isValidPresenceColor, initialsOf } from './presenceColor';

export interface PresenceUser {
  name?: string;
  color?: string;
  avatar?: string | null;
  /** the peer's stable user id — carried for tooltips/debug, never rendered */
  id?: string;
}

/** resolve the colour a cursor/selection must use (never trust the wire) */
function colorOf(user: PresenceUser): string {
  return isValidPresenceColor(user?.color) ? user.color : PRESENCE_FALLBACK_COLOR;
}

/**
 * The remote caret: a 2px bar + a name pill. Returns an inline element so
 * ProseMirror can place it in the text flow (y-prosemirror's default builder
 * shape: zero-width chars around the visible widget keep it inline).
 */
export function remoteCursorBuilder(user: PresenceUser): HTMLElement {
  const color = colorOf(user);
  const cursor = document.createElement('span');
  cursor.className = 'pn-remote-caret';
  cursor.setAttribute('style', `--pn-caret-color: ${color}`);
  cursor.setAttribute('aria-hidden', 'true');
  cursor.setAttribute('contenteditable', 'false');
  /* a hit-test-free widget: clicks/drags must reach the real text */
  cursor.style.pointerEvents = 'none';
  cursor.style.userSelect = 'none';

  const label = document.createElement('span');
  label.className = 'pn-remote-caret-label';
  label.dir = 'rtl';
  /* the peer's own colour on the LOCAL side too (two «آبی»s can never be
     confused with each other because the pill carries the NAME) */
  const name = (user?.name ?? '').trim() || 'هم‌ویرایشگر';
  if (user?.avatar) {
    const img = document.createElement('img');
    img.src = user.avatar;
    img.alt = '';
    img.draggable = false;
    label.appendChild(img);
  } else {
    const dot = document.createElement('span');
    dot.className = 'pn-remote-caret-initial';
    dot.textContent = initialsOf(name);
    label.appendChild(dot);
  }
  label.appendChild(document.createTextNode(name));
  cursor.appendChild(label);

  const pad1 = document.createTextNode('\u2060');
  const pad2 = document.createTextNode('\u2060');
  cursor.insertBefore(pad1, label);
  cursor.appendChild(pad2);
  return cursor;
}

/**
 * The peer's SELECTION highlight — the same identity colour at low alpha,
 * matching y-prosemirror's expected DecorationAttrs shape.
 */
export function remoteSelectionBuilder(user: PresenceUser): { style: string; class: string } {
  const color = colorOf(user);
  return {
    style: `background-color: ${color}33; box-shadow: inset 0 -1.5px 0 ${color};`,
    class: 'pn-remote-selection',
  };
}

/**
 * TipTap extension wrapping y-prosemirror's yCursorPlugin.
 *
 * It MUST be an Extension: TipTap builds its plugin list exclusively from
 * `addProseMirrorPlugins()`, so a bare ProseMirror plugin dropped into the
 * `extensions` array is silently ignored (no error, no cursor drawn).
 */
export const RemoteCursors = Extension.create<{ awareness: Awareness | null }>({
  name: 'pnRemoteCursors',
  addOptions() { return { awareness: null }; },
  addProseMirrorPlugins() {
    const awareness = this.options.awareness;
    if (!awareness) return [];
    return [
      yCursorPlugin(awareness, {
        cursorBuilder: remoteCursorBuilder,
        selectionBuilder: remoteSelectionBuilder,
      }),
    ];
  },
});
