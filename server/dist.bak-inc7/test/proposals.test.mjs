/**
 * Actionable proposal workflow — node:test + in-memory MongoDB.
 * Run:  npx tsx --test server/src/test/proposals.test.mts
 *
 * Proves, through the real HTTP API and the real persistence layer:
 *   · creation validates against the live document and never mutates it,
 *   · authorization is server-side (contributor denied, reviewer scoped),
 *   · nobody approves their own proposal,
 *   · apply is single-flight, idempotent, revision-guarded and audited,
 *   · a stale target is refused (409 proposal_stale) and marked stale,
 *   · withdraw/reject never touch the note.
 * Plus unit coverage for the page-aware document operations.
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
process.env.PROPOSALS_ENABLED = 'true';
const envDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const candidate of [path.join(envDir, '.env'), path.join(envDir, '..', '.env')]) {
    if (existsSync(candidate))
        dotenv.config({ path: candidate, override: true });
}
process.env.PROPOSALS_ENABLED = 'true';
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
    const username = `p${SEQ.n}test`;
    const res = await request(app)
        .post('/api/auth/register')
        .send({ name, email: `${username}@t.local`, password: 'test12345678', username });
    assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.body)}`);
    return { token: res.body.token, userId: res.body.user.id, username };
}
const auth = (token) => ({ Authorization: `Bearer ${token}` });
const paragraph = (text) => ({ type: 'paragraph', content: [{ type: 'text', text }] });
function docOf(blocks) {
    return { type: 'doc', attrs: { pageKind: 'framed' }, content: blocks, floatingElements: [] };
}
async function createNote(token, groupId, title, blocks) {
    const res = await request(app)
        .post(`/api/groups/${groupId}/notes`)
        .set(auth(token))
        .send({ title, content: docOf(blocks) });
    assert.equal(res.status, 201, JSON.stringify(res.body));
    return res.body.note;
}
const textOf = (note) => JSON.stringify(note.content);
describe('Proposal document operations (unit)', () => {
    it('splits and merges pages without losing ids, kinds or floats', async () => {
        const { splitPages, mergePages } = await import('../services/proposals/docOps.js');
        const doc = {
            type: 'doc',
            attrs: { pageKind: 'notebook' },
            content: [
                paragraph('اول'),
                { type: 'pageBreak', attrs: { kind: 'booklet', pid: 'stable-7', auto: true } },
                paragraph('دوم'),
            ],
            floatingElements: [{ id: 'f1', kind: 'shape' }],
        };
        const pages = splitPages(doc);
        assert.deepEqual(pages.map((p) => p.id), ['p1', 'stable-7']);
        assert.equal(pages[0].kind, 'notebook');
        assert.equal(pages[1].kind, 'booklet');
        assert.equal(pages[1].auto, true);
        const merged = mergePages(pages, doc);
        assert.deepEqual(merged.floatingElements, doc.floatingElements);
        assert.equal(merged.attrs.pageKind, 'notebook');
        const breakNode = merged.content[1];
        assert.deepEqual(breakNode.attrs, { pid: 'stable-7', kind: 'booklet', auto: true });
    });
    it('applies text operations inside the targeted page only', async () => {
        const { applyOpToDoc } = await import('../services/proposals/docOps.js');
        const doc = docOf([
            paragraph('سلام دنیا'),
            { type: 'pageBreak', attrs: { kind: 'framed', pid: 'p2' } },
            paragraph('صفحهٔ دوم'),
        ]);
        const target = { pageId: 'p1', blockPath: [0], from: 5, to: 9, expected: 'دنیا', fingerprint: '' };
        const replaced = applyOpToDoc(doc, target, { type: 'replaceText', text: 'جهان' });
        assert.equal(replaced.before, 'سلام دنیا');
        assert.equal(replaced.after, 'سلام جهان');
        const page2 = replaced.doc.content[2];
        assert.equal(JSON.stringify(page2).includes('صفحهٔ دوم'), true);
        /* the input document must never be mutated */
        assert.equal(JSON.stringify(doc).includes('جهان'), false);
        const inserted = applyOpToDoc(doc, { ...target, from: 9, to: 9, expected: '' }, { type: 'insertText', text: '!' });
        assert.equal(inserted.after, 'سلام دنیا!');
        const deleted = applyOpToDoc(doc, { ...target, from: 0, to: 5, expected: 'سلام ' }, { type: 'deleteText' });
        assert.equal(deleted.after, 'دنیا');
    });
    it('keeps marks outside the edited range and supports heading conversion', async () => {
        const { applyOpToDoc } = await import('../services/proposals/docOps.js');
        const doc = docOf([
            {
                type: 'paragraph',
                content: [
                    { type: 'text', text: 'الف', marks: [{ type: 'bold' }] },
                    { type: 'text', text: 'ب', marks: [{ type: 'italic' }] },
                ],
            },
        ]);
        const target = { pageId: 'p1', blockPath: [0], from: 3, to: 4, expected: 'ب', fingerprint: '' };
        const marked = applyOpToDoc(doc, target, {
            type: 'setMark',
            mark: { type: 'underline' },
            action: 'add',
        });
        const content = marked.doc.content[0].content;
        assert.equal(content[0].marks.length, 1);
        assert.equal(content[1].marks.length, 2);
        const heading = applyOpToDoc(doc, { ...target, from: 0, to: 4, expected: 'الفب' }, {
            type: 'setBlockType',
            blockType: 'heading',
            level: 3,
        });
        const block = heading.doc.content[0];
        assert.equal(block.type, 'heading');
        assert.deepEqual(block.attrs, { level: 3 });
    });
    it('refuses inline atoms and mismatched text', async () => {
        const { applyOpToDoc } = await import('../services/proposals/docOps.js');
        const atomic = docOf([
            {
                type: 'paragraph',
                content: [{ type: 'text', text: 'خط اول' }, { type: 'hardBreak' }, { type: 'text', text: 'خط دوم' }],
            },
        ]);
        assert.throws(() => applyOpToDoc(atomic, { pageId: 'p1', blockPath: [0], from: 0, to: 4, expected: 'خط ا', fingerprint: '' }, { type: 'deleteText' }), /غیرمتنی/);
        const plain = docOf([paragraph('متن')]);
        assert.throws(() => applyOpToDoc(plain, { pageId: 'p1', blockPath: [0], from: 0, to: 3, expected: 'چیز دیگر', fingerprint: '' }, { type: 'deleteText' }), /هم‌خوان نیست/);
    });
    it('styles existing nodes without inventing attributes', async () => {
        const { applyOpToDoc } = await import('../services/proposals/docOps.js');
        const base = { pageId: 'p1', from: 0, to: 0, expected: '', fingerprint: '' };
        const paragraphDoc = docOf([paragraph('متن تراز')]);
        const aligned = applyOpToDoc(paragraphDoc, { ...base, blockPath: [0] }, {
            type: 'setBlockAttrs',
            attrs: { textAlign: 'justify', indent: 2 },
        });
        assert.deepEqual(aligned.doc.content[0].attrs, { textAlign: 'justify', indent: 2 });
        /* the document itself is still not mutated */
        assert.equal(paragraphDoc.content[0].attrs, undefined);
        const tableDoc = docOf([
            {
                type: 'table',
                attrs: { tstyle: null, striped: false, borderless: false },
                content: [
                    {
                        type: 'tableRow',
                        content: [{ type: 'tableCell', content: [paragraph('سلول')] }],
                    },
                ],
            },
        ]);
        const tableStyled = applyOpToDoc(tableDoc, { ...base, blockPath: [0] }, {
            type: 'setBlockAttrs',
            attrs: { tstyle: 'navy', striped: true, borderless: false, gridColor: '#1E3A5F' },
        });
        const table = tableStyled.doc.content[0];
        assert.equal(table.attrs.tstyle, 'navy');
        assert.equal(table.attrs.striped, true);
        assert.equal(table.attrs.gridColor, '#1e3a5f');
        const cellStyled = applyOpToDoc(tableDoc, { ...base, blockPath: [0, 0, 0] }, {
            type: 'setBlockAttrs',
            attrs: { backgroundColor: '#fff3cd', verticalAlign: 'middle' },
        });
        const cell = cellStyled.doc.content[0].content[0].content[0];
        assert.deepEqual(cell.attrs, { backgroundColor: '#fff3cd', verticalAlign: 'middle' });
        const imageDoc = docOf([
            { type: 'image', attrs: { src: 'data:image/png;base64,AA==', alt: null, width: null, align: null } },
        ]);
        const imageStyled = applyOpToDoc(imageDoc, { ...base, blockPath: [0] }, {
            type: 'setBlockAttrs',
            attrs: { width: 320, align: 'center', alt: 'نمودار' },
        });
        assert.deepEqual(imageStyled.doc.content[0].attrs, {
            src: 'data:image/png;base64,AA==',
            alt: 'نمودار',
            width: 320,
            align: 'center',
        });
        const eduDoc = docOf([
            { type: 'calloutBlock', attrs: { kind: 'important', title: 'نکته' }, content: [paragraph('بدنه')] },
        ]);
        const eduStyled = applyOpToDoc(eduDoc, { ...base, blockPath: [0] }, {
            type: 'setBlockAttrs',
            attrs: { styleBg: '#fff3cd', styleBorderWidth: 2, styleTitle: '#8a6d3b', styleRadius: 8 },
        });
        assert.deepEqual(eduStyled.doc.content[0].attrs, {
            kind: 'important',
            title: 'نکته',
            styleBg: '#fff3cd',
            styleBorderWidth: 2,
            styleTitle: '#8a6d3b',
            styleRadius: 8,
        });
        /* clearing an attribute removes it instead of writing null */
        const cleared = applyOpToDoc(eduStyled.doc, { ...base, blockPath: [0] }, {
            type: 'setBlockAttrs',
            attrs: { styleBg: null },
        });
        assert.equal(cleared.doc.content[0].attrs.styleBg, undefined);
        /* attribute whitelist + value validation */
        assert.throws(() => applyOpToDoc(paragraphDoc, { ...base, blockPath: [0] }, { type: 'setBlockAttrs', attrs: { foo: 'bar' } }), /پشتیبانی نمی‌شود/);
        assert.throws(() => applyOpToDoc(paragraphDoc, { ...base, blockPath: [0] }, { type: 'setBlockAttrs', attrs: { textAlign: 'diagonal' } }), /معتبر نیست/);
        assert.throws(() => applyOpToDoc(imageDoc, { ...base, blockPath: [0] }, { type: 'setBlockAttrs', attrs: { width: 'wide' } }), /معتبر نیست/);
    });
    it('patches floating objects and text-style marks safely', async () => {
        const { applyOpToDoc } = await import('../services/proposals/docOps.js');
        const floatDoc = {
            ...docOf([paragraph('زیرنویس')]),
            floatingElements: [
                { id: 'f1', type: 'rect', x: 10, y: 20, width: 100, height: 80, text: 'شیء', bgColor: '#ffffff' },
                { id: 'f2', type: 'image', x: 30, y: 40, width: 120, height: 90, text: '', src: 'data:image/png;base64,AA==' },
            ],
        };
        const moved = applyOpToDoc(floatDoc, { pageId: 'p1', blockPath: [], from: 0, to: 0, expected: '', fingerprint: '' }, {
            type: 'setFloatAttrs',
            floatId: 'f1',
            attrs: { x: 60, width: 220, bgColor: '#EEEEEE', rotation: 15 },
        });
        const floats = moved.doc.floatingElements;
        assert.equal(floats[0].x, 60);
        assert.equal(floats[0].width, 220);
        assert.equal(floats[0].bgColor, '#eeeeee');
        assert.equal(floats[0].rotation, 15);
        assert.equal(floats[1].width, 120, 'the other object must stay untouched');
        assert.throws(() => applyOpToDoc(floatDoc, { pageId: 'p1', blockPath: [], from: 0, to: 0, expected: '', fingerprint: '' }, {
            type: 'setFloatAttrs',
            floatId: 'missing',
            attrs: { x: 1 },
        }), /هم‌خوان نیست/);
        assert.throws(() => applyOpToDoc(floatDoc, { pageId: 'p1', blockPath: [], from: 0, to: 0, expected: '', fingerprint: '' }, {
            type: 'setFloatAttrs',
            floatId: 'f1',
            attrs: { filter: 'url(javascript:alert(1))' },
        }), /معتبر نیست/);
        /* textStyle merges with an existing size mark instead of stacking */
        const textDoc = docOf([
            {
                type: 'paragraph',
                content: [{ type: 'text', text: 'رنگی', marks: [{ type: 'textStyle', attrs: { fontSize: '14px' } }] }],
            },
        ]);
        const colored = applyOpToDoc(textDoc, {
            pageId: 'p1',
            blockPath: [0],
            from: 0,
            to: 4,
            expected: 'رنگی',
            fingerprint: '',
        }, {
            type: 'setMark',
            mark: { type: 'textStyle', attrs: { color: '#C0392B' } },
            action: 'add',
        });
        const marks = colored.doc.content[0].content[0].marks;
        assert.equal(marks.length, 1);
        assert.deepEqual(marks[0].attrs, { fontSize: '14px', color: '#c0392b' });
        const highlighted = applyOpToDoc(textDoc, {
            pageId: 'p1',
            blockPath: [0],
            from: 0,
            to: 4,
            expected: 'رنگی',
            fingerprint: '',
        }, {
            type: 'setMark',
            mark: { type: 'highlight', attrs: { color: '#FFF3CD' } },
            action: 'add',
        });
        const highlightMarks = highlighted.doc.content[0].content[0].marks;
        assert.deepEqual(highlightMarks.find((m) => m.type === 'highlight')?.attrs, { color: '#fff3cd' });
        assert.throws(() => applyOpToDoc(textDoc, { pageId: 'p1', blockPath: [0], from: 0, to: 4, expected: 'رنگی', fingerprint: '' }, {
            type: 'setMark',
            mark: { type: 'highlight', attrs: { color: 'red' } },
            action: 'add',
        }), /معتبر نیست/);
    });
    it('returns the CRDT update that converges a live replica', async () => {
        const Y = await import('yjs');
        const { createRoom, applySystemRestore, destroyRoomIfIdle } = await import('../collab/rooms.js');
        const room = createRoom('unit-restore-note', docOf([paragraph('متن قبلی')]), 1);
        const replica = new Y.Doc();
        Y.applyUpdate(replica, Y.encodeStateAsUpdate(room.doc));
        const update = applySystemRestore(room, docOf([paragraph('متن جایگزین')]));
        assert.ok(update.length > 0, 'system replacement must produce a yjs update');
        Y.applyUpdate(replica, update);
        const text = replica.getXmlFragment('page:p1').toString();
        assert.ok(text.includes('متن جایگزین'), text);
        assert.ok(!text.includes('متن قبلی'), text);
        replica.destroy();
        destroyRoomIfIdle('unit-restore-note');
    });
});
describe('Proposal workflow (API)', () => {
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
    it('runs the full create → preview → apply cycle without touching the note early', async () => {
        const owner = await register('مالک');
        const editor = await register('ادیتور');
        const reviewerA = await register('ویراستار الف');
        const reviewerB = await register('ویراستار ب');
        const contributor = await register('تایپیست');
        const created = await request(app).post('/api/groups').set(auth(owner.token)).send({ name: 'گروه پیشنهادها' });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        const groupId = created.body.group.id;
        for (const member of [editor, reviewerA, reviewerB, contributor]) {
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
            [reviewerA, 'reviewer'],
            [reviewerB, 'reviewer'],
            [contributor, 'contributor'],
        ]) {
            const res = await request(app)
                .patch(`/api/groups/${groupId}/members/${member.userId}`)
                .set(auth(owner.token))
                .send({ role });
            assert.equal(res.status, 200, `${role}: ${JSON.stringify(res.body)}`);
        }
        const note = await createNote(owner.token, groupId, 'جزوهٔ فیزیولوژی', [
            paragraph('برون‌ده قلبی ۵ لیتر است.'),
            { type: 'pageBreak', attrs: { kind: 'framed', pid: 'p2' } },
            paragraph('فصل دوم'),
        ]);
        const T1 = 'برون‌ده قلبی ۵ لیتر است.';
        const original = textOf((await request(app).get(`/api/notes/${note._id}`).set(auth(owner.token))).body.note);
        /* ── authorization + validation ─────────────────────────────────── */
        const contributorTry = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(contributor.token))
            .send({
            noteId: note._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: T1.length, expected: T1 },
            op: { type: 'replaceText', text: 'برون‌ده قلبی در حالت استراحت ۵ لیتر در دقیقه است.' },
        });
        assert.equal(contributorTry.status, 403);
        const badRange = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note._id,
            target: { pageId: 'p1', blockPath: [0], from: 10, to: 3, expected: '' },
            op: { type: 'deleteText' },
        });
        assert.equal(badRange.status, 400);
        const wrongText = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: 5, expected: 'چیز دیگر' },
            op: { type: 'deleteText' },
        });
        assert.equal(wrongText.status, 409);
        assert.equal(wrongText.body.code, 'proposal_stale');
        /* ── create ─────────────────────────────────────────────────────── */
        const createdProposal = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note._id,
            rationale: 'واحد و قید حالت استراحت جا افتاده بود.',
            target: { pageId: 'p1', blockPath: [0], from: 0, to: T1.length, expected: T1 },
            op: { type: 'replaceText', text: 'برون‌ده قلبی در حالت استراحت ۵ لیتر در دقیقه است.' },
        });
        assert.equal(createdProposal.status, 201, JSON.stringify(createdProposal.body));
        const proposal = createdProposal.body.proposal;
        assert.equal(proposal.status, 'pending');
        assert.equal(proposal.preview.stale, false);
        assert.equal(proposal.preview.after, 'برون‌ده قلبی در حالت استراحت ۵ لیتر در دقیقه است.');
        assert.equal(proposal.mine, true);
        assert.equal(textOf((await request(app).get(`/api/notes/${note._id}`).set(auth(owner.token))).body.note), original);
        /* reviewer B sees the queue; contributor sees only their own (none) */
        const queue = await request(app).get(`/api/groups/${groupId}/proposals`).set(auth(reviewerB.token));
        assert.equal(queue.status, 200);
        assert.equal(queue.body.canReview, true);
        assert.equal(queue.body.proposals.length, 1);
        const contributorQueue = await request(app)
            .get(`/api/groups/${groupId}/proposals`)
            .set(auth(contributor.token));
        assert.equal(contributorQueue.body.canReview, false);
        assert.equal(contributorQueue.body.proposals.length, 0);
        /* ── self-approval is forbidden ─────────────────────────────────── */
        const selfApply = await request(app)
            .post(`/api/groups/${groupId}/proposals/${proposal.id}/decision`)
            .set(auth(reviewerA.token))
            .send({ decision: 'apply' });
        assert.equal(selfApply.status, 403);
        const selfReject = await request(app)
            .post(`/api/groups/${groupId}/proposals/${proposal.id}/decision`)
            .set(auth(reviewerA.token))
            .send({ decision: 'reject' });
        assert.equal(selfReject.status, 403);
        /* ── apply by a second reviewer ─────────────────────────────────── */
        const applied = await request(app)
            .post(`/api/groups/${groupId}/proposals/${proposal.id}/decision`)
            .set(auth(reviewerB.token))
            .send({ decision: 'apply', reviewNote: 'درست است.' });
        assert.equal(applied.status, 200, JSON.stringify(applied.body));
        assert.equal(applied.body.proposal.status, 'applied');
        assert.equal(applied.body.proposal.appliedRevision, note.revision + 1);
        const after = (await request(app).get(`/api/notes/${note._id}`).set(auth(owner.token))).body.note;
        assert.equal(after.revision, note.revision + 1);
        assert.ok(textOf(after).includes('در حالت استراحت'));
        assert.ok(!textOf(after).includes('برون‌ده قلبی ۵ لیتر است.'));
        assert.ok(textOf(after).includes('فصل دوم'), 'the second page must be untouched');
        /* idempotent re-apply returns the same applied row */
        const again = await request(app)
            .post(`/api/groups/${groupId}/proposals/${proposal.id}/decision`)
            .set(auth(reviewerB.token))
            .send({ decision: 'apply' });
        assert.equal(again.status, 200);
        assert.equal(again.body.proposal.appliedRevision, note.revision + 1);
        /* audit: a version snapshot was written for the applied revision */
        const { Version } = await import('../models/Version.js');
        const versions = await Version.find({ noteId: note._id }).lean();
        assert.ok(versions.some((v) => v.reason === 'اعمال پیشنهاد ویراستاری'));
        /* ── stale detection ────────────────────────────────────────────── */
        const note2 = await createNote(owner.token, groupId, 'جزوهٔ دوم', [paragraph('متن اصلی جزوه')]);
        const T2 = 'متن اصلی جزوه';
        const staleProposal = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note2._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: T2.length, expected: T2 },
            op: { type: 'replaceText', text: 'متن بازنویسی‌شده' },
        });
        assert.equal(staleProposal.status, 201, JSON.stringify(staleProposal.body));
        const live = (await request(app).get(`/api/notes/${note2._id}`).set(auth(owner.token))).body.note;
        const edit = await request(app)
            .patch(`/api/notes/${note2._id}`)
            .set(auth(editor.token))
            .send({
            content: docOf([paragraph('متن کاملاً متفاوت')]),
            baseRevision: live.revision,
            versionReason: 'ویرایش هم‌زمان',
        });
        assert.equal(edit.status, 200, JSON.stringify(edit.body));
        const staleApply = await request(app)
            .post(`/api/groups/${groupId}/proposals/${staleProposal.body.proposal.id}/decision`)
            .set(auth(reviewerB.token))
            .send({ decision: 'apply' });
        assert.equal(staleApply.status, 409);
        assert.equal(staleApply.body.code, 'proposal_stale');
        const staleRow = await request(app)
            .get(`/api/groups/${groupId}/proposals/${staleProposal.body.proposal.id}`)
            .set(auth(reviewerB.token));
        assert.equal(staleRow.body.proposal.status, 'stale');
        assert.ok(textOf((await request(app).get(`/api/notes/${note2._id}`).set(auth(owner.token))).body.note).includes('کاملاً متفاوت'));
        /* ── reject + withdraw never mutate the note ────────────────────── */
        const note3 = await createNote(owner.token, groupId, 'جزوهٔ سوم', [paragraph('متن سوم')]);
        const T3 = 'متن سوم';
        const toReject = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note3._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: T3.length, expected: T3 },
            op: { type: 'replaceText', text: 'متن چهارم' },
        });
        assert.equal(toReject.status, 201, JSON.stringify(toReject.body));
        const rejected = await request(app)
            .post(`/api/groups/${groupId}/proposals/${toReject.body.proposal.id}/decision`)
            .set(auth(editor.token))
            .send({ decision: 'reject', reviewNote: 'لازم نیست.' });
        assert.equal(rejected.status, 200);
        assert.equal(rejected.body.proposal.status, 'rejected');
        const note3After = (await request(app).get(`/api/notes/${note3._id}`).set(auth(owner.token))).body.note;
        assert.equal(textOf(note3After).includes('متن سوم'), true);
        const twice = await request(app)
            .post(`/api/groups/${groupId}/proposals/${toReject.body.proposal.id}/decision`)
            .set(auth(editor.token))
            .send({ decision: 'apply' });
        assert.equal(twice.status, 409);
        const toWithdraw = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note3._id,
            target: { pageId: 'p1', blockPath: [0], from: T3.length, to: T3.length, expected: '' },
            op: { type: 'insertText', text: '!' },
        });
        assert.equal(toWithdraw.status, 201, JSON.stringify(toWithdraw.body));
        const notMine = await request(app)
            .post(`/api/groups/${groupId}/proposals/${toWithdraw.body.proposal.id}/withdraw`)
            .set(auth(editor.token));
        assert.equal(notMine.status, 403);
        const withdrawn = await request(app)
            .post(`/api/groups/${groupId}/proposals/${toWithdraw.body.proposal.id}/withdraw`)
            .set(auth(reviewerA.token));
        assert.equal(withdrawn.status, 200);
        assert.equal(withdrawn.body.proposal.status, 'withdrawn');
        /* ── formatting proposal: restyle a table without touching its text ── */
        const tableBlock = {
            type: 'table',
            attrs: { tstyle: null, striped: false, borderless: false },
            content: [
                {
                    type: 'tableRow',
                    content: [
                        { type: 'tableCell', content: [paragraph('سلول یک')] },
                        { type: 'tableCell', content: [paragraph('سلول دو')] },
                    ],
                },
            ],
        };
        const note4 = await createNote(owner.token, groupId, 'جزوهٔ جدول', [tableBlock]);
        const styledProposal = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note4._id,
            rationale: 'سرستون‌ها باید سرمه‌ای و راه‌راه باشند.',
            target: { pageId: 'p1', blockPath: [0], from: 0, to: 0, expected: '' },
            op: { type: 'setBlockAttrs', attrs: { tstyle: 'navy', striped: true } },
        });
        assert.equal(styledProposal.status, 201, JSON.stringify(styledProposal.body));
        assert.equal(styledProposal.body.proposal.preview.stale, false);
        const styleApplied = await request(app)
            .post(`/api/groups/${groupId}/proposals/${styledProposal.body.proposal.id}/decision`)
            .set(auth(editor.token))
            .send({ decision: 'apply' });
        assert.equal(styleApplied.status, 200, JSON.stringify(styleApplied.body));
        const styledNote = (await request(app).get(`/api/notes/${note4._id}`).set(auth(owner.token))).body.note;
        const styledTable = styledNote.content.content[0];
        assert.equal(styledTable.attrs.tstyle, 'navy');
        assert.equal(styledTable.attrs.striped, true);
        assert.ok(textOf(styledNote).includes('سلول یک'), 'cell text must be preserved');
    });
    it('applies into a live room, converges editors and stays single-flight', async () => {
        const owner = await register('مالک اتاق');
        const editor = await register('ادیتور اتاق');
        const reviewerA = await register('ویراستار اتاق الف');
        const reviewerB = await register('ویراستار اتاق ب');
        const created = await request(app).post('/api/groups').set(auth(owner.token)).send({ name: 'گروه اتاق زنده' });
        assert.equal(created.status, 201, JSON.stringify(created.body));
        const groupId = created.body.group.id;
        for (const [member, role] of [
            [editor, 'editor'],
            [reviewerA, 'reviewer'],
            [reviewerB, 'reviewer'],
        ]) {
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
            const res = await request(app)
                .patch(`/api/groups/${groupId}/members/${member.userId}`)
                .set(auth(owner.token))
                .send({ role });
            assert.equal(res.status, 200, `${role}: ${JSON.stringify(res.body)}`);
        }
        const Y = await import('yjs');
        const { createRoom, destroyRoomIfIdle } = await import('../collab/rooms.js');
        const { docJsonFromYRoom } = await import('../collab/roomDoc.js');
        const T1 = 'متن اولیه';
        const note = await createNote(owner.token, groupId, 'جزوهٔ اتاق زنده', [paragraph(T1)]);
        const loaded = (await request(app).get(`/api/notes/${note._id}`).set(auth(owner.token))).body.note;
        const room = createRoom(note._id, loaded.content, loaded.revision);
        /* a connected editor's replica — synced before the approval lands */
        const client = new Y.Doc();
        Y.applyUpdate(client, Y.encodeStateAsUpdate(room.doc));
        const clientSv = Y.encodeStateVector(client);
        const made = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: T1.length, expected: T1 },
            op: { type: 'replaceText', text: 'متن اصلاح‌شده' },
        });
        assert.equal(made.status, 201, JSON.stringify(made.body));
        const applied = await request(app)
            .post(`/api/groups/${groupId}/proposals/${made.body.proposal.id}/decision`)
            .set(auth(reviewerB.token))
            .send({ decision: 'apply' });
        assert.equal(applied.status, 200, JSON.stringify(applied.body));
        assert.equal(applied.body.proposal.status, 'applied');
        /* the live room is the canonical merge point */
        assert.ok(JSON.stringify(docJsonFromYRoom(room)).includes('متن اصلاح‌شده'));
        /* the delta the server broadcasts converges the editor replica */
        const delta = Y.encodeStateAsUpdate(room.doc, clientSv);
        assert.ok(delta.length > 0, 'the room must produce a client delta after apply');
        Y.applyUpdate(client, delta);
        const clientText = client.getXmlFragment('page:p1').toString();
        assert.ok(clientText.includes('متن اصلاح‌شده'), clientText);
        assert.ok(!clientText.includes(T1), clientText);
        const persisted = (await request(app).get(`/api/notes/${note._id}`).set(auth(owner.token))).body.note;
        assert.ok(textOf(persisted).includes('متن اصلاح‌شده'));
        assert.equal(persisted.revision, loaded.revision + 1);
        /* concurrent approvals: one winner, one revision bump, one application */
        const T2 = 'متن دوم اتاق';
        const note2 = await createNote(owner.token, groupId, 'جزوهٔ دوم اتاق', [paragraph(T2)]);
        const loaded2 = (await request(app).get(`/api/notes/${note2._id}`).set(auth(owner.token))).body.note;
        createRoom(note2._id, loaded2.content, loaded2.revision);
        const made2 = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note2._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: T2.length, expected: T2 },
            op: { type: 'replaceText', text: 'متن یک‌بار اعمال‌شده' },
        });
        assert.equal(made2.status, 201, JSON.stringify(made2.body));
        const decisions = await Promise.all([
            request(app)
                .post(`/api/groups/${groupId}/proposals/${made2.body.proposal.id}/decision`)
                .set(auth(reviewerB.token))
                .send({ decision: 'apply' }),
            request(app)
                .post(`/api/groups/${groupId}/proposals/${made2.body.proposal.id}/decision`)
                .set(auth(editor.token))
                .send({ decision: 'apply' }),
        ]);
        const statuses = decisions.map((r) => r.status).sort();
        assert.equal(statuses[0], 200, JSON.stringify(decisions.map((r) => r.body)));
        assert.ok(statuses.every((s) => s === 200 || s === 409), JSON.stringify(statuses));
        const note2After = (await request(app).get(`/api/notes/${note2._id}`).set(auth(owner.token))).body.note;
        assert.equal(note2After.revision, loaded2.revision + 1, 'a concurrent double approval must bump the revision once');
        const occurrences = (textOf(note2After).match(/متن یک‌بار اعمال‌شده/g) ?? []).length;
        assert.equal(occurrences, 1, 'the change must be applied exactly once');
        /* a formatting proposal applied WHILE the room is live must round-trip
           through y-prosemirror's node attrs, not only the REST copy */
        const tableBlock = {
            type: 'table',
            attrs: { tstyle: null, striped: false, borderless: false },
            content: [
                {
                    type: 'tableRow',
                    content: [{ type: 'tableCell', content: [paragraph('سلول اتاق')] }],
                },
            ],
        };
        const note3 = await createNote(owner.token, groupId, 'جزوهٔ جدول اتاق', [tableBlock]);
        const loaded3 = (await request(app).get(`/api/notes/${note3._id}`).set(auth(owner.token))).body.note;
        const room3 = createRoom(note3._id, loaded3.content, loaded3.revision);
        const styleProposal = await request(app)
            .post(`/api/groups/${groupId}/proposals`)
            .set(auth(reviewerA.token))
            .send({
            noteId: note3._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: 0, expected: '' },
            op: { type: 'setBlockAttrs', attrs: { tstyle: 'navy', striped: true } },
        });
        assert.equal(styleProposal.status, 201, JSON.stringify(styleProposal.body));
        const styleApplied = await request(app)
            .post(`/api/groups/${groupId}/proposals/${styleProposal.body.proposal.id}/decision`)
            .set(auth(reviewerB.token))
            .send({ decision: 'apply' });
        assert.equal(styleApplied.status, 200, JSON.stringify(styleApplied.body));
        const projected = docJsonFromYRoom(room3);
        const projectedTable = projected?.content?.[0];
        assert.equal((projectedTable?.attrs).tstyle, 'navy');
        assert.equal((projectedTable?.attrs).striped, true);
        const persistedStyle = (await request(app).get(`/api/notes/${note3._id}`).set(auth(owner.token))).body.note;
        const persistedTable = persistedStyle.content.content[0];
        assert.equal(persistedTable.attrs.tstyle, 'navy');
        assert.ok(textOf(persistedStyle).includes('سلول اتاق'));
        destroyRoomIfIdle(note._id);
        destroyRoomIfIdle(note2._id);
        destroyRoomIfIdle(note3._id);
        client.destroy();
    });
    it('keeps cross-group access and the disabled flag closed', async () => {
        const outsider = await register('غریبه');
        const otherOwner = await register('مالک دیگر');
        const groupRes = await request(app).post('/api/groups').set(auth(otherOwner.token)).send({ name: 'گروه دیگر' });
        const otherGroupId = groupRes.body.group.id;
        const otherNote = await createNote(otherOwner.token, otherGroupId, 'جزوهٔ دیگر', [paragraph('محرمانه')]);
        const T4 = 'محرمانه';
        const foreign = await request(app)
            .post(`/api/groups/${otherGroupId}/proposals`)
            .set(auth(outsider.token))
            .send({
            noteId: otherNote._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: T4.length, expected: T4 },
            op: { type: 'replaceText', text: 'آشکار' },
        });
        assert.equal(foreign.status, 403, JSON.stringify(foreign.body));
        const group = await request(app).post('/api/groups').set(auth(outsider.token)).send({ name: 'گروه خودم' });
        const ownGroupId = group.body.group.id;
        const crossNote = await request(app)
            .post(`/api/groups/${ownGroupId}/proposals`)
            .set(auth(outsider.token))
            .send({
            noteId: otherNote._id,
            target: { pageId: 'p1', blockPath: [0], from: 0, to: T4.length, expected: T4 },
            op: { type: 'replaceText', text: 'آشکار' },
        });
        /* a group target must belong to the group the caller is authorized in */
        assert.equal(crossNote.status, 404, JSON.stringify(crossNote.body));
        process.env.PROPOSALS_ENABLED = 'false';
        const hidden = await request(app).get(`/api/groups/${ownGroupId}/proposals`).set(auth(outsider.token));
        assert.equal(hidden.status, 404);
        process.env.PROPOSALS_ENABLED = 'true';
    });
});
