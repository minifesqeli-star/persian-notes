/**
 * Billing surface tests — node:test + in-memory MongoDB.
 * Run:  npm run test:billing -w server
 *
 * These are the invariants the subscription section is built on. Each test
 * names the production bug it locks down:
 *   1. an order alone never activates a subscription (no free plans)
 *   2. activation is idempotent (duplicate callbacks / admin retries)
 *   3. renewal extends endDate and never moves startDate
 *   4. cancel keeps access until the paid period ends
 *   5. coupons are validated server-side, per user, per plan, never negative
 *   6. wallet spends are atomic (no lost update / negative balance)
 *   7. entitlements come from one service (free plan limits included)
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
delete process.env.PORT;
process.env.ALLOW_DB_FALLBACK = 'false';
process.env.SEED_ON_START = 'false';
process.env.ADMIN_EMAILS = 'billing-boss@t.local';
/* production default: nothing activates without a confirmed payment */
process.env.PAYMENT_MODE = 'manual';
const envDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
for (const candidate of [path.join(envDir, '.env'), path.join(envDir, '..', '.env')]) {
    if (existsSync(candidate))
        dotenv.config({ path: candidate, override: true });
}
/* admin.test.mts style: the isolated env must win over any .env on disk */
process.env.PAYMENT_MODE = 'manual';
process.env.ADMIN_EMAILS = 'billing-boss@t.local';
async function buildApp() {
    const { errorHandler, notFound } = await import('../middleware/error.js');
    const authRoutes = (await import('../routes/auth.js')).default;
    const subscriptionRoutes = (await import('../routes/subscription.js')).default;
    const coinRoutes = (await import('../routes/coins.js')).default;
    const apiUsageRoutes = (await import('../routes/apiUsage.js')).default;
    const billingAdminRoutes = (await import('../routes/billingAdmin.js')).default;
    const app = express();
    app.use(express.json({ limit: '20mb' }));
    app.get('/api/health', (_req, res) => res.json({ ok: true }));
    app.use('/api/auth', authRoutes);
    app.use('/api/subscription', subscriptionRoutes);
    app.use('/api/coins', coinRoutes);
    app.use('/api/api-usage', apiUsageRoutes);
    app.use('/api/admin/billing', billingAdminRoutes);
    app.use('/api', notFound);
    app.use(errorHandler);
    return app;
}
let mongo;
let app;
let Plan;
let Subscription;
let CoinWallet;
let CoinTransaction;
let Coupon;
let PaymentOrder;
let billing;
let seq = 0;
async function register(fixedEmail) {
    const email = fixedEmail ?? `b${++seq}@t.local`;
    const res = await request(app).post('/api/auth/register').send({ name: 'کاربر اشتراک', email, password: 'test12345678' });
    assert.equal(res.status, 201, `register failed: ${JSON.stringify(res.body)}`);
    return { token: res.body.token, userId: res.body.user.id, email };
}
async function login(email) {
    const res = await request(app).post('/api/auth/login').send({ email, password: 'test12345678' });
    assert.equal(res.status, 200, JSON.stringify(res.body));
    return res.body.token;
}
const auth = (token) => ({ Authorization: `Bearer ${token}` });
describe('Billing: orders, activation, coupons, wallet', () => {
    before(async () => {
        mongo = await MongoMemoryServer.create();
        await mongoose.connect(mongo.getUri('billing-test'));
        app = await buildApp();
        Plan = (await import('../models/Plan.js')).Plan;
        Subscription = (await import('../models/Subscription.js')).Subscription;
        CoinWallet = (await import('../models/CoinWallet.js')).CoinWallet;
        CoinTransaction = (await import('../models/CoinTransaction.js')).CoinTransaction;
        Coupon = (await import('../models/Coupon.js')).Coupon;
        PaymentOrder = (await import('../models/PaymentOrder.js')).PaymentOrder;
        billing = await import('../services/billing/orders.js');
        /* the bootstrap admin must EXIST as an account before it can log in
           (ADMIN_EMAILS promotes it to role:admin on its first admin call) */
        await register('billing-boss@t.local');
        await Plan.create([
            { name: 'رایگان', slug: 'free', priceTomans: 0, interval: 'monthly', initialCoins: 0, monthlyApiTokens: 1000, features: ['یادداشت'], active: true, sortOrder: 0 },
            { name: 'برنزی', slug: 'bronze', priceTomans: 49000, interval: 'monthly', initialCoins: 100, monthlyApiTokens: 50000, features: ['AI'], active: true, sortOrder: 1 },
            { name: 'طلایی', slug: 'gold', priceTomans: 399000, interval: 'yearly', initialCoins: 2000, monthlyApiTokens: 1000000, features: ['AI', 'گروه'], active: true, sortOrder: 2 },
        ]);
    });
    after(async () => {
        await mongoose.disconnect();
        if (mongo)
            await mongo.stop();
    });
    /* ── 1. no free activation ───────────────────────────────────────────── */
    it('creates a PENDING order and does not grant the plan before payment', async () => {
        const { token, userId } = await register();
        const res = await request(app)
            .post('/api/subscription/orders')
            .set(auth(token))
            .send({ planSlug: 'bronze' });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        assert.equal(res.body.order.status, 'pending');
        assert.equal(res.body.order.payableAmount, 49000);
        assert.equal(res.body.activated, false);
        const sub = await Subscription.findOne({ userId, status: 'active' });
        assert.equal(sub, null, 'no subscription may exist before the payment is confirmed');
        const wallet = await CoinWallet.findOne({ userId });
        assert.equal(wallet, null, 'no coins may be granted before the payment is confirmed');
    });
    it('rejects a second open order (double click cannot create two payable orders)', async () => {
        const { token } = await register();
        const first = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze' });
        assert.equal(first.status, 201);
        const second = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze' });
        assert.equal(second.status, 409, JSON.stringify(second.body));
        assert.match(second.body.error, /در انتظار پرداخت/);
    });
    it('returns the SAME order for a repeated idempotency key', async () => {
        const { token } = await register();
        const key = 'idem-key-0001';
        const a = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze', idempotencyKey: key });
        const b = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze', idempotencyKey: key });
        assert.equal(a.status, 201);
        assert.equal(b.body.order.id, a.body.order.id);
        assert.equal(await PaymentOrder.countDocuments({ idempotencyKey: key }), 1);
    });
    it('ignores a client-supplied amount (price is server-side only)', async () => {
        const { token } = await register();
        const res = await request(app)
            .post('/api/subscription/orders')
            .set(auth(token))
            .send({ planSlug: 'bronze', payableAmount: 1, baseAmount: 1, priceTomans: 1 });
        assert.equal(res.status, 201, JSON.stringify(res.body));
        assert.equal(res.body.order.payableAmount, 49000);
    });
    /* ── 2. idempotent activation ────────────────────────────────────────── */
    it('activates exactly once: duplicate confirms cannot double the period or the coins', async () => {
        const { token, userId } = await register();
        const created = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze' });
        const orderId = created.body.order.id;
        const boss = await login('billing-boss@t.local');
        const confirm1 = await request(app).post(`/api/admin/billing/orders/${orderId}/confirm`).set(auth(boss)).send({});
        assert.equal(confirm1.status, 200, JSON.stringify(confirm1.body));
        const afterFirst = await Subscription.findOne({ userId }).lean();
        assert.ok(afterFirst, 'subscription must exist after the confirmation');
        const firstEnd = new Date(afterFirst.endDate).toISOString();
        const firstStart = new Date(afterFirst.startDate).toISOString();
        const confirm2 = await request(app).post(`/api/admin/billing/orders/${orderId}/confirm`).set(auth(boss)).send({});
        assert.equal(confirm2.status, 200);
        assert.equal(confirm2.body.alreadyProcessed, true);
        /* also simulate a duplicate provider callback racing in */
        await billing.markPaid(orderId, { providerRefId: 'dup', note: 'تکرار callback' });
        await billing.activateOrder(orderId);
        const after = await Subscription.findOne({ userId }).lean();
        assert.equal(new Date(after.endDate).toISOString(), firstEnd, 'endDate must not move on replay');
        assert.equal(new Date(after.startDate).toISOString(), firstStart);
        const bonus = await CoinTransaction.find({ userId, type: 'subscription_bonus' }).lean();
        assert.equal(bonus.length, 1, 'the coin bonus must be granted exactly once');
        const wallet = await CoinWallet.findOne({ userId }).lean();
        assert.equal(wallet.balance, 100);
        assert.equal(await Subscription.countDocuments({ userId, status: 'active' }), 1);
    });
    /* ── 3. renewal dates ────────────────────────────────────────────────── */
    it('renewal extends endDate by one period and keeps startDate', async () => {
        const { token, userId } = await register();
        const created = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze' });
        const boss = await login('billing-boss@t.local');
        await request(app).post(`/api/admin/billing/orders/${created.body.order.id}/confirm`).set(auth(boss)).send({});
        const first = await Subscription.findOne({ userId }).lean();
        const start = new Date(first.startDate).toISOString();
        const end = new Date(first.endDate).toISOString();
        const renewal = await request(app)
            .post('/api/subscription/orders')
            .set(auth(token))
            .send({ planSlug: 'bronze' });
        assert.equal(renewal.status, 201, JSON.stringify(renewal.body));
        assert.equal(renewal.body.order.kind, 'renewal');
        await request(app).post(`/api/admin/billing/orders/${renewal.body.order.id}/confirm`).set(auth(boss)).send({});
        const after = await Subscription.findOne({ userId }).lean();
        assert.equal(new Date(after.startDate).toISOString(), start, 'startDate must never move forward');
        const expected = new Date(end);
        expected.setMonth(expected.getMonth() + 1);
        assert.equal(new Date(after.endDate).toISOString(), expected.toISOString());
        assert.equal(await Subscription.countDocuments({ userId }), 1, 'a renewal must not create a second subscription');
        assert.equal(after.renewalCount, 1);
    });
    it('blocks buying a different plan while one is active', async () => {
        const { token } = await register();
        const created = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze' });
        const boss = await login('billing-boss@t.local');
        await request(app).post(`/api/admin/billing/orders/${created.body.order.id}/confirm`).set(auth(boss)).send({});
        const other = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'gold' });
        assert.equal(other.status, 409);
        assert.match(other.body.error, /اشتراک فعال/);
    });
    /* ── 4. cancel semantics ─────────────────────────────────────────────── */
    it('cancel keeps access until endDate and reports it honestly', async () => {
        const { token, userId } = await register();
        const created = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze' });
        const boss = await login('billing-boss@t.local');
        await request(app).post(`/api/admin/billing/orders/${created.body.order.id}/confirm`).set(auth(boss)).send({});
        const cancelled = await request(app).post('/api/subscription/cancel').set(auth(token)).send({});
        assert.equal(cancelled.status, 200, JSON.stringify(cancelled.body));
        assert.ok(cancelled.body.daysLeft > 0);
        const my = await request(app).get('/api/subscription/my').set(auth(token));
        assert.equal(my.status, 200);
        assert.ok(my.body.subscription, 'the paid period must remain readable after cancelling');
        assert.equal(my.body.subscription.cancelledButActive, true);
        assert.equal(my.body.isPaid, true);
        const usage = await request(app).get('/api/api-usage/summary').set(auth(token));
        assert.equal(usage.body.month.limit, 50000, 'a cancelled-but-paid period still grants its limits');
        assert.equal(await Subscription.countDocuments({ userId, status: 'expired' }), 0);
    });
    /* ── 5. coupons ──────────────────────────────────────────────────────── */
    it('applies a coupon exactly once and stores the discounted amount on the order', async () => {
        const { token, userId } = await register();
        await Coupon.create({ code: 'OFF20', discountType: 'percent', discountValue: 20, maxUses: 10, maxUsesPerUser: 1 });
        const quote = await request(app).post('/api/subscription/quote').set(auth(token)).send({ planSlug: 'bronze', couponCode: 'off20' });
        assert.equal(quote.status, 200, JSON.stringify(quote.body));
        assert.equal(quote.body.payableAmount, 39200);
        const created = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze', couponCode: 'off20' });
        assert.equal(created.body.order.payableAmount, 39200);
        assert.equal(created.body.order.discountAmount, 9800);
        /* the code is not consumed until the payment is confirmed */
        assert.equal((await Coupon.findOne({ code: 'OFF20' }).lean()).usedCount, 0);
        const boss = await login('billing-boss@t.local');
        await request(app).post(`/api/admin/billing/orders/${created.body.order.id}/confirm`).set(auth(boss)).send({});
        assert.equal((await Coupon.findOne({ code: 'OFF20' }).lean()).usedCount, 1);
        /* second use by the same user is refused on the next checkout */
        const again = await request(app).post('/api/subscription/quote').set(auth(token)).send({ planSlug: 'bronze', couponCode: 'OFF20' });
        assert.equal(again.status, 400, JSON.stringify(again.body));
        assert.match(again.body.error, /قبلاً/);
        void userId;
    });
    it('rejects a coupon that is restricted to other plans, and clamps a >100% discount', async () => {
        const { token } = await register();
        const gold = await Plan.findOne({ slug: 'gold' });
        await Coupon.create({ code: 'GOLDONLY', discountType: 'percent', discountValue: 10, applicablePlans: [gold._id] });
        await Coupon.create({ code: 'CRAZY', discountType: 'percent', discountValue: 150 });
        const restricted = await request(app).post('/api/subscription/validate-coupon').set(auth(token)).send({ code: 'GOLDONLY', planSlug: 'bronze' });
        assert.equal(restricted.status, 400, JSON.stringify(restricted.body));
        assert.match(restricted.body.error, /این پلن/);
        const clamped = await request(app).post('/api/subscription/quote').set(auth(token)).send({ planSlug: 'bronze', couponCode: 'CRAZY' });
        assert.equal(clamped.status, 200, JSON.stringify(clamped.body));
        assert.equal(clamped.body.payableAmount, 0, 'a discount can never produce a negative price');
    });
    /* ── 6. wallet ───────────────────────────────────────────────────────── */
    it('wallet spend is atomic under concurrency and never goes negative', async () => {
        const { userId } = await register();
        const { earnCoins, spendCoins } = await import('../services/billing/wallet.js');
        await earnCoins(userId, 100, 'هدیه تست');
        const results = await Promise.all(Array.from({ length: 12 }, () => spendCoins(userId, 10, 'مصرف هم‌زمان')));
        const ok = results.filter((r) => r.success).length;
        assert.equal(ok, 10, 'exactly ten 10-coin spends may succeed from a 100-coin balance');
        const wallet = await CoinWallet.findOne({ userId }).lean();
        assert.equal(wallet.balance, 0);
        assert.equal(wallet.totalSpent, 100);
        const ledger = await CoinTransaction.find({ userId, type: 'spend' }).lean();
        const sum = ledger.reduce((acc, t) => acc + Math.abs(t.amount), 0);
        assert.equal(sum, 100, 'the ledger must agree with the balance');
    });
    it('earnCoins with the same refId is applied once', async () => {
        const { userId } = await register();
        const { earnCoins } = await import('../services/billing/wallet.js');
        const refId = new mongoose.Types.ObjectId().toString();
        await earnCoins(userId, 50, 'هدیه', 'subscription_bonus', 'PaymentOrder', refId);
        await earnCoins(userId, 50, 'هدیه', 'subscription_bonus', 'PaymentOrder', refId);
        const wallet = await CoinWallet.findOne({ userId }).lean();
        assert.equal(wallet.balance, 50);
    });
    /* ── 7. centralized entitlements ─────────────────────────────────────── */
    it('a user with no subscription gets the free plan limits from the DB', async () => {
        const { token } = await register();
        const my = await request(app).get('/api/subscription/my').set(auth(token));
        assert.equal(my.status, 200);
        assert.equal(my.body.subscription, null);
        assert.equal(my.body.isPaid, false);
        assert.equal(my.body.apiUsage.monthlyLimit, 1000);
        assert.equal(my.body.currentPlan.slug, 'free');
        const usage = await request(app).get('/api/api-usage/summary').set(auth(token));
        assert.equal(usage.body.month.limit, 1000, 'both surfaces must read the same entitlement');
        assert.equal(usage.body.month.remaining, 1000);
    });
    it('a successful order is distinguishable from an activated one', async () => {
        const { token } = await register();
        const created = await request(app).post('/api/subscription/orders').set(auth(token)).send({ planSlug: 'bronze' });
        const id = created.body.order.id;
        await billing.markPaid(id, { providerRefId: 'REF-1', amount: 49000 });
        const paidOnly = await request(app).get(`/api/subscription/orders/${id}`).set(auth(token));
        assert.equal(paidOnly.body.order.status, 'paid');
        await billing.activateOrder(id);
        const activated = await request(app).get(`/api/subscription/orders/${id}`).set(auth(token));
        assert.equal(activated.body.order.status, 'activated');
        assert.ok(activated.body.order.subscriptionEndsAt);
    });
});
