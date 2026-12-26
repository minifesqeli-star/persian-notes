import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";

test("checkout recovery keeps one payable order until the provider confirms a final state", async (t) => {
  const mongo = await MongoMemoryServer.create();
  const original = globalThis.fetch;
  t.after(async () => {
    globalThis.fetch = original;
    await mongoose.disconnect();
    await mongo.stop();
  });
  const { app, init } = await import("../api/app");
  const { db } = await import("../api/db");
  const { checkDuePayments } = await import("../api/zarin");
  await mongoose.connect(mongo.getUri());
  await init();
  const http = request(app);
  const { body } = await http
    .post("/api/auth/register")
    .send({
      name: "sample",
      email: "sample@example.org",
      password: randomUUID(),
    })
    .expect(201);
  const auth = "Bearer " + body.token,
    student = body.user.id,
    coach = new mongoose.Types.ObjectId().toHexString();
  const billing = async () =>
    (await http.get("/api/billing").set("Authorization", auth).expect(200))
      .body;
  const post = (path: string, data: object) =>
    http
      .post("/api/billing/" + path)
      .set("Authorization", auth)
      .send(data);
  const input = {
    tier: "smart",
    acceptTerms: true,
    termsVersion: "2026-12-21-v2",
    expectedAmount: 1790000,
    expectedDays: 30,
  };
  const orders = db("orders");
  process.env.CONSULT_CHECKOUT_URL = "https://example.invalid/pay";
  process.env.CONSULT_PAYMENT_SECRET = randomUUID();
  process.env.CONSULT_ZARIN_MERCHANT = randomUUID();
  process.env.CONSULT_ZARIN_SANDBOX = "false";
  await db("offers").insertOne({
    tier: "smart",
    enabled: true,
    days: 30,
    share: 40,
    amount: 2490000,
  });
  assert.equal((await billing()).eligibility, "profile");
  await db("cases").insertOne({ student, coach });
  assert.equal((await billing()).eligibility, "coach");
  await db("coaches").insertOne({ uid: coach, active: true });
  assert.equal((await billing()).offers[0].firstMonth, 1790000);
  await post("order", { ...input, expectedDays: 15 }).expect(409);
  const calls: string[] = [];
  // An interrupted process must not retain an unsent order forever.
  const interrupted = {
    student,
    number: randomUUID(),
    checkoutStudent: student,
    introStudent: student,
    paid: false,
    at: new Date(),
    paymentState: "starting",
  };
  await orders.insertOne(interrupted);
  assert.equal((await billing()).pending.state, "starting");
  await orders.updateOne(
    { number: interrupted.number },
    { $set: { at: new Date(Date.now() - 61000) } },
  );
  assert.equal((await billing()).pending, null);
  assert.equal(await orders.countDocuments({ introStudent: student }), 0);
  let mode = "offline",
    authority = "A".repeat(36),
    inquiry = "IN_BANK";
  const amounts: number[] = [];
  globalThis.fetch = async (url, options) => {
    const action = String(url).split("/").at(-1)!;
    calls.push(action);
    const data = JSON.parse(String(options?.body));
    if (data.amount) amounts.push(data.amount);
    if (mode === "offline") throw Error();
    if (mode === "html") return new Response("<html>", { status: 502 });
    if (mode === "bad")
      return Response.json({ data: { code: 100, authority: "" } });
    if (action === "request.json")
      return Response.json({ data: { code: 100, authority } });
    if (action === "inquiry.json")
      return Response.json({ data: { code: 100, status: inquiry } });
    return Response.json({ data: { code: 101, ref_id: 873411 } });
  };
  for (mode of ["offline", "html", "bad"]) {
    await post("order", input).expect(502);
    assert.equal((await billing()).pending, null);
    assert.equal(await orders.countDocuments({ introStudent: student }), 0);
  }
  mode = "ok";
  const {
    body: { url },
  } = await post("order", input).expect(200);
  assert.equal(url, "https://payment.zarinpal.com/pg/StartPay/" + authority);
  assert.equal((await post("order", input).expect(200)).body.url, url);
  assert.equal(calls.length, 4);
  const account = await billing();
  assert.ok(account.pending.canResume && account.pending.canCheck);
  assert.ok(!JSON.stringify(account).includes(authority));
  await post("resume", { id: account.pending.id, expectedAmount: 123 }).expect(
    409,
  );
  await orders.updateOne(
    { authority },
    { $set: { checkoutUrl: url.replace("payment.", "www.") } },
  );
  const resumed = await post("resume", {
    id: account.pending.id,
    expectedAmount: input.expectedAmount,
  }).expect(200);
  assert.equal(resumed.body.url, url);
  const callback = async (status: string) => {
    const current = await orders.findOne({ authority });
    return http
      .get("/api/payments/zarin")
      .query({ Status: status, Authority: authority, order: current!.number })
      .expect(302);
  };
  await callback("NOK");
  assert.equal((await billing()).pending.canResume, false);
  const check = await post("recheck", { id: account.pending.id }).expect(200);
  assert.equal(check.body.status, "pending");
  assert.equal((await billing()).level, 0);
  const due = async () => {
    await orders.updateOne({ authority }, { $set: { nextCheck: new Date(0) } });
    await checkDuePayments();
  };
  inquiry = "FAILED";
  await due();
  assert.equal((await billing()).pending, null);
  assert.equal((await callback("OK")).headers.location, "/?payment=failed");
  authority = "B".repeat(36);
  await post("order", input).expect(200);
  mode = "offline";
  assert.equal((await callback("OK")).headers.location, "/?payment=pending");
  assert.equal((await billing()).pending.state, "verifying");
  assert.equal(await orders.countDocuments({ introStudent: student }), 1);
  await post("order", input).expect(409);
  mode = "ok";
  inquiry = "PAID";
  await due();
  assert.equal((await billing()).level, 2);
  assert.equal(
    (await billing()).orders.find((o: { paid: boolean }) => o.paid)?.ref,
    "zp_873411",
  );
  assert.equal((await billing()).pending, null);
  assert.equal((await callback("OK")).headers.location, "/?payment=verified");
  assert.equal(calls.filter((n) => n === "verify.json").length, 2);
  assert.ok(amounts.every((amount) => amount === 17900000));
  assert.equal(await orders.countDocuments({ student, paid: true }), 1);
  assert.equal(await orders.countDocuments({ introStudent: student }), 1);
  assert.equal(
    (await orders.findOne({ student, paid: true }))?.ref,
    "zp_873411",
  );
});
