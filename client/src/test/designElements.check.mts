/* Element-level design checks — run: npm run test:design -w client
   Covers the resolver precedence (L0–L7), element override storage, the CSS
   projection and the catalog bounds. No DOM, no editor, no network. */

import { COMPONENTS, COMPONENT_KINDS, isPropertySupported, ELEMENT_OVERRIDE_LIMITS } from '../theme/designCatalog';
import { resolveDesignProperty } from '../utils/designResolver';
import {
  clearElementOverride,
  clearElementProperty,
  elementOverridesCss,
  overrideCount,
  setElementProperty,
} from '../utils/elementOverrides';
import type { NoteDesign } from '../types';

let failures = 0;
let checks = 0;

function ok(condition: unknown, message: string) {
  checks += 1;
  if (!condition) {
    failures += 1;
    console.error(`✗ ${message}`);
  }
}

function eq(actual: unknown, expected: unknown, message: string) {
  checks += 1;
  if (actual !== expected) {
    failures += 1;
    console.error(`✗ ${message} — expected ${String(expected)}, got ${String(actual)}`);
  }
}

/* ── catalog ─────────────────────────────────────────────────────── */
eq(COMPONENT_KINDS.length, 33, 'catalog has 33 kinds');
eq(new Set(COMPONENT_KINDS).size, 33, 'catalog kinds are unique');
ok(isPropertySupported('table', 'borderColor'), 'table supports borderColor');
ok(!isPropertySupported('table', 'textDecoration'), 'table rejects an unsupported property');
ok(!isPropertySupported('nope', 'borderColor'), 'unknown kind rejects every property');

/* ── element override storage ────────────────────────────────────── */
const id = 'el-abcdef123456';
const stored = setElementProperty(null, id, 'callout', 'backgroundColor', '#ff0000', 'manual');
ok(stored.ok, 'valid element property is stored');
eq(overrideCount(stored.design), 1, 'one element override stored');
eq(stored.design.overrides?.[id]?.source, 'manual', 'provenance is manual');
eq(stored.design.overrides?.[id]?.styles.backgroundColor, '#ff0000', 'value stored verbatim');

const invalidId = setElementProperty(null, 'bad id with spaces', 'paragraph', 'backgroundColor', '#ff0000');
ok(!invalidId.ok && invalidId.error === 'INVALID_ID', 'invalid element id rejected');

const unsupported = setElementProperty(null, id, 'page', 'fontSize', 20);
ok(!unsupported.ok && unsupported.error === 'INVALID_PROPERTY', 'kind-unsupported property rejected');

const badColor = setElementProperty(null, id, 'callout', 'backgroundColor', 'url(javascript:alert(1))');
ok(!badColor.ok && badColor.error === 'INVALID_VALUE', 'arbitrary CSS value rejected');

const clamped = setElementProperty(stored.design, id, 'callout', 'borderWidth', 999);
ok(clamped.ok && clamped.design.overrides?.[id]?.styles.borderWidth === 20, 'number clamped to catalog max');

const twoProps = setElementProperty(stored.design, id, 'callout', 'textColor', '#112233');
eq(Object.keys(twoProps.design.overrides?.[id]?.styles ?? {}).length, 2, 'second property added, not replaced');

const cleared = clearElementProperty(twoProps.design, id, 'textColor');
eq(cleared.overrides?.[id]?.styles.textColor, undefined, 'property reset removes only that key');
eq(cleared.overrides?.[id]?.styles.backgroundColor, '#ff0000', 'other property survives reset');

const clearedAll = clearElementOverride(cleared, id);
eq(overrideCount(clearedAll), 0, 'element override removed entirely');

/* input objects are never mutated */
eq(overrideCount(stored.design), 1, 'input design object untouched');

/* ── CSS projection ──────────────────────────────────────────────── */
const css = elementOverridesCss(stored.design, { scope: '.ProseMirror' });
ok(css.includes('.ProseMirror [data-pn-el="el-abcdef123456"]'), 'selector is scoped to the element id');
ok(css.includes('background-color: #ff0000'), 'validated declaration projected');
ok(!css.includes('javascript'), 'no unsafe value reaches CSS');

const badOverride: NoteDesign = {
  overrides: {
    'not-an-id': { component: 'paragraph', styles: { backgroundColor: '#fff' }, source: 'manual', createdAt: 'x' },
    'el-ok12345678': { component: 'paragraph', styles: { textColor: 'red;}</style>' }, source: 'manual', createdAt: 'x' },
  },
};
eq(elementOverridesCss(badOverride), '', 'invalid ids and values produce no CSS');

/* ── resolver precedence ─────────────────────────────────────────── */
const design: NoteDesign = {
  preset: 'educational',
  typography: { textColor: '#101010', fontSize: 16 },
  overrides: {
    [id]: { component: 'paragraph', styles: { textColor: '#aa0000' }, source: 'manual', createdAt: 'now' },
  },
  constraints: {
    version: 1,
    lockedProperties: {
      fontSize: { value: 15, scope: 'document', setBy: 'user', updatedAt: 'now' },
    },
  },
};

