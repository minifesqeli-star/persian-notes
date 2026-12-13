/**
 * Admin surface — user + resource management for the site operator.
 *
 * EVERY route here is gated by requireAuth + requireAdmin (mounted once
 * below); the client's admin page is only a view over this API and never the
 * authority. Reads are paginated and bounded; destructive actions are
 * explicit single-item calls (the UI confirms them) and cascade through the
 * SAME collections the normal delete paths use, so no rows are left pointing
 * at a deleted user/group/note.
 */
import { Router } from 'express';
import { z } from 'zod';
import { Types } from 'mongoose';
import { User } from '../models/User.js';
import { Note } from '../models/Note.js';
import { Subject } from '../models/Subject.js';
import { Tag } from '../models/Tag.js';
import { Template } from '../models/Template.js';
import { Version } from '../models/Version.js';
import { Settings } from '../models/Settings.js';
import { Notification } from '../models/Notification.js';
import { Group } from '../models/Group.js';
import { GroupMembership } from '../models/GroupMembership.js';
import { GroupInvite } from '../models/GroupInvite.js';
import { StoreOrder } from '../models/StoreOrder.js';
import { Coupon } from '../models/Coupon.js';
import { grantProducts, productsOfOrder, toOrderView, } from '../services/store/entitlements.js';
import { requireAuth, requireAdmin } from '../middleware/auth.js';
import { asyncHandler, ApiError } from '../middleware/error.js';
const router = Router();
router.use(requireAuth, requireAdmin);
const DEFAULT_LIMIT = 20;
const MAX_LIMIT = 50;
const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
/** query paging — clamped so a hand-written ?limit=100000 cannot scan the DB */
function pageArgs(req) {
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(MAX_LIMIT, Math.max(5, Number(req.query.limit) || DEFAULT_LIMIT));
    return { page, limit, skip: (page - 1) * limit };
}
/** user search — escaped, so a `(` in the query cannot throw a RegExp error */
function searchRegex(raw) {
    const q = String(raw ?? '').trim().slice(0, 80);
    if (!q)
        return null;
    return new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
}
/** approximate document size in characters (the same metric the stats card
 *  reports — labelled «تقریبی» in the UI, never presented as real disk usage) */
