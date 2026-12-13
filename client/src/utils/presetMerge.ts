/* ════════════════════════════════════════════════════════════════════════
   PRESET MERGE — applying a preset changes values, never erases the user's
   work.

   Spec §10.2: a locked property keeps its value, a manual value is
   preserved, an equal value is not rewritten (re-applying is idempotent),
   and properties that the preset does not name are never deleted.

   Element overrides, constraints, designMeta and provenance are outside the
   preset's reach and are carried over untouched.
   ════════════════════════════════════════════════════════════════════════ */

import type { NoteDesign, OverridePolicy } from '../types';
import { notePresetById, type NotePreset } from '../theme/notePresets';
import { effectiveConstraint, overridePolicyOf } from './designConstraints';

export interface PresetMergeWarning {
  path: string;
  property: string;
  reason: 'locked' | 'manual';
}

export interface PresetMergeResult {
  design: NoteDesign;
  kept: string[];
  warnings: PresetMergeWarning[];
  applied: string[];
}

/** map a design path (`typography.textColor`) to the catalog property name */
export function propertyOfPath(path: string): string {
  const key = path.split('.').pop() ?? path;
  const aliases: Record<string, string> = {
    primaryColor: 'borderColor',
    secondaryColor: 'borderColor',
    accentColor: 'accentColor',
    headingColor: 'headingColor',
    mutedColor: 'mutedColor',
    text: 'textColor',
    background: 'backgroundColor',
    surface: 'backgroundColor',
    border: 'borderColor',
    borderWidth: 'borderWidth',
    borderStyle: 'borderStyle',
    radius: 'radius',
    padding: 'padding',
    fontSize: 'fontSize',
    fontFamily: 'fontFamily',
    lineHeight: 'lineHeight',
    density: 'density',
  };
  return aliases[key] ?? key;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

/** flatten a design to `section.key` → value (only primitives) */
export function flattenDesign(design: NoteDesign | null | undefined): Record<string, string | number | boolean> {
  const out: Record<string, string | number | boolean> = {};
  if (!design) return out;
  for (const section of ['border', 'eduBlocks', 'typography', 'colors', 'typographyExtra'] as const) {
    const value = (design as Record<string, unknown>)[section];
    if (!isRecord(value)) continue;
    for (const [key, entry] of Object.entries(value)) {
      if (typeof entry === 'string' || typeof entry === 'number' || typeof entry === 'boolean') {
        out[`${section}.${key}`] = entry;
      }
    }
  }
  for (const [kind, style] of Object.entries(design.components ?? {})) {
    if (!isRecord(style)) continue;
    for (const [key, entry] of Object.entries(style)) {
      if (entry === undefined) continue;
      if (typeof entry === 'string' || typeof entry === 'number') out[`components.${kind}.${key}`] = entry;
    }
  }
  return out;
}

function getPath(design: NoteDesign, path: string): unknown {
  const parts = path.split('.');
  let cursor: unknown = design;
  for (const part of parts) {
    if (!isRecord(cursor)) return undefined;
    cursor = cursor[part];
  }
  return cursor;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function setPath(design: NoteDesign, path: string, value: string | number | boolean): void {
  const parts = path.split('.');
  const record = design as unknown as Record<string, unknown>;
  let cursor: Record<string, unknown> = record;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (!isRecord(cursor[part])) cursor[part] = {};
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]] = value;
}

/** does the current value differ from what the note's claimed preset says? */
function isManualValue(current: NoteDesign, path: string, preset: NotePreset): boolean {
  const currentPreset = notePresetById(current.preset);
  const base = flattenDesign(currentPreset.design)[path];
  const value = flattenDesign(current)[path];
  return value !== base;
}

/**
 * Merge `preset` into `current`. The input object is never mutated.
 */
export function mergePreset(
  current: NoteDesign | null | undefined,
  preset: NoteDesign | NotePreset,
  options: { policy?: OverridePolicy; source?: 'preset' | 'theme' } = {},
): PresetMergeResult {
  const targetPreset: NotePreset = 'design' in preset && 'id' in preset
    ? (preset as NotePreset)
    : { id: (preset as NoteDesign).preset ?? 'custom', label: '', description: '', design: preset as NoteDesign };
  const base = clone(current ?? {});
  const policy = options.policy ?? overridePolicyOf(base);
  const incoming = flattenDesign(targetPreset.design);
  const kept: string[] = [];
  const warnings: PresetMergeWarning[] = [];
  const applied: string[] = [];

  for (const [path, value] of Object.entries(incoming)) {
    const property = propertyOfPath(path);
    const component = path.startsWith('components.') ? path.split('.')[1] : undefined;

    const constraint = effectiveConstraint(base, component ? 'component' : 'document', component, property);
    if (constraint.locked) {
      kept.push(path);
      warnings.push({ path, property, reason: 'locked' });
      continue;
    }

    const existing = getPath(base, path);
    if (existing === value) continue;

    const manual = isManualValue(base, path, targetPreset);
    if (manual) {
      /* policy `open` lets a theme/preset replace a manual value; the default
         keeps it. An element override is never touched either way. */
      if (policy !== 'open') {
        kept.push(path);
        warnings.push({ path, property, reason: 'manual' });
        continue;
      }
    }

    setPath(base, path, value);
    applied.push(path);
  }

  base.preset = targetPreset.id;
  return { design: base, kept, warnings, applied };
}

/** the safe entry point the studio uses */
export function applyPresetSafely(
  current: NoteDesign | null | undefined,
  preset: NoteDesign | NotePreset,
  options: { policy?: OverridePolicy } = {},
): PresetMergeResult {
  return mergePreset(current, preset, options);
}
