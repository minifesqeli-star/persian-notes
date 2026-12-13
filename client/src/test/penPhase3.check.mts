import { createInkBatch } from '../components/pen/penFrame';
import { createInkHistory } from '../components/pen/penHistory';
import { eraseInk, mightTouchInk } from '../components/pen/penErase';
import { inkPaint } from '../components/pen/penStroke';
import type { PenPoint, PenStroke } from '../components/pen/penStore';

function check(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
function equal(actual: unknown, expected: unknown, message: string) {
  check(JSON.stringify(actual) === JSON.stringify(expected), message);
}
const scheduled = new Map<number, () => void>();
let sequence = 0;
const rendered: number[][] = [];
const batch = createInkBatch<number>(samples => rendered.push(samples), {
  request(run) { scheduled.set(++sequence, run); return sequence; },
  cancel(id) { scheduled.delete(id); },
});
for (let i = 0; i < 50; i++) batch.enqueue([i]);
equal(scheduled.size, 1, '50 samples schedule one frame');
batch.drain();
equal(rendered, [Array.from({ length: 50 }, (_, i) => i)], 'Releasing early flushes every sample in order');
equal(scheduled.size, 0, 'Release cancels pending frame');
batch.enqueue([51]);
batch.clear();
equal(rendered.length, 1, 'Cleanup discards queued samples');
equal(scheduled.size, 0, 'Cleanup cancels scheduled frame');

const pt = (x: number, y: number, t = 0): PenPoint => ({ x, y, p: 0.5, t });
const stroke = (id: string, x = 0, y = 0): PenStroke => ({
  id, tool: 'pen', color: '#171717', width: 2, opacity: 1,
  points: [pt(x, y), pt(x + 24, y, 80)],
});
const a = stroke('a'), b = stroke('b'), remote = stroke('remote');
const h = createInkHistory();
h.record('p1', [a], [a, b]);
equal(h.step('p1', 'undo', [a, remote, b]), [a, remote], 'Undo preserves unrelated remote ink');
equal(h.step('p1', 'redo', [a, remote]), [a, b, remote], 'Redo restores the local stroke');
equal(h.step('p2', 'undo', [a]), null, 'History is page-local');
h.record('p1', [a, remote], [a, remote, b]);
h.step('p1', 'undo', [a, remote, b]);
h.record('p1', [a, remote], [a, remote, stroke('new')]);
check(!h.can('p1', 'redo'), 'New edits invalidate redo');

const [left, right] = eraseInk(a, pt(12, 0), pt(12, 0), 2, 'precise');
check(left && right, 'Eraser creates two fragments');
h.record('split', [a, b], [left, right, b]);
equal(h.step('split', 'undo', [left, right, b, remote]), [a, b, remote], 'Undo puts both pieces back in one step');
equal(h.step('split', 'redo', [a, b, remote]), [left, right, b, remote], 'Redo reapplies both fragment changes');
h.record('conflict', [], [a]);
equal(h.step('conflict', 'undo', [{ ...a, width: 7 }, remote]), 'conflict', 'Undo refuses a competing edit to the same stroke');
h.record('clear', [a, b], []);
const restored = h.step('clear', 'undo', [remote]);
check(Array.isArray(restored) && restored.length === 3 && restored.includes(remote), 'Undo clear restores local ink around later remote additions');
for (let i = 0; i < 61; i++) h.record('cap', [], [stroke(`cap-${i}`)]);
for (let i = 60; i > 0; i--) check(Array.isArray(h.step('cap', 'undo', [stroke(`cap-${i}`)])), 'One gesture per operation');
check(!h.can('cap', 'undo'), 'History is capped at 60 gestures');
h.retain(['p1']);
check(!h.can('clear', 'redo'), 'Removed pages release their history');

function workload(count: number) {
  return Array.from({ length: count }, (_, i): PenStroke => {
    const x = (i * 43) % 760, y = (i * 97) % 1080;
    return { ...stroke(`s${i}`, x, y), points: Array.from({ length: 24 }, (_, p) => pt(x + p, y + Math.sin(p / 3) * 2, p * 4)) };
  });
}
function timings(count: number) {
  const strokes = workload(count), from = pt(400, 460), to = pt(420, 540), radius = 15;
  function sweep(filtered: boolean) {
    return strokes.flatMap(s => filtered && !mightTouchInk(s, from, to, radius) ? [s] : eraseInk(s, from, to, radius, 'precise', inkPaint(s)));
  }
  equal(sweep(false).map(s => s.points), sweep(true).map(s => s.points), 'Bounds culling preserves every eraser result');
  const duration = (filtered: boolean) => {
    const times = Array.from({ length: 9 }, () => {
      const start = performance.now();
      sweep(filtered);
      return performance.now() - start;
    }).sort((a, b) => a - b);
    return { median: Number(times[4]!.toFixed(2)), slowest: Number(times[8]!.toFixed(2)) };
  };
  console.log(JSON.stringify({ strokes: count, beforeMs: duration(false), afterMs: duration(true) }));
}
timings(1000);
timings(5000);
console.log('Phase 3 checks passed: frame buffering, cancellation, bounded per-page history and collaboration conflicts');
