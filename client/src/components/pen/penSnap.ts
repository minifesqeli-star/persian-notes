import { detectClosedShape } from './penStroke';
import type { PenSettings, PenStroke } from './penStore';

export const SNAP_HOLD_MS = 450;
export const SNAP_DRIFT_PX = 5;

export function snapHeldStroke(stroke: PenStroke, settings: Pick<PenSettings, 'snapShape' | 'snapStraight'>, held: boolean): PenStroke {
  if (!held || stroke.tool === 'laser' || stroke.points.length < 3) return stroke;
  if (settings.snapShape) {
    const shape = detectClosedShape(stroke.points);
    if (shape) return { ...stroke, shape };
  }
  if (!settings.snapStraight) return stroke;
  const first = stroke.points[0]!, last = stroke.points[stroke.points.length - 1]!;
  const dx = last.x - first.x, dy = last.y - first.y;
  const span = Math.hypot(dx, dy);
  if (span < 36) return stroke;
  let length = 0;
  let previous = first;
  for (const point of stroke.points) {
    if (Math.abs((point.x - first.x) * dy - (point.y - first.y) * dx) / span > Math.max(3, span * 0.1)) return stroke;
    length += Math.hypot(point.x - previous.x, point.y - previous.y);
    previous = point;
  }
  if (length > span * 1.25) return stroke;
  return { ...stroke, points: [first, last] };
}
