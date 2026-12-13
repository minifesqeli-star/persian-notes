/* ════════════════════════════════════════════════════════════════════════
   ELEMENT OVERRIDES — storage helpers and CSS projection for per-element
   design changes.

   One element = one stable `elementId` on a top-level TipTap node. Only the
   properties the user actually changed are stored (`overrides[id].styles`),
   so an absent property still inherits the normal resolution chain.

   The projection emits `[data-pn-el="<id>"]` rules only for ids that pass
   ELEMENT_ID_PATTERN and only for catalog-supported, range-checked values.
   No user string ever reaches a selector.
   ════════════════════════════════════════════════════════════════════════ */

import type { ComponentStyle, ElementOverride, NoteDesign } from '../types';
import {
  ELEMENT_ID_PATTERN,
  ELEMENT_OVERRIDE_LIMITS,
  PROPERTY_BY_NAME,
  isPropertySupported,
  type PropertySpec,
} from '../theme/designCatalog';

const COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/;
const FONT = /^[A-Za-z][A-Za-z0-9 -]{0,59}$/;
const SHADOW = /^(none|[0-9]{1,2}px [0-9]{1,2}px [0-9]{1,3}px(?: [0-9]{1,2}px)? rgba?\([0-9,.\s]+\))$/;

export const ELEMENT_SELECTOR_ATTR = 'data-pn-el';

/** one valid value for one property, or undefined */
export function validPropertyValue(spec: PropertySpec, raw: unknown): string | number | undefined {
  switch (spec.type) {
    case 'color':
      return typeof raw === 'string' && COLOR.test(raw.trim()) ? raw.trim().toLowerCase() : undefined;
    case 'number': {
      const n = typeof raw === 'number' ? raw : Number(raw);
      if (!Number.isFinite(n)) return undefined;
      const min = spec.min ?? 0;
      const max = spec.max ?? 100;
      return Math.min(max, Math.max(min, n));
    }
    case 'enum':
      return typeof raw === 'string' && (spec.values ?? []).includes(raw) ? raw : undefined;
    case 'font':
      return typeof raw === 'string' && FONT.test(raw.trim()) ? raw.trim() : undefined;
    case 'shadow':
      return typeof raw === 'string' && SHADOW.test(raw.trim()) ? raw.trim() : undefined;
    case 'identifier':
      return typeof raw === 'string' && /^[a-z][a-z0-9-]{0,30}$/.test(raw) ? raw : undefined;
    case 'length':
      if (typeof raw === 'number' && Number.isFinite(raw)) return Math.min(100, Math.max(1, raw));
      if (typeof raw === 'string' && /^([0-9]{1,3})(\.[0-9]{1,2})?(px|%)$/.test(raw.trim())) return raw.trim();
      return undefined;
    default:
      return undefined;
  }
}

/** CSS declarations for one style record, keyed by validated property */
export function styleDeclarations(kind: string, styles: ComponentStyle): string[] {
  const out: string[] = [];
  const s = styles as Record<string, unknown>;
  for (const [name, raw] of Object.entries(s)) {
    if (raw === undefined) continue;
    const spec = PROPERTY_BY_NAME[name];
    if (!spec) continue;
    if (!isPropertySupported(kind, name)) continue;
    if (name === 'variant') continue;
    const value = validPropertyValue(spec, raw);
    if (value === undefined) continue;
    switch (name) {
      case 'backgroundColor': out.push(`background-color: ${value}`); break;
      case 'textColor': out.push(`color: ${value}`); break;
      case 'borderColor': out.push(`border-color: ${value}`); break;
      case 'borderWidth': out.push(`border-width: ${value}px; border-style: var(--pn-el-border-style, solid)`); break;
      case 'borderStyle': out.push(`border-style: ${value}`); break;
      case 'radius': out.push(`border-radius: ${value}px`); break;
      case 'padding': out.push(`padding: ${value}px`); break;
      case 'margin': out.push(`margin: ${value}px 0`); break;
      case 'width': out.push(`width: ${typeof value === 'number' ? `${value}px` : value}`); break;
      case 'alignment': out.push(`text-align: ${value === 'center' ? 'center' : value === 'end' ? 'left' : 'right'}`); break;
      case 'fontFamily': out.push(`font-family: '${String(value).replace(/'/g, '')}', var(--pn-doc-font, 'Sahel'), Tahoma, sans-serif`); break;
      case 'fontSize': out.push(`font-size: ${value}px`); break;
      case 'fontWeight': out.push(`font-weight: ${value}`); break;
      case 'lineHeight': out.push(`line-height: ${value}`); break;
      case 'letterSpacing': out.push(`letter-spacing: ${value}px`); break;
      case 'textDecoration': out.push(`text-decoration: ${value}`); break;
      case 'shadow': out.push(`box-shadow: ${value}`); break;
      case 'opacity': out.push(`opacity: ${value}`); break;
      case 'internalSpacing': out.push(`--pn-el-gap: ${value}px`); break;
      default: break;
    }
  }
  return out;
}

export interface ElementCssOptions {
  scope?: string;
}

/**
 * Element-scoped rules for the editor, the studio preview and print.
 * `scope` is a trusted class selector, never a stored string.
 */
