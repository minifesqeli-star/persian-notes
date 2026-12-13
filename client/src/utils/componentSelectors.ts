/* ════════════════════════════════════════════════════════════════════════
   COMPONENT SELECTORS — the real DOM hooks that consume the styles stored
   under `noteDesign.components[kind]`.

   A kind is `projected` only when the editor (and print) really renders
   markup this module can target. A kind with no stable markup hook stays
   `unprojected`, and a kind the editor cannot render at all is
   `not-renderable`. The split is data, not a claim: `projectionReport()`
   returns one explicit state for every catalog kind.

   Values are validated by the catalog through `styleDeclarations()`, so no
   stored string ever reaches a selector and no unsupported property is
   emitted.
   ════════════════════════════════════════════════════════════════════════ */

import type { NoteDesign } from '../types';
import { COMPONENTS, COMPONENT_BY_KIND } from '../theme/designCatalog';
import { styleDeclarations } from './elementOverrides';

export type ProjectionState = 'projected' | 'not-renderable' | 'unprojected';

/**
 * kind → CSS selector that exists in the editor/print markup.
 * Keep this list small and exact: a selector that matches nothing would make
 * the coverage report lie.
 */
export const COMPONENT_SELECTORS: Record<string, string> = {
  heading: 'h1, h2, h3, h4',
  h1: 'h1',
  h2: 'h2',
  h3: 'h3',
  h4: 'h4',
  paragraph: 'p',
  quote: 'blockquote',
  table: 'table',
  image: 'img',
  divider: 'hr',
  callout: '.edu-block',
  definition: '.edu-definition, [data-kind="definition"]',
  important: '.edu-important, [data-kind="important"]',
  warning: '.edu-warning, [data-kind="warning"]',
  example: '.edu-example, [data-kind="example"]',
  summary: '.edu-summary, [data-kind="summary"]',
  exercise: '.edu-question, [data-kind="question"]',
  formula: '.edu-formula, .edu-katex-src',
  highlight: '.edu-highlight, [data-kind="highlight"]',
  tree: '[data-type="treeDiagram"], .pn-tree, .tree-diagram',
};

/** one explicit state for every catalog kind */
export function projectionOf(kind: string): ProjectionState {
  const definition = COMPONENT_BY_KIND[kind];
  if (!definition) return 'not-renderable';
  if (COMPONENT_SELECTORS[kind]) return 'projected';
  return definition.renderable ? 'unprojected' : 'not-renderable';
}

export function projectionReport(): Array<{ kind: string; state: ProjectionState; selector?: string }> {
  return COMPONENTS.map((component) => ({
    kind: component.kind,
    state: projectionOf(component.kind),
    ...(COMPONENT_SELECTORS[component.kind] ? { selector: COMPONENT_SELECTORS[component.kind] } : {}),
  }));
}

export function projectedKinds(): string[] {
  return COMPONENTS.filter((c) => projectionOf(c.kind) === 'projected').map((c) => c.kind);
}

export function unprojectedKinds(): string[] {
  return COMPONENTS.filter((c) => projectionOf(c.kind) === 'unprojected').map((c) => c.kind);
}

export function notRenderableKinds(): string[] {
  return COMPONENTS.filter((c) => projectionOf(c.kind) === 'not-renderable').map((c) => c.kind);
}

/**
 * Component-scoped CSS. `scope` is a trusted selector supplied by the caller
 * (`.ProseMirror` in the editor, `.pn-sheet-content` in print); it is never
 * read from stored data.
 */
export function componentSelectorsCss(
  design: NoteDesign | null | undefined,
  options: { scope?: string } = {},
): string {
  const components = design?.components;
  if (!components) return '';
  const scope = options.scope ?? '';
  const rules: string[] = [];
  for (const [kind, styles] of Object.entries(components)) {
    if (!styles || typeof styles !== 'object') continue;
    const selector = COMPONENT_SELECTORS[kind];
    if (!selector) continue;
    if (typeof styles.variant === 'string' && !isKnownVariant(kind, styles.variant)) continue;
    const declarations = styleDeclarations(kind, styles);
    if (!declarations.length) continue;
    const scoped = scope ? selector.split(',').map((part) => `${scope} ${part.trim()}`).join(', ') : selector;
    rules.push(`${scoped} { ${declarations.join('; ')}; }`);
  }
  return rules.join('\n');
}

/** a stored variant must be one of the catalog values for that kind */
export function isKnownVariant(kind: string, variant: string): boolean {
  const definition = COMPONENT_BY_KIND[kind];
  if (!definition?.variants) return false;
  return definition.variants.includes(variant);
}
