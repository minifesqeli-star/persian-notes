/* ════════════════════════════════════════════════════════════════════════
   DESIGN CATALOG — the single list of component kinds and the properties a
   component (or one element of a component) may carry.

   This file is DATA. It does not generate code and it does not style
   anything by itself. `sanitizeNoteDesign()` (server) and the resolver +
   CSS projection (client) both read it, so an unknown kind or property can
   never reach a stored document.

   The server has a mirror at
   `server/src/services/ai/notes/designCatalog.ts`; a test pins the two
   copies to the same fingerprint.
   ════════════════════════════════════════════════════════════════════════ */

export type ComponentFamily = 'structure' | 'text' | 'educational' | 'structured';
export type ComponentStatus = 'Existing' | 'Partial' | 'Missing' | 'Proposed';

/** short vocabulary keys from spec §8.2 */
export type PropertyKey =
  | 'bg' | 'fg' | 'bc' | 'bw' | 'bs' | 'r' | 'p' | 'm'
  | 'w' | 'align' | 'ff' | 'fs' | 'fw' | 'lh' | 'ls'
  | 'td' | 'shadow' | 'opacity' | 'gap' | 'deco' | 'variant';

export type PropertyType = 'color' | 'number' | 'enum' | 'font' | 'length' | 'shadow' | 'identifier';

export interface PropertySpec {
  key: PropertyKey;
  name: string;
  type: PropertyType;
  min?: number;
  max?: number;
  values?: readonly string[];
}

/** spec §8.2 — the vocabulary every catalog entry draws from */
export const PROPERTY_SPECS: Record<PropertyKey, PropertySpec> = {
  bg: { key: 'bg', name: 'backgroundColor', type: 'color' },
  fg: { key: 'fg', name: 'textColor', type: 'color' },
  bc: { key: 'bc', name: 'borderColor', type: 'color' },
  bw: { key: 'bw', name: 'borderWidth', type: 'number', min: 0, max: 20 },
  bs: { key: 'bs', name: 'borderStyle', type: 'enum', values: ['none', 'solid', 'dashed', 'dotted'] },
  r: { key: 'r', name: 'radius', type: 'number', min: 0, max: 48 },
  p: { key: 'p', name: 'padding', type: 'number', min: 0, max: 96 },
  m: { key: 'm', name: 'margin', type: 'number', min: 0, max: 128 },
  w: { key: 'w', name: 'width', type: 'length' },
  align: { key: 'align', name: 'alignment', type: 'enum', values: ['start', 'center', 'end'] },
  ff: { key: 'ff', name: 'fontFamily', type: 'font' },
  fs: { key: 'fs', name: 'fontSize', type: 'number', min: 8, max: 96 },
  fw: { key: 'fw', name: 'fontWeight', type: 'number', min: 100, max: 900 },
  lh: { key: 'lh', name: 'lineHeight', type: 'number', min: 1, max: 3 },
  ls: { key: 'ls', name: 'letterSpacing', type: 'number', min: -2, max: 8 },
  td: { key: 'td', name: 'textDecoration', type: 'enum', values: ['none', 'underline', 'line-through'] },
  shadow: { key: 'shadow', name: 'shadow', type: 'shadow' },
  opacity: { key: 'opacity', name: 'opacity', type: 'number', min: 0, max: 1 },
  gap: { key: 'gap', name: 'internalSpacing', type: 'number', min: 0, max: 48 },
  deco: { key: 'deco', name: 'decoration', type: 'identifier' },
  variant: { key: 'variant', name: 'variant', type: 'identifier' },
};

/** property name → spec (e.g. `borderWidth` → bw) */
export const PROPERTY_BY_NAME: Record<string, PropertySpec> = Object.fromEntries(
  Object.values(PROPERTY_SPECS).map((spec) => [spec.name, spec]),
);

export interface ComponentDefinition {
  kind: string;
  label: string;
  family: ComponentFamily;
  status: ComponentStatus;
  minPhase: number;
  /** spec §8.2 keys this kind accepts */
  properties: PropertyKey[];
  variants?: readonly string[];
  /** true when the editor renders markup for this kind today */
  renderable: boolean;
}

