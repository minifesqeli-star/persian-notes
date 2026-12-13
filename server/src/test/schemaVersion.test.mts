/**
 * M3 — document schema versioning.
 * Run: npm run test:schema -w server
 *
 * Pins:
 *   · new notes get the current schema version
 *   · missing/explicit-0 documents resolve to legacy v0 and stay editable
 *   · future versions are rejected without being read as current
 *   · malformed incoming documents are rejected
 *   · schemaVersion is independent from revision and version history
 *   · existing AI IR → TipTap generation still validates
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryReplSet } from 'mongodb-memory-server';
import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync } from 'node:fs';
import dotenv from 'dotenv';

delete process.env.PORT;
process.env.ALLOW_DB_FALLBACK = 'false';
process.env.SEED_ON_START = 'false';
const envDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const candidate of [path.join(envDir, '.env'), path.join(envDir, '..', '.env')]) {
  if (existsSync(candidate)) dotenv.config({ path: candidate, override: true });
}
process.env.EMAIL_VERIFICATION = 'false';

const DOC = {
  type: 'doc',
  content: [
    { type: 'paragraph', content: [{ type: 'text', text: 'سیکل قلبی حدود ۰٫۸ ثانیه است.' }] },
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'تنظیم برون‌ده' }] },
  ],
};
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

async function buildApp() {
  const { errorHandler, notFound } = await import('../middleware/error.js');
  const authRoutes = (await import('../routes/auth.js')).default;
  const noteRoutes = (await import('../routes/notes.js')).default;
  const versionRoutes = (await import('../routes/versions.js')).default;
  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/notes', noteRoutes);
  app.use('/api/versions', versionRoutes);
  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}

let replSet: MongoMemoryReplSet;
let app: express.Express;
const SEQ = { n: 0 };

async function register(): Promise<{ token: string; id: string }> {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'کاربر', email: `sv${++SEQ.n}@t.local`, password: 'test12345678' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { token: res.body.token as string, id: res.body.user.id as string };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createNote(token: string, content: unknown = DOC): Promise<string> {
  const res = await request(app)
    .post('/api/notes')
    .set(auth(token))
    .send({ title: 'سند تست', content });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body.note._id as string;
}

async function insertRaw(userId: string, extra: Record<string, unknown> = {}) {
  const { Note } = await import('../models/Note.js');
  const now = new Date();
  await Note.collection.insertOne({
    userId: new mongoose.Types.ObjectId(userId),
    title: 'سند قدیمی',
    content: clone(DOC),
    revision: 0,
    trashed: false,
    favorite: false,
    tags: [],
    wordCount: 0,
    metadata: {},
    createdAt: now,
    updatedAt: now,
    ...extra,
  });
  const row = await Note.findOne({ userId, title: String(extra.title ?? 'سند قدیمی') }).sort({ createdAt: -1 });
  assert.ok(row);
  return String(row!._id);
}

describe('M3 schema versioning', () => {
  before(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await replSet.waitUntilRunning();
    await mongoose.connect(replSet.getUri('schema-test'));
    app = await buildApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  it('stamps every newly created note with the current schema version', async () => {
    const me = await register();
    const noteId = await createNote(me.token);
    const res = await request(app).get(`/api/notes/${noteId}`).set(auth(me.token));
    assert.equal(res.status, 200);
    assert.equal(res.body.note.schemaVersion, 1);
    assert.equal(res.body.note.revision, 0);
  });

  it('treats a missing schemaVersion as legacy v0 and keeps it editable', async () => {
    const me = await register();
    const noteId = await insertRaw(me.id);
    const before = await request(app).get(`/api/notes/${noteId}`).set(auth(me.token));
    assert.equal(before.status, 200);
    assert.equal(before.body.note.schemaVersion, undefined, 'legacy rows must not be read as current');

    const title = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set(auth(me.token))
      .send({ title: 'عنوان تازه', baseRevision: 0 });
    assert.equal(title.status, 200, JSON.stringify(title.body));
    assert.equal(title.body.note.revision, 1);
    assert.equal(title.body.note.schemaVersion, undefined, 'saving legacy content must not invent a version');

    const content = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set(auth(me.token))
      .send({ content: clone(DOC), baseRevision: 1 });
    assert.equal(content.status, 200, JSON.stringify(content.body));
  });

  it('accepts an explicit v0 document and preserves it on edit', async () => {
    const me = await register();
    const noteId = await insertRaw(me.id, { schemaVersion: 0 });
    const res = await request(app).get(`/api/notes/${noteId}`).set(auth(me.token));
    assert.equal(res.body.note.schemaVersion, 0);
    const patched = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set(auth(me.token))
      .send({ content: clone(DOC), baseRevision: 0 });
    assert.equal(patched.status, 200);
    assert.equal(patched.body.note.schemaVersion, 0);
  });

  it('rejects writes to an unsupported future schema without treating it as current', async () => {
    const me = await register();
    const noteId = await insertRaw(me.id, { schemaVersion: 99 });
    const read = await request(app).get(`/api/notes/${noteId}`).set(auth(me.token));
    assert.equal(read.status, 200, 'legacy/future rows must remain readable');

    const patched = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set(auth(me.token))
      .send({ content: clone(DOC), baseRevision: 0 });
    assert.equal(patched.status, 422, JSON.stringify(patched.body));
    assert.equal(patched.body.code ?? patched.body.meta?.code, 'unsupported_schema_version');
  });

  it('rejects malformed incoming documents and can repair a malformed legacy row safely', async () => {
    const me = await register();
    const noteId = await createNote(me.token);
    const bad = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set(auth(me.token))
      .send({ content: { type: 'doc', content: 'not-an-array' }, baseRevision: 0 });
    assert.equal(bad.status, 400);

    const brokenId = await insertRaw(me.id, { title: 'خراب', content: { type: 'doc', content: 'broken' } });
    const repaired = await request(app)
      .patch(`/api/notes/${brokenId}`)
      .set(auth(me.token))
      .send({ content: clone(DOC), baseRevision: 0 });
    assert.equal(repaired.status, 200, JSON.stringify(repaired.body));
    assert.equal(repaired.body.note.schemaVersion, undefined, 'repairing content must not bump schema');
  });

  it('keeps schemaVersion independent from revision and version history', async () => {
    const me = await register();
    const noteId = await createNote(me.token);
    const first = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set(auth(me.token))
      .send({ title: 'یک', baseRevision: 0 });
    assert.equal(first.body.note.revision, 1);
    assert.equal(first.body.note.schemaVersion, 1);
    const second = await request(app)
      .patch(`/api/notes/${noteId}`)
      .set(auth(me.token))
      .send({ title: 'دو', baseRevision: 1 });
    assert.equal(second.body.note.revision, 2);
    assert.equal(second.body.note.schemaVersion, 1);

    const { Version } = await import('../models/Version.js');
    const versions = await Version.countDocuments({ noteId });
    assert.ok(versions >= 1, 'version history exists independently');
  });

  it('keeps existing AI IR → TipTap output valid under the current schema', async () => {
    const { sectionsToNoteContent } = await import('../services/ai/notes/tipTap.js');
    const { validateDocument } = await import('../services/document/documentContract.js');
    const generated = sectionsToNoteContent([]);
    const check = validateDocument(1, generated);
    assert.equal(check.ok, true, JSON.stringify(check));
  });
});
