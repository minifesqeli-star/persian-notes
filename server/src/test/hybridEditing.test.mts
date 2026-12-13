/**
 * M3 — hybrid selection/block editing contract, revision safety, Yjs boundary
 * and rollback through the EXISTING version history.
 *
 * Run: npm run test:hybrid -w server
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
import * as Y from 'yjs';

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
const REPEAT_DOC = {
  type: 'doc',
  content: [{ type: 'paragraph', content: [{ type: 'text', text: 'تکرار اول و تکرار دوم' }] }],
};
const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

async function buildApp() {
  const { errorHandler, notFound } = await import('../middleware/error.js');
  const authRoutes = (await import('../routes/auth.js')).default;
  const noteRoutes = (await import('../routes/notes.js')).default;
  const proposalRoutes = (await import('../routes/proposals.js')).default;
  const versionRoutes = (await import('../routes/versions.js')).default;
  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/notes', noteRoutes);
  app.use('/api/proposals', proposalRoutes);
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
    .send({ name: 'کاربر', email: `he${++SEQ.n}@t.local`, password: 'test12345678' });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { token: res.body.token as string, id: res.body.user.id as string };
}
const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

async function createNote(token: string, content: unknown = DOC): Promise<{ id: string; revision: number }> {
  const res = await request(app).post('/api/notes').set(auth(token)).send({ title: 'جزوهٔ تست', content });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return { id: res.body.note._id as string, revision: res.body.note.revision as number };
}

async function noteOf(token: string, id: string) {
  const res = await request(app).get(`/api/notes/${id}`).set(auth(token));
  assert.equal(res.status, 200);
  return res.body.note as Record<string, any>;
}

function textOf(node: any): string {
  if (!node) return '';
  let out = typeof node.text === 'string' ? node.text : '';
  for (const child of node.content ?? []) out += textOf(child);
  return out;
}

async function propose(token: string, body: Record<string, unknown>) {
  return request(app).post('/api/proposals').set(auth(token)).send(body);
}

describe('M3 hybrid editing', () => {
  before(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await replSet.waitUntilRunning();
    await mongoose.connect(replSet.getUri('hybrid-test'));
    app = await buildApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  it('selection: requires baseRevision in the new contract and rejects a mode mismatch', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const missing = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۱' },
      contractVersion: 1,
    });
    assert.equal(missing.status, 400, 'missing baseRevision must not silently mean current');

    const mismatch = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۱' },
      baseRevision: note.revision,
      contractVersion: 1,
      editMode: 'block',
    });
    assert.equal(mismatch.status, 400);
  });

  it('selection: preview does not mutate; accept commits once with a version snapshot', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۱' },
      baseRevision: note.revision,
      contractVersion: 1,
      editMode: 'selection',
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.proposal.editMode, 'selection');
    assert.equal(created.body.proposal.baseRevision, note.revision);

    const before = await noteOf(me.token, note.id);
    assert.equal(before.revision, note.revision, 'creating a proposal does not bump revision');
    assert.equal(textOf(before.content.content[0]), 'سیکل قلبی حدود ۰٫۸ ثانیه است.');

    const preview = await request(app)
      .get(`/api/proposals/${created.body.proposal.id}/preview`)
      .set(auth(me.token));
    assert.equal(preview.status, 200);
    assert.equal(preview.body.preview.applicable, true);
    const stillBefore = await noteOf(me.token, note.id);
    assert.equal(stillBefore.revision, note.revision, 'preview does not mutate');

    const approved = await request(app)
      .post(`/api/proposals/${created.body.proposal.id}/approve`)
      .set(auth(me.token))
      .send({});
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    assert.equal(approved.body.noteRevision, note.revision + 1);

    const after = await noteOf(me.token, note.id);
    assert.equal(after.revision, note.revision + 1);
    assert.equal(after.schemaVersion, 1, 'AI commit does not change schema version');
    assert.equal(textOf(after.content.content[0]), 'سیکل قلبی حدود ۱ ثانیه است.');

    const { Version } = await import('../models/Version.js');
    /* the pre-change state is the latest snapshot (the version service
       dedupes an identical previous snapshot instead of duplicating it) */
    const snapshot = await Version.findOne({ noteId: note.id }).sort({ createdAt: -1 });
    assert.ok(snapshot, 'pre-change snapshot exists for rollback');
  });

  it('selection: occurrence disambiguation replaces only the requested match', async () => {
    const me = await register();
    const note = await createNote(me.token, REPEAT_DOC);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: 'تکرار', occurrence: 1 }, text: 'جایگزین' },
      baseRevision: note.revision,
      contractVersion: 1,
      editMode: 'selection',
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const approved = await request(app)
      .post(`/api/proposals/${created.body.proposal.id}/approve`)
      .set(auth(me.token))
      .send({});
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    const after = await noteOf(me.token, note.id);
    assert.equal(textOf(after.content.content[0]), 'تکرار اول و جایگزین دوم');
  });

  it('selection: reject leaves the canonical document and revision untouched', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۱' },
      baseRevision: note.revision,
      contractVersion: 1,
    });
    const rejected = await request(app)
      .post(`/api/proposals/${created.body.proposal.id}/reject`)
      .set(auth(me.token))
      .send({ reason: 'نه' });
    assert.equal(rejected.status, 200);
    const after = await noteOf(me.token, note.id);
    assert.equal(after.revision, note.revision);
    assert.deepEqual(after.content, DOC);
  });

  it('selection: a missing target is a structured stale conflict', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: 'متنی که نیست' }, text: 'x' },
      baseRevision: note.revision,
      contractVersion: 1,
    });
    assert.equal(created.status, 409);
    assert.equal(created.body.code ?? created.body.meta?.code, 'target_missing');
  });

  it('block: path-based design edit previews and commits without touching neighbours', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'node.setAttrs', path: [0], attrs: { textAlign: 'center' } },
      baseRevision: note.revision,
      contractVersion: 1,
      editMode: 'block',
    });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    assert.equal(created.body.proposal.editMode, 'block');
    assert.equal(created.body.proposal.kind, 'design');

    const preview = await request(app)
      .get(`/api/proposals/${created.body.proposal.id}/preview`)
      .set(auth(me.token));
    assert.equal(preview.body.preview.applicable, true);
    const approved = await request(app)
      .post(`/api/proposals/${created.body.proposal.id}/approve`)
      .set(auth(me.token))
      .send({});
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    const after = await noteOf(me.token, note.id);
    assert.equal(after.content.content[0].attrs.textAlign, 'center');
    assert.equal(textOf(after.content.content[1]), 'تنظیم برون‌ده', 'the neighbouring block is untouched');
  });

  it('block: a missing path is rejected as stale', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'node.setAttrs', path: [99], attrs: { textAlign: 'center' } },
      baseRevision: note.revision,
      contractVersion: 1,
      editMode: 'block',
    });
    assert.equal(created.status, 409);
    assert.equal(created.body.code ?? created.body.meta?.code, 'target_missing');
  });

  it('revision safety: a newer revision is a conflict even when the target survives', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'node.setAttrs', path: [0], attrs: { textAlign: 'center' } },
      baseRevision: note.revision,
      contractVersion: 1,
      editMode: 'block',
    });
    const patched = await request(app)
      .patch(`/api/notes/${note.id}`)
      .set(auth(me.token))
      .send({ title: 'عنوان تازه', baseRevision: note.revision });
    assert.equal(patched.status, 200);
    const movedRevision = patched.body.note.revision as number;

    const preview = await request(app)
      .get(`/api/proposals/${created.body.proposal.id}/preview`)
      .set(auth(me.token));
    assert.equal(preview.body.preview.applicable, false);
    assert.equal(preview.body.preview.reason, 'revision-conflict');

    const approved = await request(app)
      .post(`/api/proposals/${created.body.proposal.id}/approve`)
      .set(auth(me.token))
      .send({});
    assert.equal(approved.status, 409, JSON.stringify(approved.body));
    assert.equal(approved.body.code ?? approved.body.meta?.code, 'revision_conflict');
    const after = await noteOf(me.token, note.id);
    assert.equal(after.revision, movedRevision, 'the conflict changed nothing');
    assert.equal(after.content.content[0].attrs?.textAlign, undefined);
  });

  it('Yjs: a dirty live room blocks the commit instead of losing unsaved edits', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۱' },
      baseRevision: note.revision,
      contractVersion: 1,
    });
    const { createRoom, markRoomDirty, destroyRoomIfIdle } = await import('../collab/rooms.js');
    const room = createRoom(note.id, clone(DOC), note.revision);
    markRoomDirty(room);

    const approved = await request(app)
      .post(`/api/proposals/${created.body.proposal.id}/approve`)
      .set(auth(me.token))
      .send({});
    assert.equal(approved.status, 409, JSON.stringify(approved.body));
    assert.equal(approved.body.code ?? approved.body.meta?.code, 'room_conflict');
    const after = await noteOf(me.token, note.id);
    assert.equal(after.revision, note.revision, 'the canonical note did not change');
    destroyRoomIfIdle(note.id);
  });

  it('Yjs: a clean room receives the committed document through the system restore path', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۱' },
      baseRevision: note.revision,
      contractVersion: 1,
    });
    const { createRoom, destroyRoomIfIdle } = await import('../collab/rooms.js');
    const { docJsonFromYRoom } = await import('../collab/roomDoc.js');
    const room = createRoom(note.id, clone(DOC), note.revision);
    const genBefore = room.roomGeneration;

    const approved = await request(app)
      .post(`/api/proposals/${created.body.proposal.id}/approve`)
      .set(auth(me.token))
      .send({});
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    assert.ok(room.roomGeneration > genBefore, 'the system commit advanced roomGeneration');
    const projected = docJsonFromYRoom(room);
    assert.ok(projected);
    assert.match(textOf(projected), /۱ ثانیه/, 'the room converged to the accepted document');
    destroyRoomIfIdle(note.id);
  });

  it('undo/redo: a rejected proposal adds no undo step; an accepted commit is undoable in Yjs', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const { createRoom, destroyRoomIfIdle } = await import('../collab/rooms.js');
    const { docJsonFromYRoom } = await import('../collab/roomDoc.js');
    const room = createRoom(note.id, clone(DOC), note.revision);
    /* the client editor uses the same Yjs history primitive; tracking the
       local origin is what makes the system restore an undoable step */
    const undo = new Y.UndoManager([room.pageOrder, room.pageMeta, room.structure, room.doc.getXmlFragment('page:p1')], {
      trackedOrigins: new Set(['local']),
    });

    const rejectedProposal = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۲' },
      baseRevision: note.revision,
      contractVersion: 1,
    });
    await request(app)
      .post(`/api/proposals/${rejectedProposal.body.proposal.id}/reject`)
      .set(auth(me.token))
      .send({});
    assert.equal(undo.undo(), null, 'reject must not create an undoable mutation');

    const acceptedProposal = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۱' },
      baseRevision: note.revision,
      contractVersion: 1,
    });
    const approved = await request(app)
      .post(`/api/proposals/${acceptedProposal.body.proposal.id}/approve`)
      .set(auth(me.token))
      .send({});
    assert.equal(approved.status, 200, JSON.stringify(approved.body));
    assert.match(textOf(docJsonFromYRoom(room)), /۱ ثانیه/);

    assert.ok(undo.undo(), 'accepted commit is an undoable step');
    assert.match(textOf(docJsonFromYRoom(room)), /۰٫۸ ثانیه/, 'undo restores the pre-AI text');
    assert.ok(undo.redo(), 'redo reapplies the accepted AI change');
    assert.match(textOf(docJsonFromYRoom(room)), /۱ ثانیه/);
    destroyRoomIfIdle(note.id);
  });

  it('undo/rollback: an accepted AI edit is recoverable through the existing version history', async () => {
    const me = await register();
    const note = await createNote(me.token);
    const created = await propose(me.token, {
      noteId: note.id,
      operation: { kind: 'text.replace', target: { path: [0], quote: '۰٫۸' }, text: '۱' },
      baseRevision: note.revision,
      contractVersion: 1,
    });
    const approved = await request(app)
      .post(`/api/proposals/${created.body.proposal.id}/approve`)
      .set(auth(me.token))
      .send({});
    assert.equal(approved.status, 200);

    const { Version } = await import('../models/Version.js');
    /* latest snapshot = pre-change state (identical snapshots are deduped) */
    const snapshot = await Version.findOne({ noteId: note.id }).sort({ createdAt: -1 });
    assert.ok(snapshot);

    const restored = await request(app)
      .post(`/api/versions/${snapshot!._id}/restore`)
      .set(auth(me.token))
      .send({});
    assert.equal(restored.status, 200, JSON.stringify(restored.body));
    const after = await noteOf(me.token, note.id);
    assert.equal(textOf(after.content.content[0]), 'سیکل قلبی حدود ۰٫۸ ثانیه است.');
    assert.equal(after.schemaVersion, 1, 'rollback does not change the schema version');
  });
});
