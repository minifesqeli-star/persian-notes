import type { DesignConstraints, NoteDesign, PageKind } from '../types';
import { mergePreset, type PresetMergeResult } from './presetMerge';
import { overridePolicyOf } from './designConstraints';
import { setDocumentLock, setComponentLock } from './designLocks';
import { pageKindSupportsColumns } from './pageGeometry';

export const appearance = ['typography','colors','eduBlocks','components','border'] as const;
export type ThemePart = typeof appearance[number] | 'layout';
export const allParts: ThemePart[] = [...appearance, 'layout'];
export type ApplyOptions = {
  parts: ThemePart[];
  includeText?: boolean;
  includeLocks?: boolean;
  preserveManual?: boolean;
};
export type ThemeSource = { design: NoteDesign; constraints?: DesignConstraints };

/** Keep private data off the wire even before the server's independent whitelist. */
export function extractTheme(input: NoteDesign, includeText = false): NoteDesign {
  const { preset, border, typography, typographyExtra, colors, eduBlocks, components, layout } = input;
  const copy: NoteDesign = JSON.parse(JSON.stringify({
    preset, border, typography, typographyExtra, colors, eduBlocks, components, layout,
  }));
  if (copy.border) {
    delete copy.border.sideLabel;
    delete copy.border.headerLabel;
  }
  for (const key of ['header','footer'] as const) {
    const band = copy.layout?.[key];
    if (band && !includeText) {
      delete band.text;
      band.enabled = false;
    }
  }
  return copy;
}

export function suggestedLocks(input?: DesignConstraints): DesignConstraints | undefined {
  if (!input) return;
  const components = Object.fromEntries(Object.entries(input.components ?? {})
    .filter(([, value]) => value.lockedProperties)
    .map(([key, value]) => [key, { lockedProperties: value.lockedProperties }]));
  if (!input.lockedProperties && !Object.keys(components).length) return;
  return { version: 1, lockedProperties: input.lockedProperties, components };
}

/** A dry run and a confirmed apply share this exact, detached result. */
export function planTheme(current: NoteDesign, source: ThemeSource, options: ApplyOptions,
  kinds: PageKind[] = ['framed']): PresetMergeResult & { singleColumn: number } {
  const parts = new Set(options.parts);
  const input = extractTheme(source.design, options.includeText);
  const values: NoteDesign = { preset: current.preset };
  for (const key of appearance) {
    if (parts.has(key) && input[key]) Object.assign(values, { [key]: input[key] });
  }
  if (parts.has('typography') && input.typographyExtra) values.typographyExtra = input.typographyExtra;
  const locked = overridePolicyOf(current) === 'locked';
  const policy = options.preserveManual === false ? 'open' : 'manual-only';
  const result = mergePreset(current, values, { source: 'theme', policy });
  const next = result.design;
  if (!current.preset) delete next.preset;
  if (result.applied.length && appearance.every(k => parts.has(k))) next.preset = input.preset ?? 'custom';
  if (parts.has('layout') && input.layout) {
    const layout = input.layout;
    for (const key of ['header','footer'] as const) {
      const existing = current.layout?.[key];
      const incoming = layout[key];
      if (existing && (!options.includeText || !incoming?.text)) {
        layout[key] = { ...existing, distanceMm: incoming?.distanceMm ?? existing.distanceMm };
      }
    }
    if (current.layout?.pageNumbers && !layout.pageNumbers) layout.pageNumbers = { ...current.layout.pageNumbers };
    if (locked || current.constraints?.lockedProperties?.layout) {
      result.kept.push('layout');
      result.warnings.push({ path:'layout', property:'layout', reason:'locked' });
    } else if (JSON.stringify(layout) !== JSON.stringify(current.layout)) {
      next.layout = layout;
      next.designVersion = 2;
      result.applied.push('layout');
    }
  }
  // Accept only the suggested property names. Capture their *destination*
  // values, without replacing existing locks or importing an override policy.
  const suggestions = source.constraints;
  if (options.includeLocks && suggestions && !locked) {
    let accepted = next;
    for (const key of Object.keys(suggestions.lockedProperties ?? {})) {
      if (!accepted.constraints?.lockedProperties?.[key]) accepted = setDocumentLock(accepted, key, true);
    }
    for (const [kind, entry] of Object.entries(suggestions.components ?? {})) {
      for (const key of Object.keys(entry.lockedProperties ?? {})) {
        if (!accepted.constraints?.components?.[kind]?.lockedProperties?.[key])
          accepted = setComponentLock(accepted, kind, key, true);
      }
    }
    if (JSON.stringify(next.constraints) !== JSON.stringify(accepted.constraints)) {
      result.design = accepted;
      result.applied.push('constraints');
    }
  }
  const singleColumn = (next.layout?.columns.count ?? 1) > 1
    ? kinds.filter(k => !pageKindSupportsColumns(k)).length : 0;
  return { ...result, singleColumn };
}
