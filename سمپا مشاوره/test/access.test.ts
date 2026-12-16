import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { randomUUID } from "node:crypto";
test("registration, counselor assignment and isolation", async (t) => {
  process.env.ADMIN_EMAILS = "manager@example.org";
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
  assert.equal((await student.get("desk")).body.cases[0].coach, "");
  await manager
    .post("admin/assign", { student: student.id, coach: coach.id })
    .expect(200);
  assert.equal((await coach.get("desk")).body.cases.length, 1);
  assert.equal((await other.get("desk")).body.cases.length, 0);
  const base = "study/" + student.id;
  const { blank } = await import("../plan");
  const plan = blank();
  plan.cells["0_0"] = {
    subject: "شیمی",
    topic: "محلول",
    categoryId: "",
    testCount: "15",
  };
  const payload = { plan, rev: 0, mode: "publish" };
  await other.get(base).expect(403);
  await student.post(base + "/plan", payload).expect(403);
  await coach.post(base + "/plan", payload).expect(200);
  await coach.post(base + "/plan", payload).expect(409);
  await coach
    .post(base + "/event", { kind: "private", body: "یادداشت" })
    .expect(200);
  const record = (await student.get(base)).body;
  assert.equal(record.events.length, 0);
  assert.equal(record.draft, null);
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
  await student.post("billing/order", { tier: "all" }).expect(503);
  process.env.CONSULT_CHECKOUT_URL = "https://example.invalid/pay";
  process.env.CONSULT_PAYMENT_SECRET = randomUUID();
  const link = new URL(
    (
      await student
        .post("billing/order", { tier: "all", amount: 1 })
        .expect(200)
    ).body.url,
  );
  const number = link.searchParams.get("number");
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
  await manager.post("admin/finance/settle", receipt).expect(200);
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
  const entry = (await student.get("catalog")).body[0];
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
  assert.equal(pulse[0].pending, 1);
  await manager.get("admin/insights").expect(200);
  await other.get("admin/insights").expect(403);
  await manager
    .post("admin/assign", { student: student.id, coach: "" })
    .expect(200);
  await coach.get(base).expect(403);
  await coach.get(exam + "/file/" + file._id).expect(403);
  assert.equal((await coach.get("pulse")).body.length, 0);
});
