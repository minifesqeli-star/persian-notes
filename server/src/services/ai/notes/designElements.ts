/* ════════════════════════════════════════════════════════════════════════
   DESIGN ELEMENTS — server-side validation for the Phase 3 fields of
   `NoteDesign`: `colors`, `typographyExtra`, `components`, `overrides`,
   `designMeta` and `constraints`.

   The client can write these fields, so the server decides what is
   trustworthy. Unknown kinds, unknown properties, out-of-range numbers,
   unsafe strings and oversized maps are dropped — never coerced into
   something else. Only a valid value from the catalog survives.
   ════════════════════════════════════════════════════════════════════════ */

import {
  COMPONENT_BY_KIND,
  ELEMENT_ID_PATTERN,
  ELEMENT_OVERRIDE_LIMITS,
  PROPERTY_BY_NAME,
  type PropertySpec,
} from './designCatalog.js';

const COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const FONT = /^[A-Za-z][A-Za-z0-9 -]{0,59}$/;
const SHADOW = /^(none|[0-9]{1,2}px [0-9]{1,2}px [0-9]{1,3}px(?: [0-9]{1,2}px)? rgba?\([0-9,.\s]+\))$/;
const LENGTH = /^([0-9]{1,3})(\.[0-9]{1,2})?(px|%)$/;
const IDENT = /^[a-z][a-z0-9-]{0,30}$/;
const SOURCES = ['manual', 'ai', 'theme'] as const;

