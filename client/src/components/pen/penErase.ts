import type { PenPoint, PenStroke } from './penStore';

const EPS = 1e-8;

export function inkBounds(points: PenPoint[]) {
  if (!points.length) return null;
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (const { x, y } of points) {
    left = Math.min(left, x); top = Math.min(top, y);
    right = Math.max(right, x); bottom = Math.max(bottom, y);
  }
  return { left, top, right, bottom };
}

const eraseBounds = new WeakMap<PenStroke, ReturnType<typeof inkBounds>>();

export function mightTouchInk(stroke: PenStroke, from: PenPoint, to: PenPoint, radius: number): boolean {
  let bounds = eraseBounds.get(stroke);
  if (bounds === undefined) {
    bounds = inkBounds(stroke.points);
    eraseBounds.set(stroke, bounds);
  }
  if (!bounds) return false;
  // Pressure widths stay below twice the base width, so this broad test
  // includes the full rendered outline without generating stroke geometry.
  const pad = radius + Math.max(1, stroke.width);
  return bounds.right >= Math.min(from.x, to.x) - pad
    && bounds.left <= Math.max(from.x, to.x) + pad
    && bounds.bottom >= Math.min(from.y, to.y) - pad
    && bounds.top <= Math.max(from.y, to.y) + pad;
}

function interpolate(a: PenPoint, b: PenPoint, t: number): PenPoint {
  if (t <= EPS) return a;
  if (t >= 1 - EPS) return b;
  const point: PenPoint = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, p: a.p + (b.p - a.p) * t };
  if (a.t != null && b.t != null) point.t = a.t + (b.t - a.t) * t;
  return point;
}

function distanceToSweep(p: PenPoint, from: PenPoint, to: PenPoint): number {
  const x = to.x - from.x, y = to.y - from.y;
  const lengthSquared = x * x + y * y;
  const t = lengthSquared ? Math.max(0, Math.min(1, ((p.x - from.x) * x + (p.y - from.y) * y) / lengthSquared)) : 0;
  return Math.hypot(p.x - from.x - t * x, p.y - from.y - t * y);
}

function outsideIntervals(a: PenPoint, b: PenPoint, from: PenPoint, to: PenPoint, radius: number) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared < EPS) return distanceToSweep(a, from, to) <= radius ? [] : [[0, 1]];
  const roots = [0, 1];
  function add(t: number) { if (t > EPS && t < 1 - EPS) roots.push(t); }
  for (const center of [from, to]) {
    const x = a.x - center.x, y = a.y - center.y;
    const dot = x * dx + y * dy;
    const discriminant = dot * dot - lengthSquared * (x * x + y * y - radius * radius);
    if (discriminant <= 0) continue;
    const delta = Math.sqrt(discriminant);
    add((-dot - delta) / lengthSquared);
    add((-dot + delta) / lengthSquared);
  }
  const sx = to.x - from.x, sy = to.y - from.y;
  const cross = dx * sy - dy * sx;
  if (Math.abs(cross) > EPS) {
    const offset = (a.x - from.x) * sy - (a.y - from.y) * sx;
    const limit = radius * Math.hypot(sx, sy);
    add((limit - offset) / cross);
    add((-limit - offset) / cross);
  }
  roots.sort((x, y) => x - y);
  const outside: number[][] = [];
  for (let i = 1; i < roots.length; i++) {
    const start = roots[i - 1]!, end = roots[i]!;
    if (end - start <= EPS || distanceToSweep(interpolate(a, b, (start + end) / 2), from, to) < radius - EPS) continue;
    const previous = outside[outside.length - 1];
    if (previous && start - previous[1]! <= EPS) previous[1] = end;
    else outside.push([start, end]);
  }
  return outside;
}

function shapeOutline(stroke: PenStroke): PenPoint[] {
  const bounds = inkBounds(stroke.points);
  if (!bounds || !stroke.shape || stroke.shape === 'line') return stroke.points;
  const { left, top, right, bottom } = bounds;
  const point = (x: number, y: number): PenPoint => ({ x, y, p: 0.5 });
  const result: PenPoint[] = [];
  const arc = (cx: number, cy: number, rx: number, ry: number, start: number, sweep: number, count: number) => {
    for (let i = 0; i <= count; i++) {
      const t = start + (i / count) * sweep;
      result.push(point(cx + rx * Math.cos(t), cy + ry * Math.sin(t)));
    }
  };
  if (stroke.shape === 'ellipse') {
    const rx = Math.max(1, (right - left) / 2), ry = Math.max(1, (bottom - top) / 2);
    arc((right + left) / 2, (bottom + top) / 2, rx, ry, 0, Math.PI * 2, Math.min(256, Math.max(32, Math.ceil(Math.max(rx, ry)))));
  } else {
    const radius = Math.max(0, Math.min(4, (right - left) / 2, (bottom - top) / 2));
    const quarter = Math.PI / 2;
    arc(right - radius, top + radius, radius, radius, -quarter, quarter, 4);
    arc(right - radius, bottom - radius, radius, radius, 0, quarter, 4);
    arc(left + radius, bottom - radius, radius, radius, quarter, quarter, 4);
    arc(left + radius, top + radius, radius, radius, Math.PI, quarter, 4);
    result.push(result[0]!);
  }
  return result;
}

export function eraseInk(
  stroke: PenStroke, from: PenPoint, to: PenPoint, radius: number, mode: 'precise' | 'stroke',
  geometry?: { points: PenPoint[]; widths: number[] },
): PenStroke[] {
  const points = stroke.shape ? shapeOutline(stroke) : geometry?.points ?? stroke.points;
  const widths = stroke.shape ? undefined : geometry?.widths;
  if (!points.length) return [stroke];
  const thickness = (index: number) => widths?.[index] ?? stroke.width;
  if (points.length === 1) return distanceToSweep(points[0]!, from, to) <= radius + thickness(0) / 2 ? [] : [stroke];

  let changed = false;
  const fragments: PenPoint[][] = [];
  let run: PenPoint[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1]!, b = points[i]!;
    const threshold = radius + (thickness(i - 1) + thickness(i)) / 4;
    const intervals = outsideIntervals(a, b, from, to, threshold);
    if (intervals.length !== 1 || intervals[0]![0] !== 0 || intervals[0]![1] !== 1) {
      if (mode === 'stroke') return [];
      changed = true;
    }
    for (const [start, end] of intervals) {
      if (start! > EPS) {
        if (run.length > 1) fragments.push(run);
        run = [];
      }
      if (!run.length) run.push(interpolate(a, b, start!));
      run.push(interpolate(a, b, end!));
    }
    if (!intervals.length || intervals[intervals.length - 1]![1]! < 1 - EPS) {
      if (run.length > 1) fragments.push(run);
      run = [];
    }
  }
  if (!changed) return [stroke];
  if (run.length > 1) fragments.push(run);
  return fragments.map((points, index) => {
    const id = index === 0 ? stroke.id : `${stroke.id}~${globalThis.crypto?.randomUUID?.() ?? Math.random().toString(36).slice(2)}`;
    const rendering = stroke.shape
      ? { version: 1 as const, pressureEnabled: false, pressureStrength: 0, smoothing: 0 }
      : stroke.rendering && { ...stroke.rendering, smoothing: 0 };
    return { ...stroke, id, points, shape: undefined, rendering };
  });
}
