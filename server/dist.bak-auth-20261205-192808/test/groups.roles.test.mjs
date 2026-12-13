/**
 * Group ROLES + the two restricted desks — node:test + in-memory MongoDB.
 * Run:  npx tsx --test server/src/test/groups.roles.test.mts
 *
 * Proves the capability boundary end-to-end through the real HTTP API:
 *   · contributor («تایپیست») may submit text, may NOT edit a note
 *   · reviewer («ویراستار علمی») may propose changes, may NOT type or edit
 *   · editor may edit notes and triage the inbox
 *   · a submission never mutates the note
 *   · only one review decision per row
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
    if (existsSync(candidate))
        dotenv.config({ path: candidate, override: true });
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
let replSet;
let app;
const SEQ = { n: 0 };
async function register(name) {
    SEQ.n += 1;
    const username = `u${SEQ.n}test`;
    const res = await request(app)
        .post('/api/auth/register')
        .send({ name, email: `${username}@t.local`, password: 'test12345678', username });
    assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.body)}`);
    return { token: res.body.token, userId: res.body.user.id, username };
}
const auth = (token) => ({ Authorization: `Bearer ${token}` });
describe('Group roles and the restricted desks', () => {
    before(async () => {
        replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        await replSet.waitUntilRunning();
        await mongoose.connect(replSet.getUri('groups-roles-test'));
        app = await buildApp();
    });
    after(async () => {
        await mongoose.disconnect();
        if (replSet)
            await replSet.stop();
    });
    it('routes each role to its own capability set through the real API', async () => {
        const owner = await register('مالک');
        const editor = await register('ادیتور');
        const reviewer = await register('ویراستار');
        const contributor = await register('تایپیست');
        const created = await request(app).post('/api/groups').set(auth(owner.token)).send({ name: 'گروه تست نقش‌ها' });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        const groupId = created.body.group.id;
        /* add the three members through the real invitation flow */
        for (const member of [editor, reviewer, contributor]) {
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
            [editor, 'editor'],
            [reviewer, 'reviewer'],
            [contributor, 'contributor'],
        ]) {
            const res = await request(app)
                .patch(`/api/groups/${groupId}/members/${member.userId}`)
                .set(auth(owner.token))
                .send({ role });
            assert.equal(res.status, 200, `${role}: ${JSON.stringify(res.body)}`);
            assert.equal(res.body.member.role, role);
        }
        /* an owner must not be able to hand out the owner role */
        const ownerRole = await request(app)
            .patch(`/api/groups/${groupId}/members/${editor.userId}`)
            .set(auth(owner.token))
            .send({ role: 'owner' });
        assert.equal(ownerRole.status, 400);
        /* a group note, created by the owner (notes are the shared document) */
        const noteRes = await request(app)
            .post(`/api/groups/${groupId}/notes`)
            .set(auth(owner.token))
            .send({ title: 'جزوهٔ گروهی' });
        assert.equal(noteRes.status, 201, JSON.stringify(noteRes.body));
        const noteId = noteRes.body.note._id;
        /* ── typing desk ─────────────────────────────────────────────────── */
        const text = await request(app)
            .post(`/api/groups/${groupId}/submissions`)
            .set(auth(contributor.token))
            .send({ kind: 'text', title: 'نکات کلاس', body: 'این متن را تایپیست وارد کرده است.' });
        assert.equal(text.status, 201, JSON.stringify(text.body));
        assert.equal(text.body.submission.kind, 'text');
        assert.equal(text.body.submission.status, 'pending');
        const contributorSuggestion = await request(app)
            .post(`/api/groups/${groupId}/submissions`)
            .set(auth(contributor.token))
            .send({ kind: 'suggestion', noteId, quote: 'x', proposal: 'y' });
        assert.equal(contributorSuggestion.status, 403, 'a contributor may not review');
        /* a contributor cannot edit the note itself */
        const contributorEdit = await request(app)
            .patch(`/api/notes/${noteId}`)
            .set(auth(contributor.token))
            .send({ title: 'تلاش برای ویرایش' });
        assert.equal(contributorEdit.status, 403);
        /* ── review box ──────────────────────────────────────────────────── */
        const suggestion = await request(app)
            .post(`/api/groups/${groupId}/submissions`)
            .set(auth(reviewer.token))
            .send({
            kind: 'suggestion',
            noteId,
            quote: 'برون‌ده قلبی ۵ لیتر است',
            proposal: 'برون‌ده قلبی در حالت استراحت حدود ۵ لیتر در دقیقه است',
            rationale: 'واحد و قید حالت استراحت جا افتاده بود.',
        });
        assert.equal(suggestion.status, 201, JSON.stringify(suggestion.body));
        const reviewerText = await request(app)
            .post(`/api/groups/${groupId}/submissions`)
            .set(auth(reviewer.token))
            .send({ kind: 'text', body: 'متن تایپیست' });
        assert.equal(reviewerText.status, 403, 'a reviewer may not use the typing desk');
        const reviewerEdit = await request(app)
            .patch(`/api/notes/${noteId}`)
            .set(auth(reviewer.token))
            .send({ title: 'ویرایش ویراستار' });
        assert.equal(reviewerEdit.status, 403, 'a reviewer never edits the note directly');
        /* reviewer only sees their own rows */
        const reviewerInbox = await request(app)
            .get(`/api/groups/${groupId}/submissions`)
            .set(auth(reviewer.token));
        assert.equal(reviewerInbox.status, 200);
        assert.equal(reviewerInbox.body.canSeeAll, false);
        assert.equal(reviewerInbox.body.submissions.length, 1);
        /* editor sees the whole inbox and may edit the note */
        const editorInbox = await request(app)
            .get(`/api/groups/${groupId}/submissions?kind=suggestion`)
            .set(auth(editor.token));
        assert.equal(editorInbox.status, 200);
        assert.equal(editorInbox.body.canSeeAll, true);
        assert.equal(editorInbox.body.submissions.length, 1);
        const editorEdit = await request(app)
            .patch(`/api/notes/${noteId}`)
            .set(auth(editor.token))
            .send({ title: 'ویرایش ادیتور' });
        assert.equal(editorEdit.status, 200, JSON.stringify(editorEdit.body));
        assert.equal(editorEdit.body.note.title, 'ویرایش ادیتور');
        /* triage: accept once, then the row is final */
        const submissionId = editorInbox.body.submissions[0].id;
        const accepted = await request(app)
            .patch(`/api/groups/${groupId}/submissions/${submissionId}`)
            .set(auth(editor.token))
            .send({ status: 'accepted', reviewNote: 'اعمال شد.' });
        assert.equal(accepted.status, 200, JSON.stringify(accepted.body));
        assert.equal(accepted.body.submission.status, 'accepted');
        const again = await request(app)
            .patch(`/api/groups/${groupId}/submissions/${submissionId}`)
            .set(auth(editor.token))
            .send({ status: 'rejected' });
        assert.equal(again.status, 409);
        /* a reviewer cannot triage */
        const reviewerTriage = await request(app)
            .patch(`/api/groups/${groupId}/submissions/${submissionId}`)
            .set(auth(reviewer.token))
            .send({ status: 'rejected' });
        assert.equal(reviewerTriage.status, 403);
        /* the desk never touched the document: only the editor's title is there */
        const noteAfter = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        assert.equal(noteAfter.status, 200);
        assert.equal(noteAfter.body.note.title, 'ویرایش ادیتور');
        assert.ok(!JSON.stringify(noteAfter.body.note.content).includes('تایپیست'));
    });
});