function isRecord(v: unknown): v is Record<string, unknown> {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function numIn(v: unknown, min: number, max: number): number | undefined {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return undefined;
  return Math.min(max, Math.max(min, n));
}

function hexIn(v: unknown): string | undefined {
  return typeof v === 'string' && COLOR.test(v.trim()) ? v.trim().toLowerCase() : undefined;
}

function textIn(v: unknown, max: number): string | undefined {
  return typeof v === 'string' && v.length <= max ? v.trim() : undefined;
}

/** one catalog property value, or undefined when it must not be stored */
export function propertyValueIn(spec: PropertySpec, raw: unknown): string | number | undefined {
  switch (spec.type) {
    case 'color':
      return hexIn(raw);
    case 'number':
      return numIn(raw, spec.min ?? 0, spec.max ?? 100);
    case 'enum':
      return typeof raw === 'string' && (spec.values ?? []).includes(raw) ? raw : undefined;
    case 'font':
      return typeof raw === 'string' && FONT.test(raw.trim()) ? raw.trim() : undefined;
    case 'shadow':
      return typeof raw === 'string' && SHADOW.test(raw.trim()) ? raw.trim() : undefined;
    case 'identifier':
      return typeof raw === 'string' && IDENT.test(raw) ? raw : undefined;
    case 'length':
      if (typeof raw === 'number') return numIn(raw, 1, 100);
      return typeof raw === 'string' && LENGTH.test(raw.trim()) ? raw.trim() : undefined;
    default:
      return undefined;
  }
}

/** a style record for one kind; unsupported or invalid properties are dropped */
export function sanitizeComponentStyle(kind: string, input: unknown): Record<string, string | number> {
  const component = COMPONENT_BY_KIND[kind];
  const out: Record<string, string | number> = {};
  if (!component || !isRecord(input)) return out;
  for (const [name, raw] of Object.entries(input)) {
    const spec = PROPERTY_BY_NAME[name];
    if (!spec) continue;
    if (!component.properties.includes(spec.key)) continue;
    const value = propertyValueIn(spec, raw);
    if (value === undefined) continue;
    out[name] = value;
    if (Object.keys(out).length >= ELEMENT_OVERRIDE_LIMITS.maxPropertiesPerElement) break;
  }
  return out;
}

export function sanitizeColors(input: unknown): Record<string, string> | undefined {
  if (!isRecord(input)) return undefined;
  const keys = [
    'primary', 'secondary', 'accent', 'background', 'surface', 'text',
    'mutedText', 'border', 'success', 'warning', 'danger', 'info',
  ] as const;
  const out: Record<string, string> = {};
  for (const key of keys) {
    const value = hexIn(input[key]);
    if (value) out[key] = value;
  }
  return Object.keys(out).length ? out : undefined;
}

function sanitizeLevel(input: unknown): Record<string, string | number> | undefined {
  if (!isRecord(input)) return undefined;
  const out: Record<string, string | number> = {};
  const sizes = { size: [6, 96] as const, weight: [100, 900] as const, lineHeight: [1, 3] as const, letterSpacing: [-2, 8] as const };
  for (const [key, [min, max]] of Object.entries(sizes)) {
    const value = numIn(input[key], min, max);
    if (value !== undefined) out[key] = value;
  }
  const color = hexIn(input.color);
  if (color) out.color = color;
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeTypographyExtra(input: unknown): Record<string, unknown> | undefined {
  if (!isRecord(input)) return undefined;
  const out: Record<string, unknown> = {};
  for (const key of ['fontFamily', 'headingFontFamily', 'latinFontFamily', 'numeralsFontFamily'] as const) {
    const value = textIn(input[key], 60);
    if (value && FONT.test(value)) out[key] = value;
  }
  const numbers: Record<string, readonly [number, number]> = {
    bodySize: [8, 96], bodyWeight: [100, 900], headingWeight: [100, 900],
    lineHeight: [1, 3], paragraphSpacing: [0, 40], letterSpacing: [-2, 8],
  };
  for (const [key, [min, max]] of Object.entries(numbers)) {
    const value = numIn(input[key], min, max);
    if (value !== undefined) out[key] = value;
  }
  for (const key of ['display', 'h1', 'h2', 'h3', 'h4', 'caption', 'label'] as const) {
    const level = sanitizeLevel(input[key]);
    if (level) out[key] = level;
  }
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeComponents(input: unknown): Record<string, unknown> | undefined {
  if (!isRecord(input)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [kind, raw] of Object.entries(input)) {
    const component = COMPONENT_BY_KIND[kind];
    if (!component || !isRecord(raw)) continue;
    const styles = sanitizeComponentStyle(kind, raw);
    if (Object.keys(styles).length) out[kind] = styles;
    if (Object.keys(out).length >= 64) break;
  }
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeOverrides(input: unknown): Record<string, unknown> | undefined {
  if (!isRecord(input)) return undefined;
  const out: Record<string, unknown> = {};
  let count = 0;
  for (const [elementId, raw] of Object.entries(input)) {
    if (count >= ELEMENT_OVERRIDE_LIMITS.maxElements) break;
    if (!ELEMENT_ID_PATTERN.test(elementId)) continue;
    if (!isRecord(raw)) continue;
    const component = typeof raw.component === 'string' ? raw.component : '';
    if (!COMPONENT_BY_KIND[component]) continue;
    const styles = sanitizeComponentStyle(component, raw.styles);
    if (!Object.keys(styles).length) continue;
    const source = (SOURCES as readonly string[]).includes(String(raw.source)) ? String(raw.source) : 'manual';
    const entry: Record<string, unknown> = {
      component,
      styles,
      source,
      createdAt: typeof raw.createdAt === 'string' && !Number.isNaN(Date.parse(raw.createdAt))
        ? raw.createdAt
        : new Date(0).toISOString(),
    };
    const authorId = textIn(raw.authorId, 64);
    if (authorId) entry.authorId = authorId;
    const operationId = textIn(raw.operationId, 64);
    if (operationId) entry.operationId = operationId;
    out[elementId] = entry;
    count += 1;
  }
  return Object.keys(out).length ? out : undefined;
}

export function sanitizeDesignMeta(input: unknown): Record<string, unknown> | undefined {
  if (!isRecord(input)) return undefined;
  const out: Record<string, unknown> = {};
  // Local provenance only. Never authorize a write based on this hint.
  if (isRecord(input.styleBase)) {
    const entries = Object.entries(input.styleBase).filter(([key, value]) =>
      /^(border|colors|typography|typographyExtra|eduBlocks|components)(\.[a-z][a-z0-9-]{0,40}){1,2}$/i.test(key) &&
      !key.split('.').some(k => k in Object.prototype) &&
      ((typeof value === 'string' && value.length <= 120) || typeof value === 'boolean' || Number.isFinite(value))
    ).slice(0, 900);
    if (entries.length) out.styleBase = Object.fromEntries(entries);
    if (input.styleSource === 'theme' || input.styleSource === 'preset') out.styleSource = input.styleSource;
  }
  if (Array.isArray(input.history)) {
    const history = input.history
      .filter(isRecord)
      .slice(-ELEMENT_OVERRIDE_LIMITS.maxHistory)
      .map((entry) => ({
        operationId: textIn(entry.operationId, 64) ?? '',
        source: (SOURCES as readonly string[]).includes(String(entry.source)) ? String(entry.source) : 'manual',
        ...(textIn(entry.authorId, 64) ? { authorId: textIn(entry.authorId, 64) } : {}),
        timestamp: typeof entry.timestamp === 'string' && !Number.isNaN(Date.parse(entry.timestamp))
          ? entry.timestamp
          : new Date(0).toISOString(),
        changedProperties: Array.isArray(entry.changedProperties)
          ? entry.changedProperties.filter((p): p is string => typeof p === 'string' && Boolean(PROPERTY_BY_NAME[p])).slice(0, 32)
          : [],
        documentRevision: numIn(entry.documentRevision, 0, Number.MAX_SAFE_INTEGER) ?? 0,
        ...(entry.undone === true ? { undone: true } : {}),
      }))
      .filter((entry) => entry.operationId.length > 0);
    if (history.length) out.history = history;
  }
  if (Array.isArray(input.appliedOperations)) {
    const applied = input.appliedOperations
      .filter(isRecord)
      .slice(-ELEMENT_OVERRIDE_LIMITS.maxAppliedOperations)
      .map((entry) => ({
        operationId: textIn(entry.operationId, 64) ?? '',
        payloadHash: textIn(entry.payloadHash, 128) ?? '',
        resultRevision: numIn(entry.resultRevision, 0, Number.MAX_SAFE_INTEGER) ?? 0,
        timestamp: typeof entry.timestamp === 'string' && !Number.isNaN(Date.parse(entry.timestamp))
          ? entry.timestamp
          : new Date(0).toISOString(),
      }))
      .filter((entry) => entry.operationId.length > 0 && entry.payloadHash.length > 0);
    if (applied.length) out.appliedOperations = applied;
  }
  const lastRevision = numIn(input.lastRevision, 0, Number.MAX_SAFE_INTEGER);
  if (lastRevision !== undefined) out.lastRevision = lastRevision;
  return Object.keys(out).length ? out : undefined;
}

const CONSTRAINT_NAMES = new Set(Object.keys(PROPERTY_BY_NAME));

function sanitizeLockedProperties(input: unknown, scope: 'document' | 'component'): Record<string, unknown> | undefined {
  if (!isRecord(input)) return undefined;
  const out: Record<string, unknown> = {};
  for (const [name, raw] of Object.entries(input)) {
    if (!CONSTRAINT_NAMES.has(name) || !isRecord(raw)) continue;
    const spec = PROPERTY_BY_NAME[name];
    const value = propertyValueIn(spec, raw.value);
    if (value === undefined) continue;
    out[name] = {
      value,
      scope,
      setBy: 'user',
      updatedAt: typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
        ? raw.updatedAt
        : new Date(0).toISOString(),
    };
    if (Object.keys(out).length >= 32) break;
  }
  return Object.keys(out).length ? out : undefined;
}

function sanitizeForbidden(input: unknown, scope: 'document' | 'component'): unknown[] | undefined {
  if (!Array.isArray(input)) return undefined;
  const rules = input
    .filter(isRecord)
    .slice(0, 16)
    .map((rule) => {
      const style = textIn(rule.style, 40);
      if (!style || !/^[a-z][a-z0-9-]{0,30}$/.test(style)) return null;
      const entry: Record<string, unknown> = { style, scope };
      const component = textIn(rule.component, 40);
      if (scope === 'component' && component) entry.component = component;
      const property = textIn(rule.property, 40);
      if (property && CONSTRAINT_NAMES.has(property)) entry.property = property;
      if (Array.isArray(rule.values)) {
        const values = rule.values.filter((v): v is string => typeof v === 'string' && v.length <= 40).slice(0, 40);
        if (values.length) entry.values = values;
      }
      return entry;
    })
    .filter((rule): rule is Record<string, unknown> => rule !== null);
  return rules.length ? rules : undefined;
}

/** `elements` is deliberately unsupported in this version (spec §5.5) */
export function sanitizeConstraints(input: unknown): Record<string, unknown> | undefined {
  if (!isRecord(input)) return undefined;
  const out: Record<string, unknown> = { version: 1 };
  if (typeof input.allowOverrides === 'boolean') out.allowOverrides = input.allowOverrides;
  if (typeof input.allowThemeModification === 'boolean') out.allowThemeModification = input.allowThemeModification;
  if (input.overridePolicy === 'locked' || input.overridePolicy === 'manual-only' || input.overridePolicy === 'open') {
    out.overridePolicy = input.overridePolicy;
  }
  const lockedProperties = sanitizeLockedProperties(input.lockedProperties, 'document');
  if (lockedProperties) out.lockedProperties = lockedProperties;
  const forbiddenStyles = sanitizeForbidden(input.forbiddenStyles, 'document');
  if (forbiddenStyles) out.forbiddenStyles = forbiddenStyles;
  if (isRecord(input.components)) {
    const components: Record<string, unknown> = {};
    for (const [kind, raw] of Object.entries(input.components)) {
      if (!COMPONENT_BY_KIND[kind] || !isRecord(raw)) continue;
      const entry: Record<string, unknown> = {};
      const locks = sanitizeLockedProperties(raw.lockedProperties, 'component');
      if (locks) entry.lockedProperties = locks;
      const rules = sanitizeForbidden(raw.forbiddenStyles, 'component');
      if (rules) entry.forbiddenStyles = rules;
      if (Object.keys(entry).length) components[kind] = entry;
      if (Object.keys(components).length >= 33) break;
    }
    if (Object.keys(components).length) out.components = components;
  }
  return out;
}