const def = (
  kind: string,
  label: string,
  family: ComponentFamily,
  status: ComponentStatus,
  renderable: boolean,
  properties: PropertyKey[],
  variants?: readonly string[],
): ComponentDefinition => ({ kind, label, family, status, minPhase: 1, properties, renderable, ...(variants ? { variants } : {}) });

const TEXT: PropertyKey[] = ['fg', 'ff', 'fs', 'fw', 'lh', 'ls', 'm'];
const BOX: PropertyKey[] = ['bg', 'fg', 'bc', 'bw', 'r', 'p', 'm'];

export const COMPONENTS: ComponentDefinition[] = [
  /* ── document structure ─────────────────────────────────────────── */
  def('page', 'Page', 'structure', 'Existing', true, ['bg', 'm', 'w'], ['standard']),
  def('cover', 'Cover', 'structure', 'Partial', true, ['bg', 'fg', 'align', 'p', 'deco'], ['minimal', 'hero', 'academic']),
  def('chapter', 'Chapter opening', 'structure', 'Partial', true, ['bg', 'fg', 'ff', 'fs', 'fw', 'deco'], ['simple', 'banded', 'numbered']),
  def('heading', 'Section heading', 'structure', 'Existing', true, [...TEXT, 'align', 'deco'], ['minimal', 'accented', 'bordered', 'decorative']),
  def('pageHeader', 'Page header', 'structure', 'Existing', true, ['fg', 'fs', 'ff', 'bw', 'bc', 'align', 'deco'], ['line', 'boxed']),
  def('pageFooter', 'Page footer', 'structure', 'Existing', true, ['fg', 'fs', 'ff', 'bw', 'bc', 'align', 'deco'], ['line', 'boxed']),
  def('pageNumber', 'Page number', 'structure', 'Existing', true, ['fg', 'fs', 'ff', 'align'], ['plain', 'circled']),
  def('divider', 'Divider', 'structure', 'Missing', false, ['bc', 'bw', 'bs', 'm', 'w', 'opacity', 'deco'], ['hairline', 'thick', 'dotted', 'ornamental']),

  /* ── text and typography ────────────────────────────────────────── */
  def('display', 'Display title', 'text', 'Missing', false, [...TEXT, 'align'], ['plain', 'accent-bar', 'underline']),
  def('h1', 'H1', 'text', 'Existing', true, [...TEXT, 'deco'], ['minimal', 'accented', 'bordered', 'decorative']),
  def('h2', 'H2', 'text', 'Existing', true, [...TEXT, 'deco'], ['minimal', 'accented', 'bordered']),
  def('h3', 'H3', 'text', 'Existing', true, [...TEXT, 'deco'], ['minimal', 'accented']),
  def('h4', 'H4', 'text', 'Partial', true, TEXT, ['minimal', 'accented']),
  def('paragraph', 'Paragraph', 'text', 'Missing', true, [...TEXT, 'align'], ['body', 'lead', 'compact']),
  def('caption', 'Caption', 'text', 'Missing', false, ['fg', 'fs', 'fw', 'lh', 'align', 'm'], ['image-caption', 'source-note']),
  def('label', 'Label', 'text', 'Missing', false, ['fg', 'fs', 'fw', 'ls', 'bg', 'p', 'r'], ['plain', 'chip']),
  def('emphasis', 'Inline emphasis', 'text', 'Existing', true, ['fg', 'fw', 'td', 'bg'], ['bold', 'italic', 'accent']),
  def('highlight', 'Highlight', 'text', 'Partial', true, ['bg', 'fg', 'p', 'r'], ['marker', 'soft', 'outlined']),
  def('quote', 'Quote', 'text', 'Partial', true, [...BOX, 'ff', 'fs', 'lh', 'align', 'deco'], ['simple', 'highlighted', 'editorial']),

  /* ── educational ────────────────────────────────────────────────── */
  def('callout', 'Callout', 'educational', 'Partial', true, [...BOX, 'shadow', 'gap', 'deco', 'variant'], ['neutral', 'info', 'success', 'warning', 'danger']),
  def('definition', 'Definition box', 'educational', 'Partial', true, [...BOX, 'ff', 'gap', 'deco'], ['term-first', 'side-accent']),
  def('important', 'Important note', 'educational', 'Partial', true, [...BOX, 'deco'], ['plain', 'flagged', 'accented']),
  def('warning', 'Warning box', 'educational', 'Partial', true, [...BOX, 'deco'], ['soft', 'strong']),
  def('example', 'Example box', 'educational', 'Partial', true, [...BOX, 'deco'], ['plain', 'numbered']),
  def('summary', 'Summary box', 'educational', 'Partial', true, [...BOX, 'deco'], ['checklist', 'paragraph']),
  def('exercise', 'Exercise/question box', 'educational', 'Missing', false, [...BOX, 'gap', 'deco'], ['numbered', 'blank-line']),
  def('takeaway', 'Key takeaway', 'educational', 'Missing', false, [...BOX, 'fw', 'deco'], ['banner', 'sidebar']),

  /* ── structured content ─────────────────────────────────────────── */
  def('table', 'Table', 'structured', 'Partial', true, ['bg', 'fg', 'bc', 'bw', 'r', 'p', 'gap', 'align', 'ff', 'fs'], ['minimal', 'bordered', 'striped', 'compact']),
  def('formula', 'Formula', 'structured', 'Partial', true, ['fg', 'fs', 'ff', 'm', 'align', 'bg', 'p'], ['plain', 'boxed', 'numbered']),
  def('image', 'Image', 'structured', 'Existing', true, ['w', 'align', 'm', 'r', 'bc', 'bw', 'shadow', 'opacity'], ['standard', 'framed', 'captioned']),
  def('icon', 'Icon', 'structured', 'Missing', false, ['fg', 'w', 'opacity', 'align'], ['glyph', 'badge']),
  def('shape', 'Shape', 'structured', 'Partial', true, ['bg', 'bc', 'bw', 'r', 'w', 'opacity', 'shadow', 'deco'], ['box', 'circle', 'line', 'callout-arrow']),
  def('tree', 'Tree diagram', 'structured', 'Partial', true, ['fg', 'bg', 'bc', 'bw', 'r', 'gap', 'ff', 'fs'], ['classic', 'compact', 'colored']),
];

