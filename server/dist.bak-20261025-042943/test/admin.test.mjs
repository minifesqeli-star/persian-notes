/**
 * Admin surface tests — node:test + in-memory MongoDB.
 * Run:  npm run test:admin -w server
 *
 * Covers: admin-only access (403 for regular users), the ADMIN_EMAILS
 * bootstrap, user management (promote/block/revoke/delete + self guards),
 * session invalidation on access changes, and resource management
 * (notes restore/purge, template protection, cascade deletes).
 */
import { describe, it, before, after } from 'node:test';
import assert from 'node:assert/strict';
import request from 'supertest';
import mongoose from 'mongoose';
import { MongoMemoryServer } from 'mongodb-memory-server';
import express from 'express';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { existsSync } from 'node:fs';
import dotenv from 'dotenv';
/* isolate env BEFORE importing app code (same convention as config/env.ts) */
delete process.env.PORT;
process.env.ALLOW_DB_FALLBACK = 'false';
process.env.SEED_ON_START = 'false';
/* the bootstrap admin — read by config/env.ts at import time */
process.env.ADMIN_EMAILS = 'boss@t.local';
const envDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const candidate of [path.join(envDir, '.env'), path.join(envDir, '..', '.env')]) {
    if (existsSync(candidate))
        dotenv.config({ path: candidate, override: true });
}
async function buildApp() {
    const { errorHandler, notFound } = await import('../middleware/error.js');
    const authRoutes = (await import('../routes/auth.js')).default;
    const adminRoutes = (await import('../routes/admin.js')).default;
    const app = express();
    app.use(express.json({ limit: '20mb' }));
    app.get('/api/health', (_req, res) => res.json({ ok: true }));
    app.use('/api/auth', authRoutes);
    app.use('/api/admin', adminRoutes);
    app.use('/api', notFound);
    app.use(errorHandler);
    return app;
}
let mongo;
let app;
let seq = 0;
async function register(email = `a${++seq}@t.local`, name = 'کاربر تست') {
    const res = await request(app).post('/api/auth/register').send({ name, email, password: 'test12345678' });
    assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.body)}`);
    return { token: res.body.token, userId: res.body.user.id, email };
}
async function login(email) {
    const res = await request(app).post('/api/auth/login').send({ email, password: 'test12345678' });
    assert.equal(res.status, 200, `login failed: ${JSON.stringify(res.body)}`);
    return res.body.token;
}
describe('Admin surface', () => {
    before(async () => {
        mongo = await MongoMemoryServer.create();
        await mongoose.connect(mongo.getUri('admin-test'));
        app = await buildApp();
    });
    after(async () => {
        await mongoose.disconnect();
        if (mongo)
            await mongo.stop();
    });
    /* ── access control ─────────────────────────────────────────────────── */
    it('regular users get 403 on every admin route', async () => {
        const { token } = await register();
        for (const path of ['/api/admin/overview', '/api/admin/users', '/api/admin/notes', '/api/admin/groups', '/api/admin/templates']) {
            const res = await request(app).get(path).set('Authorization', `Bearer ${token}`);
            assert.equal(res.status, 403, `${path} → ${res.status}`);
            assert.match(res.body.error, /مدیران/);
        }
    });
    it('unauthenticated requests get 401', async () => {
        const res = await request(app).get('/api/admin/overview');
        assert.equal(res.status, 401);
    });
    it('an ADMIN_EMAILS account is admin from the very first request (bootstrap)', async () => {
        const { token } = await register('boss@t.local', 'مدیر سایت');
        const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
        assert.equal(me.status, 200);
        assert.equal(me.body.user.role, 'admin');
        const res = await request(app).get('/api/admin/overview').set('Authorization', `Bearer ${token}`);
        assert.equal(res.status, 200, JSON.stringify(res.body));
        assert.ok(res.body.stats.users.total >= 1);
        assert.equal(typeof res.body.stats.contentChars, 'number');
    });
    /* ── user management ────────────────────────────────────────────────── */
    it('promotes a user, lists them, and revokes their old session', async () => {
        const { userId, email } = await register();
        const boss = await login('boss@t.local');
        const otherToken = await login(email);
        const patch = await request(app)
            .patch(`/api/admin/users/${userId}`)
            .set('Authorization', `Bearer ${boss}`)
            .send({ role: 'admin' });
        assert.equal(patch.status, 200, JSON.stringify(patch.body));
        assert.equal(patch.body.user.role, 'admin');
        assert.equal(patch.body.user.sessionsRevoked, true);
        /* the access change bumped tokenVersion → the old token is dead */
        const dead = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${otherToken}`);
        assert.equal(dead.status, 401);
        /* a fresh login carries the new role and can use the panel */
        const fresh = await login(email);
        const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${fresh}`);
        assert.equal(me.body.user.role, 'admin');
        const adminOk = await request(app).get('/api/admin/users').set('Authorization', `Bearer ${fresh}`);
        assert.equal(adminOk.status, 200);
        /* search + filters narrow the list */
        const search = await request(app).get(`/api/admin/users?q=${encodeURIComponent(email)}`).set('Authorization', `Bearer ${boss}`);
        assert.equal(search.status, 200);
        assert.equal(search.body.total, 1);
        assert.equal(search.body.users[0].id, userId);
        const admins = await request(app).get('/api/admin/users?role=admin').set('Authorization', `Bearer ${boss}`);
        assert.ok(admins.body.total >= 2);
        /* demote again so later tests see a clean role list */
        const demote = await request(app)
            .patch(`/api/admin/users/${userId}`)
            .set('Authorization', `Bearer ${boss}`)
            .send({ role: 'user' });
        assert.equal(demote.status, 200);
        assert.equal(demote.body.user.role, 'user');
    });
    it('blocks an account: login and existing tokens are refused', async () => {
        const { userId, email } = await register();
        const boss = await login('boss@t.local');
        const token = await login(email);
        const block = await request(app)
            .patch(`/api/admin/users/${userId}`)
            .set('Authorization', `Bearer ${boss}`)
            .send({ blocked: true });
        assert.equal(block.status, 200);
        assert.equal(block.body.user.blocked, true);
        /* the block also bumped tokenVersion, so the old token reads as a dead
           session (401) — the blocked fence covers any token that still matches */
        const existing = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
        assert.equal(existing.status, 401);
        const relogin = await request(app).post('/api/auth/login').send({ email, password: 'test12345678' });
        assert.equal(relogin.status, 403);
        const unblock = await request(app)
            .patch(`/api/admin/users/${userId}`)
            .set('Authorization', `Bearer ${boss}`)
            .send({ blocked: false });
        assert.equal(unblock.status, 200);
        const back = await login(email);
        assert.ok(back);
    });
    it('refuses self-demotion, self-block and self-delete', async () => {
        const me = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${await login('boss@t.local')}`);
        const id = me.body.user.id;
        const boss = await login('boss@t.local');
        for (const body of [{ role: 'user' }, { blocked: true }]) {
            const res = await request(app).patch(`/api/admin/users/${id}`).set('Authorization', `Bearer ${boss}`).send(body);
            assert.equal(res.status, 400, JSON.stringify(res.body));
        }
        const del = await request(app).delete(`/api/admin/users/${id}`).set('Authorization', `Bearer ${boss}`);
        assert.equal(del.status, 400);
        const revoke = await request(app).post(`/api/admin/users/${id}/revoke-sessions`).set('Authorization', `Bearer ${boss}`);
        assert.equal(revoke.status, 400);
    });
    it('rejects an empty update and an unknown user', async () => {
        const boss = await login('boss@t.local');
        const empty = await request(app).patch('/api/admin/users/000000000000000000000000').set('Authorization', `Bearer ${boss}`).send({});
        assert.equal(empty.status, 400);
        const missing = await request(app)
            .patch('/api/admin/users/000000000000000000000000')
            .set('Authorization', `Bearer ${boss}`)
            .send({ blocked: true });
        assert.equal(missing.status, 404);
    });
    it('deletes a user and cascades their notes, settings and versions', async () => {
        const { Note } = await import('../models/Note.js');
        const { Settings } = await import('../models/Settings.js');
        const { Version } = await import('../models/Version.js');
        const { User } = await import('../models/User.js');
        const victim = await register();
        await Note.create({
            userId: victim.userId,
            title: 'جزوه تست',
            content: { type: 'doc', content: [] },
            html: '<p>متن</p>',
            plainText: 'متن',
            revision: 0,
        });
        const note = await Note.findOne({ userId: victim.userId });
        assert.ok(note);
        await Version.create({ noteId: note._id, userId: victim.userId, title: 'نسخه', content: { type: 'doc' }, html: '' });
        assert.ok(await Settings.findOne({ userId: victim.userId }));
        const boss = await login('boss@t.local');
        const del = await request(app).delete(`/api/admin/users/${victim.userId}`).set('Authorization', `Bearer ${boss}`);
        assert.equal(del.status, 200, JSON.stringify(del.body));
        assert.equal(del.body.removed.notes, 1);
        assert.equal(await User.findById(victim.userId), null);
        assert.equal(await Note.countDocuments({ userId: victim.userId }), 0);
        assert.equal(await Settings.countDocuments({ userId: victim.userId }), 0);
        assert.equal(await Version.countDocuments({ noteId: note._id }), 0);
    });
    /* ── resource management ────────────────────────────────────────────── */
    it('lists notes with owner info, restores and purges trash', async () => {
        const { Note } = await import('../models/Note.js');
        const owner = await register();
        const keep = await Note.create({
            userId: owner.userId, title: 'جزوه فعال', content: { type: 'doc', content: [] }, plainText: 'متن', html: '<p>متن</p>',
        });
        const trash = await Note.create({
            userId: owner.userId, title: 'جزوه در سطل', content: { type: 'doc', content: [] }, plainText: 'x', html: '<p>x</p>', trashed: true,
        });
        const boss = await login('boss@t.local');
        const list = await request(app).get('/api/admin/notes?trashed=true').set('Authorization', `Bearer ${boss}`);
        assert.equal(list.status, 200);
        assert.ok(list.body.notes.some((n) => n.id === String(trash._id)));
        const row = list.body.notes.find((n) => n.id === String(trash._id));
        assert.equal(row.owner, 'کاربر تست');
        assert.equal(row.ownerEmail, owner.email);
        assert.equal(row.trashed, true);
        assert.ok(row.chars > 0);
        const restore = await request(app).post(`/api/admin/notes/${trash._id}/restore`).set('Authorization', `Bearer ${boss}`);
        assert.equal(restore.status, 200);
        assert.equal((await Note.findById(trash._id))?.trashed, false);
        /* trash it again, then purge every trashed note */
        await Note.updateOne({ _id: trash._id }, { $set: { trashed: true } });
        const purge = await request(app).post('/api/admin/notes/purge-trash').set('Authorization', `Bearer ${boss}`);
        assert.equal(purge.status, 200);
        assert.ok(purge.body.removed >= 1);
        assert.equal(await Note.countDocuments({ trashed: true }), 0);
        assert.ok(await Note.findById(keep._id), 'active note must survive the purge');
    });
    it('deletes a group with its notes and memberships', async () => {
        const { Group } = await import('../models/Group.js');
        const { GroupMembership } = await import('../models/GroupMembership.js');
        const { Note } = await import('../models/Note.js');
        const owner = await register();
        const group = await Group.create({ name: 'گروه حذفی', ownerId: owner.userId });
        await GroupMembership.create({ groupId: group._id, userId: owner.userId, role: 'owner', status: 'active' });
        await Note.create({
            userId: owner.userId, groupId: group._id, title: 'جزوه گروهی', content: { type: 'doc', content: [] }, plainText: 'g', html: '',
        });
        const boss = await login('boss@t.local');
        const list = await request(app).get('/api/admin/groups').set('Authorization', `Bearer ${boss}`);
        assert.equal(list.status, 200);
        const row = list.body.groups.find((g) => g.id === String(group._id));
        assert.ok(row, 'created group must be listed');
        assert.equal(row.notes, 1);
        assert.equal(row.members, 1);
        const del = await request(app).delete(`/api/admin/groups/${group._id}`).set('Authorization', `Bearer ${boss}`);
        assert.equal(del.status, 200, JSON.stringify(del.body));
        assert.equal(del.body.removedNotes, 1);
        assert.equal(await Group.countDocuments({ _id: group._id }), 0);
        assert.equal(await GroupMembership.countDocuments({ groupId: group._id }), 0);
        assert.equal(await Note.countDocuments({ groupId: group._id }), 0);
    });
    it('lists templates and refuses to delete a built-in one', async () => {
        const { Template } = await import('../models/Template.js');
        const builtin = await Template.create({ key: 'test-builtin', name: 'قالب پیش‌فرض', content: { type: 'doc', content: [] }, isUserTemplate: false });
        const userTpl = await Template.create({ name: 'قالب من', content: { type: 'doc', content: [] }, isUserTemplate: true });
        const boss = await login('boss@t.local');
        const list = await request(app).get('/api/admin/templates').set('Authorization', `Bearer ${boss}`);
        assert.equal(list.status, 200);
        assert.ok(list.body.templates.some((t) => t.id === String(builtin._id)));
        const refuse = await request(app).delete(`/api/admin/templates/${builtin._id}`).set('Authorization', `Bearer ${boss}`);
        assert.equal(refuse.status, 400);
        const ok = await request(app).delete(`/api/admin/templates/${userTpl._id}`).set('Authorization', `Bearer ${boss}`);
        assert.equal(ok.status, 200);
        assert.equal(await Template.countDocuments({ _id: userTpl._id }), 0);
    });
});