const SIZE_EXPR = {
    $add: [
        { $strLenCP: { $ifNull: ['$plainText', ''] } },
        { $strLenCP: { $ifNull: ['$html', ''] } },
    ],
};
const oid = (id) => new Types.ObjectId(id);
/* ── overview ─────────────────────────────────────────────────────────── */
router.get('/overview', asyncHandler(async (_req, res) => {
    const weekAgo = new Date(Date.now() - WEEK_MS);
    const [users, blockedUsers, admins, newUsers, activeUsers, notes, trashedNotes, groupNotes, groups, memberships, invites, templates, builtinTemplates, subjects, tags, versions, notifications,] = await Promise.all([
        User.countDocuments({}),
        User.countDocuments({ blocked: true }),
        User.countDocuments({ role: 'admin' }),
        User.countDocuments({ createdAt: { $gte: weekAgo } }),
        User.countDocuments({ lastLoginAt: { $gte: weekAgo } }),
        Note.countDocuments({}),
        Note.countDocuments({ trashed: true }),
        Note.countDocuments({ groupId: { $ne: null } }),
        Group.countDocuments({}),
        GroupMembership.countDocuments({ status: 'active' }),
        GroupInvite.countDocuments({ revoked: false }),
        Template.countDocuments({}),
        Template.countDocuments({ isUserTemplate: false }),
        Subject.countDocuments({}),
        Tag.countDocuments({}),
        Version.countDocuments({}),
        Notification.countDocuments({}),
    ]);
    /* ONE aggregate for the whole corpus — no per-document fetches */
    const [sizeAgg] = await Note.aggregate([
        { $group: { _id: null, bytes: { $sum: SIZE_EXPR } } },
    ]);
    const [recentUsers, recentNotes] = await Promise.all([
        User.find({}).sort({ createdAt: -1 }).limit(8).select('name email username avatar role blocked createdAt lastLoginAt').lean(),
        Note.find({}).sort({ updatedAt: -1 }).limit(8).select('title userId groupId trashed wordCount updatedAt').lean(),
    ]);
    const owners = await User.find({ _id: { $in: recentNotes.map((n) => n.userId) } })
        .select('name email username')
        .lean();
    const ownerById = new Map(owners.map((u) => [String(u._id), u]));
    res.json({
        stats: {
            users: { total: users, blocked: blockedUsers, admins, newThisWeek: newUsers, activeThisWeek: activeUsers },
            notes: { total: notes, trashed: trashedNotes, group: groupNotes },
            groups: { total: groups, activeMembers: memberships, activeInvites: invites },
            templates: { total: templates, builtin: builtinTemplates, user: templates - builtinTemplates },
            subjects,
            tags,
            versions,
            notifications,
            /* characters across html + plainText — a stable, cheap estimate */
            contentChars: sizeAgg?.bytes ?? 0,
        },
        recentUsers: recentUsers.map((u) => ({
            id: String(u._id),
            name: u.name,
            email: u.email,
            username: u.username ?? null,
            role: u.role ?? 'user',
            blocked: Boolean(u.blocked),
            createdAt: u.createdAt,
            lastLoginAt: u.lastLoginAt ?? null,
        })),
        recentNotes: recentNotes.map((n) => ({
            id: String(n._id),
            title: n.title,
            owner: ownerById.get(String(n.userId))?.name ?? '—',
            trashed: Boolean(n.trashed),
            group: Boolean(n.groupId),
            wordCount: n.wordCount ?? 0,
            updatedAt: n.updatedAt,
        })),
    });
}));
/* ── users ────────────────────────────────────────────────────────────── */
router.get('/users', asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageArgs(req);
    const re = searchRegex(req.query.q);
    const role = req.query.role === 'admin' || req.query.role === 'user' ? req.query.role : null;
    const status = req.query.status === 'blocked' || req.query.status === 'active' ? req.query.status : null;
    const filter = {};
    if (re)
        filter.$or = [{ name: re }, { email: re }, { username: re }];
    if (role)
        filter.role = role;
    if (status)
        filter.blocked = status === 'blocked';
    const [total, rows] = await Promise.all([
        User.countDocuments(filter),
        User.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select('name email username avatar role blocked tokenVersion createdAt lastLoginAt')
            .lean(),
    ]);
    const ids = rows.map((u) => u._id);
    const [noteCounts, groupCounts] = await Promise.all([
        Note.aggregate([
            { $match: { userId: { $in: ids } } },
            { $group: { _id: '$userId', notes: { $sum: 1 }, bytes: { $sum: SIZE_EXPR } } },
        ]),
        Group.aggregate([
            { $match: { ownerId: { $in: ids } } },
            { $group: { _id: '$ownerId', groups: { $sum: 1 } } },
        ]),
    ]);
    const noteById = new Map(noteCounts.map((c) => [String(c._id), c]));
    const groupById = new Map(groupCounts.map((c) => [String(c._id), c.groups]));
    res.json({
        users: rows.map((u) => ({
            id: String(u._id),
            name: u.name,
            email: u.email,
            username: u.username ?? null,
            avatar: u.avatar ?? null,
            role: u.role ?? 'user',
            blocked: Boolean(u.blocked),
            createdAt: u.createdAt,
            lastLoginAt: u.lastLoginAt ?? null,
            notes: noteById.get(String(u._id))?.notes ?? 0,
            contentChars: noteById.get(String(u._id))?.bytes ?? 0,
            ownedGroups: groupById.get(String(u._id)) ?? 0,
        })),
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
    });
}));
const updateUserSchema = z
    .object({
    name: z.string().trim().min(2, 'نام باید حداقل ۲ حرف باشد').max(80).optional(),
    role: z.enum(['user', 'admin']).optional(),
    blocked: z.boolean().optional(),
})
    .refine((d) => Object.keys(d).length > 0, { message: 'تغییری ارسال نشده است.' });
