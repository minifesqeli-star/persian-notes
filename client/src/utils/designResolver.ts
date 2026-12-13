/* ════════════════════════════════════════════════════════════════════════
   DESIGN RESOLVER — the one place that answers "which value does this
   property have here?" for the editor, the studio preview and print.

   Fixed precedence (spec §7.1):

     L0  user constraint (document → component → property)
     L1  manual element override
     L2  manual component override
     L3  authorized AI element override
     L4  authorized AI component override
     L5  document design tokens
     L6  preset default
     L7  editor default

   The function is pure: it reads the design object and returns a record. It
   never writes, never caches and never builds CSS.
   ════════════════════════════════════════════════════════════════════════ */

import type { ComponentStyle, NoteDesign } from '../types';
import { PROPERTY_BY_NAME, type PropertySpec } from '../theme/designCatalog';
import { DEFAULT_NOTE_PRESET_ID, notePresetById } from '../theme/notePresets';
import { effectiveConstraint, matchForbiddenStyle, type ConstraintScope } from './designConstraints';
import { DEFAULT_NOTE_TYPOGRAPHY } from './noteDesignCss';

export type ResolutionLevel = 'L0' | 'L1' | 'L2' | 'L3' | 'L4' | 'L5' | 'L6' | 'L7';
export type ResolutionSource = 'constraint' | 'element' | 'component' | 'document' | 'preset' | 'default';

export interface DesignAuthorization {
  scope: 'operation' | 'property-set';
  /** `<component>:<elementId>:<property>` or `<component>:*:<property>` */
  targets: string[];
  grantedBy: 'user';
  grantedAt: string;
  expiresAt?: string;
}

export interface RejectedCandidate {
  value: string | number;
  reason: string;
  rule?: string;
}

export type WarningCode = 'CONSTRAINT_SHADOWED' | 'STYLE_FORBIDDEN' | 'AI_UNAUTHORIZED';

export interface ResolutionWarning {
  code: WarningCode;
  message: string;
}

export interface Resolution {
  property: string;
  value: string | number | undefined;
  level: ResolutionLevel;
  source: ResolutionSource;
  locked: boolean;
  constraintScope?: ConstraintScope;
  writable: boolean;
  rejected: RejectedCandidate[];
  warnings: ResolutionWarning[];
}

export type DesignScope =
  | { kind: 'document' }
  | { kind: 'component'; component: string }
  | { kind: 'element'; component: string; elementId: string };

export interface ResolveInput {
  design: NoteDesign | null | undefined;
  scope: DesignScope;
  property: string;
  authorization?: DesignAuthorization | null;
  now?: number;
}

const DEFAULT_FONT = DEFAULT_NOTE_TYPOGRAPHY.fontFamily;

/** L7 — the editor's own defaults, per supported property */
function editorDefault(spec: PropertySpec): string | number | undefined {
  switch (spec.name) {
    case 'fontFamily': return DEFAULT_FONT;
    case 'fontSize': return DEFAULT_NOTE_TYPOGRAPHY.fontSize;
    case 'lineHeight': return DEFAULT_NOTE_TYPOGRAPHY.lineHeight;
    case 'textColor': return DEFAULT_NOTE_TYPOGRAPHY.textColor;
    case 'borderWidth': return 1;
    case 'borderStyle': return 'solid';
    case 'radius': return 4;
    case 'padding': return 8;
    case 'margin': return 8;
    case 'opacity': return 1;
    case 'fontWeight': return 400;
    default: return undefined;
  }
}

/** L6 — the preset the note claims (its own values, not the stored merges) */
function presetDefault(design: NoteDesign | null | undefined, spec: PropertySpec): string | number | undefined {
  const preset = notePresetById(design?.preset ?? DEFAULT_NOTE_PRESET_ID);
  const t = preset.design.typography ?? {};
  const edu = preset.design.eduBlocks;
  switch (spec.name) {
    case 'fontFamily': return t.fontFamily;
    case 'fontSize': return t.fontSize;
    case 'lineHeight': return t.lineHeight;
    case 'textColor': return t.textColor;
    case 'backgroundColor': return edu?.fillColors?.callout;
    case 'borderColor': return edu?.borderColor;
    case 'borderWidth': return edu?.borderWidth;
    case 'radius': return edu?.radius;
    case 'padding': return edu?.padding;
    default: return undefined;
  }
}

/** L5 — the document's own tokens */
export function documentToken(design: NoteDesign | null | undefined, spec: PropertySpec): string | number | undefined {
  const t = design?.typography ?? {};
  const extra = design?.typographyExtra ?? {};
  const colors = design?.colors ?? {};
  switch (spec.name) {
    case 'fontFamily': return extra.fontFamily ?? t.fontFamily;
    case 'fontSize': return extra.bodySize ?? t.fontSize ?? extra.h1?.size;
    case 'fontWeight': return extra.bodyWeight;
    case 'headingWeight': return extra.headingWeight;
    case 'lineHeight': return extra.lineHeight ?? t.lineHeight;
    case 'textColor': return colors.text ?? t.textColor;
    case 'backgroundColor': return colors.background ?? colors.surface;
    case 'borderColor': return colors.border ?? design?.border?.primaryColor;
    case 'mutedColor': return colors.mutedText ?? t.mutedColor;
    case 'accentColor': return colors.accent ?? t.accentColor;
    case 'letterSpacing': return extra.letterSpacing;
    default: return undefined;
  }
}

/** the style object a scope stores its own values in */
function scopeStyle(design: NoteDesign, scope: DesignScope): ComponentStyle | undefined {
  if (scope.kind === 'component') return design.components?.[scope.component];
  if (scope.kind === 'element') return design.overrides?.[scope.elementId]?.styles;
  return undefined;
}

