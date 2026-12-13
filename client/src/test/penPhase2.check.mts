import { eraseInk } from '../components/pen/penErase';
import { detectClosedShape, inkPaint, strokeGeometry } from '../components/pen/penStroke';
import { snapHeldStroke } from '../components/pen/penSnap';
import { penStore, snapshotRendering, type PenPoint, type PenStroke } from '../components/pen/penStore';

const assert = {
  ok(value: unknown) { if (!value) throw new Error('Expected a truthy value'); },
  equal(actual: unknown, expected: unknown) {
    if (actual !== expected) throw new Error(`Expected ${String(expected)}, received ${String(actual)}`);
  },
  notEqual(actual: unknown, expected: unknown) {
    if (actual === expected) throw new Error(`Unexpected equal values: ${String(actual)}`);
  },
  deepEqual(actual: unknown, expected: unknown) {
    const lhs = JSON.stringify(actual), rhs = JSON.stringify(expected);
    if (lhs !== rhs) throw new Error(`Expected ${rhs}, received ${lhs}`);
  },
};

const point = (x: number, y: number, p = 0.5, t = x): PenPoint => ({ x, y, p, t });
const params = { snapStraight: true, snapShape: true };
const line: PenStroke = { id: 'legacy', tool: 'pen', color: '#171717', width: 2, opacity: 1, points: [point(0, 0), point(100, 0)] };
const curve = { ...line, points: [point(0, 0), point(40, 4), point(80, 0)] };
assert.equal(snapHeldStroke(curve, params, false), curve);
assert.equal(snapHeldStroke(curve, params, true).points.length, 2);
const dot = { ...line, points: [point(1, 1)] };
assert.equal(snapHeldStroke(dot, params, true), dot);
assert.ok(strokeGeometry(dot)?.caps.length);

const tap = point(50, 0);
const slices = eraseInk(line, tap, tap, 10, 'precise');
assert.equal(slices.length, 2);
assert.equal(slices[0]!.points.at(-1)?.x, 39);
assert.equal(slices[1]!.points[0]?.x, 61);
assert.equal(slices[1]!.points[0]?.t, 61);
assert.notEqual(slices[0]!.id, slices[1]!.id);
assert.equal(slices[0]!.id, line.id);
assert.deepEqual(eraseInk(line, tap, tap, 10, 'stroke'), []);
assert.equal(eraseInk(line, point(50, 11), point(50, 11), 10, 'precise')[0], line);
assert.equal(eraseInk(line, point(50, -900), point(50, 900), 10, 'precise').length, 2);
assert.deepEqual(eraseInk(dot, point(0, 0), point(2, 2), 3, 'precise'), []);

const ellipse: PenStroke = { ...line, shape: 'ellipse', points: [point(0, 0), point(100, 100)] };
const center = point(50, 50), edge = point(100, 50);
assert.equal(eraseInk(ellipse, center, center, 8, 'precise')[0], ellipse);
assert.equal(eraseInk(ellipse, center, center, 8, 'stroke')[0], ellipse);
const erasedEllipse = eraseInk(ellipse, edge, edge, 8, 'precise');
assert.ok(erasedEllipse.length > 0 && erasedEllipse.every(fragment => !fragment.shape));
assert.deepEqual(eraseInk(ellipse, edge, edge, 8, 'stroke'), []);

penStore.set({ tool: 'pen', width: 2.5, color: '#0070F3', pressure: true, pressureStrength: 1 });
const snapshot = { ...curve, rendering: snapshotRendering(penStore.get()) };
const paintBefore = inkPaint(snapshot);
const legacyBefore = strokeGeometry(curve);
penStore.set({ tool: 'highlighter', width: 8, color: '#ca8a04', opacity: .31 });
assert.equal(penStore.get().width, 8);
assert.equal(penStore.get().opacity, .31);
penStore.set({ tool: 'pen' });
assert.equal(penStore.get().width, 2.5);
assert.equal(penStore.get().color, '#0070F3');
penStore.set({ pressure: false, pressureStrength: 0, smoothing: 0 });
assert.deepEqual(inkPaint(JSON.parse(JSON.stringify(snapshot))), paintBefore);
assert.deepEqual(strokeGeometry(curve), legacyBefore);
penStore.set({ tool: 'ballpoint', pressure: true });
assert.equal(penStore.get().pressure, false);
console.log('Phase 2 ink checks passed: tools, stable rendering, hold, taps, ellipse outlines and swept erasing');

// Match real pen input: tilted edges, irregular corners and repeated dwell samples.
function closedFixture(width: number, height: number, sides: number, angle: number, held = false) {
  const turn = angle * Math.PI / 180;
  const points = Array.from({ length: 49 }, (_, i) => {
    const t = (i % 48) * Math.PI / 24;
    const c = Math.cos(t), s = Math.sin(t);
    const radius = Math.pow(Math.pow(Math.abs(c), sides) + Math.pow(Math.abs(s), sides), -1 / sides);
    const wobble = 1 + .025 * Math.sin(t * 7) + .015 * Math.cos(t * 11);
    const x = width / 2 * c * radius * wobble, y = height / 2 * s * radius * wobble;
    return point(420 + x * Math.cos(turn) - y * Math.sin(turn), 260 + x * Math.sin(turn) + y * Math.cos(turn));
  });
  if (held) points.push(...Array(96).fill(points[points.length - 1]!));
  return points;
}
const fittedRect = closedFixture(145, 85, 6, 12, true);
const fittedSquare = closedFixture(105, 105, 5, 23, true);
const fittedOval = closedFixture(150, 75, 2, 19, true);
assert.equal(detectClosedShape(fittedRect), 'rect');
assert.equal(detectClosedShape(fittedSquare), 'rect');
assert.equal(detectClosedShape(fittedOval), 'ellipse');
assert.equal(detectClosedShape(closedFixture(105, 105, 2, 5)), 'ellipse');
assert.equal(detectClosedShape(fittedOval.slice(0, 29)), null);
assert.equal(snapHeldStroke({ ...line, points: fittedSquare }, params, false).shape, undefined);
assert.equal(snapHeldStroke({ ...line, points: fittedSquare }, params, true).shape, 'rect');
console.log('Closed-shape checks passed: tilted rectangle, rounded square, oval, circle and open stroke');
