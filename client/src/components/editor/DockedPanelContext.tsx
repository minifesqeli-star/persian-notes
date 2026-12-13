import { createContext, useContext } from 'react';

/* ────────────────────────────────────────────────────────────────────────
   DockedPanelContext — «آیا این محتوا داخل ستون چپِ داک‌شده رندر می‌شود؟»

   Every tool that used to open as a floating SidePanel/Modal asked the host
   for its frame: a header with a ✕, a backdrop-free but *floating* box, and
   its own Escape handler. Inside the editor's left column all of that already
   exists (the column IS the frame), so passing `docked` down through five
   component signatures would only repeat the same prop. The provider sits in
   PageSidebar's panel branch; the bodies read it with useDockedPanel() and:
     • skip the floating chrome (no portal, no second header, no Escape),
     • collapse their wide two-column desktop grids into one stacked column,
       because the column is ~336px wide — `md:` breakpoints follow the
       VIEWPORT, not this container, so they would squeeze the content.

   Outside the editor column nothing changes: the same components still open
   as real panels/modals (e.g. کادرهای آموزشی in تنظیمات).
   ──────────────────────────────────────────────────────────────────────── */

export const DockedPanelContext = createContext(false);

/** true only inside the editor's docked tool column */
export function useDockedPanel(): boolean {
  return useContext(DockedPanelContext);
}
