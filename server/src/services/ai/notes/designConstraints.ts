/* ════════════════════════════════════════════════════════════════════════
   DESIGN CONSTRAINTS (server) — the authoritative read model that the guard
   and the executor use.

   The client has a mirror in `client/src/utils/designConstraints.ts`. This
   file decides what the server will enforce: a document lock beats a
   component lock, forbidden styles reject a candidate, and `overridePolicy`
   never lifts a hard lock.
   ════════════════════════════════════════════════════════════════════════ */

import { PROPERTY_BY_NAME, type PropertySpec } from './designCatalog.js';

export type ConstraintScope = 'document' | 'component' | 'element';
export type OverridePolicy = 'locked' | 'manual-only' | 'open';

export interface ConstraintLock {
  value: string | number;
  scope: 'document' | 'component';
  setBy: 'user';
  updatedAt: string;
}

export interface ForbiddenStyle {
  style: string;
  scope: 'document' | 'component';
  component?: string;
  property?: string;
  values?: string[];
}

export interface DesignConstraintsLike {
  version?: number;
  overridePolicy?: OverridePolicy;
  lockedProperties?: Record<string, ConstraintLock>;
  forbiddenStyles?: ForbiddenStyle[];
  components?: Record<string, {
    lockedProperties?: Record<string, ConstraintLock>;
    forbiddenStyles?: ForbiddenStyle[];
  }>;
}

export interface EffectiveConstraint {
  locked: boolean;
  value?: string | number;
  scope?: 'document' | 'component';
  shadowed?: boolean;
  forbidden: ForbiddenStyle[];
}

