import { useSyncExternalStore } from 'react';
import type { PenButtonAction, PenInputMode } from './penInput';

export const PEN_TOOLS = ['ballpoint', 'pen', 'pencil', 'highlighter', 'marker', 'eraser', 'laser'] as const;
export type PenTool = typeof PEN_TOOLS[number];
export type PenPoint = { x: number; y: number; p: number; t?: number };
export type PenShape = 'line' | 'rect' | 'ellipse';

export type StrokeRendering = {
  version: 1;
  pressureEnabled: boolean;
  pressureStrength: number;
  smoothing: number;
};

export type PenStroke = {
  id: string;
  tool: Exclude<PenTool, 'eraser'>;
  color: string;
  width: number;
  opacity: number;
  points: PenPoint[];
  shape?: PenShape;
  rendering?: StrokeRendering;
};

type InstrumentPreset = {
  color: string;
  width: number;
  opacity: number;
  pressure: boolean;
  pressureStrength: number;
  smoothing: number;
};

export type PenSettings = InstrumentPreset & {
  active: boolean;
  tool: PenTool;
  inputMode: PenInputMode;
  sideButton: PenButtonAction;
  snapStraight: boolean;
  snapShape: boolean;
  eraserMode: 'precise' | 'stroke';
};

export const PEN_COLORS = [
  '#171717', '#1e3a5f', '#dc2626', '#ea580c', '#ca8a04',
  '#0a7d4f', '#0070f3', '#7928ca', '#db2777', '#64748b',
] as const;

type Presets = Record<PenTool, InstrumentPreset>;
const STORAGE_KEY = 'pn-pen-settings-v2';
const LEGACY_KEY = 'pn-pen-settings-v1';
const ink: InstrumentPreset = { color: PEN_COLORS[0], width: 2.4, opacity: 0.98, pressure: true, pressureStrength: 0.7, smoothing: 0.16 };
const defaults: Presets = {
  ballpoint: { ...ink, width: 1.8, pressure: false, smoothing: 0.12 },
  pen: ink,
  pencil: { ...ink, width: 2, opacity: 0.83, pressureStrength: 0.5, smoothing: 0.08 },
  highlighter: { ...ink, color: '#ca8a04', opacity: 0.4, pressure: false },
  marker: { ...ink, opacity: 0.94, pressure: false },
  eraser: { ...ink, pressure: false },
  laser: { ...ink, color: '#dc2626', opacity: 0.65, pressure: false },
};
const globalDefaults = { active: false, tool: 'pen' as PenTool, inputMode: 'auto' as PenInputMode, sideButton: 'menu' as PenButtonAction, snapStraight: true, snapShape: true, eraserMode: 'precise' as PenSettings['eraserMode'] };
const pressureTools = new Set<PenTool>(['pen', 'pencil']);
export function supportsPressure(tool: PenTool) { return pressureTools.has(tool); }

function clamp(value: unknown, min: number, max: number, fallback: number) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
}

function readPreset(tool: PenTool, value: Partial<InstrumentPreset> | undefined): InstrumentPreset {
  const fallback = defaults[tool];
  return {
    color: typeof value?.color === 'string' && /^#[0-9a-f]{6}$/i.test(value.color) ? value.color : fallback.color,
    width: clamp(value?.width, 1, 24, fallback.width),
    opacity: clamp(value?.opacity, 0.1, 1, fallback.opacity),
    pressure: supportsPressure(tool) && (typeof value?.pressure === 'boolean' ? value.pressure : fallback.pressure),
    pressureStrength: clamp(value?.pressureStrength, 0, 1, fallback.pressureStrength),
    smoothing: clamp(value?.smoothing, 0, 0.6, fallback.smoothing),
  };
}

function load() {
  const presets = { ...defaults };
  let saved: (Partial<PenSettings> & { presets?: Partial<Presets>; palmReject?: boolean }) | null = null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) saved = JSON.parse(raw);
    else {
      const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) ?? 'null') as (Partial<PenSettings> & { palmReject?: boolean }) | null;
      if (legacy && legacy.tool && PEN_TOOLS.includes(legacy.tool)) {
        const tool = legacy.tool;
        const opacity = tool === 'highlighter' ? Math.min(0.6, (legacy.opacity ?? 0.32) + 0.08) : defaults[tool].opacity;
        saved = { ...legacy, presets: { [tool]: { ...defaults[tool], ...legacy, opacity } } };
      }
    }
  } catch {
    // Invalid saved preferences fall back to the defaults.
  }
  for (const tool of PEN_TOOLS) presets[tool] = readPreset(tool, saved?.presets?.[tool]);
  const tool = saved?.tool && PEN_TOOLS.includes(saved.tool) ? saved.tool : globalDefaults.tool;
  const settings: PenSettings = {
    ...globalDefaults,
    ...presets[tool],
    tool,
    inputMode: saved?.inputMode === 'pen' || saved?.inputMode === 'pen-touch' || saved?.inputMode === 'auto'
      ? saved.inputMode : saved?.palmReject === false ? 'pen-touch' : 'auto',
    sideButton: saved?.sideButton === 'eraser' || saved?.sideButton === 'off' ? saved.sideButton : 'menu',
    snapStraight: typeof saved?.snapStraight === 'boolean' ? saved.snapStraight : globalDefaults.snapStraight,
    snapShape: typeof saved?.snapShape === 'boolean' ? saved.snapShape : globalDefaults.snapShape,
    eraserMode: saved?.eraserMode === 'stroke' ? 'stroke' : 'precise',
  };
  return { presets, settings };
}

const initial = load();
const presets = initial.presets;
let state = initial.settings;
let previousTool: PenTool = state.tool === 'pen' ? 'ballpoint' : 'pen';
const listeners = new Set<() => void>();

export const penStore = {
  subscribe(fn: () => void): () => void {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  get(): PenSettings { return state; },
  previousTool(): PenTool { return previousTool; },
  eraserWidth(): number { return presets.eraser.width; },
  set(patch: Partial<PenSettings>): void {
    const tool = patch.tool ?? state.tool;
    if (tool !== state.tool) previousTool = state.tool;
    const preset = readPreset(tool, { ...presets[tool], ...patch });
    presets[tool] = preset;
    state = { ...state, ...patch, ...preset, tool };
    try {
      const { tool, inputMode, sideButton, snapStraight, snapShape, eraserMode } = state;
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ tool, inputMode, sideButton, snapStraight, snapShape, eraserMode, presets }));
    } catch { /* Settings also work without local storage. */ }
    for (const listener of listeners) listener();
  },
};

export function usePen(): PenSettings {
  return useSyncExternalStore(penStore.subscribe, penStore.get, penStore.get);
}

export function effectiveStrokeStyle(tool: PenStroke['tool'], settings: PenSettings) {
  const scale = tool === 'highlighter' ? 4.5 : tool === 'marker' ? 2.4 : tool === 'pencil' ? 0.8 : tool === 'laser' ? 1.6 : 1;
  return { width: Math.max(tool === 'highlighter' ? 6 : 1, settings.width * scale), opacity: settings.opacity };
}

export function snapshotRendering(settings: PenSettings): StrokeRendering {
  return { version: 1, pressureEnabled: settings.pressure, pressureStrength: settings.pressureStrength, smoothing: settings.smoothing };
}
