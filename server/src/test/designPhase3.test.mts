/* Phase 3 server checks — run: npm run test:design -w server
   Covers the sanitizer for the new NoteDesign fields, the catalog mirror and
   orphan-override pruning. Pure Node, no database. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeNoteDesign, sanitizeContentDesign, collectElementIds } from '../services/ai/notes/design.js';
import { catalogFingerprint as serverFingerprint } from '../services/ai/notes/designCatalog.js';


const ID = 'el-abcdef123456';

test('catalog fingerprint is pinned (both copies use the same data)', () => {
  /* the client mirror is byte-identical; this literal fails the moment one
     copy adds or removes a kind or property without the other following */
  assert.equal(serverFingerprint(), 'dc1-33-dcu6s6');
});

test('valid element override is accepted', () => {
  const result = sanitizeNoteDesign({
    overrides: {
      [ID]: {
        component: 'callout',
        styles: { backgroundColor: '#ff0000', borderWidth: 3 },
        source: 'manual',
        createdAt: new Date().toISOString(),
      },
    },
  });
  assert.ok(result);
  const overrides = result!.overrides as Record<string, { styles: Record<string, unknown>; source: string }>;
  assert.equal(overrides[ID].styles.backgroundColor, '#ff0000');
  assert.equal(overrides[ID].styles.borderWidth, 3);
  assert.equal(overrides[ID].source, 'manual');
  assert.equal(result!.designVersion, 2);
});

test('invalid element id is dropped', () => {
  const result = sanitizeNoteDesign({
    overrides: {
      'bad id': { component: 'paragraph', styles: { backgroundColor: '#ff0000' }, source: 'manual', createdAt: '2026-01-01T00:00:00Z' },
      '</style>': { component: 'paragraph', styles: { backgroundColor: '#ff0000' }, source: 'manual', createdAt: '2026-01-01T00:00:00Z' },
    },
  });
  assert.equal(result, null);
});

test('unknown kind, unsupported property and unsafe value are dropped', () => {
  const result = sanitizeNoteDesign({
    overrides: {
      [ID]: {
        component: 'made-up',
        styles: { backgroundColor: '#ff0000' },
        source: 'manual',
        createdAt: '2026-01-01T00:00:00Z',
      },
      'el-other1234567': {
        component: 'page',
        styles: { fontSize: 20, backgroundColor: '#00ff00' },
        source: 'manual',
        createdAt: '2026-01-01T00:00:00Z',
      },
      'el-third1234567': {
        component: 'paragraph',
        styles: { backgroundColor: 'url(javascript:alert(1))' },
        source: 'manual',
        createdAt: '2026-01-01T00:00:00Z',
      },
    },
  });
  assert.ok(result);
  const overrides = result!.overrides as Record<string, { component: string; styles: Record<string, unknown> }>;
  assert.equal(overrides['made-up'], undefined);
  assert.equal(overrides[ID], undefined);
  /* `page` does not accept fontSize, but it does accept backgroundColor */
  assert.deepEqual(overrides['el-other1234567'].styles, { backgroundColor: '#00ff00' });
  assert.equal(overrides['el-third1234567'], undefined);
});

test('values are clamped and unknown fields are stripped', () => {
  const result = sanitizeNoteDesign({
    overrides: {
      [ID]: {
        component: 'callout',
        styles: { padding: 999, borderWidth: -5 },
        source: 'manual',
        createdAt: '2026-01-01T00:00:00Z',
        evil: 'x',
      },
    },
  });
  const styles = (result!.overrides as Record<string, { styles: Record<string, unknown> }>)[ID].styles;
  assert.equal(styles.padding, 96);
  assert.equal(styles.borderWidth, 0);
  assert.equal((result!.overrides as Record<string, Record<string, unknown>>)[ID].evil, undefined);
});

