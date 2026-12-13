import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import { effectiveStrokeStyle, snapshotRendering, penStore, usePen, type PenPoint, type PenSettings, type PenStroke } from './penStore';
import { inkPaint, strokeGeometry } from './penStroke';
import { createInkBatch } from './penFrame';
import { hasPenContact, routePenInput } from './penInput';
import { mightTouchInk } from './penErase';
import { eraseInk, inkBounds } from './penErase';
import { snapHeldStroke, SNAP_DRIFT_PX, SNAP_HOLD_MS } from './penSnap';

const A4_W = 794;
const A4_H = 1123;
const LASER_MS = 1700;

type Input = ReactPointerEvent<SVGSVGElement>;
type Sample = { point: PenPoint; x: number; y: number; contact: boolean };
type EraseEntry = { original: PenStroke; remaining: PenStroke[] };
type EraseGesture = {
  entries: EraseEntry[];
  from: PenPoint | null;
  requiresContact: boolean;
  radius: number;
  mode: PenSettings['eraserMode'];
};

function shapeNode(stroke: PenStroke) {
  const box = inkBounds(stroke.points);
  if (!box) return null;
  const { left, top, right, bottom } = box;
  const paint = { fill: 'none', stroke: stroke.color, strokeWidth: stroke.width, opacity: stroke.opacity, strokeLinecap: 'round' as const };
  if (stroke.shape === 'rect') return <rect x={left} y={top} width={Math.max(1, right - left)} height={Math.max(1, bottom - top)} rx={4} {...paint} />;
  if (stroke.shape === 'line') {
    const a = stroke.points[0]!, b = stroke.points[stroke.points.length - 1]!;
    return <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} {...paint} />;
  }
  return <ellipse cx={(left + right) / 2} cy={(top + bottom) / 2} rx={Math.max(1, (right - left) / 2)} ry={Math.max(1, (bottom - top) / 2)} {...paint} />;
}

function mergeErase(entries: EraseEntry[], latest: PenStroke[]) {
  const changes = new Map(entries.filter(entry => entry.remaining[0] !== entry.original).map(entry => [entry.original.id, entry]));
  let changed = false;
  const next = latest.flatMap(stroke => {
    const entry = changes.get(stroke.id);
    if (!entry || (stroke !== entry.original && JSON.stringify(stroke) !== JSON.stringify(entry.original))) return [stroke];
    changed = true;
    return entry.remaining;
  });
  return changed ? next : latest;
}

const InkMark = memo(function InkMark({ stroke }: { stroke: PenStroke }) {
  const geometry = useMemo(() => strokeGeometry(stroke), [stroke]);
  if (stroke.shape) return <g style={{ pointerEvents: 'none' }}>{shapeNode(stroke)}</g>;
  if (!geometry) return null;
  const opacity = stroke.rendering ? undefined : stroke.opacity;
  return <g opacity={stroke.rendering ? stroke.opacity : undefined} style={{ pointerEvents: 'none', mixBlendMode: geometry.blend }}>
    <path d={geometry.d} fill={stroke.color} opacity={opacity} />
    {geometry.caps.map((cap, i) => <circle key={i} cx={cap.x} cy={cap.y} r={cap.r} fill={stroke.color} opacity={opacity} />)}
  </g>;
});

const CommittedInk = memo(function CommittedInk({ strokes }: { strokes: PenStroke[] }) {
  return <>{strokes.map(stroke => <InkMark key={stroke.id} stroke={stroke} />)}</>;
});

