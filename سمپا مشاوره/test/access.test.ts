import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { randomUUID } from "node:crypto";
test("registration, counselor assignment and isolation", async (t) => {
  process.env.ADMIN_EMAILS = "manager@example.org";
  delete process.env.CONSULT_ZIBAL_MERCHANT;
  delete process.env.ZIBAL_MERCHANT;
  delete process.env.CONSULT_PAYMENT_PROVIDER;
  // Synthetic configuration only. Every gateway call is intercepted before app creation.
  process.env.AI_PROVIDER="openai";process.env.OPENAI_API_KEY="fixture-not-a-provider-key";process.env.OPENAI_BASE_URL="https://api.openai.com/v1";process.env.CONSULT_EXTERNAL_AI_ENABLED="false";
  const {aiGateway}=await import("../../server/src/services/ai/gateway.js");
  let fakeCalls=0,invalidRank=false;
  t.mock.method(aiGateway,"chat",async (req:Parameters<typeof aiGateway.chat>[0])=>{
    assert.equal(req.operation,"consult.plan-priority");fakeCalls++;
    const incoming=JSON.parse(req.messages[1].content);assert.deepEqual(Object.keys(incoming),["candidates"]);assert(!JSON.stringify(incoming).includes("student"));
    return {content:JSON.stringify({order:invalidRank?["C1","C1"]:["C2","C1"]}),usage:{totalTokens:7}} as Awaited<ReturnType<typeof aiGateway.chat>>;
  });
  const { app, init } = await import("../api/app");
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
      auth,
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
    student = await register("student"),
    other = await register("other");
  await api.get("/api/desk").expect(401);
  await other.get("admin/overview").expect(403);
  await manager
    .post("admin/coach", {
      email: "coach@example.org",
      bio: "تجربی",
      capacity: 1,
      active: true,
    })
    .expect(200);
  // A synthetic registered account has a privacy-request path before purchase or profile creation.
  const privacyRequest = (await student.post("service/request", { kind: "اصلاح اطلاعات حساب", reason: "درخواست آزمایشی" }).expect(200)).body;
  assert.match(privacyRequest.reference, /^[a-f0-9]{24}$/);
  const ownPrivacyRequests = (await student.get("service").expect(200)).body;
  assert.ok(ownPrivacyRequests.some((row: { _id: string }) => row._id === privacyRequest.reference));
  const beforeProfile = (await manager.get("admin/overview").expect(200)).body;
  assert.deepEqual(
    beforeProfile.registeredAccounts.map((account: { student: string }) => account.student).sort(),
    [student.id, other.id].sort(),
  );
  for (const account of beforeProfile.registeredAccounts) {
    assert.equal("email" in account, false);
    assert.equal("phone" in account, false);
  }
  await student
    .post("profile", {
      grade: "یازدهم",
      goal: "پزشکی",
      availability: "",
      resources: "",
      level: "",
      consent: true,
      preferred: coach.id,
      coach: other.id,
    })
    .expect(200);
  const afterProfile = (await manager.get("admin/overview").expect(200)).body;
  const overviewProfile = afterProfile.cases.find((row: { student: string }) => row.student === student.id);
  assert.equal(overviewProfile.profileComplete, true);
  assert.equal(overviewProfile.accountPresent, true);
  assert.equal("goal" in overviewProfile, false);
  assert.equal("consent" in overviewProfile, false);
  assert.deepEqual(
    afterProfile.registeredAccounts.map((account: { student: string }) => account.student),
    [other.id],
  );
  const legacy = (await student.get("desk")).body.cases[0];
  assert.equal(legacy.coach, "");
  const intake = {
    ...legacy,
    weekly: 42,
    level: "متن قبلی",
    resources: "منبع قبلی",
  };
  await student.post("profile", intake).expect(200);
  assert.equal((await student.get("desk")).body.cases[0].dailyMinutes, 360);
  await student.post("profile", { ...intake, dailyMinutes: 1441 }).expect(400);
  const subjects = [
    { subject: "ریاضی", rating: "خوب", strong: "تابع", weak: "حد" },
  ];
  await student
    .post("profile", {
      ...intake,
      dailyMinutes: 270,
      subjects,
      books: "کتاب تست",
      exams: "قلم‌چی",
    })
    .expect(200);
  const updated = (await student.get("desk")).body.cases[0];
  assert.equal(updated.weekly, 31.5);
  assert.deepEqual(updated.subjects, subjects);
  assert.equal(updated.level, intake.level);
  assert.equal(updated.exams, "قلم‌چی");
  await manager
    .post("admin/assign", { student: student.id, coach: coach.id })
    .expect(200);
  assert.equal((await coach.get("desk")).body.cases.length, 1);
  assert.equal((await other.get("desk")).body.cases.length, 0);
  const base = "study/" + student.id;
  assert.equal((await student.get("desk").expect(200)).body.serviceEndsAt,null);
  await student.get(base).expect(403);
  await student.get("catalog").expect(403);
  await student.get("exams/"+student.id).expect(403);
  await student.get("live/"+student.id+"/watch").expect(403);
  assert.deepEqual((await student.get("pulse").expect(200)).body,[]);
  await student.get("billing").expect(200);
  const accessOrders=mongoose.connection.collection("consult_orders");
  const entitlement=await accessOrders.insertOne({student:student.id,coach:coach.id,tier:"base",paid:true,until:new Date(Date.now()+3600000),at:new Date(),number:"access-test-temporary"});
  assert.ok((await student.get("desk").expect(200)).body.serviceEndsAt>Date.now());
  const { blank } = await import("../plan");
  const plan = blank();
  plan.cells["0_0"] = {
    subject: "شیمی",
    topic: "محلول",
    categoryId: "",
    testCount: "15",
  };
  const payload = { plan, rev: 0, mode: "publish" };
  assert.equal((await student.get(base)).body.planStatus, "waiting");
  await other.get(base).expect(403);
  await student.post(base + "/plan", payload).expect(403);
  for (const mode of ["draft", "template", "publish"]) {
    await coach
      .post(base + "/plan", {
        ...payload,
        mode,
        plan: { ...plan, eveningStart: "23:30" },
      })
      .expect(400);
  }
  await coach.post(base + "/plan", payload).expect(200);
  await coach.post(base + "/plan", payload).expect(409);
  await coach
    .post(base + "/event", { kind: "private", body: "یادداشت" })
    .expect(200);
  const record = (await student.get(base)).body;
  assert.equal(record.events.length, 0);
  assert.equal(record.draft, null);
  assert.equal(record.planStatus, "published");
  const report = {
    version: record.current._id,
    key: "0_0",
    minutes: 30,
    tests: 10,
    note: "",
    done: true,
  };
  await student.post(base + "/report", report).expect(200);
  await coach.post(base + "/plan", { ...payload, rev: 1 }).expect(200);
  await student.post(base + "/report", report).expect(409);
  assert.equal((await coach.get(base)).body.reports.length, 1);
  await student
    .post("admin/finance/grant", { student: student.id, days: 1, tier: "all" })
    .expect(403);
  await manager
    .post("admin/finance/offer", {
      tier: "all",
      amount: 100,
      days: 30,
      share: 40,
      enabled: true,
    })
    .expect(200);
  await accessOrders.deleteOne({_id:entitlement.insertedId});
  await student.get(base).expect(403);
  await student.post("billing/order", { tier: "all" }).expect(503);
  process.env.CONSULT_PAYMENT_PROVIDER = "signed";
  process.env.CONSULT_CHECKOUT_URL = "https://example.invalid/pay";
  process.env.CONSULT_PAYMENT_SECRET = randomUUID();
  await manager
    .post("admin/office/coupon", { code: "SALE", percent: 20, days: 2 })
    .expect(200);
  await student.post("billing/order", { tier: "all" }).expect(400);
  const orders = mongoose.connection.collection("consult_orders");
  const offers = mongoose.connection.collection("consult_offers");
  await offers.updateOne(
    { tier: "all" },
    { $set: { amount: 3490000, days: 30 } },
  );
  const intro = await student
    .post("billing/quote", { tier: "all", installments: 1 })
    .expect(200);
  assert.equal(intro.body.amount, 2690000);
  assert.equal(intro.body.firstMonth, true);
  assert.equal(intro.body.days, 30);
  assert.equal(intro.body.installments, 1);
  const input = {
    tier: "all",
    installments: 1,
    acceptTerms: true,
    termsVersion: "2026-12-21-v2",
    expectedAmount: 2690000,
  };
  const pair = await Promise.all([
    student.post("billing/order", input),
    student.post("billing/order", input),
  ]);
  assert.ok(pair.some((r) => r.status === 200));
  assert.ok(pair.every((r) => r.status === 200 || r.status === 409));
  assert.equal(await orders.countDocuments({ introStudent: student.id }), 1);
  const retry = await student.post("billing/order", input).expect(200);
  assert.equal(retry.body.url, pair.find((r) => r.status === 200)!.body.url);
  const firstOrder = await orders.findOne({ introStudent: student.id });
  const { createHmac: signIntro } = await import("node:crypto");
  const firstRef = "first-month";
  const firstSignature = signIntro("sha256", process.env.CONSULT_PAYMENT_SECRET)
    .update("paid." + firstOrder!.number + ".2690000." + firstRef)
    .digest("hex");
  for (let i = 0; i < 2; i++)
    await api
      .post("/api/payments/callback")
      .set("x-sampa-signature", firstSignature)
      .send({ number: firstOrder!.number, amount: 2690000, ref: firstRef })
      .expect(200);
  assert.equal(
    (await orders.findOne({ introStudent: student.id }))?.paid,
    true,
  );
  await orders.updateOne(
    { introStudent: student.id },
    { $set: { until: new Date(0) } },
  );
  const renewal = await student
    .post("billing/quote", { tier: "all", installments: 1 })
    .expect(200);
  assert.equal(renewal.body.amount, 3490000);
  assert.equal(renewal.body.firstMonth, false);
  await orders.deleteOne({ introStudent: student.id });
  await offers.updateOne({ tier: "all" }, { $set: { amount: 100, days: 30 } });
  const beforeRejected = await orders.countDocuments();
  for (const installments of [2, 3, 0, null, "1"]) {
    await student
      .post("billing/quote", { tier: "all", code: "sale", installments })
      .expect(400);
    await student
      .post("billing/order", {
        tier: "all", code: "sale", installments,
        acceptTerms: true, termsVersion: "2026-12-21-v2", expectedAmount: 40,
      })
      .expect(400);
  }
  assert.equal(await orders.countDocuments(), beforeRejected);
  const quoted = await student
    .post("billing/quote", { tier: "all", code: "sale" })
    .expect(200);
  assert.equal(quoted.body.amount, 80);
  assert.equal(quoted.body.days, 30);
  assert.equal(quoted.body.installments, 1);
  const single = await student.post("billing/quote", { tier: "all", code: "sale", installments: 1 }).expect(200);
  assert.deepEqual(single.body, quoted.body);
  await student
    .post("billing/order", {
      tier: "all", code: "sale",
      acceptTerms: true, termsVersion: "2026-12-21-v2", expectedAmount: 40,
    })
    .expect(409);
  const discounted = await student
    .post("billing/order", {
      tier: "all", code: "sale",
      acceptTerms: true, termsVersion: "2026-12-21-v2", expectedAmount: 80,
    })
    .expect(200);
  const discountedUrl = new URL(discounted.body.url);
  assert.equal(discountedUrl.searchParams.get("amount"), "80");
  const savedDiscounted = await orders.findOne({ number: discountedUrl.searchParams.get("number") });
  assert.equal(savedDiscounted?.installments, 1);
  assert.equal(savedDiscounted?.days, 30);
  assert.equal(savedDiscounted?.amount, 80);
  // Historical partial-duration orders retain the exact saved amount and term.
  // This fixture emulates a checkout already initiated before the policy change.
  const historical = randomUUID(), savedAmount = 40;
  await orders.insertOne({
    number: historical, student: other.id, coach: coach.id, tier: "all",
    amount: savedAmount, days: 15, installments: 2, payout: 16,
    at: new Date(), paid: false,
  });
  const oldRef = "historical-payment-fixture";
  const oldSignature = signIntro("sha256", process.env.CONSULT_PAYMENT_SECRET)
    .update("paid." + historical + "." + savedAmount + "." + oldRef).digest("hex");
  for (let i = 0; i < 2; i++)
    await api.post("/api/payments/callback").set("x-sampa-signature", oldSignature)
      .send({ number: historical, amount: savedAmount, ref: oldRef }).expect(200);
  const oldOrder = await orders.findOne({ number: historical });
  assert.equal(oldOrder?.paid, true);
  assert.equal(oldOrder?.amount, 40);
  assert.equal(oldOrder?.installments, 2);
  assert.equal(oldOrder?.days, 15);
  assert.ok(Math.abs(oldOrder!.until.getTime() - oldOrder!.at.getTime() - 15 * 86400000) < 1000);
  await orders.deleteOne({ number: historical });
  await orders.deleteOne({ number: discountedUrl.searchParams.get("number"), paid: false });
  const link = new URL(
    (
      await student
        .post("billing/order", {
          tier: "all",
          amount: 1,
          expectedAmount: 100,
          acceptTerms: true,
          termsVersion: "2026-12-21-v2",
        })
        .expect(200)
    ).body.url,
  );
  const number = link.searchParams.get("number");
  // Simulate the direct gateway against an isolated database and mocked provider.
  const simulated = randomUUID();
  const trackId = "15966442233311";
  await mongoose.connection.collection("consult_orders").insertOne({
    number: simulated,
    trackId,provider:"zibal",
    amount: 100,
    days: 30,
    paid: false,
  });
  process.env.CONSULT_ZIBAL_MERCHANT = "test-merchant";
  const originalFetch = globalThis.fetch;
  let verifications = 0;
  try {
    globalThis.fetch = async (url) => {
      if(String(url).endsWith("/inquiry")) return Response.json({result:100,status:-1,orderId:simulated,amount:1000});
      verifications++;
      return new Response(
        JSON.stringify({ result:100, status:1, refNumber:12345, orderId:simulated, amount:1000 }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    };
    await api
      .get("/api/payments/zibal")
      .query({ success:"0", status:"3",orderId:simulated,trackId })
      .expect(302)
      .expect("Location", "/?payment=pending");
    assert.equal(verifications, 0);
    await api
      .get("/api/payments/zibal")
      .query({ success:"1", status:"2",orderId:simulated,trackId })
      .expect(302)
      .expect("Location", "/?payment=verified");
    await api
      .get("/api/payments/zibal")
      .query({ success:"1", status:"2",orderId:simulated,trackId })
      .expect(302);
    assert.equal(verifications, 1);
    const completed = await mongoose.connection
      .collection("consult_orders")
      .findOne({ number: simulated });
    assert.equal(completed?.paid, true);
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.CONSULT_ZIBAL_MERCHANT;
    await mongoose.connection
      .collection("consult_orders")
      .deleteOne({ number: simulated });
  }
  // Actual callback route and local Mongo order using a strictly synthetic transport.
  const zibalNumber = randomUUID();
  const oldMode = process.env.CONSULT_ZIBAL_MODE;
  const oldMerchant = process.env.CONSULT_ZIBAL_MERCHANT;
  const oldNodeEnv = process.env.NODE_ENV;
  const originalZibalFetch = globalThis.fetch;
  let observed = 0;
  let mismatch = true;
  try {
    globalThis.fetch = async (target, init) => {
      const expected = String(target);
      assert.ok(["request","verify","inquiry"].some(a=>expected==="https://gateway.zibal.ir/v1/"+a));
      const data = JSON.parse(String(init?.body));
      assert.equal(data.merchant,"fixture-not-live");
      if(expected.endsWith("/request")){
        assert.equal(data.amount,1000);
        assert.equal(data.orderId,zibalNumber);
        return new Response(JSON.stringify({result:100,trackId:234567}),{status:200});
      }
      observed++;
      assert.equal(data.trackId,234567);
      return new Response(JSON.stringify({result:100,status:mismatch?-1:1,amount:mismatch?999:1000,refNumber:54321,orderId:zibalNumber}),{status:200});
    };
    process.env.NODE_ENV="production"; // only local fixture config; transport is mocked above
    process.env.CONSULT_ZIBAL_MODE="live";
    process.env.CONSULT_ZIBAL_MERCHANT="fixture-not-live";
    await mongoose.connection.collection("consult_orders").insertOne({
      number:zibalNumber,amount:100,days:30,paid:false,paymentProvider:"zibal"
    });
    const { beginZibal } = await import("../api/zibal");
    assert.equal(await beginZibal(zibalNumber,100),"https://gateway.zibal.ir/start/234567");
    await api.get("/api/payments/zibal").query({success:"0",trackId:"234567"}).expect(302);
    assert.equal(observed,1);
    await api.get("/api/payments/zibal").query({success:"1",trackId:"234567"}).expect(302).expect("Location","/?payment=pending");
    assert.equal((await mongoose.connection.collection("consult_orders").findOne({number:zibalNumber}))?.paid,false);
    mismatch=false;
    await api.get("/api/payments/zibal").query({success:"1",trackId:"234567"}).expect(302).expect("Location","/?payment=verified");
    await api.get("/api/payments/zibal").query({success:"1",trackId:"234567"}).expect(302);
    assert.equal(observed,3);
    const paid=await mongoose.connection.collection("consult_orders").findOne({number:zibalNumber});
    assert.equal(paid?.paid,true);
    assert.equal(paid?.ref,"zb_54321");
  } finally {
    globalThis.fetch=originalZibalFetch;
    if(oldMode===undefined)delete process.env.CONSULT_ZIBAL_MODE;else process.env.CONSULT_ZIBAL_MODE=oldMode;
    if(oldMerchant===undefined)delete process.env.CONSULT_ZIBAL_MERCHANT;else process.env.CONSULT_ZIBAL_MERCHANT=oldMerchant;
    if(oldNodeEnv===undefined)delete process.env.NODE_ENV;else process.env.NODE_ENV=oldNodeEnv;
    await mongoose.connection.collection("consult_orders").deleteOne({number:zibalNumber});
  }
  const payload2 = { number, ref: "test", amount: 100 };
  const { createHmac } = await import("node:crypto");
  const sign = createHmac("sha256", process.env.CONSULT_PAYMENT_SECRET)
    .update("paid." + number + ".100.test")
    .digest("hex");
  await api.post("/api/payments/callback").send(payload2).expect(403);
  for (let i = 0; i < 2; i++)
    await api
      .post("/api/payments/callback")
      .set("x-sampa-signature", sign)
      .send(payload2)
      .expect(200);
  const finance = (await student.get("billing")).body;
  assert.equal(finance.level, 3);
  assert.equal(finance.orders.length, 1);
  assert.equal(finance.orders[0].payout, 40);
  const receipt = { order: finance.orders[0]._id, receipt: "ABC-001" };
  await other.get("admin/finance").expect(403);
  await coach.post("admin/finance/settle", receipt).expect(403);
  await other.get("billing/earnings").expect(403);
  const own = (await coach.get("billing/earnings").expect(200)).body.orders;
  assert.equal(own.length, 1);
  assert.equal(own[0]._id, receipt.order);
  assert.equal(own[0].payout, 40);
  for (const key of ["number", "ref", "pricing"]) assert.ok(!(key in own[0]));
  const settlement = { order: receipt.order };
  await student.post("service/settlement", settlement).expect(403);
  await coach.post("service/settlement", settlement).expect(200);
  await coach.post("service/settlement", settlement).expect(409);
  assert.ok((await manager.get("admin/finance")).body.orders[0].requested);
  await manager.post("admin/finance/settle", receipt).expect(200);
  assert.equal(
    (await coach.get("billing/earnings")).body.orders[0].receipt,
    receipt.receipt,
  );
  await coach.post("service/settlement", settlement).expect(409);
  await manager.post("admin/finance/settle", receipt).expect(409);
  assert.equal(
    (await manager.get("admin/finance")).body.orders[0].receipt,
    receipt.receipt,
  );
  await manager
    .post("admin/coach", {
      email: "coach@example.org",
      capacity: 1,
      active: false,
      bio: "تجربی",
    })
    .expect(409);
  await manager
    .post("admin/assign", { student: student.id, coach: "", expected: "" })
    .expect(409);
  const exam = "exams/" + student.id;
  const { sheet } = await import("../academic");
  const items = sheet.parse([
    {
      prompt: "ضرب دو در دو",
      options: ["دو", "سه", "چهار", "پنج"],
      subject: "ریاضی",
      topic: "ضرب",
      answer: 3,
      difficulty: "آسان",
      explanation: "دو به اضافه دو",
    },
  ]);
  await manager
    .post("admin/library", {
      title: "آزمون تستی",
      kind: "آزمون",
      items,
      body: "",
      date: "",
    })
    .expect(200);
  // New resources are intentionally invisible until the existing management
  // review workflow approves an original or permission-backed source.
  const unreviewedCatalog = (await student.get("catalog").expect(200)).body;
  assert.ok(!unreviewedCatalog.some((resource: {title:string})=>resource.title==="آزمون تستی"));
  const queue = (await manager.get("admin/library").expect(200)).body;
  const reviewedResourceDraft = queue.find((resource: {title:string})=>resource.title==="آزمون تستی");
  assert.ok(reviewedResourceDraft,"Synthetic test resource must be available to the reviewer");
  assert.equal(reviewedResourceDraft.publicationState,"draft");
  await manager.get("admin/library/draft/"+reviewedResourceDraft._id).expect(200);
  await manager.post("admin/library/publish",{
    key:reviewedResourceDraft._id,
    rightsKind:"original",
    rightsReference:"Synthetic original test fixture",
    educationalReview:"Synthetic exercise review fixture",
    confirmed:true,
  }).expect(200);
  const entry = (await student.get("catalog").expect(200)).body.find((resource: {_id:string})=>resource._id===reviewedResourceDraft._id);
  assert.ok(entry,"Reviewed test resource must be visible to the student");
  assert.equal(entry.items, undefined);
  const paper = entry._id;
  assert.equal(
    (await student.get(exam + "/test/" + paper).expect(200)).body.items[0]
      .answer,
    undefined,
  );
  await other.get(exam).expect(403);
  await student.post(exam + "/submit", { paper, answers: [3] }).expect(200);
  await student.post(exam + "/submit", { paper, answers: [3] }).expect(409);
  const data = (await coach.get(exam)).body;
  assert.equal(data.results[0].percent, 100);
  await coach
    .post("advisor/" + student.id, { operation: "analysis", prompt: "" })
    .expect(403);
  // The selected-report endpoint must never invoke the external model in this test.
  const selectedAnalysis="advisor/"+student.id+"/exam-analysis";
  const planPriority="advisor/"+student.id+"/plan-priority";
  const rankRequest={candidates:[{id:"C1",kind:"unfinished",priority:0,minutes:20,tests:3,profileMatch:true,examErrors:2,examTotal:5},{id:"C2",kind:"review",priority:3,minutes:30,tests:4,profileMatch:false,examErrors:null,examTotal:null}]};
  await student.post(planPriority,rankRequest).expect(403);
  await other.post(planPriority,rankRequest).expect(403);
  await coach.post(planPriority,rankRequest).expect(403);
  assert.equal(fakeCalls,0);
  const requestDraft={resultId:data.results[0]._id,signature:"abc"};
  await student.post(selectedAnalysis,requestDraft).expect(403);
  await other.post(selectedAnalysis,requestDraft).expect(403);
  await coach.post(selectedAnalysis,requestDraft).expect(403);
  const oldExternalEnabled=process.env.CONSULT_EXTERNAL_AI_ENABLED;
  process.env.CONSULT_EXTERNAL_AI_ENABLED="false";
  await mongoose.connection.collection("consult_cases").updateOne({student:student.id},{$set:{ai:true}});
  try{
    await coach.post(selectedAnalysis,requestDraft).expect(503);
    await coach.post(planPriority,rankRequest).expect(403);
    await mongoose.connection.collection("consult_cases").updateOne({student:student.id},{$set:{aiContextVersion:"planning-history-v1"}});
    await coach.post(planPriority,rankRequest).expect(503);
    assert.equal(fakeCalls,0);
    const availability=await coach.get("advisor/"+student.id+"/availability").expect(200);
    assert.equal(availability.body.available,false);
    assert.equal(availability.body.eligible,false);
  }finally{
    await mongoose.connection.collection("consult_cases").updateOne({student:student.id},{$set:{ai:false}});
    if(oldExternalEnabled===undefined)delete process.env.CONSULT_EXTERNAL_AI_ENABLED;else process.env.CONSULT_EXTERNAL_AI_ENABLED=oldExternalEnabled;
  }
  // Valid test-only policy/eligibility and consent: route reaches the mocked gateway, never a provider.
  const policy={version:"test-policy-v1",provider:"openai",environment:"test",providerTermsReview:"fixture review",supportedRegionReview:"fixture review",legalReview:"fixture review",privacyReview:"fixture review",adultEligibilityProcessReview:"fixture review",ownerApproval:"fixture review",expiresAt:new Date(Date.now()+3600000).toISOString()};
  process.env.CONSULT_EXTERNAL_AI_POLICY=JSON.stringify(policy);process.env.CONSULT_EXTERNAL_AI_ENABLED="true";
  await mongoose.connection.collection("consult_ai_eligibility").insertOne({student:student.id,policyVersion:policy.version,adultVerified:true,regionEligible:true,reviewRef:"fixture approval",expiresAt:new Date(Date.now()+1800000)});
  await mongoose.connection.collection("consult_cases").updateOne({student:student.id},{$set:{ai:true,aiContextVersion:"planning-history-v1"}});
  try{
    const ranked=await coach.post(planPriority,rankRequest).expect(200);assert.deepEqual(ranked.body,{order:["C2","C1"],source:"model",status:"review-required"});assert.equal(fakeCalls,1);
    await coach.post(planPriority,{...rankRequest,studentName:"not permitted"}).expect(400);assert.equal(fakeCalls,1);
    invalidRank=true;await coach.post(planPriority,rankRequest).expect(503);assert.equal(fakeCalls,2);
  }finally{process.env.CONSULT_EXTERNAL_AI_ENABLED="false";delete process.env.CONSULT_EXTERNAL_AI_POLICY;await mongoose.connection.collection("consult_cases").updateOne({student:student.id},{$set:{ai:false,aiContextVersion:null}});}
  await student
    .post(exam + "/external", {
      title: "ماز",
      subject: "زیست",
      topic: "سلول",
      key: "123",
      answers: "113",
      difficulty: "متوسط",
    })
    .expect(200);
  const pdf = Buffer.from("%PDF-1.6 test");
  await api
    .post("/api/" + exam + "/file")
    .set("Authorization", student.auth)
    .type("application/pdf")
    .send(pdf)
    .expect(200);
  const file = (await coach.get(exam)).body.files[0];
  assert.equal(file.bytes, undefined);
  assert.deepEqual(
    (await coach.get(exam + "/file/" + file._id).expect(200)).body,
    pdf,
  );
  const pulse = (await coach.get("pulse").expect(200)).body;
  assert.equal(pulse[0].student, student.id);
  assert.equal(pulse[0].pending, 0);
  assert.equal(
    (await student.get(base)).body.current.inherited["0_0"],
    record.current._id,
  );
  // Pair isolation, bulk operations and media
  const limited = {
    email: "coach@example.org",
    bio: "تجربی",
    capacity: 1,
    active: true,
    limited: true,
  };
  await manager.post("admin/coach", limited).expect(200);
  await coach.post(base + "/plan", { ...payload, rev: 2 }).expect(403);
  await manager.post("admin/coach", { ...limited, limited: false }).expect(200);
  const group = { kind: "tag", value: "هدف", students: [student.id] };
  await other.post("groups", group).expect(403);
  await coach
    .post("groups", { ...group, students: [student.id, other.id] })
    .expect(403);
  await coach.post("groups", group).expect(200);
  assert.equal((await coach.get("pulse")).body[0].tag, "هدف");
  assert.equal((await student.get("pulse")).body[0].tag, undefined);
  await coach
    .post("groups", { ...group, kind: "exam", value: paper })
    .expect(200);
  await coach
    .post("groups", { ...group, kind: "message", value: "پیام گروهی" })
    .expect(200);
  const incoming = (await student.get(base)).body.events.find(
    (e: { kind: string }) => e.kind === "message",
  );
  await coach.post(base + "/event", {
    kind: "meeting", body: "بررسی گزارش", date: new Date(Date.now()+3600000).toISOString(),
  }).expect(200);
  const caseEvents = (await coach.get(base)).body.events;
  const meeting = caseEvents.find((e: {kind: string}) => e.kind === "meeting");
  const privateNote = caseEvents.find((e: {kind: string}) => e.kind === "private");
  await student.post(base + "/event", {
    kind: "message", body: "زمان جلسه مناسب است", reply: meeting._id,
  }).expect(200);
  await student.post(base + "/event", {
    kind: "message", body: "پاسخ", reply: privateNote._id,
  }).expect(400);
  const live = "live/" + student.id;
  await student.post(live + "/seen", { ids: [incoming._id] }).expect(200);
  await student
    .post(live + "/pin", { key: incoming._id, pinned: true })
    .expect(403);
  await coach
    .post(live + "/pin", { key: incoming._id, pinned: true })
    .expect(200);
  const received = (await coach.get(base)).body.events.find(
    (e: { _id: string }) => e._id === incoming._id,
  );
  assert.ok(received.seen && received.pinned);
  await student
    .post(base + "/event", {
      kind: "message",
      body: "پاسخ",
      reply: incoming._id,
    })
    .expect(200);
  assert.equal((await coach.get("pulse")).body[0].unanswered, true);
  await api
    .post("/api/" + live + "/media")
    .set("Authorization", student.auth)
    .type("application/pdf")
    .send(pdf)
    .expect(200);
  const fileId = (await coach.get(base)).body.events.find(
    (e: { media: string }) => e.media,
  ).media;
  await other.get(live + "/media/" + fileId).expect(403);
  assert.deepEqual((await coach.get(live + "/media/" + fileId)).body, pdf);
  const v = (await student.get(base)).body.current._id;
  await student
    .post(base + "/report", { ...report, version: v, correct: 10, wrong: 1 })
    .expect(400);
  await student
    .post(base + "/report", {
      ...report,
      version: v,
      correct: 8,
      wrong: 1,
      mastery: 4,
      focus: 5,
    })
    .expect(200);
  const { db } = await import("../api/db");
  await db("reports").updateOne(
    { version: v },
    { $set: { at: new Date(Date.now() - 20 * 86400000) } },
  );
  assert.equal((await coach.get("pulse")).body[0].pending, 0);
  await other.get("admin/office").expect(403);
  await student.post("service/rating", { rating: 5 }).expect(200);
  const changeRequest = (await student
    .post("service/request", { kind: "تغییر مشاور", reason: "زمان" })
    .expect(200)).body;
  assert.match(changeRequest.reference, /^[a-f0-9]{24}$/);
  await manager
    .post("admin/office/cost", { title: "هزینه", amount: 10 })
    .expect(200);
  const office = (await manager.get("admin/office").expect(200)).body;
  assert.equal(office.expenses[0].cost, 10);
  assert.equal(office.reviews[0].rating, 5);
  // The queue also includes the earlier account data request. Resolve the
  // intended service receipt, never an arbitrary first row.
  const ticket = office.tickets.find((row:{_id:string})=>row._id===changeRequest.reference);
  assert.ok(ticket,"Expected counselor-change request in the management queue");
  await manager
    .post("admin/office/resolve", {
      key: ticket._id,
      result: "بررسی شد",
    })
    .expect(200);
  const ownTickets=(await student.get("service").expect(200)).body;
  assert.equal(ownTickets.find((row:{_id:string})=>row._id===changeRequest.reference)?.result,"بررسی شد");
  assert.equal(ownTickets.find((row:{_id:string})=>row._id===privacyRequest.reference)?.result,undefined);
  assert.ok(office.logs.length);
  const { publishDue } = await import("../api/study");
  const due = new Date(Date.now() + 3600000).toISOString();
  const draft = (await coach.get(base)).body.draft;
  await coach
    .post(base + "/plan", { ...payload, rev: draft.rev, mode: "draft" })
    .expect(200);
  const writing = (await student.get(base)).body;
  assert.equal(writing.planStatus, "writing");
  assert.equal(writing.draft, null);
  assert.ok(writing.current);
  await coach
    .post(base + "/plan", {
      ...payload,
      rev: draft.rev + 1,
      due,
      reason: "اصلاح",
    })
    .expect(200);
  const pending = (await student.get(base)).body;
  assert.equal(pending.planStatus, "scheduled");
  assert.equal(pending.draft, null);
  const before = pending.current._id;
  await publishDue();
  assert.equal((await student.get(base)).body.current._id, before);
  await db("drafts").updateOne(
    { student: student.id },
    { $set: { due: new Date(1) } },
  );
  await Promise.all([publishDue(), publishDue()]);
  const scheduled = (await student.get(base)).body.current;
  assert.notEqual(scheduled._id, before);
  assert.equal(scheduled.reason, "اصلاح");
  assert.equal((await student.get(base)).body.planStatus, "published");
  assert.equal(await db("versions").countDocuments({ reason: "اصلاح" }), 1);
  // Two independent identities are linked only after a signed, short-lived proof.
  const jwt = (await import("jsonwebtoken")).default;
  process.env.SAMPA_BRIDGE_SECRET = randomUUID() + randomUUID();
  const state = randomUUID();
  const prove = () =>
    jwt.sign({ state, edits: 2 }, process.env.SAMPA_BRIDGE_SECRET!, {
      issuer: "sampanote.ir",
      audience: "my.sampanote.ir",
      subject: other.id,
      jwtid: randomUUID(),
      expiresIn: 90,
    });
  const proof = prove();
  await student.post("bridge/link", { state, proof }).expect(200);
  await other.post("bridge/link", { state, proof: prove() }).expect(403);
  const replay = await api.post("/api/bridge/login").send({ state, proof });
  assert.equal(replay.status, 409);
  const login = await api
    .post("/api/bridge/login")
    .send({ state, proof: prove() })
    .expect(200);
  assert.equal(
    (
      await api
        .get("/api/auth/me")
        .set("Authorization", "Bearer " + login.body.token)
    ).body.user.id,
    student.id,
  );
  await student.post("bridge/unlink", {}).expect(200);
  await api
    .post("/api/bridge/login")
    .send({ state, proof: prove() })
    .expect(403);
  await manager.get("admin/insights").expect(200);
  await other.get("admin/insights").expect(403);
  await coach.post("admin/finance/simulation", []).expect(403);
  await manager.post("admin/finance/simulation", []).expect(400);
  const sample = () => ({
    student: student.id,
    coach: coach.id,
    paid: true,
    tier: "all",
    amount: 100,
    payout: 40,
    number: randomUUID(),
    at: new Date(),
  });
  const oldCount = (await coach.get("billing/earnings")).body.orders.length;
  await db("orders").insertMany([
    ...Array.from({ length: 505 }, sample),
    { ...sample(), paid: false },
    { ...sample(), coach: other.id, student: coach.id },
  ]);
  const first = (await coach.get("billing/earnings").expect(200)).body;
  assert.equal(first.orders.length, 500);
  const last = (
    await coach.get("billing/earnings?before=" + first.next).expect(200)
  ).body;
  assert.equal(last.next, null);
  const all = [...first.orders, ...last.orders];
  assert.equal(new Set(all.map((o) => o._id)).size, 505 + oldCount);
  assert.ok(all.every((o) => o.paid && o.student !== coach.id));
  const purchases = (await coach.get("billing").expect(200)).body.orders;
  assert.equal(purchases.length, 1);
  assert.equal(purchases[0].student, coach.id);
  await manager
    .post("admin/assign", { student: student.id, coach: "" })
    .expect(200);
  await coach.get(base).expect(403);
  await coach.get(exam + "/file/" + file._id).expect(403);
  assert.equal((await coach.get("pulse")).body.length, 0);
});