const elementScope = { kind: 'element' as const, component: 'paragraph', elementId: id };

const manual = resolveDesignProperty({ design, scope: elementScope, property: 'textColor' });
eq(manual.level, 'L1', 'manual element override resolves at L1');
eq(manual.value, '#aa0000', 'L1 value wins over the document token');

const locked = resolveDesignProperty({ design, scope: elementScope, property: 'fontSize' });
eq(locked.level, 'L0', 'document lock resolves at L0');
eq(locked.value, 15, 'L0 value is the locked value');
ok(locked.locked && !locked.writable, 'L0 is reported as locked');

const inherited = resolveDesignProperty({ design, scope: elementScope, property: 'lineHeight' });
eq(inherited.level, 'L6', 'unoverridden property falls to the preset');

const alone = resolveDesignProperty({ design, scope: { kind: 'element', component: 'paragraph', elementId: 'el-zzzzzz9999' }, property: 'textColor' });
eq(alone.level, 'L5', 'other element keeps the inherited value');
eq(alone.value, '#101010', 'other element does not read the neighbour override');

/* AI value without authorization is ignored */
const aiDesign: NoteDesign = {
  overrides: { [id]: { component: 'paragraph', styles: { textColor: '#00ff00' }, source: 'ai', createdAt: 'now' } },
};
const unauthorized = resolveDesignProperty({ design: aiDesign, scope: elementScope, property: 'textColor' });
ok(unauthorized.level !== 'L3', 'unauthorized AI value is not applied');
ok(unauthorized.warnings.some((w) => w.code === 'AI_UNAUTHORIZED'), 'unauthorized AI value is reported');

const authorized = resolveDesignProperty({
  design: aiDesign,
  scope: elementScope,
  property: 'textColor',
  authorization: {
    scope: 'property-set',
    targets: [`paragraph:${id}:textColor`],
    grantedBy: 'user',
    grantedAt: 'now',
  },
});
eq(authorized.level, 'L3', 'authorized AI value resolves at L3');
eq(authorized.value, '#00ff00', 'authorized AI value applied');

/* forbidden style rejects the candidate */
const forbidden: NoteDesign = {
  typography: { textColor: '#00ffff' },
  constraints: { version: 1, forbiddenStyles: [{ style: 'neon-colors', scope: 'document' }] },
};
const rejected = resolveDesignProperty({ design: forbidden, scope: elementScope, property: 'textColor' });
ok(rejected.level !== 'L5' || rejected.value !== '#00ffff', 'a forbidden document token is not applied');
ok(rejected.warnings.some((w) => w.code === 'STYLE_FORBIDDEN'), 'forbidden value is reported');

/* limits */
let bulk: NoteDesign = {};
for (let i = 0; i < ELEMENT_OVERRIDE_LIMITS.maxElements; i += 1) {
  bulk = setElementProperty(bulk, `el-${String(i).padStart(12, '0')}`, 'paragraph', 'textColor', '#000000').design;
}
const overflow = setElementProperty(bulk, 'el-zzzzzzzzzzzz', 'paragraph', 'textColor', '#000000');
ok(!overflow.ok && overflow.error === 'LIMIT_ELEMENTS', 'override count limit enforced');

console.log(`designElements: ${checks - failures}/${checks} checks passed`);
if (failures > 0) throw new Error(`${failures} design check(s) failed`);

/* ── element id rendering (real TipTap schema) ───────────────────── */
{
  const { getSchema } = await import('@tiptap/core');
  const StarterKit = (await import('@tiptap/starter-kit')).default;
  const { ElementId, deterministicElementId, isValidElementId } = await import('../editor/extensions/ElementId');
  const schema = getSchema([StarterKit, ElementId] as never);
  const doc = schema.nodeFromJSON({
    type: 'doc',
    content: [
      { type: 'paragraph', attrs: { elementId: 'el-abcdef123456' }, content: [{ type: 'text', text: 'سلام' }] },
      { type: 'paragraph', attrs: { elementId: 'not valid' }, content: [{ type: 'text', text: 'دوم' }] },
    ],
  } as never);
  eq(doc.child(0).attrs.elementId, 'el-abcdef123456', 'a valid stored id survives JSON → schema');
  eq(doc.child(1).attrs.elementId, 'not valid', 'the schema keeps a stored value as-is (the sanitizer is the gate)');
  const roundTrip = JSON.parse(JSON.stringify(doc.toJSON()));
  eq(roundTrip.content[0].attrs.elementId, 'el-abcdef123456', 'the id is part of the serialized document');
  ok(isValidElementId(deterministicElementId('p1', 3)), 'migration id matches the id pattern');
  eq(deterministicElementId('p1', 3), deterministicElementId('p1', 3), 'migration ids are deterministic');
  ok(deterministicElementId('p1', 3) !== deterministicElementId('p1', 4), 'migration ids differ per block');
  console.log(`designElements(+id): ${checks - failures}/${checks} checks passed`);
  if (failures > 0) throw new Error(`${failures} design check(s) failed`);
}
