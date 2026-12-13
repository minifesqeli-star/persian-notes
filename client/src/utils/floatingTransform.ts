import type { FloatingElement } from '@/components/editor/FloatingLayer';
import type { PageGeometry } from './pageGeometry';

/**
 * Decision B — Floating Object Coordinate Transformation:
 *
 * Floating objects store `(x, y, width, height)` in CSS px relative to the
 * page's writable content box (`writableWidth × writableHeight`).
 *
 * Formula:
 *   oldAvailW = max(0, oldGeom.writable.width  - obj.width)
 *   oldAvailH = max(0, oldGeom.writable.height - obj.height)
 *   relX = oldAvailW > 0 ? clamp(obj.x / oldAvailW, 0, 1) : 0
 *   relY = oldAvailH > 0 ? clamp(obj.y / oldAvailH, 0, 1) : 0
 *   newAvailW = max(0, newGeom.writable.width  - obj.width)
 *   newAvailH = max(0, newGeom.writable.height - obj.height)
 *   newX = clamp(round(relX * newAvailW), 0, newAvailW)
 *   newY = clamp(round(relY * newAvailH), 0, newAvailH)
 *
 * Properties:
 * - Preserves `width` and `height` (no automatic scaling).
 * - Oversized objects (`obj.width > newGeom.writable.width`) clamp cleanly to 0
 *   without negative coordinates, silent deletion, or identity loss.
 * - Deterministic & idempotent: if `oldGeom` === `newGeom`, returns object unchanged.
 */
export function samePageGeometry(a: PageGeometry, b: PageGeometry): boolean {
  return (
    a.widthPx === b.widthPx &&
    a.heightPx === b.heightPx &&
    a.writable.width === b.writable.width &&
    a.writable.height === b.writable.height
  );
}

export function transformFloatingObjectPosition(
  object: FloatingElement,
  oldGeometry: PageGeometry,
  newGeometry: PageGeometry,
): FloatingElement {
  if (samePageGeometry(oldGeometry, newGeometry)) {
    return object;
  }

  const oldAvailW = Math.max(0, oldGeometry.writable.width - object.width);
  const oldAvailH = Math.max(0, oldGeometry.writable.height - object.height);

  const relX = oldAvailW > 0 ? Math.min(1, Math.max(0, object.x / oldAvailW)) : 0;
  const relY = oldAvailH > 0 ? Math.min(1, Math.max(0, object.y / oldAvailH)) : 0;

  const newAvailW = Math.max(0, newGeometry.writable.width - object.width);
  const newAvailH = Math.max(0, newGeometry.writable.height - object.height);

  const newX = Math.min(newAvailW, Math.max(0, Math.round(relX * newAvailW)));
  const newY = Math.min(newAvailH, Math.max(0, Math.round(relY * newAvailH)));

  if (newX === object.x && newY === object.y) return object;
  return { ...object, x: newX, y: newY };
}

export function transformFloatingElements(
  objects: FloatingElement[],
  oldGeometry: PageGeometry,
  newGeometry: PageGeometry,
): FloatingElement[] {
  if (samePageGeometry(oldGeometry, newGeometry) || objects.length === 0) return objects;
  return objects.map((obj) => transformFloatingObjectPosition(obj, oldGeometry, newGeometry));
}
