import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { createHmac, randomUUID } from "node:crypto";
import { termsVersion } from "../purchase";

test("purchase, last seat, assignment, refund and support", async (t) => {
  process.env.ADMIN_EMAILS = "manager@example.org";
  process.env.CONSULT_CHECKOUT_URL = "https://example.invalid/pay";
  process.env.CONSULT_PAYMENT_SECRET = randomUUID();
  delete process.env.CONSULT_ZARIN_MERCHANT;
  const { app, init } = await import("../api/app");
  const { db } = await import("../api/db");
  const mongo = await MongoMemoryServer.create();
  t.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());
  await init();
  const api = request(app);
  const register = async (name: string) => {
    const { body } = await api
      .post("/api/auth/register")
      .send({ name, email: name + "@example.org", password: randomUUID() })
      .expect(201);
    const auth = "Bearer " + body.token;
    return {
      id: body.user.id as string,
      get: (p: string) => api.get("/api/" + p).set("Authorization", auth),
      post: (p: string, b: object) =>
        api
          .post("/api/" + p)
          .set("Authorization", auth)
          .send(b),
    };
  };
  const manager = await register("manager"),
    coach = await register("coach"),
    one = await register("one"),
    two = await register("two");
  const mentor = {
    email: "coach@example.org",
    bio: "رتبه و سابقهٔ آزمایشی",
    capacity: 1,
    active: true,
  };
  await manager.post("admin/coach", mentor).expect(200);
  // An account that was never approved for the site stays private.
  assert.deepEqual((await api.get("/api/coaches")).body, []);
  await manager
    .post("admin/coach", {
      ...mentor,
      published: true,
      publicName: "coach@example.org",
      fields: ["تجربی"],
    })
    .expect(400);
  await manager
    .post("admin/coach", {
      ...mentor,
      published: true,
      publicName: "مشاور آزمایشی",
      fields: ["تجربی"],
    })
    .expect(200);
  const [listed] = (await api.get("/api/coaches")).body;
  assert.deepEqual(Object.keys(listed).sort(), [
    "bio",
    "fields",
    "name",
    "open",
    "uid",
  ]);
  assert.equal(listed.name, "مشاور آزمایشی");
  await manager
    .post("admin/finance/offer", {
      tier: "base",
      amount: 1000,
      days: 30,
      share: 40,
      enabled: true,
    })
    .expect(200);

  const intake = {
    grade: "دوازدهم تجربی",
    track: "تجربی",
    goal: "پزشکی",
    availability: "",
    resources: "",
    level: "",
    preferred: "",
    consent: true,
  };
  assert.equal((await one.get("desk")).body.stage, "choose");
  await one.post("profile", intake).expect(409);
  const order = {
    tier: "base",
    installments: 1,
    expectedAmount: 1000,
    acceptTerms: true,
    termsVersion,
    buyer: "self",
    field: "تجربی",
  };
  await one
    .post("billing/order", { ...order, termsVersion: "old" })
    .expect(400);
  await one.post("billing/order", { ...order, buyer: "guardian" }).expect(409);
  await one.post("billing/order", { ...order, field: "انسانی" }).expect(409);

  // Two students race for one seat.
  const race = await Promise.all([
    one.post("billing/order", order),
    two.post("billing/order", order),
  ]);
  assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
  const winner = race[0].status === 200 ? one : two,
    loser = winner === one ? two : one;
  assert.equal(await db("orders").countDocuments({ paid: false }), 1);
  assert.equal((await api.get("/api/capacity")).body.seats.تجربی, 0);
  assert.equal((await winner.get("desk")).body.stage, "payment");

  // A price change does not rewrite the order that was already placed.
  await manager
    .post("admin/finance/offer", {
      tier: "base",
      amount: 5000,
      days: 30,
      share: 10,
      enabled: true,
    })
    .expect(200);
  const pending = (await db("orders").findOne({ student: winner.id }))!;
  const pay = (number: string, amount: number, ref: string) =>
    api
      .post("/api/payments/callback")
      .set(
        "x-sampa-signature",
        createHmac("sha256", process.env.CONSULT_PAYMENT_SECRET!)
          .update(["paid", number, amount, ref].join("."))
          .digest("hex"),
      )
      .send({ number, amount, ref });
  for (let i = 0; i < 2; i++) await pay(pending.number, 1000, "r1").expect(200);
  assert.equal(
    await db("funnel").countDocuments({ kind: "verified_purchase" }),
    1,
  );
  assert.equal(
    JSON.stringify(await db("funnel").find().toArray()).includes(winner.id),
    false,
  );
  const account = (await winner.get("billing")).body;
  assert.equal(account.orders[0].state, "waiting");
  assert.equal(account.orders[0].contract.amount, 1000);
  assert.equal(account.level, 0);
  assert.equal((await winner.get("desk")).body.stage, "profile");
  await winner
    .post("billing/order", { ...order, expectedAmount: 5000 })
    .expect(409);

  await winner.post("profile", { ...intake, track: "ریاضی" }).expect(409);
  await winner.post("profile", intake).expect(200);
  assert.equal((await winner.get("desk")).body.stage, "assign");
  // The paid student still holds the only seat.
  await loser
    .post("billing/order", { ...order, expectedAmount: 5000 })
    .expect(409);
  const before = Date.now();
  for (let i = 0; i < 2; i++)
    await manager
      .post("admin/assign", { student: winner.id, coach: coach.id })
      .expect(200);
  const started = (await db("orders").findOne({ student: winner.id }))!;
  assert.equal(started.payout, 400);
  assert.ok(+started.startedAt >= before);
  assert.equal(+started.until - +started.startedAt, 30 * 86400000);
  assert.ok(+started.paidAt <= +started.startedAt);
  assert.equal((await winner.get("desk")).body.stage, "active");
  assert.equal((await coach.get("desk")).body.cases[0].service, "active");

  const key = String(started._id);
  await loser
    .post("billing/refund", { order: key, reason: "نمی‌خواهم" })
    .expect(409);
  await winner
    .post("billing/refund", { order: key, reason: "انصراف" })
    .expect(200);
  await winner
    .post("billing/refund", { order: key, reason: "انصراف" })
    .expect(409);
  const refund = { order: key, status: "paid", amount: 700, result: "رسید ۱" };
  await winner.post("admin/finance/refund", refund).expect(403);
  await manager
    .post("admin/finance/refund", { ...refund, amount: 1001 })
    .expect(400);
  await manager.post("admin/finance/refund", refund).expect(200);
  await manager.post("admin/finance/refund", refund).expect(409);
  const returned = (await winner.get("billing")).body;
  assert.equal(returned.orders[0].state, "refunded");
  assert.equal(returned.level, 0);

  // Privacy controls and the student's own copy.
  await winner.post("service/privacy", { marketing: true }).expect(200);
  assert.equal((await winner.get("service/privacy")).body.marketing, true);
  await winner.post("service/privacy", { ai: true }).expect(400);
  const copy = (await winner.get("service/export").expect(200)).body;
  assert.equal(copy.profile.goal, "پزشکی");
  assert.equal(JSON.stringify(copy).includes("passwordHash"), false);

  // Support works without an account, and one code opens one request only.
  const ask = {
    category: "ورود و حساب",
    body: "رمزم را فراموش کرده‌ام و ایمیل ندارم",
    contact: "test@example.org",
  };
  const made = (await api.post("/api/support").send(ask).expect(201)).body;
  assert.equal(
    (
      await api
        .post("/api/support/track")
        .send({ code: made.code.toLowerCase() })
        .expect(200)
    ).body.status,
    "ثبت‌شده",
  );
  await api
    .post("/api/support/track")
    .send({ code: made.ref + "-AAAAAAAAAA" })
    .expect(404);
  const risk = { ...ask, category: "رفتار نامناسب یا خطر" };
  await api.post("/api/support").send(risk).expect(503);
  process.env.CONSULT_SAFEGUARD_EMAILS = "guard@example.org";
  await api.post("/api/support").send(risk).expect(201);
  await winner.get("admin/support").expect(403);
  const desk = (await manager.get("admin/support").expect(200)).body;
  assert.equal(desk.hidden, 1);
  assert.equal(desk.tickets.length, 1);
  assert.equal(desk.tickets[0].code, undefined);
  const secret = (await db("support").findOne({ confidential: true }))!;
  const answer = {
    status: "حل‌شده",
    priority: "عادی",
    owner: "پشتیبان مالی",
    reply: "انجام شد",
    note: "یادداشت داخلی",
  };
  await manager
    .post("admin/support", { ...answer, key: String(secret._id) })
    .expect(404);
  await manager
    .post("admin/support", { ...answer, key: desk.tickets[0]._id })
    .expect(200);
  const seen = await api.post("/api/support/track").send({ code: made.code });
  assert.equal(seen.body.status, "حل‌شده");
  assert.equal(JSON.stringify(seen.body).includes("یادداشت داخلی"), false);
  await api
    .post("/api/support/reply")
    .send({ code: made.code, body: "هنوز مشکل دارم" })
    .expect(200);
  assert.equal(
    (await api.post("/api/support/track").send({ code: made.code })).body
      .status,
    "اعتراض",
  );
  delete process.env.CONSULT_SAFEGUARD_EMAILS;

  // Direct gateway: failed, slow and repeated confirmations.
  process.env.CONSULT_ZARIN_MERCHANT = "test";
  const real = globalThis.fetch;
  t.after(() => {
    globalThis.fetch = real;
    delete process.env.CONSULT_ZARIN_MERCHANT;
  });
  let issued = 0,
    verify: () => Response = () => new Response("", { status: 500 });
  globalThis.fetch = (async (url: string) =>
    String(url).includes("request")
      ? new Response(
          JSON.stringify({
            data: { code: 100, authority: String(++issued).padStart(36, "A") },
          }),
        )
      : verify()) as typeof fetch;
  await manager
    .post("admin/assign", { student: winner.id, coach: "" })
    .expect(200);
  const again = { ...order, expectedAmount: 5000 };
  await loser.post("billing/order", again).expect(200);
  const first = (await db("orders").findOne({ student: loser.id }))!;
  const back = (o: typeof first, Status: string) =>
    api
      .get("/api/payments/zarin")
      .query({ Status, order: o.number, Authority: o.authority })
      .expect(302);
  // The provider is unreachable: nothing is lost and nothing is activated.
  assert.equal((await back(first, "OK")).headers.location, "/?payment=pending");
  assert.equal(
    (await loser.post("billing/recheck", { order: String(first._id) })).body
      .state,
    "pending",
  );
  verify = () =>
    new Response(JSON.stringify({ data: [], errors: { code: -51 } }), {
      status: 422,
    });
  await back(first, "NOK");
  await loser.post("billing/order", again).expect(200);
  assert.equal(
    (await db("orders").findOne({ _id: first._id }))!.failed,
    "failed",
  );
  const second = (await db("orders").findOne({
    student: loser.id,
    failed: { $exists: false },
  }))!;
  assert.notEqual(second.number, first.number);
  verify = () =>
    new Response(JSON.stringify({ data: { code: 100, ref_id: randomUUID() } }));
  assert.equal(
    (await back(second, "OK")).headers.location,
    "/?payment=verified",
  );
  await back(second, "OK");
  // A late confirmation of the first attempt is kept for refund, not as a period.
  await loser.post("billing/recheck", { order: String(first._id) }).expect(200);
  const late = (await db("orders").findOne({ _id: first._id }))!;
  assert.equal(late.duplicate, true);
  assert.equal(late.until, undefined);
  assert.equal((await loser.get("desk")).body.stage, "profile");
});
