/* ════════════════════════════════════════════════════════════════════════
   PRESET MERGE — applying a preset changes values, never erases the user's
   work.

   Spec §10.2: a locked property keeps its value, a manual value is
   preserved, an equal value is not rewritten (re-applying is idempotent),
   and properties that the preset does not name are never deleted.

   Track the last machine-written values locally on each document.
   Element overrides and hard constraints never come from the preset.
   ════════════════════════════════════════════════════════════════════════ */

import type { NoteDesign, OverridePolicy } from '../types';
import { notePresetById, type NotePreset } from '../theme/notePresets';
import { PROPERTY_BY_NAME } from '../theme/designCatalog';
import { effectiveConstraint, matchForbiddenStyle, overridePolicyOf } from './designConstraints';

export interface PresetMergeWarning {
  path: string;
  property: string;
  reason: 'locked' | 'manual' | 'forbidden';
}

export interface PresetMergeResult {
  design: NoteDesign;
  kept: string[];
  warnings: PresetMergeWarning[];
  applied: string[];
}

/** map a design path (`typography.textColor`) to the catalog property name */
export function propertyOfPath(path: string): string {
  if (path.startsWith('eduBlocks.fillColors.')) return 'backgroundColor';
  if (path.startsWith('eduBlocks.titleColors.')) return 'textColor';
  if (path.startsWith('eduBlocks.accentColors.')) return 'accentColor';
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
      if (section === 'eduBlocks' && ['fillColors','titleColors','accentColors','hideIcons'].includes(key) && isRecord(entry)) {
        for (const [family, item] of Object.entries(entry)) {
          if (typeof item === 'string' || typeof item === 'boolean') out[`eduBlocks.${key}.${family}`] = item;
        }
      }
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
  const previous = flattenDesign(notePresetById(base.preset).design);
  const baseline = { ...base.designMeta?.styleBase };
  const kept: string[] = [];
  const warnings: PresetMergeWarning[] = [];
  const applied: string[] = [];

  for (const [path, value] of Object.entries(incoming)) {
    if (path.split('.').some(k => !/^[a-z][a-z0-9-]*$/i.test(k) || k in Object.prototype)) continue;
    const property = propertyOfPath(path);
    const component = path.startsWith('components.') ? path.split('.')[1] : undefined;

    const constraint = effectiveConstraint(base, component ? 'component' : 'document', component, property);
    if (constraint.locked || policy === 'locked' || overridePolicyOf(base) === 'locked') {
      kept.push(path);
      warnings.push({ path, property, reason: 'locked' });
      continue;
    }

    const existing = getPath(base, path);
    if (existing === value) continue;

    const spec = PROPERTY_BY_NAME[property];
    if (spec && matchForbiddenStyle(spec, value, constraint.forbidden)) {
      kept.push(path);
      warnings.push({ path, property, reason: 'forbidden' });
      continue;
    }
    const manual = existing !== undefined && existing !== (baseline[path] ?? previous[path]);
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
    baseline[path] = value;
    applied.push(path);
  }

  if (policy !== 'locked' && overridePolicyOf(base) !== 'locked') {
    base.preset = targetPreset.id;
    if (applied.length) base.designMeta = { ...base.designMeta, styleBase: baseline, styleSource: options.source ?? 'preset' };
  }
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