export function PenSurface({ strokes, onChange, onActivate, onBeforeInkChange }: {
  strokes: PenStroke[];
  onChange: (next: PenStroke[]) => void;
  onActivate?: () => void;
  onBeforeInkChange?: (next: PenStroke[]) => void;
}) {
  const settings = usePen();
  const active = settings.active;
  const svgRef = useRef<SVGSVGElement | null>(null);
  const pointer = useRef<number | null>(null);
  const pointerType = useRef('');
  const draft = useRef<PenStroke | null>(null);
  const draftSettings = useRef<PenSettings | null>(null);
  const erasing = useRef<EraseGesture | null>(null);
  const hold = useRef<{ x: number; y: number; start: number; timer: number } | null>(null);
  const timers = useRef(new Set<number>());
  const [inkPreview, showInk] = useState<PenStroke | null>(null);
  const [erasePreview, showErase] = useState<EraseEntry[] | null>(null);
  const [laser, setLaser] = useState<PenStroke[]>([]);
  const [cursor, setCursor] = useState<PenPoint | null>(null);
  const paintFrame = useRef<(samples: Sample[]) => void>(() => {});
  const batch = useMemo(() => createInkBatch<Sample>(samples => paintFrame.current(samples)), []);

  function stopHold() {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }

  useEffect(() => {
    const fadeTimers = timers.current;
    return () => {
      stopHold();
      batch.clear();
      for (const timer of fadeTimers) window.clearTimeout(timer);
      fadeTimers.clear();
    };
  }, [active, batch]);

  useEffect(() => {
    if (active) return;
    pointer.current = null;
    draft.current = null;
    draftSettings.current = null;
    erasing.current = null;
    showInk(null);
    showErase(null);
    setCursor(null);
    setLaser([]);
  }, [active]);

  const toPoint = useCallback((x: number, y: number, pressure: number, time: number, box = svgRef.current?.getBoundingClientRect()): PenPoint | null => {
    if (!box?.width || !box.height) return null;
    return { x: (x - box.left) / box.width * A4_W, y: (y - box.top) / box.height * A4_H, p: pressure > 0 ? Math.min(1, pressure) : 0.5, t: time };
  }, []);

  function startHold(x: number, y: number) {
    stopHold();
    const captured = draftSettings.current;
    if (!captured || captured.tool === 'laser' || (!captured.snapShape && !captured.snapStraight)) return;
    const start = performance.now();
    const timer = window.setTimeout(() => {
      if (draft.current) showInk(snapHeldStroke({ ...draft.current, points: [...draft.current.points] }, captured, true));
    }, SNAP_HOLD_MS);
    hold.current = { x, y, start, timer };
  }

  function applyErase(to: PenPoint) {
    const gesture = erasing.current;
    if (!gesture) return false;
    let changed = false;
    const from = gesture.from ?? to;
    const entries = gesture.entries.map(entry => {
      const remaining = entry.remaining.flatMap(stroke => mightTouchInk(stroke, from, to, gesture.radius)
        ? eraseInk(stroke, from, to, gesture.radius, gesture.mode, stroke.shape ? undefined : inkPaint(stroke))
        : [stroke]);
      if (remaining.length === entry.remaining.length && remaining.every((stroke, i) => stroke === entry.remaining[i])) return entry;
      changed = true;
      return { ...entry, remaining };
    });
    gesture.from = to;
    if (changed) gesture.entries = entries;
    return changed;
  }


  function down(event: Input) {
    if (!active || pointer.current !== null) return;
    const route = routePenInput(event, settings.inputMode, settings.sideButton);
    if (route !== 'draw' && route !== 'erase') return;
    const point = toPoint(event.clientX, event.clientY, event.pressure, event.timeStamp);
    if (!point) return;
    event.preventDefault();
    event.stopPropagation();
    onActivate?.();
    try { event.currentTarget.setPointerCapture(event.pointerId); } catch { /* Synthetic input may lack capture. */ }
    pointer.current = event.pointerId;
    pointerType.current = event.pointerType;
    if (settings.tool === 'eraser' || route === 'erase') {
      const requiresContact = route === 'erase' && (event.button === 2 || (event.buttons & 2) !== 0)
        && event.button !== 5 && (event.buttons & 32) === 0;
      const touching = !requiresContact || hasPenContact(event);
      erasing.current = {
        entries: strokes.map(stroke => ({ original: stroke, remaining: [stroke] })),
        from: touching ? point : null, requiresContact, radius: Math.max(12, 10 + penStore.eraserWidth() * 2), mode: settings.eraserMode,
      };
      setCursor(point);
      if (touching && applyErase(point)) showErase(erasing.current.entries);
      return;
    }
    const tool = settings.tool;
    const stroke: PenStroke = {
      id: globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random()}`,
      tool, color: settings.color, ...effectiveStrokeStyle(tool, settings),
      points: [point], rendering: snapshotRendering(settings),
    };
    draft.current = stroke;
    draftSettings.current = settings;
    showInk(stroke);
    startHold(event.clientX, event.clientY);
  }

  paintFrame.current = samples => {
    const erase = erasing.current;
    let eraseChanged = false;
    for (const { point, x, y, contact } of samples) {
      if (erase) {
        if (erase.requiresContact && !contact) {
          erase.from = null;
          continue;
        }
        if (applyErase(point)) eraseChanged = true;
        continue;
      }
      if (!draft.current) continue;
      const anchor = hold.current;
      if (!anchor || Math.hypot(x - anchor.x, y - anchor.y) > SNAP_DRIFT_PX) startHold(x, y);
      draft.current.points.push(point);
    }
    if (erase) {
      setCursor(samples[samples.length - 1]!.point);
      if (eraseChanged) showErase(erase.entries);
      return;
    }
    const current = draft.current;
    if (current) {
      const preview = { ...current, points: [...current.points] };
      const held = !!hold.current && performance.now() - hold.current.start >= SNAP_HOLD_MS;
      showInk(draftSettings.current ? snapHeldStroke(preview, draftSettings.current, held) : preview);
    }
  };

  function move(event: Input) {
    if (!active || event.pointerId !== pointer.current) return;
    event.preventDefault();
    const box = svgRef.current?.getBoundingClientRect();
    const native = event.nativeEvent;
    const coalesced = native.getCoalescedEvents?.() ?? [];
    const samples = coalesced.length ? coalesced : [native];
    batch.enqueue(samples.flatMap(sample => {
      const point = toPoint(sample.clientX, sample.clientY, sample.pressure, sample.timeStamp, box);
      return point ? [{ point, x: sample.clientX, y: sample.clientY, contact: hasPenContact(sample) }] : [];
    }));
  }

  function finish(event?: Input, cancelled = false) {
    if (pointer.current === null || (event && event.pointerId !== pointer.current)) return;
    batch.drain();
    const current = draft.current;
    const captured = draftSettings.current;
    const erase = erasing.current;
    const anchor = hold.current;
    const held = !cancelled && !!event && !!anchor && performance.now() - anchor.start >= SNAP_HOLD_MS
      && Math.hypot(event.clientX - anchor.x, event.clientY - anchor.y) <= SNAP_DRIFT_PX;
    if (event && !cancelled) {
      const point = toPoint(event.clientX, event.clientY, 0, event.timeStamp);
      if (point && erase && !erase.requiresContact) applyErase(point);
      if (point && current) {
        const last = current.points[current.points.length - 1]!;
        if (Math.hypot(point.x - last.x, point.y - last.y) > 0.3) current.points.push({ ...point, p: last.p });
      }
    }
    const id = pointer.current;
    pointer.current = null;
    pointerType.current = '';
    if (svgRef.current?.hasPointerCapture(id)) svgRef.current.releasePointerCapture(id);
    draft.current = null;
    draftSettings.current = null;
    erasing.current = null;
    stopHold();
    showInk(null);
    showErase(null);
    setCursor(null);
    if (erase) {
      const next = mergeErase(erase.entries, strokes);
      if (next !== strokes) {
        onBeforeInkChange?.(next);
        onChange(next);
      }
    } else if (current?.tool === 'laser' && !cancelled && event) {
      const timer = window.setTimeout(() => {
        timers.current.delete(timer);
        setLaser(previous => previous.filter(stroke => stroke.id !== current.id));
      }, LASER_MS);
      timers.current.add(timer);
      setLaser(previous => [...previous, current]);
    } else if (current && current.tool !== 'laser' && captured) {
      const next = [...strokes, snapHeldStroke(current, captured, held)];
      onBeforeInkChange?.(next);
      onChange(next);
    }
  }

  function discardTouchInk() {
    const id = pointer.current;
    if (id === null || pointerType.current !== 'touch') return;
    pointer.current = null;
    pointerType.current = '';
    draft.current = null;
    draftSettings.current = null;
    erasing.current = null;
    batch.clear();
    stopHold();
    showInk(null);
    showErase(null);
    setCursor(null);
    if (svgRef.current?.hasPointerCapture(id)) svgRef.current.releasePointerCapture(id);
  }

  const discardTouch = useRef(discardTouchInk);
  discardTouch.current = discardTouchInk;
  const finishInk = useRef(finish);
  finishInk.current = finish;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg || !active) return;
    const onFinish = () => finishInk.current();
    const onBlur = () => finishInk.current(undefined, true);
    const onCancelTouch = () => discardTouch.current();
    svg.addEventListener('pn:finish-ink', onFinish);
    svg.addEventListener('pn:cancel-touch-ink', onCancelTouch);
    window.addEventListener('blur', onBlur);
    return () => {
      svg.removeEventListener('pn:finish-ink', onFinish);
      svg.removeEventListener('pn:cancel-touch-ink', onCancelTouch);
      window.removeEventListener('blur', onBlur);
    };
  }, [active]);

  const committed = useMemo(() => erasePreview ? mergeErase(erasePreview, strokes) : strokes, [erasePreview, strokes]);
  return <svg ref={svgRef} viewBox={`0 0 ${A4_W} ${A4_H}`} preserveAspectRatio="none"
    className={`pn-pen-surface ${active ? 'pn-pen-surface--active' : ''}`}
    style={{ cursor: active ? (settings.tool === 'eraser' || erasing.current ? 'cell' : 'crosshair') : 'auto' }}
    onPointerDown={down} onPointerMove={move} onPointerUp={finish}
    onPointerCancel={event => finish(event, true)} onLostPointerCapture={event => finish(event, true)}
    onPointerLeave={() => setCursor(null)}
  >
    <CommittedInk strokes={committed} />
    {laser.map(stroke => <InkMark key={stroke.id} stroke={stroke} />)}
    {inkPreview && <InkMark stroke={inkPreview} />}
    {active && cursor && erasing.current && <circle cx={cursor.x} cy={cursor.y} r={erasing.current.radius}
      fill="rgba(0,0,0,0.06)" stroke="rgba(15,23,42,0.45)" strokeWidth={1.5} strokeDasharray="4 3" style={{ pointerEvents: 'none' }} />}
  </svg>;
}