/** a role change or block must never leave the site with zero admins */
async function assertNotLastAdmin(targetId, message) {
    const target = await User.findById(targetId).select('role');
    if (!target)
        throw new ApiError(404, 'کاربر یافت نشد.');
    if (target.role !== 'admin')
        return target;
    const admins = await User.countDocuments({ role: 'admin' });
    if (admins <= 1)
        throw new ApiError(400, message);
    return target;
}
router.patch('/users/:id', asyncHandler(async (req, res) => {
    const me = req.user;
    const id = String(req.params.id);
    const data = updateUserSchema.parse(req.body);
    if (id === me.id && (data.role === 'user' || data.blocked === true)) {
        throw new ApiError(400, 'نمی‌توانید دسترسی خودتان را حذف یا حساب خودتان را مسدود کنید.');
    }
    const user = await User.findById(id);
    if (!user)
        throw new ApiError(404, 'کاربر یافت نشد.');
    if ((data.role === 'user' && user.role === 'admin') || data.blocked === true) {
        await assertNotLastAdmin(id, 'این تنها مدیر باقی‌مانده است؛ ابتدا مدیر دیگری تعیین کنید.');
    }
    /* any access change kills existing sessions: a blocked user is kicked out
       immediately, and a promoted/demoted user's client re-reads its role */
    const accessChanged = (data.role !== undefined && data.role !== user.role) ||
        (data.blocked !== undefined && data.blocked !== user.blocked);
    if (data.name !== undefined)
        user.name = data.name;
    if (data.role !== undefined)
        user.role = data.role;
    if (data.blocked !== undefined)
        user.blocked = data.blocked;
    if (accessChanged)
        user.tokenVersion += 1;
    await user.save();
    res.json({
        user: {
            id: String(user._id),
            name: user.name,
            email: user.email,
            username: user.username ?? null,
            role: user.role,
            blocked: user.blocked,
            createdAt: user.createdAt,
            lastLoginAt: user.lastLoginAt ?? null,
            sessionsRevoked: accessChanged,
        },
    });
}));
/** «خروج از همه دستگاه‌ها» — bump tokenVersion; every issued token dies */
router.post('/users/:id/revoke-sessions', asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (id === req.user.id)
        throw new ApiError(400, 'برای خروج از حساب خودتان از دکمه خروج استفاده کنید.');
    const user = await User.findById(id);
    if (!user)
        throw new ApiError(404, 'کاربر یافت نشد.');
    user.tokenVersion += 1;
    await user.save();
    res.json({ ok: true });
}));
router.delete('/users/:id', asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (id === req.user.id)
        throw new ApiError(400, 'حساب خودتان را نمی‌توانید حذف کنید.');
    /* deleting the last admin would lock the panel forever */
    await assertNotLastAdmin(id, 'این تنها مدیر باقی‌مانده است و قابل حذف نیست.');
    const user = await User.findById(id);
    if (!user)
        throw new ApiError(404, 'کاربر یافت نشد.');
    const [ownNotes, ownedGroups] = await Promise.all([
        Note.find({ userId: oid(id) }).select('_id').lean(),
        Group.find({ ownerId: oid(id) }).select('_id').lean(),
    ]);
    const noteIds = ownNotes.map((n) => n._id);
    const groupIds = ownedGroups.map((g) => g._id);
    const groupNotes = groupIds.length
        ? await Note.find({ groupId: { $in: groupIds } }).select('_id').lean()
        : [];
    const allNoteIds = [...noteIds, ...groupNotes.map((n) => n._id)];
    /* cascade in ONE parallel batch — same collections the normal paths use */
    await Promise.all([
        Note.deleteMany({ $or: [{ userId: oid(id) }, { groupId: { $in: groupIds } }] }),
        Version.deleteMany({ $or: [{ userId: oid(id) }, { noteId: { $in: allNoteIds } }] }),
        Subject.deleteMany({ userId: oid(id) }),
        Tag.deleteMany({ userId: oid(id) }),
        Settings.deleteMany({ userId: oid(id) }),
        Notification.deleteMany({ userId: oid(id) }),
        GroupMembership.deleteMany({ $or: [{ userId: oid(id) }, { groupId: { $in: groupIds } }] }),
        GroupInvite.deleteMany({ $or: [{ createdBy: oid(id) }, { groupId: { $in: groupIds } }] }),
        Group.deleteMany({ _id: { $in: groupIds } }),
    ]);
    await User.deleteOne({ _id: id });
    res.json({ ok: true, removed: { notes: allNoteIds.length, groups: groupIds.length } });
}));
/* ── notes (resources) ────────────────────────────────────────────────── */
router.get('/notes', asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageArgs(req);
    const re = searchRegex(req.query.q);
    const filter = {};
    if (re)
        filter.title = re;
    if (req.query.trashed === 'true')
        filter.trashed = true;
    if (req.query.trashed === 'false')
        filter.trashed = false;
    if (req.query.groupId === 'none')
        filter.groupId = null;
    const [total, notes] = await Promise.all([
        Note.countDocuments(filter),
        Note.find(filter)
            .sort({ updatedAt: -1 })
            .skip(skip)
            .limit(limit)
            .select('title userId groupId trashed wordCount createdAt updatedAt plainText html')
            .lean(),
    ]);
    const owners = await User.find({ _id: { $in: notes.map((n) => n.userId) } })
        .select('name email username')
        .lean();
    const ownerById = new Map(owners.map((u) => [String(u._id), u]));
    const groups = await Group.find({ _id: { $in: notes.map((n) => n.groupId).filter(Boolean) } })
        .select('name')
        .lean();
    const groupById = new Map(groups.map((g) => [String(g._id), g.name]));
    res.json({
        notes: notes.map((n) => {
            const owner = ownerById.get(String(n.userId));
            return {
                id: String(n._id),
                title: n.title,
                ownerId: String(n.userId),
                owner: owner?.name ?? '—',
                ownerEmail: owner?.email ?? '',
                group: n.groupId ? groupById.get(String(n.groupId)) ?? 'گروه حذف‌شده' : null,
                trashed: Boolean(n.trashed),
                wordCount: n.wordCount ?? 0,
                chars: (n.plainText?.length ?? 0) + (n.html?.length ?? 0),
                createdAt: n.createdAt,
                updatedAt: n.updatedAt,
            };
        }),
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
    });
}));
router.post('/notes/:id/restore', asyncHandler(async (req, res) => {
    const note = await Note.findByIdAndUpdate(String(req.params.id), { $set: { trashed: false, trashedAt: null }, $inc: { revision: 1 } }, { new: true }).select('title');
    if (!note)
        throw new ApiError(404, 'جزوه پیدا نشد.');
    res.json({ ok: true, title: note.title });
}));
router.delete('/notes/:id', asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const note = await Note.findByIdAndDelete(id).select('title');
    if (!note)
        throw new ApiError(404, 'جزوه پیدا نشد.');
    await Version.deleteMany({ noteId: oid(id) });
    res.json({ ok: true, title: note.title });
}));
/** «پاک‌سازی سطل زباله» — hard-delete every trashed note across the site */
router.post('/notes/purge-trash', asyncHandler(async (_req, res) => {
    const trashed = await Note.find({ trashed: true }).select('_id').lean();
    if (!trashed.length) {
        res.json({ ok: true, removed: 0 });
        return;
    }
    const ids = trashed.map((n) => n._id);
    await Promise.all([
        Note.deleteMany({ _id: { $in: ids } }),
        Version.deleteMany({ noteId: { $in: ids } }),
    ]);
    res.json({ ok: true, removed: ids.length });
}));
/* ── groups ───────────────────────────────────────────────────────────── */
router.get('/groups', asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageArgs(req);
    const re = searchRegex(req.query.q);
    const filter = re ? { name: re } : {};
    const [total, groups] = await Promise.all([
        Group.countDocuments(filter),
        Group.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select('name description ownerId accentColor createdAt updatedAt')
            .lean(),
    ]);
    const ids = groups.map((g) => g._id);
    const [owners, memberCounts, noteCounts] = await Promise.all([
        User.find({ _id: { $in: groups.map((g) => g.ownerId) } }).select('name email').lean(),
        GroupMembership.aggregate([
            { $match: { groupId: { $in: ids }, status: 'active' } },
            { $group: { _id: '$groupId', members: { $sum: 1 } } },
        ]),
        Note.aggregate([
            { $match: { groupId: { $in: ids } } },
            { $group: { _id: '$groupId', notes: { $sum: 1 } } },
        ]),
    ]);
    const ownerById = new Map(owners.map((u) => [String(u._id), u]));
    const memberById = new Map(memberCounts.map((c) => [String(c._id), c.members]));
    const noteById = new Map(noteCounts.map((c) => [String(c._id), c.notes]));
    res.json({
        groups: groups.map((g) => ({
            id: String(g._id),
            name: g.name,
            description: g.description ?? '',
            owner: ownerById.get(String(g.ownerId))?.name ?? '—',
            ownerEmail: ownerById.get(String(g.ownerId))?.email ?? '',
            members: memberById.get(String(g._id)) ?? 0,
            notes: noteById.get(String(g._id)) ?? 0,
            createdAt: g.createdAt,
            updatedAt: g.updatedAt,
        })),
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
    });
}));
router.delete('/groups/:id', asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const group = await Group.findById(id).select('name');
    if (!group)
        throw new ApiError(404, 'گروه پیدا نشد.');
    const notes = await Note.find({ groupId: oid(id) }).select('_id').lean();
    const noteIds = notes.map((n) => n._id);
    await Promise.all([
        Note.deleteMany({ _id: { $in: noteIds } }),
        Version.deleteMany({ noteId: { $in: noteIds } }),
        GroupMembership.deleteMany({ groupId: oid(id) }),
        GroupInvite.deleteMany({ groupId: oid(id) }),
        Group.deleteOne({ _id: oid(id) }),
    ]);
    res.json({ ok: true, name: group.name, removedNotes: noteIds.length });
}));
/* ── templates (فروشگاه) ──────────────────────────────────────────────── */
router.get('/templates', asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageArgs(req);
    const re = searchRegex(req.query.q);
    const filter = re ? { name: re } : {};
    const [total, templates] = await Promise.all([
        Template.countDocuments(filter),
        Template.find(filter)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .select('name description category key userId isUserTemplate createdAt')
            .lean(),
    ]);
    const owners = await User.find({ _id: { $in: templates.map((t) => t.userId).filter(Boolean) } })
        .select('name email')
        .lean();
    const ownerById = new Map(owners.map((u) => [String(u._id), u]));
    res.json({
        templates: templates.map((t) => ({
            id: String(t._id),
            name: t.name,
            description: t.description ?? '',
            category: t.category ?? 'عمومی',
            key: t.key ?? null,
            builtin: !t.isUserTemplate,
            owner: t.userId ? ownerById.get(String(t.userId))?.name ?? '—' : null,
            createdAt: t.createdAt,
        })),
        total,
        page,
        pages: Math.max(1, Math.ceil(total / limit)),
    });
}));
router.delete('/templates/:id', asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    const tpl = await Template.findById(id).select('name isUserTemplate');
    if (!tpl)
        throw new ApiError(404, 'قالب پیدا نشد.');
    /* built-ins are seeded code-adjacent content: re-seeding would resurrect
       them on the next boot, so deleting them is a no-op lie */
    if (!tpl.isUserTemplate)
        throw new ApiError(400, 'قالب‌های پیش‌فرض قابل حذف نیستند.');
    await Template.deleteOne({ _id: oid(id) });
    res.json({ ok: true, name: tpl.name });
}));
/* ── store purchase requests (درخواست خرید) ────────────────────────────
   Checkout stores a request with status «pending». Until an admin approves
   it here, NOTHING is granted; approving grants the assets server-side and
   rejecting cancels the request. Both actions are single, reviewed calls. */
