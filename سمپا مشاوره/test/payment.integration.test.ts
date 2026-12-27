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
  const { checkDuePayments } = await import("../api/zibal");
  const {level}=await import("../api/billing");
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
  delete process.env.CONSULT_PAYMENT_PROVIDER;
  delete process.env.CONSULT_ZIBAL_MERCHANT;
  delete process.env.ZIBAL_MERCHANT;
  assert.equal((await billing()).on, false);
  await post("order", input).expect(503);
  process.env.CONSULT_ZIBAL_MERCHANT = randomUUID();
  assert.equal((await billing()).provider, "zibal");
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
  process.env.SAMPA_BRIDGE_SECRET=randomUUID()+randomUUID();
  await db("links").insertOne({uid:student,sub:new mongoose.Types.ObjectId().toHexString(),until:new Date(Date.now()+86400000)});
  // Linked Note access is not a paid consultation subscription and must not
  // block the student's explicit purchase or change the financial receipt.
  assert.equal(await level(student),2);assert.equal((await billing()).level,0);
  const future=await orders.insertOne({student,coach,number:randomUUID(),paid:true,tier:"all",amount:3490000,days:30,at:new Date(),startsAt:new Date(Date.now()+300000),until:new Date(Date.now()+86400000)});
  assert.equal((await billing()).level,0);await post("order",input).expect(409);await orders.deleteOne({_id:future.insertedId});
  const supplement=await orders.insertOne({student,coach,number:randomUUID(),paid:true,tier:"smart",kind:"upgrade",amount:500000,days:30,at:new Date(),until:new Date(Date.now()+86400000)});
  assert.equal((await billing()).level,0);assert.equal((await billing()).offers[0].firstMonth,1790000);await orders.deleteOne({_id:supplement.insertedId});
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
  let expectedRials = 17900000;
  let mode = "offline",
    trackId = 15966442233311,
    inquiry = -1,
    orderId = "";
  const amounts: number[] = [];
  const mismatches: string[] = [];
  globalThis.fetch = async (url, options) => {
    const action = String(url).split("/").at(-1)!;
    calls.push(action);
    const data = JSON.parse(String(options?.body));
    if (
      String(url) !== "https://gateway.zibal.ir/v1/" + action ||
      data.merchant !== process.env.CONSULT_ZIBAL_MERCHANT
    )
      mismatches.push("gateway");
    if (action === "request") {
      amounts.push(data.amount);
      if (data.callbackUrl !== "https://sampastudy.ir/api/payments/zibal")
        mismatches.push("callback");
      orderId = data.orderId;
    } else if (data.trackId !== trackId) mismatches.push("trackId");
    if (mode === "offline") throw Error();
    if (mode === "html") return new Response("<html>", { status: 502 });
    if (mode === "bad") return Response.json({ result: 100, trackId: "" });
    if (mode === "domain") return Response.json({ result: 106 });
    if (action === "request") return Response.json({ result: 100, trackId });
    if (action === "verify" && mode === "already")
      return Response.json({ result: 201 });
    if (action === "verify" && mode === "unpaid")
      return Response.json({ result: 202 });
    return Response.json({
      result: 100,
      status: action === "inquiry" ? inquiry : 1,
      orderId: mode === "wrong-order" ? randomUUID() : orderId,
      amount: mode === "wrong-amount" ? 123 : expectedRials,
      refNumber: mode === "sandbox" ? null : 873411,
    });
  };
  for (mode of ["offline", "html", "bad", "domain"]) {
    await post("order", input).expect(502);
    assert.equal((await billing()).pending, null);
    assert.equal(await orders.countDocuments({ introStudent: student }), 0);
  }
  mode = "ok";
  const {
    body: { url,orderId:issuedOrderId },
  } = await post("order", input).expect(200);
  assert.equal(url, "https://gateway.zibal.ir/start/" + trackId);
  assert.equal((await post("order", input).expect(200)).body.url, url);
  assert.equal(calls.length, 5);
  const account = await billing();
  assert.ok(account.pending.canResume && account.pending.canCheck);
  assert.equal(issuedOrderId,account.pending.id);
  assert.ok(!JSON.stringify(account).includes(String(trackId)));
  await post("resume", { id: account.pending.id, expectedAmount: 123 }).expect(
    409,
  );
  const resumed = await post("resume", {
    id: account.pending.id,
    expectedAmount: input.expectedAmount,
  }).expect(200);
  assert.equal(resumed.body.url, url);
  assert.equal(resumed.body.orderId,issuedOrderId);
  assert.equal(resumed.headers["cache-control"],"no-store");
  assert.equal(resumed.body.linkExpiresAt,account.pending.linkExpiresAt);
  assert.ok(resumed.body.linkExpiresAt>Date.now());
  await orders.updateOne({number:orderId},{$set:{paymentLinkStartedAt:new Date(Date.now()-4*60_000)}});
  assert.equal((await billing()).pending.canResume,true);
  await orders.updateOne({number:orderId},{$set:{paymentLinkStartedAt:new Date(Date.now()-5*60_000)}});
  const expired=await billing();assert.equal(expired.pending.canResume,false);assert.equal(expired.pending.canCheck,true);assert.equal(expired.pending.id,issuedOrderId);
  assert.equal((await post("resume",{id:issuedOrderId,expectedAmount:input.expectedAmount}).expect(409)).body.url,undefined);
  await post("order",input).expect(409);assert.equal(calls.length,5);
  assert.equal((await orders.findOne({number:orderId}))?.paid,false);
  const callback = async (success = "1", id = trackId, number = orderId) => {
    return http
      .get("/api/payments/zibal")
      .query({
        success,
        trackId: id,
        orderId: number,
        status: success === "1" ? "2" : "3",
      })
      .expect(302);
  };
  assert.equal(
    (await callback("1", trackId + 1)).headers.location,
    "/?payment=unknown",
  );
  assert.equal(
    (await callback("1", trackId, randomUUID())).headers.location,
    "/?payment=unknown",
  );
  assert.equal(calls.length, 5);
  assert.equal((await callback("0")).headers.location, "/?payment=pending");
  const check = await post("recheck", { id: account.pending.id }).expect(200);
  assert.equal(check.body.status, "pending");
  assert.equal((await billing()).level, 0);
  const due = async () => {
    await orders.updateOne(
      { number: orderId },
      { $set: { nextCheck: new Date(0) } },
    );
    await checkDuePayments();
  };
  inquiry = 3;
  await due();
  assert.equal((await billing()).pending, null);
  assert.equal((await callback()).headers.location, "/?payment=failed");
  trackId++;
  await post("order", input).expect(200);
  for (mode of ["offline", "unpaid", "wrong-amount", "wrong-order"]) {
    inquiry = -1;
    assert.equal((await callback()).headers.location, "/?payment=pending");
    assert.equal((await billing()).level, 0);
    assert.equal((await billing()).pending.canResume, false);
    assert.equal(await orders.countDocuments({ introStudent: student }), 1);
    await post("order", input).expect(409);
  }
  await orders.updateOne({number:orderId},{$set:{paymentLinkStartedAt:new Date(Date.now()-6*60_000)}});
  assert.equal((await billing()).pending.canResume,false);
  mode = "already";
  assert.equal((await callback()).headers.location, "/?payment=pending");
  assert.equal((await billing()).level, 0);
  inquiry = 1;
  assert.equal((await callback()).headers.location, "/?payment=verified");
  const count = calls.length;
  assert.equal((await callback()).headers.location, "/?payment=verified");
  assert.equal(calls.length, count);
  const paid = await billing();
  assert.equal(paid.level, 2);
  assert.equal(paid.pending, null);
  const receipt = paid.orders.find((o: { paid: boolean }) => o.paid);
  assert.equal(receipt.ref, "zibal_" + trackId);
  assert.equal(receipt.bankRef, "873411");
  assert.equal(await orders.countDocuments({ student, paid: true }), 1);
  assert.equal(await orders.countDocuments({ introStudent: student }), 1);

  // Lost callback: status 2 requires verify. The Zibal sandbox returns a
  // null bank reference even on success. Never synthesize one.
  await orders.updateOne({ number: orderId }, { $set: { until: new Date(0) } });
  trackId++;
  const renewal = { ...input, expectedAmount: 2490000 };
  mode = "sandbox";
  expectedRials = 24900000;
  await post("order", renewal).expect(200);
  inquiry = 2;
  await due();
  assert.equal((await billing()).level, 2);
  assert.equal((await orders.findOne({ number: orderId }))?.bankRef, undefined);
  assert.deepEqual(calls.slice(-2), ["inquiry", "verify"]);
  assert.ok(amounts.slice(0, -1).every((amount) => amount === 17900000));
  assert.equal(amounts.at(-1), 24900000);
  assert.deepEqual(mismatches, []);
});