export function elementOverridesCss(design: NoteDesign | null | undefined, options: ElementCssOptions = {}): string {
  const overrides = design?.overrides;
  if (!overrides) return '';
  const scope = options.scope ?? '';
  const rules: string[] = [];
  for (const [elementId, override] of Object.entries(overrides)) {
    if (!ELEMENT_ID_PATTERN.test(elementId)) continue;
    if (!override || typeof override !== 'object') continue;
    const styles = override.styles ?? {};
    const declarations = styleDeclarations(override.component ?? 'paragraph', styles);
    if (!declarations.length) continue;
    const selector = `${scope ? `${scope} ` : ''}[${ELEMENT_SELECTOR_ATTR}="${elementId}"]`;
    rules.push(`${selector} { ${declarations.join('; ')}; }`);
  }
  return rules.join('\n');
}

/** number of stored element overrides */
export function overrideCount(design: NoteDesign | null | undefined): number {
  return Object.keys(design?.overrides ?? {}).length;
}

export function overrideFor(design: NoteDesign | null | undefined, elementId: string): ElementOverride | undefined {
  return design?.overrides?.[elementId];
}

export interface UpsertResult {
  design: NoteDesign;
  ok: boolean;
  error?: 'LIMIT_ELEMENTS' | 'LIMIT_PROPERTIES' | 'INVALID_ID' | 'INVALID_PROPERTY' | 'INVALID_VALUE';
}

/**
 * Set one property of one element. Returns a NEW design object; the input is
 * never mutated (React state + undo rely on it).
 */
export function setElementProperty(
  design: NoteDesign | null | undefined,
  elementId: string,
  kind: string,
  property: string,
  value: unknown,
  source: 'manual' | 'ai' | 'theme' = 'manual',
): UpsertResult {
  const base: NoteDesign = design ? { ...design } : {};
  if (!ELEMENT_ID_PATTERN.test(elementId)) return { design: base, ok: false, error: 'INVALID_ID' };
  const spec = PROPERTY_BY_NAME[property];
  if (!spec || !isPropertySupported(kind, property)) return { design: base, ok: false, error: 'INVALID_PROPERTY' };
  const valid = validPropertyValue(spec, value);
  if (valid === undefined) return { design: base, ok: false, error: 'INVALID_VALUE' };

  const overrides = { ...(base.overrides ?? {}) };
  const existing = overrides[elementId];
  const styles = { ...(existing?.styles ?? {}) } as ComponentStyle;
  (styles as Record<string, unknown>)[spec.name] = valid;

  if (!existing && Object.keys(overrides).length >= ELEMENT_OVERRIDE_LIMITS.maxElements) {
    return { design: base, ok: false, error: 'LIMIT_ELEMENTS' };
  }
  if (Object.keys(styles).length > ELEMENT_OVERRIDE_LIMITS.maxPropertiesPerElement) {
    return { design: base, ok: false, error: 'LIMIT_PROPERTIES' };
  }

  overrides[elementId] = {
    component: kind,
    styles,
    source,
    createdAt: existing?.createdAt ?? new Date().toISOString(),
    ...(existing?.authorId ? { authorId: existing.authorId } : {}),
  };
  return { design: { ...base, overrides }, ok: true };
}

/** remove one property; an empty element entry is removed entirely */
export function clearElementProperty(
  design: NoteDesign | null | undefined,
  elementId: string,
  property: string,
): NoteDesign {
  const base: NoteDesign = design ? { ...design } : {};
  const overrides = { ...(base.overrides ?? {}) };
  const existing = overrides[elementId];
  if (!existing) return base;
  const spec = PROPERTY_BY_NAME[property];
  if (!spec) return base;
  const styles = { ...existing.styles } as Record<string, unknown>;
  delete styles[spec.name];
  if (!Object.keys(styles).length) delete overrides[elementId];
  else overrides[elementId] = { ...existing, styles: styles as ComponentStyle };
  return { ...base, overrides };
}

/** remove every stored property of one element */
export function clearElementOverride(design: NoteDesign | null | undefined, elementId: string): NoteDesign {
  const base: NoteDesign = design ? { ...design } : {};
  if (!base.overrides?.[elementId]) return base;
  const overrides = { ...base.overrides };
  delete overrides[elementId];
  return { ...base, overrides };
}

/** which of `properties` are stored on this element (not inherited) */
export function overriddenProperties(design: NoteDesign | null | undefined, elementId: string): string[] {
  const styles = design?.overrides?.[elementId]?.styles;
  if (!styles) return [];
  return Object.keys(styles);
}

/** TipTap node types that can carry an element id (top-level blocks) */
export const ELEMENT_BLOCK_TYPES = [
  'paragraph', 'heading', 'bulletList', 'orderedList', 'blockquote', 'codeBlock',
  'table', 'image', 'horizontalRule', 'calloutBlock', 'keyTermBlock', 'exampleBlock',
  'questionBlock', 'equationBlock', 'treeDiagram', 'pageBreak', 'taskList',
] as const;

export function isElementBlockType(type: string | undefined): boolean {
  return Boolean(type) && (ELEMENT_BLOCK_TYPES as readonly string[]).includes(type as string);
}