test('override map count is bounded', () => {
  const overrides: Record<string, unknown> = {};
  for (let i = 0; i < 1200; i += 1) {
    overrides[`el-${String(i).padStart(12, '0')}`] = {
      component: 'paragraph',
      styles: { textColor: '#000000' },
      source: 'manual',
      createdAt: '2026-01-01T00:00:00Z',
    };
  }
  const result = sanitizeNoteDesign({ overrides });
  assert.ok(result);
  assert.equal(Object.keys(result!.overrides as Record<string, unknown>).length, 1000);
});

test('properties per element are bounded', () => {
  const styles: Record<string, unknown> = {
    backgroundColor: '#000000', textColor: '#000000', borderColor: '#000000', borderWidth: 1,
    borderStyle: 'solid', radius: 2, padding: 3, margin: 4, alignment: 'center',
    fontSize: 14, fontWeight: 500, lineHeight: 2, letterSpacing: 1, opacity: 0.9,
  };
  const result = sanitizeNoteDesign({
    overrides: { [ID]: { component: 'callout', styles, source: 'manual', createdAt: '2026-01-01T00:00:00Z' } },
  });
  const stored = (result!.overrides as Record<string, { styles: Record<string, unknown> }>)[ID].styles;
  assert.ok(Object.keys(stored).length <= 12, 'at most 12 properties per element');
  assert.ok(Object.keys(stored).length >= 6, 'supported properties are kept');
});

test('constraints are sanitized and the element domain is rejected', () => {
  const result = sanitizeNoteDesign({
    constraints: {
      version: 1,
      allowOverrides: true,
      elements: { [ID]: { locked: true } },
      lockedProperties: {
        fontSize: { value: 15, scope: 'document', setBy: 'user', updatedAt: '2026-01-01T00:00:00Z' },
        notAProperty: { value: 1, scope: 'document', setBy: 'user', updatedAt: '2026-01-01T00:00:00Z' },
      },
      forbiddenStyles: [{ style: 'neon-colors', scope: 'document' }],
      components: {
        table: { lockedProperties: { borderWidth: { value: 1, scope: 'component', setBy: 'user', updatedAt: '2026-01-01T00:00:00Z' } } },
      },
    },
  });
  const constraints = result!.constraints as Record<string, unknown>;
  assert.equal(constraints.elements, undefined);
  assert.deepEqual(Object.keys(constraints.lockedProperties as Record<string, unknown>), ['fontSize']);
  assert.ok(constraints.components);
});

test('designMeta is sanitized and bounded', () => {
  const history = Array.from({ length: 150 }, (_, i) => ({
    operationId: `op-${i}`,
    source: 'manual',
    timestamp: '2026-01-01T00:00:00Z',
    changedProperties: ['textColor', 'notAProperty'],
    documentRevision: i,
  }));
  const result = sanitizeNoteDesign({ designMeta: { history, lastRevision: 7 } });
  const meta = result!.designMeta as Record<string, unknown>;
  assert.equal((meta.history as unknown[]).length, 100);
  assert.deepEqual((meta.history as Array<{ changedProperties: string[] }>)[0].changedProperties, ['textColor']);
  assert.equal(meta.lastRevision, 7);
});

test('orphan element overrides are removed on save', () => {
  const content = {
    type: 'doc',
    content: [
      { type: 'paragraph', attrs: { elementId: 'el-live1234567' }, content: [{ type: 'text', text: 'x' }] },
    ],
    noteDesign: {
      overrides: {
        'el-live1234567': { component: 'paragraph', styles: { textColor: '#111111' }, source: 'manual', createdAt: '2026-01-01T00:00:00Z' },
        'el-gone1234567': { component: 'paragraph', styles: { textColor: '#222222' }, source: 'manual', createdAt: '2026-01-01T00:00:00Z' },
      },
    },
  };
  const cleaned = sanitizeContentDesign(content) as { noteDesign: { overrides: Record<string, unknown> } };
  assert.deepEqual(Object.keys(cleaned.noteDesign.overrides), ['el-live1234567']);
});

test('a note without a design keeps its shape', () => {
  const content = { type: 'doc', content: [{ type: 'paragraph' }] };
  assert.deepEqual(sanitizeContentDesign(content), content);
  assert.deepEqual(collectElementIds(content).size, 0);
});