const NEON_MIN_SATURATION = 0.95;
const NEON_MIN_LIGHTNESS = 0.45;
const TINY_TEXT_MAX = 10;
const LOW_OPACITY_MAX = 0.35;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function parseHex(hex: string): { r: number; g: number; b: number } | null {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h.slice(0, 6);
  if (full.length !== 6 || !/^[0-9a-fA-F]{6}$/.test(full)) return null;
  const n = Number.parseInt(full, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

function hslOf(hex: string): { h: number; s: number; l: number } | null {
  const rgb = parseHex(hex);
  if (!rgb) return null;
  const r = rgb.r / 255;
  const g = rgb.g / 255;
  const b = rgb.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (d === 0) return { h: 0, s: 0, l };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h: number;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return { h: (h * 60 + 360) % 360, s, l };
}

export interface ForbiddenMatch {
  rule: ForbiddenStyle;
  value: string | number;
}

export function matchForbiddenStyle(spec: PropertySpec, value: unknown, rules: ForbiddenStyle[]): ForbiddenMatch | null {
  for (const rule of rules) {
    if (rule.property && rule.property !== spec.name) continue;
    if (rule.values && rule.values.length) {
      if (rule.values.includes(String(value))) return { rule, value: value as string };
      continue;
    }
    switch (rule.style) {
      case 'neon-colors': {
        if (spec.type !== 'color' || typeof value !== 'string') break;
        const hsl = hslOf(value);
        if (hsl && hsl.s >= NEON_MIN_SATURATION && hsl.l >= NEON_MIN_LIGHTNESS) return { rule, value };
        break;
      }
      case 'tiny-text': {
        if (spec.name !== 'fontSize' || typeof value !== 'number') break;
        if (value < TINY_TEXT_MAX) return { rule, value };
        break;
      }
      case 'low-opacity': {
        if (spec.name !== 'opacity' || typeof value !== 'number') break;
        if (value < LOW_OPACITY_MAX) return { rule, value };
        break;
      }
      case 'heavy-decoration': {
        if (spec.name !== 'borderWidth' || typeof value !== 'number') break;
        if (value > 12) return { rule, value };
        break;
      }
      default:
        break;
    }
  }
  return null;
}

function lockFor(record: Record<string, ConstraintLock> | undefined, property: string): ConstraintLock | undefined {
  if (!record) return undefined;
  const spec = PROPERTY_BY_NAME[property];
  return record[spec?.name ?? property] ?? record[property];
}

export function effectiveConstraint(
  design: { constraints?: DesignConstraintsLike } | null | undefined,
  scope: ConstraintScope,
  component: string | undefined,
  property: string,
): EffectiveConstraint {
  const constraints = design?.constraints;
  if (!constraints) return { locked: false, forbidden: [] };

  const documentLock = lockFor(constraints.lockedProperties, property);
  const componentLock = component ? lockFor(constraints.components?.[component]?.lockedProperties, property) : undefined;
  const forbidden: ForbiddenStyle[] = [
    ...(constraints.forbiddenStyles ?? []),
    ...(component ? (constraints.components?.[component]?.forbiddenStyles ?? []) : []),
  ];

  if (scope === 'document') {
    return { locked: Boolean(documentLock), value: documentLock?.value, scope: documentLock ? 'document' : undefined, forbidden };
  }
  if (documentLock) {
    return {
      locked: true,
      value: documentLock.value,
      scope: 'document',
      shadowed: Boolean(componentLock && componentLock.value !== documentLock.value),
      forbidden,
    };
  }
  if (componentLock) {
    return { locked: true, value: componentLock.value, scope: 'component', forbidden };
  }
  return { locked: false, forbidden };
}

export function isPropertyLocked(
  design: { constraints?: DesignConstraintsLike } | null | undefined,
  scope: ConstraintScope,
  component: string | undefined,
  property: string,
): boolean {
  return effectiveConstraint(design, scope, component, property).locked;
}

export function overridePolicyOf(design: { constraints?: DesignConstraintsLike } | null | undefined): OverridePolicy {
  const policy = design?.constraints?.overridePolicy;
  return policy === 'locked' || policy === 'open' || policy === 'manual-only' ? policy : 'manual-only';
}

export interface MayOverrideInput {
  design: { constraints?: DesignConstraintsLike } | null | undefined;
  scope: ConstraintScope;
  component?: string;
  property: string;
  source: 'manual' | 'ai' | 'theme' | 'preset';
  manual?: boolean;
  authorized?: boolean;
}

/** one policy question for every writer; a hard lock always wins */
export function mayOverride(input: MayOverrideInput): boolean {
  if (isPropertyLocked(input.design, input.scope, input.component, input.property)) return false;
  if (input.source === 'manual') return true;
  if (overridePolicyOf(input.design) === 'locked') return false;
  if (input.source === 'ai') return input.manual ? Boolean(input.authorized) : true;
  if (input.manual) return overridePolicyOf(input.design) === 'open';
  return true;
}

/** read a document token for a catalog property (guard comparison) */
export function documentValue(
  design: Record<string, unknown> | null | undefined,
  property: string,
): string | number | undefined {
  if (!isRecord(design)) return undefined;
  const typography = isRecord(design.typography) ? design.typography : {};
  const extra = isRecord(design.typographyExtra) ? design.typographyExtra : {};
  const colors = isRecord(design.colors) ? design.colors : {};
  const border = isRecord(design.border) ? design.border : {};
  const edu = isRecord(design.eduBlocks) ? design.eduBlocks : {};
  switch (property) {
    case 'textColor': return (colors.text as string | undefined) ?? (typography.textColor as string | undefined);
    case 'backgroundColor': return (colors.background as string | undefined) ?? (colors.surface as string | undefined);
    case 'borderColor': return (colors.border as string | undefined) ?? (border.primaryColor as string | undefined);
    case 'fontFamily': return (extra.fontFamily as string | undefined) ?? (typography.fontFamily as string | undefined);
    case 'fontSize': return (extra.bodySize as number | undefined) ?? (typography.fontSize as number | undefined);
    case 'fontWeight': return extra.bodyWeight as number | undefined;
    case 'lineHeight': return (extra.lineHeight as number | undefined) ?? (typography.lineHeight as number | undefined);
    case 'borderWidth': return (edu.borderWidth as number | undefined);
    case 'radius': return (edu.radius as number | undefined);
    case 'padding': return (edu.padding as number | undefined);
    case 'opacity': return undefined;
    case 'alignment': return undefined;
    default: return undefined;
  }
}

/** read one stored value for a component */
export function componentValue(
  design: Record<string, unknown> | null | undefined,
  component: string,
  property: string,
): unknown {
  if (!isRecord(design) || !isRecord(design.components)) return undefined;
  const style = design.components[component];
  if (!isRecord(style)) return undefined;
  return style[property];
}
