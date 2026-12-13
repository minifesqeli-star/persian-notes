/* Durable idempotency check — run: npm run test:design:durable -w server
   Requires a reachable MongoDB (default mongodb://127.0.0.1:27017).
   It uses a unique QA database and drops it at the end; it never touches the
   production database. */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';

const DB_NAME = `sampa_design_qa_${process.pid}_${Date.now()}`;
const BASE = process.env.DESIGN_TEST_MONGODB_BASE ?? 'mongodb://127.0.0.1:27017';
const URI = `${BASE.replace(/\/$/, '')}/${DB_NAME}`;

test('idempotency survives a disconnect/reconnect (process restart shape)', async () => {
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 8000 });
  const { Note } = await import('../models/Note.js');
  const { executeDesignOperation } = await import('../services/ai/notes/designExecutor.js');
  const { mongoDesignStore } = await import('../services/ai/notes/designStore.js');

  const note = await Note.create({
    userId: new mongoose.Types.ObjectId(),
    title: 'durable idempotency qa',
    content: { type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: 'x' }] }] },
  });

  const context = {
    operationId: `op-durable-${Date.now()}`,
    documentRevision: 0,
    scope: { kind: 'document' as const, properties: ['textColor'] },
    source: 'manual' as const,
  };
  const changes = [{ target: { kind: 'document' as const }, property: 'textColor', value: '#222222' }];

  const first = await executeDesignOperation(String(note._id), context, changes, mongoDesignStore);
  assert.equal(first.ok, true);
  assert.equal(first.documentRevision, 1);

  /* simulate a process restart: drop the connection and reconnect */
  await mongoose.disconnect();
  await mongoose.connect(URI, { serverSelectionTimeoutMS: 8000 });

  const replay = await executeDesignOperation(
    String(note._id),
    { ...context, documentRevision: 1 },
    changes,
    mongoDesignStore,
  );
  assert.equal(replay.ok, true);
  assert.equal(replay.documentRevision, 1);

  const stored = await Note.findById(note._id).select('revision');
  assert.equal(stored!.revision, 1, 'the replay did not write a second time');

  const conflict = await executeDesignOperation(
    String(note._id),
    { ...context, documentRevision: 1 },
    [{ target: { kind: 'document' as const }, property: 'textColor', value: '#333333' }],
    mongoDesignStore,
  );
  assert.equal(conflict.ok, false);
  assert.equal(conflict.errors[0].code, 'DESIGN_IDEMPOTENCY_CONFLICT');

  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
