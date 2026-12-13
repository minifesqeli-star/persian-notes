import { faDigits } from '@/utils/fa';
import type { PageGeometry } from './pageGeometry';

/**
 * Phase 4.2 — document-level running header / footer / page number renderer.
 *
 * ONE pure function feeds BOTH the editor sheet and the print/PDF export, so
 * the running heads are pixel-identical in both. Positions come only from the
 * centralized `PageGeometry.running` values (never computed in React).
 *
 * Semantics:
 * - Header/footer text render only when enabled AND non-empty (geometry has
 *   already reserved their band only in that case).
 * - Page number uses the real document page sequence (caller passes i+1 of the
 *   `DocPage` / export order), so insert/remove/reorder stay correct.
 * - Placement is direction-aware: in the RTL sheet "start" is the RIGHT edge
 *   and "end" is the LEFT edge.
 * - Footer text and the page number never collide: they occupy separate zones
 *   of a three-zone row. Long text truncates with an ellipsis (never clipped
 *   silently over content, never hidden behind the page number).
 */

export function formatPageNumber(n: number, format: 'latin' | 'persian'): string {
  if (!Number.isFinite(n) || n <= 0) return '';
  return format === 'persian' ? faDigits(n) : String(n);
}

function esc(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const ZONE = (align: 'right' | 'center' | 'left') =>
  `flex:1;min-width:0;text-align:${align};white-space:nowrap;overflow:hidden;text-overflow:ellipsis;`;

export function runningHeadsHtml(geom: PageGeometry, pageNumber: number): string {
  if (geom.isLegacy) return '';
  const { running, writable } = geom;
  const parts: string[] = [];

  if (running.headerEnabled && running.headerText) {
    parts.push(
      `<div style="position:absolute;left:${writable.x}px;width:${writable.width}px;top:${running.headerTopPx}px;` +
        `font-size:12px;line-height:1.3;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;` +
        `color:var(--page-ink,#3a3a3a);opacity:.82;pointer-events:none;z-index:2;">${esc(running.headerText)}</div>`,
    );
  }

  const pn = running.pageNumber;
  const showNumber = Boolean(pn && pn.enabled && pageNumber > 0);
  if (running.footerEnabled || showNumber) {
    const zones: Record<'start' | 'center' | 'end', string> = { start: '', center: '', end: '' };
    if (running.footerEnabled && running.footerText) {
      /* keep footer text away from the page number's own zone */
      const zone = pn && pn.enabled && pn.position === 'center' ? 'start' : 'center';
      zones[zone] += esc(running.footerText);
    }
    if (showNumber && pn) {
      zones[pn.position] += `<span style="font-weight:600">${esc(formatPageNumber(pageNumber, pn.format))}</span>`;
    }
    parts.push(
      `<div dir="rtl" style="position:absolute;left:${writable.x}px;width:${writable.width}px;bottom:${running.footerBottomPx}px;` +
        `display:flex;align-items:center;gap:8px;font-size:12px;line-height:1.3;` +
        `color:var(--page-ink,#3a3a3a);opacity:.82;pointer-events:none;z-index:2;">` +
        `<span style="${ZONE('right')}">${zones.start}</span>` +
        `<span style="${ZONE('center')}">${zones.center}</span>` +
        `<span style="${ZONE('left')}">${zones.end}</span>` +
        `</div>`,
    );
  }

  return parts.join('');
}
