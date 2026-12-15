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

async function buildApp() {
  const { errorHandler, notFound } = await import('../middleware/error.js');
  const authRoutes = (await import('../routes/auth.js')).default;
  const noteRoutes = (await import('../routes/notes.js')).default;
  const groupRoutes = (await import('../routes/groups.js')).default;

  const app = express();
  app.use(express.json({ limit: '20mb' }));
  app.get('/api/health', (_req, res) => res.json({ ok: true }));
  app.use('/api/auth', authRoutes);
  app.use('/api/notes', noteRoutes);
  app.use('/api/groups', groupRoutes);
  app.use('/api', notFound);
  app.use(errorHandler);
  return app;
}

let replSet: MongoMemoryReplSet;
let app: express.Express;

const SEQ = { n: 0 };
async function register(name: string): Promise<{ token: string; userId: string; username: string }> {
  SEQ.n += 1;
  const username = `u${SEQ.n}test`;
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name, email: `${username}@t.local`, password: 'test12345678', username });
  assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.body)}`);
  return { token: res.body.token as string, userId: res.body.user.id as string, username };
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

describe('Current group permissions', () => {
  before(async () => {
    replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
    await replSet.waitUntilRunning();
    await mongoose.connect(replSet.getUri('groups-current-roles'));
    app = await buildApp();
  });

  after(async () => {
    await mongoose.disconnect();
    if (replSet) await replSet.stop();
  });

  it('routes each role to its own capability set through the real API', async () => {
    const owner = await register('مالک');
    const groupAdmin = await register('مدیر گروه');
    const reviewer = await register('ویراستار');
    const memberUser = await register('عضو');

    const created = await request(app).post('/api/groups').set(auth(owner.token)).send({ name: 'گروه تست نقش‌ها' });
    assert.equal(created.status, 201, JSON.stringify(created.body));
    const groupId = created.body.group.id as string;

    /* add the three members through the real invitation flow */
    for (const member of [groupAdmin, reviewer, memberUser]) {
      const invited = await request(app)
        .post(`/api/groups/${groupId}/invites/direct`)
        .set(auth(owner.token))
        .send({ username: member.username });
      assert.ok([200, 201].includes(invited.status), JSON.stringify(invited.body));
      const accepted = await request(app)
        .post(`/api/groups/${groupId}/invitations/accept`)
        .set(auth(member.token))
        .send({});
      assert.ok([200, 201].includes(accepted.status), JSON.stringify(accepted.body));
    }

    for (const [member, role] of [
      [groupAdmin, 'admin'],
      [reviewer, 'reviewer'],
      [memberUser, 'member'],
    ] as const) {
      const res = await request(app)
        .patch(`/api/groups/${groupId}/members/${member.userId}`)
        .set(auth(owner.token))
        .send({ role });
      assert.equal(res.status, 200, `${role}: ${JSON.stringify(res.body)}`);
      assert.equal(res.body.member.role, role);
    }

    /* an owner must not be able to hand out the owner role */
    const ownerRole = await request(app)
      .patch(`/api/groups/${groupId}/members/${groupAdmin.userId}`)
      .set(auth(owner.token))
      .send({ role: 'owner' });
    assert.equal(ownerRole.status, 400);

    /* a group note, created by the owner (notes are the shared document) */
    const noteRes = await request(app)
      .post(`/api/groups/${groupId}/notes`)
      .set(auth(owner.token))
      .send({ title: 'جزوهٔ گروهی' });
    assert.equal(noteRes.status, 201, JSON.stringify(noteRes.body));
    const noteId = noteRes.body.note._id as string;

    for (const actor of [reviewer, memberUser]) {
      await request(app).get('/api/notes/' + noteId).set(auth(actor.token)).expect(200);
      await request(app).patch('/api/notes/' + noteId).set(auth(actor.token))
        .send({ title: 'تغییر' }).expect(403);
    }
    const original = await request(app).get('/api/notes/' + noteId).set(auth(owner.token)).expect(200);
    assert.equal(original.body.note.title, 'جزوهٔ گروهی');
    await request(app).patch('/api/notes/' + noteId).set(auth(groupAdmin.token))
      .send({ title: 'عنوان جدید' }).expect(200);
    const updated = await request(app).get('/api/notes/' + noteId).set(auth(memberUser.token)).expect(200);
    assert.equal(updated.body.note.title, 'عنوان جدید');
  });
});
