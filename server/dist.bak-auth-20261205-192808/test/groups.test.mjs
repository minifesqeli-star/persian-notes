/**
 * Focused Group-foundation tests — node:test + in-memory MongoDB.
 * Run:  npm run test:groups -w server
 *
 * Covers the acceptance matrix: CREATE (atomicity, auth, validation),
 * READ (authorization), UPDATE (permission policy), MEMBERS (role mgmt,
 * owner protection), DATA (uniqueness constraints).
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
/* isolate env BEFORE importing app code (same convention as config/env.ts) */
delete process.env.PORT;
process.env.ALLOW_DB_FALLBACK = 'false';
process.env.SEED_ON_START = 'false';
const envDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const candidate of [path.join(envDir, '.env'), path.join(envDir, '..', '.env')]) {
    if (existsSync(candidate))
        dotenv.config({ path: candidate, override: true });
}
/* ── build a MINIMAL app wired exactly like src/index.ts ──────────────── */
async function buildApp() {
    const { errorHandler, notFound } = await import('../middleware/error.js');
    const authRoutes = (await import('../routes/auth.js')).default;
    const groupRoutes = (await import('../routes/groups.js')).default;
    const app = express();
    app.use(express.json({ limit: '20mb' }));
    app.get('/api/health', (_req, res) => res.json({ ok: true }));
    app.use('/api/auth', authRoutes);
    app.use('/api/groups', groupRoutes);
    app.use('/api', notFound);
    app.use(errorHandler);
    return app;
}
let replSet;
let app;
const EMAIL_SEQ = { n: 0 };
async function registerAndGetToken(email = `u${++EMAIL_SEQ.n}@t.local`, name = 'کاربر تست', username) {
    const res = await request(app)
        .post('/api/auth/register')
        .send({ name, email, password: 'test12345678', ...(username ? { username } : {}) });
    assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.body)}`);
    return { token: res.body.token, userId: res.body.user.id };
}
describe('Group foundation', () => {
    before(async () => {
        /* MongoMemoryReplSet: the group service uses MongoDB TRANSACTIONS (§3
         * atomic create), which standalone mongod rejects — run a real one-node
         * replica set like production. `waitUntilPrimary` resolves only after
         * the set is writable, so mongoose.connect cannot race the election. */
        replSet = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
        /* create() already starts the set; waitUntilRunning() resolves once the
         * instance is up (mongoose itself waits for the PRIMARY on connect) */
        await replSet.waitUntilRunning();
        await mongoose.connect(replSet.getUri('groups-test'));
        app = await buildApp();
    });
    after(async () => {
        await mongoose.disconnect();
        if (replSet)
            await replSet.stop();
    });
    /* ── CREATE ─────────────────────────────────────────────────────────── */
    describe('CREATE', () => {
        it('authenticated user can create a group; owner membership created atomically', async () => {
            const { token, userId } = await registerAndGetToken();
            const res = await request(app).post('/api/groups').set('Authorization', `Bearer ${token}`).send({ name: 'گروه فیزیولوژی' });
            assert.equal(res.status, 201);
            const g = res.body.group;
            assert.equal(g.name, 'گروه فیزیولوژی');
            assert.equal(g.ownerId, userId);
            assert.equal(g.myRole, 'owner');
            assert.equal(g.myStatus, 'active');
            assert.equal(g.memberCount, 1);
            const { GroupMembership } = await import('../models/GroupMembership.js');
            const ownerMembership = await GroupMembership.findOne({ groupId: g.id, userId, role: 'owner', status: 'active' });
            assert.ok(ownerMembership, 'owner membership row must exist');
            const { Group } = await import('../models/Group.js');
            const raw = await Group.findById(g.id);
            assert.ok(raw);
            assert.equal(String(raw.ownerId), userId);
        });
        it('unauthenticated user cannot create a group', async () => {
            const res = await request(app).post('/api/groups').send({ name: 'گروه مخفی' });
            assert.equal(res.status, 401);
        });
        it('invalid group data is rejected (name too short, bad avatar, bad ids)', async () => {
            const { token } = await registerAndGetToken();
            const short = await request(app).post('/api/groups').set('Authorization', `Bearer ${token}`).send({ name: 'گ' });
            assert.equal(short.status, 400);
            const badAvatar = await request(app)
                .post('/api/groups')
                .set('Authorization', `Bearer ${token}`)
                .send({ name: 'گروه معتبر', avatar: 'data:text/html;base64,PGI+' });
            assert.equal(badAvatar.status, 400);
            const badId = await request(app).get('/api/groups/not-an-objectid').set('Authorization', `Bearer ${token}`);
            assert.equal(badId.status, 400);
        });
        it('duplicate group creation from double submission does not corrupt state', async () => {
            const { token } = await registerAndGetToken();
            const payload = { name: 'گروه تکراری', description: '' };
            const [a, b] = await Promise.all([
                request(app).post('/api/groups').set('Authorization', `Bearer ${token}`).send(payload),
                request(app).post('/api/groups').set('Authorization', `Bearer ${token}`).send(payload),
            ]);
            /* both may succeed (two distinct groups) or one 4xx — but never a 500
               and never a group without an owner membership */
            for (const r of [a, b]) {
                if (r.status === 201) {
                    const { GroupMembership } = await import('../models/GroupMembership.js');
                    const om = await GroupMembership.findOne({ groupId: r.body.group.id, role: 'owner', status: 'active' });
                    assert.ok(om, 'every created group must have an owner membership');
                }
                else {
                    assert.ok(r.status >= 400 && r.status < 500, `unexpected status ${r.status}`);
                }
            }
        });
    });
    /* ── READ ───────────────────────────────────────────────────────────── */
    describe('READ', () => {
        it('owner can read group; active member can read; unrelated user cannot; removed user cannot', async () => {
            const owner = await registerAndGetToken();
            const member = await registerAndGetToken();
            const stranger = await registerAndGetToken();
            const created = await request(app).post('/api/groups').set('Authorization', `Bearer ${owner.token}`).send({ name: 'گروه خواندن' });
            const gid = created.body.group.id;
            /* direct membership insertion = stand-in for the future invitation flow */
            const { GroupMembership } = await import('../models/GroupMembership.js');
            await GroupMembership.create({ groupId: gid, userId: member.userId, role: 'member', status: 'active', joinedAt: new Date() });
            assert.equal((await request(app).get(`/api/groups/${gid}`).set('Authorization', `Bearer ${owner.token}`)).status, 200);
            assert.equal((await request(app).get(`/api/groups/${gid}`).set('Authorization', `Bearer ${member.token}`)).status, 200);
            assert.equal((await request(app).get(`/api/groups/${gid}`).set('Authorization', `Bearer ${stranger.token}`)).status, 403);
            const m = await GroupMembership.findOne({ groupId: gid, userId: member.userId });
            m.status = 'removed';
            m.leftAt = new Date();
            await m.save();
            assert.equal((await request(app).get(`/api/groups/${gid}`).set('Authorization', `Bearer ${member.token}`)).status, 403);
            /* My Groups no longer includes the removed group */
            const mine = await request(app).get('/api/groups').set('Authorization', `Bearer ${member.token}`);
            assert.equal(mine.status, 200);
            assert.ok(!mine.body.groups.some((g) => g.id === gid));
        });
        it('GET /groups returns only groups with active membership', async () => {
            const a = await registerAndGetToken();
            const b = await registerAndGetToken();
            await request(app).post('/api/groups').set('Authorization', `Bearer ${a.token}`).send({ name: 'گروه الف' });
            await request(app).post('/api/groups').set('Authorization', `Bearer ${b.token}`).send({ name: 'گروه ب' });
            const mine = await request(app).get('/api/groups').set('Authorization', `Bearer ${a.token}`);
            assert.equal(mine.body.groups.length, 1);
            assert.equal(mine.body.groups[0].name, 'گروه الف');
        });
    });
    /* ── UPDATE ─────────────────────────────────────────────────────────── */
    describe('UPDATE', () => {
        it('owner can update; admin can update; member cannot; stranger cannot', async () => {
            const owner = await registerAndGetToken();
            const admin = await registerAndGetToken();
            const member = await registerAndGetToken();
            const gid = (await request(app).post('/api/groups').set('Authorization', `Bearer ${owner.token}`).send({ name: 'گروه ویرایش' })).body.group.id;
            const { GroupMembership } = await import('../models/GroupMembership.js');
            await GroupMembership.create({ groupId: gid, userId: admin.userId, role: 'admin', status: 'active', joinedAt: new Date() });
            await GroupMembership.create({ groupId: gid, userId: member.userId, role: 'member', status: 'active', joinedAt: new Date() });
            const patch = { description: 'توضیحات جدید' };
            assert.equal((await request(app).patch(`/api/groups/${gid}`).set('Authorization', `Bearer ${owner.token}`).send(patch)).status, 200);
            assert.equal((await request(app).patch(`/api/groups/${gid}`).set('Authorization', `Bearer ${admin.token}`).send(patch)).status, 200);
            assert.equal((await request(app).patch(`/api/groups/${gid}`).set('Authorization', `Bearer ${member.token}`).send(patch)).status, 403);
            assert.equal((await request(app).patch(`/api/groups/${gid}`).set('Authorization', `Bearer ${owner.token}`).send({})).status, 400);
        });
        it('only model-supported fields change; unknown fields are dropped', async () => {
            const owner = await registerAndGetToken();
            const gid = (await request(app).post('/api/groups').set('Authorization', `Bearer ${owner.token}`).send({ name: 'گروه فیلدها' })).body.group.id;
            const res = await request(app).patch(`/api/groups/${gid}`).set('Authorization', `Bearer ${owner.token}`).send({ name: 'نام جدید', ownerId: adminHack() });
            assert.equal(res.status, 200);
            assert.notEqual(res.body.group.ownerId, adminHack());
            assert.equal(res.body.group.name, 'نام جدید');
            function adminHack() {
                /* an unrelated ObjectId — must never be accepted from the body */
                return '665f0c0c0c0c0c0c0c0c0c0c';
            }
        });
    });
    /* ── MEMBERS ────────────────────────────────────────────────────────── */
    describe('MEMBERS', () => {
        it('member list works; identity fields only', async () => {
            const owner = await registerAndGetToken(undefined, 'مالک');
            const gid = (await request(app).post('/api/groups').set('Authorization', `Bearer ${owner.token}`).send({ name: 'گروه اعضا' })).body.group.id;
            const res = await request(app).get(`/api/groups/${gid}/members`).set('Authorization', `Bearer ${owner.token}`);
            assert.equal(res.status, 200);
            assert.equal(res.body.members.length, 1);
            assert.equal(res.body.members[0].role, 'owner');
            assert.equal(res.body.members[0].status, 'active');
            assert.ok(!('email' in res.body.members[0]), 'member list must not leak emails');
        });
        it('authorized role update works; unauthorized fails; owner role not settable; owner protected', async () => {
            const owner = await registerAndGetToken();
            const admin = await registerAndGetToken();
            const member = await registerAndGetToken();
            const member2 = await registerAndGetToken();
            const gid = (await request(app).post('/api/groups').set('Authorization', `Bearer ${owner.token}`).send({ name: 'گروه نقش‌ها' })).body.group.id;
            const { GroupMembership } = await import('../models/GroupMembership.js');
            await GroupMembership.create({ groupId: gid, userId: admin.userId, role: 'admin', status: 'active', joinedAt: new Date() });
            await GroupMembership.create({ groupId: gid, userId: member.userId, role: 'member', status: 'active', joinedAt: new Date() });
            await GroupMembership.create({ groupId: gid, userId: member2.userId, role: 'member', status: 'active', joinedAt: new Date() });
            /* owner promotes member → admin: OK */
            assert.equal((await request(app).patch(`/api/groups/${gid}/members/${member.userId}`).set('Authorization', `Bearer ${owner.token}`).send({ role: 'admin' })).status, 200);
            /* admin promotes member2 → admin: OK (admin manages members) */
            assert.equal((await request(app).patch(`/api/groups/${gid}/members/${member2.userId}`).set('Authorization', `Bearer ${admin.token}`).send({ role: 'admin' })).status, 200);
            /* member cannot change roles at all */
            assert.equal((await request(app).patch(`/api/groups/${gid}/members/${member2.userId}`).set('Authorization', `Bearer ${member.token}`).send({ role: 'admin' })).status, 403);
            /* role 'owner' is not an accepted value */
            assert.equal((await request(app).patch(`/api/groups/${gid}/members/${member.userId}`).set('Authorization', `Bearer ${owner.token}`).send({ role: 'owner' })).status, 400);
            /* admin cannot demote/promote another admin */
            assert.equal((await request(app).patch(`/api/groups/${gid}/members/${member.userId}`).set('Authorization', `Bearer ${admin.token}`).send({ role: 'member' })).status, 403);
            /* owner row itself is untouchable through member management */
            assert.equal((await request(app).patch(`/api/groups/${gid}/members/${owner.userId}`).set('Authorization', `Bearer ${admin.token}`).send({ role: 'member' })).status, 403);
            assert.equal((await request(app).delete(`/api/groups/${gid}/members/${owner.userId}`).set('Authorization', `Bearer ${admin.token}`)).status, 403);
        });
        it('member removal works for authorized users; owner cannot be removed; removed user loses access', async () => {
            const owner = await registerAndGetToken();
            const admin = await registerAndGetToken();
            const member = await registerAndGetToken();
            const gid = (await request(app).post('/api/groups').set('Authorization', `Bearer ${owner.token}`).send({ name: 'گروه حذف' })).body.group.id;
            const { GroupMembership } = await import('../models/GroupMembership.js');
            await GroupMembership.create({ groupId: gid, userId: admin.userId, role: 'admin', status: 'active', joinedAt: new Date() });
            await GroupMembership.create({ groupId: gid, userId: member.userId, role: 'member', status: 'active', joinedAt: new Date() });
            /* member cannot remove anyone */
            assert.equal((await request(app).delete(`/api/groups/${gid}/members/${admin.userId}`).set('Authorization', `Bearer ${member.token}`)).status, 403);
            /* admin removes member: OK */
            assert.equal((await request(app).delete(`/api/groups/${gid}/members/${member.userId}`).set('Authorization', `Bearer ${admin.token}`)).status, 200);
            const m = await GroupMembership.findOne({ groupId: gid, userId: member.userId });
            assert.equal(m.status, 'removed');
            /* removed member cannot re-read the group */
            assert.equal((await request(app).get(`/api/groups/${gid}`).set('Authorization', `Bearer ${member.token}`)).status, 403);
            /* owner cannot be removed even by owner (route blocks owner target) */
            assert.equal((await request(app).delete(`/api/groups/${gid}/members/${owner.userId}`).set('Authorization', `Bearer ${owner.token}`)).status, 403);
        });
    });
    /* ── DATA ───────────────────────────────────────────────────────────── */
    describe('DATA', () => {
        it('duplicate active membership for the same group is prevented (unique index)', async () => {
            const owner = await registerAndGetToken();
            const gid = (await request(app).post('/api/groups').set('Authorization', `Bearer ${owner.token}`).send({ name: 'گروه یگانه' })).body.group.id;
            const { GroupMembership } = await import('../models/GroupMembership.js');
            await assert.rejects(() => GroupMembership.create({ groupId: gid, userId: owner.userId, role: 'member', status: 'active' }), (err) => err.code === 11000);
        });
        it('group deletion (owner-only) removes memberships; admin deletion denied', async () => {
            const owner = await registerAndGetToken();
            const admin = await registerAndGetToken();
            const gid = (await request(app).post('/api/groups').set('Authorization', `Bearer ${owner.token}`).send({ name: 'گروه حذف‌شدنی' })).body.group.id;
            const { GroupMembership } = await import('../models/GroupMembership.js');
            await GroupMembership.create({ groupId: gid, userId: admin.userId, role: 'admin', status: 'active', joinedAt: new Date() });
            assert.equal((await request(app).delete(`/api/groups/${gid}`).set('Authorization', `Bearer ${admin.token}`)).status, 403);
            assert.equal((await request(app).delete(`/api/groups/${gid}`).set('Authorization', `Bearer ${owner.token}`)).status, 200);
            const left = await GroupMembership.find({ groupId: gid });
            assert.equal(left.length, 0);
        });
        it('group and membership remain consistent after create (no ownerless group)', async () => {
            const { Group } = await import('../models/Group.js');
            const { GroupMembership } = await import('../models/GroupMembership.js');
            const groups = await Group.find().lean();
            for (const g of groups) {
                const om = await GroupMembership.findOne({ groupId: g._id, role: 'owner', status: 'active' });
                assert.ok(om, `group ${String(g._id)} has no owner membership`);
            }
        });
    });
    /* ── INVITATIONS (دعوت، لینک دعوت، جوین) ──────────────────────────── */
    describe('INVITATIONS', () => {
        async function createGroupWithOwner(name = 'گروه دعوت') {
            const owner = await registerAndGetToken();
            const created = await request(app)
                .post('/api/groups')
                .set('Authorization', `Bearer ${owner.token}`)
                .send({ name });
            assert.equal(created.status, 201);
            return { owner, gid: created.body.group.id };
        }
        it('member mints an invite link; stranger previews then joins via the link', async () => {
            const { owner, gid } = await createGroupWithOwner('گروه لینک');
            const stranger = await registerAndGetToken();
            const created = await request(app)
                .post(`/api/groups/${gid}/invites`)
                .set('Authorization', `Bearer ${owner.token}`)
                .send({});
            assert.equal(created.status, 201);
            const token = created.body.invite.token;
            assert.ok(token.length >= 12, 'token must carry real entropy');
            const preview = await request(app).get(`/api/groups/join/${token}`).set('Authorization', `Bearer ${stranger.token}`);
            assert.equal(preview.status, 200);
            assert.equal(preview.body.preview.group.name, 'گروه لینک');
            assert.equal(preview.body.preview.alreadyMember, false);
            const join = await request(app).post(`/api/groups/join/${token}`).set('Authorization', `Bearer ${stranger.token}`);
            assert.equal(join.status, 200);
            assert.equal(join.body.alreadyMember, false);
            assert.equal(join.body.group.myRole, 'member');
            assert.equal(join.body.group.memberCount, 2);
            /* second join through the same link is a gentle no-op */
            const again = await request(app).post(`/api/groups/join/${token}`).set('Authorization', `Bearer ${stranger.token}`);
            assert.equal(again.status, 200);
            assert.equal(again.body.alreadyMember, true);
            /* the app is auth-gated: anonymous preview/join is refused */
            assert.equal((await request(app).get(`/api/groups/join/${token}`)).status, 401);
        });
        it('exhausted / revoked / expired / unknown links are refused', async () => {
            const { owner, gid } = await createGroupWithOwner('گروه لینک‌های بد');
            const u1 = await registerAndGetToken();
            const u2 = await registerAndGetToken();
            /* exhausted: maxUses=1 lets exactly one join */
            const capped = (await request(app)
                .post(`/api/groups/${gid}/invites`)
                .set('Authorization', `Bearer ${owner.token}`)
                .send({ maxUses: 1 })).body.invite;
            assert.equal((await request(app).post(`/api/groups/join/${capped.token}`).set('Authorization', `Bearer ${u1.token}`)).status, 200);
            assert.equal((await request(app).post(`/api/groups/join/${capped.token}`).set('Authorization', `Bearer ${u2.token}`)).status, 410);
            /* revoked */
            const revokable = (await request(app).post(`/api/groups/${gid}/invites`).set('Authorization', `Bearer ${owner.token}`).send({})).body.invite;
            assert.equal((await request(app).delete(`/api/groups/${gid}/invites/${revokable.id}`).set('Authorization', `Bearer ${owner.token}`)).status, 200);
            assert.equal((await request(app).post(`/api/groups/join/${revokable.token}`).set('Authorization', `Bearer ${u2.token}`)).status, 410);
            /* expired: mint a row with a past expiry directly */
            const { GroupInvite } = await import('../models/GroupInvite.js');
            const expired = await GroupInvite.create({
                groupId: gid,
                token: 'expired-token-1234567890',
                createdBy: owner.userId,
                expiresAt: new Date(Date.now() - 1000),
            });
            assert.equal((await request(app).post(`/api/groups/join/${expired.token}`).set('Authorization', `Bearer ${u2.token}`)).status, 410);
            /* unknown token */
            assert.equal((await request(app).post(`/api/groups/join/never-existed-123456`).set('Authorization', `Bearer ${u2.token}`)).status, 404);
        });
        it('plain members only see/revoke their OWN links; owner/admins see all', async () => {
            const { owner, gid } = await createGroupWithOwner('گروه دید لینک‌ها');
            const member = await registerAndGetToken();
            const { GroupMembership } = await import('../models/GroupMembership.js');
            await GroupMembership.create({ groupId: gid, userId: member.userId, role: 'member', status: 'active', joinedAt: new Date() });
            const ownerLink = (await request(app).post(`/api/groups/${gid}/invites`).set('Authorization', `Bearer ${owner.token}`).send({})).body.invite;
            const memberLink = (await request(app).post(`/api/groups/${gid}/invites`).set('Authorization', `Bearer ${member.token}`).send({})).body.invite;
            const asMember = await request(app).get(`/api/groups/${gid}/invites`).set('Authorization', `Bearer ${member.token}`);
            assert.equal(asMember.status, 200);
            assert.deepEqual(asMember.body.invites.map((i) => i.id), [memberLink.id], 'a plain member must not see links created by others');
            /* member cannot revoke the owner's link */
            assert.equal((await request(app).delete(`/api/groups/${gid}/invites/${ownerLink.id}`).set('Authorization', `Bearer ${member.token}`)).status, 403);
            const asOwner = await request(app).get(`/api/groups/${gid}/invites`).set('Authorization', `Bearer ${owner.token}`);
            assert.equal(asOwner.body.invites.length, 2, 'the owner sees every link');
            /* a stranger cannot list (or mint) */
            const stranger = await registerAndGetToken();
            assert.equal((await request(app).get(`/api/groups/${gid}/invites`).set('Authorization', `Bearer ${stranger.token}`)).status, 403);
            assert.equal((await request(app).post(`/api/groups/${gid}/invites`).set('Authorization', `Bearer ${stranger.token}`).send({})).status, 403);
        });
        it('direct invite by @username: pending → accept activates; decline removes', async () => {
            const { owner, gid } = await createGroupWithOwner('گروه دعوت با آیدی');
            const invitee = await registerAndGetToken(undefined, 'دعوت‌شده', 'invitee_01');
            /* the handle is matched case-insensitively */
            const inv = await request(app)
                .post(`/api/groups/${gid}/invites/direct`)
                .set('Authorization', `Bearer ${owner.token}`)
                .send({ username: 'INVITEE_01' });
            assert.equal(inv.status, 200);
            assert.equal(inv.body.status, 'invited');
            /* the invitation shows up for the invitee */
            const mine = await request(app).get('/api/groups/invitations').set('Authorization', `Bearer ${invitee.token}`);
            assert.equal(mine.status, 200);
            assert.equal(mine.body.invitations.length, 1);
            assert.equal(mine.body.invitations[0].groupId, gid);
            assert.ok(mine.body.invitations[0].inviterName, 'the inviter identity is carried');
            /* not a member YET */
            assert.equal((await request(app).get(`/api/groups/${gid}`).set('Authorization', `Bearer ${invitee.token}`)).status, 403);
            const accept = await request(app).post(`/api/groups/${gid}/invitations/accept`).set('Authorization', `Bearer ${invitee.token}`);
            assert.equal(accept.status, 200);
            assert.equal(accept.body.status, 'active');
            assert.equal((await request(app).get(`/api/groups/${gid}`).set('Authorization', `Bearer ${invitee.token}`)).status, 200);
            /* decline: row flips to removed, later accept is a clean 404 */
            const other = await registerAndGetToken(undefined, 'ردکننده', 'decliner_01');
            await request(app)
                .post(`/api/groups/${gid}/invites/direct`)
                .set('Authorization', `Bearer ${owner.token}`)
                .send({ username: 'decliner_01' });
            const decline = await request(app).post(`/api/groups/${gid}/invitations/decline`).set('Authorization', `Bearer ${other.token}`);
            assert.equal(decline.status, 200);
            assert.equal((await request(app).post(`/api/groups/${gid}/invitations/accept`).set('Authorization', `Bearer ${other.token}`)).status, 404);
            assert.equal((await request(app).get(`/api/groups/${gid}`).set('Authorization', `Bearer ${other.token}`)).status, 403);
            /* unknown username / invalid handle refused */
            assert.equal((await request(app).post(`/api/groups/${gid}/invites/direct`).set('Authorization', `Bearer ${owner.token}`).send({ username: 'no_such_user' })).status, 404);
            assert.equal((await request(app).post(`/api/groups/${gid}/invites/direct`).set('Authorization', `Bearer ${owner.token}`).send({ username: '' })).status, 400);
            /* re-inviting an ACTIVE member is idempotent info, not a mutation */
            const again = await request(app)
                .post(`/api/groups/${gid}/invites/direct`)
                .set('Authorization', `Bearer ${owner.token}`)
                .send({ username: 'invitee_01' });
            assert.equal(again.status, 200);
            assert.equal(again.body.status, 'already_member');
            /* self-invite is refused */
            const { User } = await import('../models/User.js');
            await User.updateOne({ _id: owner.userId }, { $set: { username: 'group_owner_01' } });
            assert.equal((await request(app).post(`/api/groups/${gid}/invites/direct`).set('Authorization', `Bearer ${owner.token}`).send({ username: 'group_owner_01' })).status, 400);
        });
        it('open join: only when joinPolicy is open; suspended members cannot slip in', async () => {
            const { owner, gid } = await createGroupWithOwner('گروه آزاد');
            const stranger = await registerAndGetToken();
            /* default policy is invite-only */
            assert.equal((await request(app).post(`/api/groups/${gid}/join`).set('Authorization', `Bearer ${stranger.token}`)).status, 403);
            /* owner opens the group → self-join works */
            assert.equal((await request(app).patch(`/api/groups/${gid}`).set('Authorization', `Bearer ${owner.token}`).send({ joinPolicy: 'open' })).status, 200);
            const join = await request(app).post(`/api/groups/${gid}/join`).set('Authorization', `Bearer ${stranger.token}`);
            assert.equal(join.status, 200);
            assert.equal(join.body.group.myRole, 'member');
            /* suspended member is refused even with a VALID link */
            const susp = await registerAndGetToken();
            const link = (await request(app).post(`/api/groups/${gid}/invites`).set('Authorization', `Bearer ${owner.token}`).send({})).body.invite;
            const { GroupMembership } = await import('../models/GroupMembership.js');
            await GroupMembership.create({ groupId: gid, userId: susp.userId, role: 'member', status: 'suspended' });
            assert.equal((await request(app).post(`/api/groups/join/${link.token}`).set('Authorization', `Bearer ${susp.token}`)).status, 403);
            assert.equal((await request(app).post(`/api/groups/${gid}/join`).set('Authorization', `Bearer ${susp.token}`)).status, 403);
        });
    });
});