export const COMPONENT_BY_KIND: Record<string, ComponentDefinition> = Object.fromEntries(
  COMPONENTS.map((c) => [c.kind, c]),
);

export const COMPONENT_KINDS: string[] = COMPONENTS.map((c) => c.kind);

/** flags for one property on one kind */
export function isPropertySupported(kind: string, property: string): boolean {
  const component = COMPONENT_BY_KIND[kind];
  const spec = PROPERTY_BY_NAME[property];
  if (!component || !spec) return false;
  return component.properties.includes(spec.key);
}

/** spec §9.4 bounds */
export const ELEMENT_OVERRIDE_LIMITS = {
  maxElements: 1000,
  maxPropertiesPerElement: 12,
  maxIdLength: 64,
  maxHistory: 100,
  maxAppliedOperations: 50,
} as const;

/** stable, content-independent id pattern: `el-` + 10–40 url-safe chars */
export const ELEMENT_ID_PATTERN = /^el-[A-Za-z0-9_-]{6,40}$/;

/** one stable identifier per catalog version; a test pins the server copy */
export function catalogFingerprint(): string {
  const shape = COMPONENTS.map((c) => `${c.kind}:${c.properties.join(',')}`).join('|');
  let hash = 0;
  for (let i = 0; i < shape.length; i += 1) {
    hash = (hash * 31 + shape.charCodeAt(i)) | 0;
  }
  return `dc1-${COMPONENTS.length}-${(hash >>> 0).toString(36)}`;
}
