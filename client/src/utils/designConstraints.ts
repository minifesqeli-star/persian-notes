/* ════════════════════════════════════════════════════════════════════════
   DESIGN CONSTRAINTS (client) — read-only mirror of the server model.

   The server writes and validates `noteDesign.constraints`; the client reads
   it to (a) resolve L0 and (b) disable a locked control. Nothing here can
   create a lock — a lock is user data, and only the design studio writes it
   through the normal save path.
   ════════════════════════════════════════════════════════════════════════ */

import type { ConstraintValue, DesignConstraints, ForbiddenStyle, NoteDesign, OverridePolicy } from '../types';
import { PROPERTY_BY_NAME, type PropertySpec } from '../theme/designCatalog';

export type { OverridePolicy };

export type ConstraintScope = 'document' | 'component' | 'element';

export interface EffectiveConstraint {
  locked: boolean;
  value?: string | number;
  scope?: 'document' | 'component';
  /** a component lock that disagrees with the document lock */
  shadowed?: boolean;
  forbidden: ForbiddenStyle[];
}

export interface ForbiddenMatch {
  rule: ForbiddenStyle;
  value: string | number;
}

const NEON_MIN_SATURATION = 0.95;
const NEON_MIN_LIGHTNESS = 0.45;
const TINY_TEXT_MAX = 10;
const LOW_OPACITY_MAX = 0.35;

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

/** the fixed forbidden-style vocabulary (spec §6.3) */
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

function lockFor(record: Record<string, ConstraintValue> | undefined, property: string): ConstraintValue | undefined {
  if (!record) return undefined;
  const spec = PROPERTY_BY_NAME[property];
  const key = spec?.name ?? property;
  return record[key] ?? record[property];
}

/**
 * Which constraint owns `property` for this scope. The wider domain wins:
 * a document lock beats a component lock with a different value, and the
 * disagreement is reported (`shadowed`) instead of being resolved silently.
 */
export function effectiveConstraint(
  design: NoteDesign | null | undefined,
  scope: ConstraintScope,
  component: string | undefined,
  property: string,
): EffectiveConstraint {
  const constraints: DesignConstraints | undefined = design?.constraints;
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

/** the effective policy; `manual-only` is the safe default */
export function overridePolicyOf(design: NoteDesign | null | undefined): OverridePolicy {
  const policy = design?.constraints?.overridePolicy;
  return policy === 'locked' || policy === 'open' || policy === 'manual-only' ? policy : 'manual-only';
}

export interface MayOverrideInput {
  design: NoteDesign | null | undefined;
  scope: ConstraintScope;
  component?: string;
  property: string;
  source: 'manual' | 'ai' | 'theme' | 'preset';
  /** the target already has a user-authored value */
  manual?: boolean;
  /** the caller presents an explicit user authorization */
  authorized?: boolean;
}

/**
 * One policy question for every writer: may `source` change this property?
 *
 * - a hard lock always says no;
 * - the user (manual) may always write a non-locked value;
 * - AI needs an authorization for a manual value;
 * - a theme/preset may replace a manual value only under `open`.
 */
export function mayOverride(input: MayOverrideInput): boolean {
  if (isPropertyLocked(input.design, input.scope, input.component, input.property)) return false;
  if (input.source === 'manual') return true;
  /* under `locked` only the user may write a value */
  if (overridePolicyOf(input.design) === 'locked') return false;
  if (input.source === 'ai') return input.manual ? Boolean(input.authorized) : true;
  /* theme/preset */
  if (input.manual) return overridePolicyOf(input.design) === 'open';
  return true;
}

/** true when the property cannot be changed from this scope */
export function isPropertyLocked(
  design: NoteDesign | null | undefined,
  scope: ConstraintScope,
  component: string | undefined,
  property: string,
): boolean {
  return effectiveConstraint(design, scope, component, property).locked;
}
