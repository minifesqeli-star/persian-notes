/* ═══════════════════════════════════════════════════════════════════════
   presenceColor — ONE deterministic identity colour per collaborator.

   Why a module: the SAME colour must show up in every surface a peer appears
   in — the live caret + selection in the sheet, the presence chip avatars,
   the popover rows. Deriving the colour from the user id (instead of a seat
   index or arrival order) keeps it stable while people join/leave and is
   identical on every client, so «کاربر آبی» stays آبی everywhere.

   Format: 6-digit hex ONLY. y-prosemirror's cursor plugin accepts nothing
   else (it warns and falls back to orange otherwise).
   ═══════════════════════════════════════════════════════════════════════ */

/** distinct, readable hues — works on the white A4 sheet AND on the dark theme */
export const PRESENCE_COLORS = [
  '#2563eb', // آبی
  '#059669', // سبز
  '#d97706', // نارنجی
  '#dc2626', // قرمز
  '#7c3aed', // بنفش
  '#0891b2', // فیروزه‌ای
  '#db2777', // صورتی
  '#65a30d', // زیتونی
] as const;

/** fallback when a peer publishes no/invalid colour */
export const PRESENCE_FALLBACK_COLOR = '#d97706';

const HEX6 = /^#[0-9a-fA-F]{6}$/;

export function isValidPresenceColor(color: unknown): color is string {
  return typeof color === 'string' && HEX6.test(color);
}

/** stable hash — FNV-1a over the id; same id ⇒ same colour on every client */
function hashOf(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** the colour of a collaborator — deterministic, never changes for an id */
export function colorForUser(userId: string | null | undefined): string {
  if (!userId) return PRESENCE_COLORS[0];
  return PRESENCE_COLORS[hashOf(userId) % PRESENCE_COLORS.length];
}

/** first letter of a display name (avatar/colour chips) */
export function initialsOf(name: string | null | undefined): string {
  const t = (name ?? '').trim();
  return t ? t.slice(0, 1) : '؟';
}
