/**
 * Review workflow — API tests (node:test + in-memory MongoDB).
 * Run: npm run test:proposals -w server
 *
 * Pins the safety contract of increments 1–2:
 *   · every endpoint requires authentication
 *   · creating a proposal NEVER changes the canonical note or its revision
 *   · authorization is server-side: members propose, strangers cannot read,
 *     a non-author cannot edit or withdraw, a member cannot direct-edit
 *   · a moved target / stale base revision is reported as a conflict
 *   · unsupported or no-op operations are rejected
 *   · an author identity can never be supplied by the client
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
    const proposalRoutes = (await import('../routes/proposals.js')).default;
    const app = express();
    app.use(express.json({ limit: '20mb' }));
    app.get('/api/health', (_req, res) => res.json({ ok: true }));
    app.use('/api/auth', authRoutes);
    app.use('/api/notes', noteRoutes);
    app.use('/api/groups', groupRoutes);
    app.use('/api/proposals', proposalRoutes);
    app.use('/api', notFound);
    app.use(errorHandler);
    return app;
}
const DOC = {
    type: 'doc',
    content: [
        { type: 'paragraph', content: [{ type: 'text', text: 'سیکل قلبی حدود ۰٫۸ ثانیه است.' }] },
        { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'تنظیم برون‌ده' }] },
        {
            type: 'calloutBlock',
            attrs: { tone: 'info' },
            content: [{ type: 'paragraph', content: [{ type: 'text', text: 'بازگشت وریدی مهم است.' }] }],
        },
    ],
};
const clone = (v) => JSON.parse(JSON.stringify(v));
let replSet;
let app;
const SEQ = { n: 0 };
async function register(name = 'کاربر') {
    const res = await request(app)
        .post('/api/auth/register')
        .send({ name, email: `pr${++SEQ.n}@t.local`, password: 'test12345678' });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return { token: res.body.token, id: res.body.user.id };
}
const auth = (token) => ({ Authorization: `Bearer ${token}` });
async function personalNote(token) {
    const res = await request(app)
        .post('/api/notes')
        .set(auth(token))
        .send({ title: 'جزوهٔ تست', content: clone(DOC) });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.note._id;
}
async function groupWithNote() {
    const { GroupMembership } = await import('../models/GroupMembership.js');
    const owner = await register('مالک');
    const member = await register('عضو');
    const reviewer = await register('بازبین');
    const stranger = await register('غریبه');
    const g = await request(app).post('/api/groups').set(auth(owner.token)).send({ name: 'گروه تست' });
    assert.equal(g.status, 201, JSON.stringify(g.body));
    const groupId = g.body.group.id;
    for (const [user, role] of [
        [member, 'member'],
        [reviewer, 'reviewer'],
    ]) {
        await GroupMembership.create({
            groupId,
            userId: user.id,
            role,
            status: 'active',
            joinedAt: new Date(),
        });
    }
    const note = await request(app)
        .post(`/api/groups/${groupId}/notes`)
        .set(auth(owner.token))
        .send({ title: 'جزوهٔ گروهی', content: clone(DOC) });
    assert.equal(note.status, 201, JSON.stringify(note.body));
    return { groupId, noteId: note.body.note._id, owner, member, reviewer, stranger };
}
const replace = (quote, text, path = [0]) => ({
    kind: 'text.replace',
    target: { path, quote },
    text,
});
describe('Proposal API', () => {
    before(async () => {
        replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        await replSet.waitUntilRunning();
        await mongoose.connect(replSet.getUri('proposals-test'));
        app = await buildApp();
    });
    after(async () => {
        await mongoose.disconnect();
        if (replSet)
            await replSet.stop();
    });
    it('requires authentication on every endpoint', async () => {
        assert.equal((await request(app).get('/api/proposals?noteId=x')).status, 401);
        assert.equal((await request(app).post('/api/proposals').send({ noteId: 'x' })).status, 401);
        assert.equal((await request(app).get('/api/proposals/abc')).status, 401);
        assert.equal((await request(app).patch('/api/proposals/abc').send({ title: 'x' })).status, 401);
        assert.equal((await request(app).post('/api/proposals/abc/withdraw')).status, 401);
    });
    it('creates a proposal on a personal note without touching the note', async () => {
        const me = await register();
        const noteId = await personalNote(me.token);
        const before = await request(app).get(`/api/notes/${noteId}`).set(auth(me.token));
        const beforeRevision = before.body.note.revision;
        const res = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('۰٫۸', '۱'), title: 'اصلاح مدت سیکل', description: 'عدد دقیق‌تر' });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        const p = res.body.proposal;
        assert.equal(p.status, 'pending');
        assert.equal(p.author.id, me.id);
        assert.equal(p.targetText, '۰٫۸');
        assert.equal(p.kind, 'content');
        assert.equal(p.baseRevision, beforeRevision);
        assert.equal(p.noteTitle, 'جزوهٔ تست');
        const afterNote = await request(app).get(`/api/notes/${noteId}`).set(auth(me.token));
        assert.equal(afterNote.body.note.revision, beforeRevision, 'creating a proposal bumps NO revision');
        assert.deepEqual(afterNote.body.note.content, clone(DOC), 'the canonical document is untouched');
    });
    it('is idempotent for a double submit of the identical pending proposal', async () => {
        const me = await register();
        const noteId = await personalNote(me.token);
        const body = { noteId, operation: replace('۰٫۸', '۱') };
        const first = await request(app).post('/api/proposals').set(auth(me.token)).send(body);
        const second = await request(app).post('/api/proposals').set(auth(me.token)).send(body);
        assert.equal(first.status, 201);
        assert.equal(second.status, 200);
        assert.equal(second.body.created, false);
        assert.equal(second.body.proposal.id, first.body.proposal.id);
    });
    it('never trusts a client-supplied author or status', async () => {
        const me = await register();
        const other = await register();
        const noteId = await personalNote(me.token);
        const res = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('۰٫۸', '۱'), authorId: other.id, status: 'approved' });
        assert.equal(res.status, 400, 'unknown body fields are rejected outright');
    });
    it('rejects unsupported, no-op and stale operations', async () => {
        const me = await register();
        const noteId = await personalNote(me.token);
        const unsupported = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: { kind: 'document.rewrite', text: 'x' } });
        assert.equal(unsupported.status, 400);
        const noop = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('۰٫۸', '۰٫۸') });
        assert.equal(noop.status, 400);
        const stale = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('متنی که نیست', 'x') });
        assert.equal(stale.status, 409);
        assert.equal(stale.body.meta?.code ?? stale.body.code, 'target_missing');
    });
    it('reports a stale base revision as 409 with the current revision', async () => {
        const me = await register();
        const noteId = await personalNote(me.token);
        const patched = await request(app)
            .patch(`/api/notes/${noteId}`)
            .set(auth(me.token))
            .send({ content: clone(DOC), baseRevision: 0 });
        assert.equal(patched.status, 200);
        const revision = patched.body.note.revision;
        const res = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('۰٫۸', '۱'), baseRevision: revision - 1 });
        assert.equal(res.status, 409);
        assert.equal(res.body.meta?.revision ?? res.body.revision, revision);
    });
    it('lets only the author refine or withdraw a pending proposal', async () => {
        const me = await register();
        const other = await register();
        const noteId = await personalNote(me.token);
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('۰٫۸', '۱') });
        const id = created.body.proposal.id;
        const foreignEdit = await request(app)
            .patch(`/api/proposals/${id}`)
            .set(auth(other.token))
            .send({ title: 'دستکاری' });
        assert.equal(foreignEdit.status, 403);
        assert.equal((await request(app).post(`/api/proposals/${id}/withdraw`).set(auth(other.token))).status, 403);
        const edit = await request(app)
            .patch(`/api/proposals/${id}`)
            .set(auth(me.token))
            .send({ operation: replace('۰٫۸', '۰٫۹'), title: 'عدد اصلاح‌شده' });
        assert.equal(edit.status, 200, JSON.stringify(edit.body));
        assert.equal(edit.body.proposal.title, 'عدد اصلاح‌شده');
        assert.equal(edit.body.proposal.targetText, '۰٫۸');
        const withdrawn = await request(app).post(`/api/proposals/${id}/withdraw`).set(auth(me.token));
        assert.equal(withdrawn.status, 200);
        assert.equal(withdrawn.body.proposal.status, 'withdrawn');
        /* withdrawing twice is idempotent, and an edit after withdrawal is refused */
        const again = await request(app).post(`/api/proposals/${id}/withdraw`).set(auth(me.token));
        assert.equal(again.status, 200);
        assert.equal(again.body.proposal.status, 'withdrawn');
        const lateEdit = await request(app)
            .patch(`/api/proposals/${id}`)
            .set(auth(me.token))
            .send({ title: 'دیر شده' });
        assert.equal(lateEdit.status, 409);
    });
    it('hides a personal note and its proposals from everyone else', async () => {
        const me = await register();
        const other = await register();
        const noteId = await personalNote(me.token);
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('۰٫۸', '۱') });
        const id = created.body.proposal.id;
        assert.equal((await request(app).get(`/api/proposals/${id}`).set(auth(other.token))).status, 404);
        assert.equal((await request(app).get(`/api/proposals?noteId=${noteId}`).set(auth(other.token))).status, 404);
        assert.equal((await request(app).post('/api/proposals').set(auth(other.token)).send({ noteId, operation: replace('۰٫۸', '۱') })).status, 404);
        assert.equal((await request(app).get('/api/proposals?mine=1').set(auth(other.token))).body.proposals.length, 0);
    });
    it('lets group members propose while denying them direct editing', async () => {
        const { noteId, member, reviewer, stranger, owner } = await groupWithNote();
        const asMember = await request(app)
            .post('/api/proposals')
            .set(auth(member.token))
            .send({ noteId, operation: replace('۰٫۸', '۱'), title: 'اصلاح عضو' });
        assert.equal(asMember.status, 201, JSON.stringify(asMember.body));
        assert.equal(asMember.body.proposal.author.id, member.id);
        const memberEdit = await request(app)
            .patch(`/api/notes/${noteId}`)
            .set(auth(member.token))
            .send({ content: clone(DOC) });
        assert.equal(memberEdit.status, 403, 'a contributing member cannot edit the canonical note directly');
        const asReviewer = await request(app)
            .post('/api/proposals')
            .set(auth(reviewer.token))
            .send({ noteId, operation: replace('تنظیم برون‌ده', 'تنظیم برون‌ده قلبی', [1]) });
        assert.equal(asReviewer.status, 201, JSON.stringify(asReviewer.body));
        const reviewerEdit = await request(app)
            .patch(`/api/notes/${noteId}`)
            .set(auth(reviewer.token))
            .send({ content: clone(DOC) });
        assert.equal(reviewerEdit.status, 403, 'reviewers review; they do not edit directly');
        const strangerRes = await request(app)
            .post('/api/proposals')
            .set(auth(stranger.token))
            .send({ noteId, operation: replace('۰٫۸', '۱') });
        assert.equal(strangerRes.status, 404);
        const listed = await request(app).get(`/api/proposals?noteId=${noteId}`).set(auth(member.token));
        assert.equal(listed.status, 200);
        assert.equal(listed.body.proposals.length, 2);
        const mineOnly = await request(app).get(`/api/proposals?noteId=${noteId}&mine=1`).set(auth(member.token));
        assert.equal(mineOnly.body.proposals.length, 1);
        assert.equal(mineOnly.body.proposals[0].author.id, member.id);
        const ownerNote = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        assert.deepEqual(ownerNote.body.note.content, clone(DOC), 'proposals did not modify the group note');
    });
    it('lists a group queue only for its active members', async () => {
        const { groupId, member, stranger } = await groupWithNote();
        const res = await request(app).get(`/api/proposals?groupId=${groupId}&status=pending`).set(auth(member.token));
        assert.equal(res.status, 200);
        assert.equal(Array.isArray(res.body.proposals), true);
        assert.equal((await request(app).get(`/api/proposals?groupId=${groupId}`).set(auth(stranger.token))).status, 403);
    });
    it('requires a note or group when listing', async () => {
        const me = await register();
        const res = await request(app).get('/api/proposals').set(auth(me.token));
        assert.equal(res.status, 400);
    });
    it('refuses proposals against a trashed note', async () => {
        const me = await register();
        const noteId = await personalNote(me.token);
        const trashed = await request(app).patch(`/api/notes/${noteId}`).set(auth(me.token)).send({ trashed: true });
        assert.equal(trashed.status, 200);
        const res = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('۰٫۸', '۱') });
        assert.equal(res.status, 400);
    });
    it('lets only a reviewer-side role decide, and applies an approved proposal once', async () => {
        const { noteId, owner, member, reviewer } = await groupWithNote();
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(member.token))
            .send({ noteId, operation: replace('۰٫۸', '۰٫۹') });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        const id = created.body.proposal.id;
        /* a plain contributor cannot approve their own change */
        assert.equal((await request(app).post(`/api/proposals/${id}/approve`).set(auth(member.token)).send({})).status, 403);
        assert.equal((await request(app).post(`/api/proposals/${id}/reject`).set(auth(member.token)).send({})).status, 403);
        const before = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        const beforeRevision = before.body.note.revision;
        const preview = await request(app).get(`/api/proposals/${id}/preview`).set(auth(reviewer.token));
        assert.equal(preview.status, 200);
        assert.equal(preview.body.preview.applicable, true);
        assert.equal(preview.body.preview.beforeText, before.body.note.content.content[0].content.map((n) => n.text).join(''));
        assert.equal(preview.body.preview.afterText.includes('۰٫۹'), true);
        const approved = await request(app)
            .post(`/api/proposals/${id}/approve`)
            .set(auth(reviewer.token))
            .send({ reason: 'اصلاح درست است' });
        assert.equal(approved.status, 200, JSON.stringify(approved.body));
        assert.equal(approved.body.proposal.status, 'approved');
        assert.equal(approved.body.proposal.decidedBy.id, reviewer.id);
        assert.equal(approved.body.proposal.decisionReason, 'اصلاح درست است');
        assert.equal(approved.body.noteRevision, beforeRevision + 1);
        assert.equal(approved.body.proposal.appliedRevision, beforeRevision + 1);
        assert.deepEqual(approved.body.proposal.history?.map?.((h) => h.action) ?? [], []);
        const after = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        assert.equal(after.body.note.revision, beforeRevision + 1, 'exactly one revision bump');
        const text = after.body.note.content.content[0].content.map((n) => n.text).join('');
        assert.equal(text, 'سیکل قلبی حدود ۰٫۹ ثانیه است.');
        assert.equal(after.body.note.plainText.includes('۰٫۹'), true, 'plainText is refreshed');
        const { Version } = await import('../models/Version.js');
        const snapshot = await Version.findOne({ noteId, reason: 'پشتیبان قبل از تأیید پیشنهاد' }).lean();
        assert.ok(snapshot, 'a pre-change version snapshot exists');
        assert.equal(snapshot.content.content[0].content
            .map((n) => n.text).join(''), 'سیکل قلبی حدود ۰٫۸ ثانیه است.', 'the snapshot holds the ORIGINAL text');
        /* the old revision now conflicts with autosave — revision protection is intact */
        const staleSave = await request(app)
            .patch(`/api/notes/${noteId}`)
            .set(auth(owner.token))
            .send({ content: clone(DOC), baseRevision: beforeRevision });
        assert.equal(staleSave.status, 409);
    });
    it('is idempotent for a concurrent double approval', async () => {
        const { noteId, owner, reviewer } = await groupWithNote();
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(owner.token))
            .send({ noteId, operation: replace('۰٫۸', '۰٫۷') });
        const id = created.body.proposal.id;
        const revBefore = (await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token))).body.note.revision;
        const [a, b] = await Promise.all([
            request(app).post(`/api/proposals/${id}/approve`).set(auth(reviewer.token)).send({}),
            request(app).post(`/api/proposals/${id}/approve`).set(auth(reviewer.token)).send({}),
        ]);
        assert.equal([a.status, b.status].every((s) => s === 200), true, `${a.status}/${b.status}`);
        const after = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        assert.equal(after.body.note.revision, revBefore + 1, 'the operation was applied exactly once');
        const text = after.body.note.content.content[0].content.map((n) => n.text).join('');
        assert.equal(text, 'سیکل قلبی حدود ۰٫۷ ثانیه است.');
    });
    it('rejects without modifying the note, records the reason, and is idempotent', async () => {
        const { noteId, owner, reviewer } = await groupWithNote();
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(owner.token))
            .send({ noteId, operation: replace('۰٫۸', '۰٫۵') });
        const id = created.body.proposal.id;
        const before = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        const rejected = await request(app)
            .post(`/api/proposals/${id}/reject`)
            .set(auth(reviewer.token))
            .send({ reason: 'عدد اشتباه است' });
        assert.equal(rejected.status, 200, JSON.stringify(rejected.body));
        assert.equal(rejected.body.proposal.status, 'rejected');
        assert.equal(rejected.body.proposal.decisionReason, 'عدد اشتباه است');
        assert.equal(rejected.body.noteRevision, null);
        const after = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        assert.equal(after.body.note.revision, before.body.note.revision);
        assert.deepEqual(after.body.note.content, before.body.note.content);
        const again = await request(app).post(`/api/proposals/${id}/reject`).set(auth(reviewer.token)).send({});
        assert.equal(again.status, 200);
        assert.equal(again.body.proposal.status, 'rejected');
        const tooLate = await request(app).post(`/api/proposals/${id}/approve`).set(auth(reviewer.token)).send({});
        assert.equal(tooLate.status, 409);
    });
    it('refuses to apply a proposal whose target text disappeared', async () => {
        const { noteId, owner, reviewer } = await groupWithNote();
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(owner.token))
            .send({ noteId, operation: replace('۰٫۸', '۱') });
        const id = created.body.proposal.id;
        /* the owner edits the note directly, removing the quoted text */
        const edited = clone(DOC);
        edited.content[0].content = [{ text: 'متن کاملاً تازه.' }];
        const patched = await request(app).patch(`/api/notes/${noteId}`).set(auth(owner.token)).send({ content: edited });
        assert.equal(patched.status, 200);
        const revAfterEdit = patched.body.note.revision;
        const stalePreview = await request(app).get(`/api/proposals/${id}/preview`).set(auth(reviewer.token));
        assert.equal(stalePreview.body.preview.applicable, false);
        assert.equal(stalePreview.body.preview.stale, true);
        const approved = await request(app).post(`/api/proposals/${id}/approve`).set(auth(reviewer.token)).send({});
        assert.equal(approved.status, 409);
        assert.equal(approved.body.code ?? approved.body.meta?.code, 'proposal_stale');
        const note = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        assert.equal(note.body.note.revision, revAfterEdit, 'the stale approval changed nothing');
        const { Proposal } = await import('../models/Proposal.js');
        const row = await Proposal.findById(id).lean();
        assert.equal(row.status, 'stale');
        assert.equal(row.appliedRevision, null);
    });
    it('still applies when another block changed but the target text is intact', async () => {
        const { noteId, owner, reviewer } = await groupWithNote();
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(owner.token))
            .send({ noteId, operation: replace('تنظیم برون‌ده', 'تنظیم برون‌ده قلبی', [1]) });
        const id = created.body.proposal.id;
        const edited = clone(DOC);
        edited.content[0].content = [{ text: 'پاراگراف کاملاً تازه.' }];
        assert.equal((await request(app).patch(`/api/notes/${noteId}`).set(auth(owner.token)).send({ content: edited })).status, 200);
        const approved = await request(app).post(`/api/proposals/${id}/approve`).set(auth(reviewer.token)).send({});
        assert.equal(approved.status, 200, JSON.stringify(approved.body));
        const note = await request(app).get(`/api/notes/${noteId}`).set(auth(owner.token));
        const heading = note.body.note.content.content[1].content.map((n) => n.text).join('');
        assert.equal(heading, 'تنظیم برون‌ده قلبی');
        const para = note.body.note.content.content[0].content.map((n) => n.text).join('');
        assert.equal(para, 'پاراگراف کاملاً تازه.', 'the untouched concurrent edit survived');
    });
    it('lets a personal-note owner approve their own proposal', async () => {
        const me = await register();
        const noteId = await personalNote(me.token);
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: { kind: 'node.setAttrs', path: [0], attrs: { textAlign: 'center' } } });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        const approved = await request(app)
            .post(`/api/proposals/${created.body.proposal.id}/approve`)
            .set(auth(me.token))
            .send({});
        assert.equal(approved.status, 200, JSON.stringify(approved.body));
        const note = await request(app).get(`/api/notes/${noteId}`).set(auth(me.token));
        assert.equal(note.body.note.content.content[0].attrs.textAlign, 'center');
        assert.equal(approved.body.proposal.kind, 'design');
    });
    it('records an audit trail for create, edit and withdraw', async () => {
        const me = await register();
        const noteId = await personalNote(me.token);
        const created = await request(app)
            .post('/api/proposals')
            .set(auth(me.token))
            .send({ noteId, operation: replace('۰٫۸', '۱') });
        const id = created.body.proposal.id;
        await request(app).patch(`/api/proposals/${id}`).set(auth(me.token)).send({ title: 'به‌روزرسانی' });
        await request(app).post(`/api/proposals/${id}/withdraw`).set(auth(me.token));
        const { Proposal } = await import('../models/Proposal.js');
        const row = await Proposal.findById(id).lean();
        assert.deepEqual(row.history.map((h) => h.action), ['created', 'updated', 'withdrawn']);
        assert.equal(String(row.history[0].by), me.id);
    });
});
