/* Phase 2.1 server checks — run: npx tsx --test server/src/test/designPhase21.test.mts
   Database-free: constraints, guard, executor contract and durable shape. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { effectiveConstraint, matchForbiddenStyle, mayOverride } from '../services/ai/notes/designConstraints.js';
import { guardLockedDesignChange } from '../services/ai/notes/designGuard.js';
import { executeDesignOperation, payloadHashOf, type DesignStore, type OperationContext } from '../services/ai/notes/designExecutor.js';
import { PROPERTY_BY_NAME } from '../services/ai/notes/designCatalog.js';

const ID = 'el-abcdef123456';

interface MemoryState {
  revision: number;
  design: Record<string, unknown> | null;
  commits: number;
  writes: number;
}

function memoryStore(initial: Record<string, unknown> | null = null, revision = 0): { store: DesignStore; state: MemoryState } {
  const state: MemoryState = { revision, design: initial ? JSON.parse(JSON.stringify(initial)) : null, commits: 0, writes: 0 };
  const store: DesignStore = {
    async load() {
      return { design: state.design ? JSON.parse(JSON.stringify(state.design)) : null, revision: state.revision };
    },
    async commit(_id, design, expectedRevision) {
      if (expectedRevision !== state.revision) return { ok: false, code: 'DESIGN_REVISION_CONFLICT' };
      state.commits += 1;
      state.writes += 1;
      state.revision += 1;
      state.design = JSON.parse(JSON.stringify(design));
      return { ok: true, revision: state.revision };
    },
  };
  return { store, state };
}

const baseDesign = {
  typography: { textColor: '#111111', fontSize: 16 },
  constraints: {
    version: 1,
    lockedProperties: {
      fontSize: { value: 15, scope: 'document', setBy: 'user', updatedAt: 'now' },
    },
  },
};

function context(overrides: Partial<OperationContext> = {}): OperationContext {
  return {
    operationId: 'op-1',
    documentRevision: 0,
    scope: { kind: 'document', properties: ['textColor', 'fontSize'] },
    source: 'manual',
    ...overrides,
  };
}

test('effective constraint: document lock beats a component lock', () => {
  const design = {
    constraints: {
      lockedProperties: { fontSize: { value: 15, scope: 'document', setBy: 'user', updatedAt: 'now' } },
      components: { table: { lockedProperties: { fontSize: { value: 18, scope: 'component', setBy: 'user', updatedAt: 'now' } } } },
    },
  };
  const result = effectiveConstraint(design as never, 'component', 'table', 'fontSize');
  assert.equal(result.locked, true);
  assert.equal(result.value, 15);
  assert.equal(result.shadowed, true);
});

test('forbidden style rejects a neon colour', () => {
  const result = matchForbiddenStyle(PROPERTY_BY_NAME.textColor, '#00ffff', [{ style: 'neon-colors', scope: 'document' }]);
  assert.ok(result);
  assert.equal(result!.rule.style, 'neon-colors');
});

test('overridePolicy never lifts a hard lock', () => {
  const design = { constraints: { overridePolicy: 'open', lockedProperties: { textColor: { value: '#000000', scope: 'document', setBy: 'user', updatedAt: 'now' } } } };
  assert.equal(mayOverride({ design: design as never, scope: 'document', property: 'textColor', source: 'ai', authorized: true }), false);
});

test('guard blocks changing a locked value', () => {
  const next = { ...baseDesign, typography: { ...baseDesign.typography, fontSize: 20 } };
  const result = guardLockedDesignChange(baseDesign, next);
  assert.equal(result.ok, false);
  assert.equal(result.blocked[0].property, 'fontSize');
  assert.equal(result.blocked[0].reason, 'LOCKED_VALUE_CHANGED');
});

test('guard blocks unlock-and-change in one save, but allows a plain unlock', () => {
  const unlockedChanged = { ...baseDesign, constraints: { version: 1 }, typography: { ...baseDesign.typography, fontSize: 22 } };
  const blocked = guardLockedDesignChange(baseDesign, unlockedChanged);
  assert.equal(blocked.ok, false);
  assert.equal(blocked.blocked[0].reason, 'UNLOCK_AND_CHANGE');

  const unlockedOnly = { ...baseDesign, constraints: { version: 1 } };
  const allowed = guardLockedDesignChange(baseDesign, unlockedOnly);
  assert.equal(allowed.ok, true);
});

test('guard blocks changing the lock value itself', () => {
  const movedLock = {
    ...baseDesign,
    constraints: { version: 1, lockedProperties: { fontSize: { value: 20, scope: 'document', setBy: 'user', updatedAt: 'now' } } },
  };
  const result = guardLockedDesignChange(baseDesign, movedLock);
  assert.equal(result.ok, false);
  assert.equal(result.blocked[0].reason, 'LOCK_VALUE_CHANGED');
});

test('guard passes a legacy note with no constraints', () => {
  assert.deepEqual(guardLockedDesignChange({ typography: { textColor: '#111111' } }, { typography: { textColor: '#222222' } }), { ok: true, blocked: [] });
});

test('executor applies an authorized change and advances the revision', async () => {
  const { store, state } = memoryStore(null, 0);
  const result = await executeDesignOperation('note-1', context(), [
    { target: { kind: 'document' }, property: 'textColor', value: '#222222' },
  ], store);
  assert.equal(result.ok, true);
  assert.equal(result.documentRevision, 1);
  assert.equal(state.commits, 1);
  const design = state.design!;
  assert.equal((design.colors as Record<string, unknown>).text, '#222222');
  const meta = design.designMeta as Record<string, unknown>;
  assert.equal((meta.appliedOperations as unknown[]).length, 1);
  assert.equal((meta.history as unknown[]).length, 1);
});

test('executor replays the same operation id without a second write', async () => {
  const { store, state } = memoryStore(null, 0);
  const operation = context();
  const changes = [{ target: { kind: 'document' as const }, property: 'textColor', value: '#222222' }];
  await executeDesignOperation('note-1', operation, changes, store);
  const replay = await executeDesignOperation('note-1', { ...operation, documentRevision: 1 }, changes, store);
  assert.equal(replay.ok, true);
  assert.equal(state.commits, 1);
  assert.equal(state.writes, 1);
});

test('executor rejects the same operation id with a different payload', async () => {
  const { store } = memoryStore(null, 0);
  const operation = context();
  await executeDesignOperation('note-1', operation, [{ target: { kind: 'document' }, property: 'textColor', value: '#222222' }], store);
  const conflict = await executeDesignOperation('note-1', { ...operation, documentRevision: 1 }, [
    { target: { kind: 'document' }, property: 'textColor', value: '#333333' },
  ], store);
  assert.equal(conflict.ok, false);
  assert.equal(conflict.errors[0].code, 'DESIGN_IDEMPOTENCY_CONFLICT');
});

test('executor rejects a stale revision', async () => {
  const { store } = memoryStore(null, 2);
  const result = await executeDesignOperation('note-1', context(), [
    { target: { kind: 'document' }, property: 'textColor', value: '#222222' },
  ], store);
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].code, 'DESIGN_REVISION_CONFLICT');
});

test('executor rejects a change outside the declared scope', async () => {
  const { store } = memoryStore(null, 0);
  const result = await executeDesignOperation('note-1', context(), [
    { target: { kind: 'document' }, property: 'headingColor', value: '#222222' },
  ], store);
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].code, 'DESIGN_SCOPE_VIOLATION');
});

test('executor rejects an unsupported property and an invalid value', async () => {
  const { store } = memoryStore(null, 0);
  const unsupported = await executeDesignOperation('note-1', context({ scope: { kind: 'document', properties: ['textDecoration'] } }), [
    { target: { kind: 'document' }, property: 'textDecoration', value: 'underline' },
  ], store);
  assert.equal(unsupported.errors[0].code, 'DESIGN_PROPERTY_NOT_APPLICABLE');

  const invalid = await executeDesignOperation('note-1', context(), [
    { target: { kind: 'document' }, property: 'textColor', value: 'url(javascript:alert(1))' },
  ], store);
  assert.equal(invalid.errors[0].code, 'DESIGN_VALUE_OUT_OF_RANGE');
});

test('executor reports a locked value as a blocked change, not an error', async () => {
  const { store, state } = memoryStore(baseDesign, 0);
  const result = await executeDesignOperation('note-1', context(), [
    { target: { kind: 'document' }, property: 'fontSize', value: 20 },
    { target: { kind: 'document' }, property: 'textColor', value: '#222222' },
  ], store);
  assert.equal(result.ok, true);
  assert.equal(result.blockedChanges.length, 1);
  assert.equal(result.blockedChanges[0].property, 'fontSize');
  assert.deepEqual(result.changedProperties, ['textColor']);
  assert.equal(state.commits, 1);
});

test('executor protects a manual element override from AI without authorization', async () => {
  const design = {
    overrides: {
      [ID]: { component: 'paragraph', styles: { textColor: '#aa0000' }, source: 'manual', createdAt: 'now' },
    },
  };
  const { store } = memoryStore(design, 0);
  const operation = context({
    source: 'ai',
    scope: { kind: 'element', properties: ['textColor'], elementIds: [ID] },
  });
  const blocked = await executeDesignOperation('note-1', operation, [
    { target: { kind: 'element', component: 'paragraph', elementId: ID }, property: 'textColor', value: '#00ff00' },
  ], store);
  assert.equal(blocked.ok, true);
  assert.equal(blocked.blockedChanges.length, 1);
  assert.equal(blocked.blockedChanges[0].code, 'DESIGN_UNAUTHORIZED_CHANGE');

  const authorized = await executeDesignOperation('note-1', {
    ...operation,
    operationId: 'op-auth',
    authorization: {
      scope: 'property-set',
      targets: [`paragraph:${ID}:textColor`],
      grantedBy: 'user',
      grantedAt: 'now',
    },
  }, [
    { target: { kind: 'element', component: 'paragraph', elementId: ID }, property: 'textColor', value: '#00ff00' },
  ], store);
  assert.equal(authorized.ok, true);
  assert.equal(authorized.blockedChanges.length, 0);
});

test('executor rejects an authorization granted by the model', async () => {
  const design = {
    overrides: { [ID]: { component: 'paragraph', styles: { textColor: '#aa0000' }, source: 'manual', createdAt: 'now' } },
  };
  const { store } = memoryStore(design, 0);
  const result = await executeDesignOperation('note-1', context({
    source: 'ai',
    scope: { kind: 'element', properties: ['textColor'], elementIds: [ID] },
    authorization: { scope: 'operation', targets: [`paragraph:${ID}:textColor`], grantedBy: 'model' as never, grantedAt: 'now' },
  }), [
    { target: { kind: 'element', component: 'paragraph', elementId: ID }, property: 'textColor', value: '#00ff00' },
  ], store);
  assert.equal(result.blockedChanges.length, 1);
});

test('executor rejects a forbidden style for the whole operation', async () => {
  const design = { constraints: { version: 1, forbiddenStyles: [{ style: 'neon-colors', scope: 'document' }] } };
  const { store, state } = memoryStore(design, 0);
  const result = await executeDesignOperation('note-1', context(), [
    { target: { kind: 'document' }, property: 'textColor', value: '#00ffff' },
  ], store);
  assert.equal(result.ok, false);
  assert.equal(result.errors[0].code, 'DESIGN_VALUE_OUT_OF_RANGE');
  assert.equal(state.commits, 0);
});

test('dry run validates without writing', async () => {
  const { store, state } = memoryStore(null, 0);
  const result = await executeDesignOperation('note-1', context({ dryRun: true }), [
    { target: { kind: 'document' }, property: 'textColor', value: '#222222' },
  ], store);
  assert.equal(result.ok, true);
  assert.equal(result.dryRun, true);
  assert.equal(state.commits, 0);
});

test('payload hash is stable for the same operation body', () => {
  const changes = [{ target: { kind: 'document' as const }, property: 'textColor', value: '#222222' }];
  assert.equal(payloadHashOf(context(), changes), payloadHashOf(context(), changes));
  assert.notEqual(
    payloadHashOf(context(), changes),
    payloadHashOf(context(), [{ target: { kind: 'document' as const }, property: 'textColor', value: '#333333' }]),
  );
});