router.get('/store-requests', asyncHandler(async (req, res) => {
    const { page, limit, skip } = pageArgs(req);
    const view = String(req.query.status ?? 'pending');
    const status = view === 'all' ? null : view === 'paid' ? 'paid' : view === 'cancelled' ? 'cancelled' : 'pending';
    const filter = status ? { status } : {};
    const [total, pending, orders] = await Promise.all([
        StoreOrder.countDocuments(filter),
        StoreOrder.countDocuments({ status: 'pending' }),
        StoreOrder.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    ]);
    const users = await User.find({ _id: { $in: orders.map((order) => order.userId) } })
        .select('name email username')
        .lean();
    const userById = new Map(users.map((u) => [String(u._id), u]));
    res.json({
        requests: orders.map((order) => {
            const owner = userById.get(String(order.userId));
            return {
                ...toOrderView(order),
                user: {
                    id: String(order.userId),
                    name: owner?.name ?? '—',
                    email: owner?.email ?? '—',
                    username: owner?.username ?? null,
                },
                paymentRef: order.paymentRef ?? null,
                reviewedAt: order.reviewedAt ?? null,
                reviewNote: order.reviewNote ?? null,
            };
        }),
        total,
        pending,
        pages: Math.max(1, Math.ceil(total / limit)),
    });
}));
router.post('/store-requests/:id/approve', asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (!Types.ObjectId.isValid(id))
        throw new ApiError(400, 'شناسهٔ درخواست معتبر نیست.');
    const order = await StoreOrder.findById(id);
    if (!order)
        throw new ApiError(404, 'درخواست خرید پیدا نشد.');
    if (order.status !== 'pending') {
        throw new ApiError(409, 'این درخواست قبلاً بررسی شده است.');
    }
    order.status = 'paid';
    order.paymentRef = `admin:${req.user.id}`;
    order.reviewedBy = oid(req.user.id);
    order.reviewedAt = new Date();
    order.reviewNote =
        typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) || null : null;
    await order.save();
    await grantProducts(String(order.userId), order._id, await productsOfOrder(order));
    if (order.couponCode) {
        await Coupon.updateOne({ code: order.couponCode }, { $inc: { usedCount: 1 } });
    }
    res.json({ ok: true, request: toOrderView(order) });
}));
router.post('/store-requests/:id/reject', asyncHandler(async (req, res) => {
    const id = String(req.params.id);
    if (!Types.ObjectId.isValid(id))
        throw new ApiError(400, 'شناسهٔ درخواست معتبر نیست.');
    const order = await StoreOrder.findById(id);
    if (!order)
        throw new ApiError(404, 'درخواست خرید پیدا نشد.');
    if (order.status !== 'pending') {
        throw new ApiError(409, 'این درخواست قبلاً بررسی شده است.');
    }
    order.status = 'cancelled';
    order.reviewedBy = oid(req.user.id);
    order.reviewedAt = new Date();
    order.reviewNote =
        typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 500) || null : null;
    await order.save();
    res.json({ ok: true, request: toOrderView(order) });
}));
export default router;