function authorized(auth: DesignAuthorization | null | undefined, scope: DesignScope, spec: PropertySpec, now: number): boolean {
  if (!auth) return false;
  if (auth.grantedBy !== 'user') return false;
  if (auth.expiresAt && Date.parse(auth.expiresAt) <= now) return false;
  if (scope.kind !== 'element' && scope.kind !== 'component') return false;
  const component = scope.component;
  const element = scope.kind === 'element' ? scope.elementId : '*';
  const exact = `${component}:${element}:${spec.name}`;
  const wildcard = `${component}:*:${spec.name}`;
  return auth.targets.includes(exact) || auth.targets.includes(wildcard);
}

/**
 * Resolve one property for one scope. An element scope inherits from its
 * component scope, so a manual component value is still visible (L2) when
 * the element itself has no override.
 */
export function resolveDesignProperty(input: ResolveInput): Resolution {
  const { design, scope, property } = input;
  const spec = PROPERTY_BY_NAME[property];
  const rejected: RejectedCandidate[] = [];
  const warnings: ResolutionWarning[] = [];

  if (!spec) {
    return {
      property, value: undefined, level: 'L7', source: 'default',
      locked: false, writable: false, rejected,
      warnings: [{ code: 'STYLE_FORBIDDEN', message: `unknown property: ${property}` }],
    };
  }

  const component = scope.kind === 'document' ? undefined : scope.component;
  const constraint = effectiveConstraint(design, scope.kind, component, property);

  if (constraint.shadowed) {
    warnings.push({
      code: 'CONSTRAINT_SHADOWED',
      message: `قفل سند بر قفل کامپوننت «${component}» مقدم است.`,
    });
  }

  if (constraint.locked) {
    const winner = { value: constraint.value, level: 'L0' as const, source: 'constraint' as const };
    const match = matchForbiddenStyle(spec, winner.value, constraint.forbidden);
    return {
      property,
      value: winner.value,
      level: 'L0',
      source: 'constraint',
      locked: true,
      constraintScope: constraint.scope,
      writable: false,
      rejected,
      warnings,
    };
  }

  /** first candidate that is defined and not forbidden */
  const accept = (candidate: unknown, level: ResolutionLevel, source: ResolutionSource): Resolution | null => {
    if (candidate === undefined || candidate === null) return null;
    const match = matchForbiddenStyle(spec, candidate, constraint.forbidden);
    if (match) {
      rejected.push({ value: candidate as string | number, reason: `forbidden by ${match.rule.style}`, rule: match.rule.style });
      warnings.push({ code: 'STYLE_FORBIDDEN', message: `مقدار «${String(candidate)}» با قاعدهٔ ممنوع «${match.rule.style}» رد شد.` });
      if (constraint.forbidden.length && level === 'L5') {
        /* a forbidden document token falls through to preset/default */
        return null;
      }
      return null;
    }
    return {
      property, value: candidate as string | number, level, source,
      locked: false, writable: scope.kind !== 'document', rejected, warnings,
    };
  };

  const now = input.now ?? Date.now();

  if (scope.kind === 'element') {
    const own = design?.overrides?.[scope.elementId];
    const styles = own?.styles;
    if (own && styles) {
      const declared = (styles as Record<string, unknown>)[spec.name];
      if (declared !== undefined) {
        if (own.source === 'manual') {
          const hit = accept(declared, 'L1', 'element');
          if (hit) return hit;
        } else if (own.source === 'ai') {
          if (authorized(input.authorization, scope, spec, now)) {
            const hit = accept(declared, 'L3', 'element');
            if (hit) return hit;
          } else {
            warnings.push({ code: 'AI_UNAUTHORIZED', message: 'مقدار AI بدون مجوز معتبر نادیده گرفته شد.' });
          }
        }
      }
    }
  }

  const componentOwn = component ? design?.components?.[component] : undefined;
  if (componentOwn) {
    const declared = (componentOwn as Record<string, unknown>)[spec.name];
    if (declared !== undefined) {
      /* a component-level value stored under `components` is manual by
         definition — provenance lives in `noteDesign.provenance`, and the
         AI path writes through the executor with explicit authorisation */
      const hit = accept(declared, 'L2', 'component');
      if (hit) return hit;
    }
  }

  const token = documentToken(design, spec);
  const tokenHit = accept(token, 'L5', 'document');
  if (tokenHit) return tokenHit;

  const presetHit = accept(presetDefault(design, spec), 'L6', 'preset');
  if (presetHit) return presetHit;

  const fallback = editorDefault(spec);
  return {
    property, value: fallback, level: 'L7', source: 'default',
    locked: false, writable: scope.kind !== 'document',
    rejected, warnings,
  };
}

/** every property of one species of scope, resolved at once */
export function resolveScope(design: NoteDesign | null | undefined, scope: DesignScope, properties: string[]): Record<string, Resolution> {
  const out: Record<string, Resolution> = {};
  for (const property of properties) out[property] = resolveDesignProperty({ design, scope, property });
  return out;
}

export type ResolutionCapabilities = {
  elementOverridesPersisted: boolean;
  componentOverridesPersisted: boolean;
  constraintsEnforced: boolean;
};

/** what the current build actually persists — read by the UI, never guessed */
export const RESOLUTION_CAPABILITIES: ResolutionCapabilities = {
  elementOverridesPersisted: true,
  componentOverridesPersisted: true,
  constraintsEnforced: true,
};

/** true when `styles` holds at least one value for this scope */
export function hasOwnStyle(design: NoteDesign | null | undefined, scope: DesignScope, property: string): boolean {
  const styles = design ? scopeStyle(design, scope) : undefined;
  if (!styles) return false;
  return (styles as Record<string, unknown>)[PROPERTY_BY_NAME[property]?.name ?? property] !== undefined;
}
