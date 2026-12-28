import { importCleared } from "../api/economy/bank";
import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryReplSet } from "mongodb-memory-server";
import { randomUUID } from "node:crypto";
import request from "supertest";
import { db } from "../api/db";
import { migrate, table, verifyFinanceMode } from "../api/economy/store";
import { app, init } from "../api/app";
import { pricing } from "../economy/taxEngine";
import { makePdf } from "../api/economy/statementPdf";

test("Finance 2.0: verified sales, two advisors, documents, payment races, audits and next-period corrections", async (t) => {
  const replica = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  t.after(async () => {
    await mongoose.disconnect();
    await replica.stop();
  });
  await mongoose.connect(replica.getUri());
  await init();
  await migrate();
  const api = request(app);
  async function actor(name: string) {
    const { body } = await api
      .post("/api/auth/register")
      .send({ name, email: name + "@example.org", password: randomUUID() })
      .expect(201);
    const auth = "Bearer " + body.token;
    return {
      auth,
      id: body.user.id as string,
      watch: (after?: number) =>
        api
          .get("/api/economy/market/watch")
          .set("Authorization", auth)
          .query(after === undefined ? {} : { after }),
      get: () => api.get("/api/economy").set("Authorization", auth),
      post: (op: string, input: object, nonce = randomUUID()) =>
        api
          .post("/api/economy/" + op)
          .set("Authorization", auth)
          .send(
            op.startsWith("quote/")
              ? input
              : { input, nonce, reason: "آزمون تراکنش مستقل" },
          ),
    };
  }
  const a = await actor("manager"),
    b = await actor("approver"),
    m = await actor("advisor"),
    n = await actor("second");
  process.env.finance_v2_enabled = "true";
  process.env.FINANCE_DOCUMENT_KEY = Buffer.alloc(32, 7).toString("base64");
  process.env.ECONOMY_ROLES = JSON.stringify({
    [a.id]: ["owner"],
    [b.id]: ["owner"],
    [m.id]: ["advisor"],
    [n.id]: ["advisor"],
  });
  await assert.rejects(verifyFinanceMode());
  await migrate();
  await verifyFinanceMode();
  process.env.finance_v2_enabled = "false";
  await assert.rejects(verifyFinanceMode());
  process.env.finance_v2_enabled = "true";
  async function ok(user: typeof a, op: string, input: object) {
    const r = await user.post("f2." + op, input);
    assert.equal(r.status, 200, op + ":" + JSON.stringify(r.body));
    return r.body;
  }
  const config = {
    year: 1403,
    month: 1,
    due: "2025-01-01T00:00:00.000Z",
    calls: "pending",
    refundDays: 7,
  };
  const p = (await ok(a, "open", config)).id;
  const when = new Date("2024-04-04T10:00:00Z");
  const fiscal = pricing(1000000n, 1000000n, +when);
  const sale = {
    number: "ordinary",
    paid: true,
    at: when,
    ref: "sample-ordinary",
    amount: 1000000,
    fiscal,
    provider: "zibal",
  };
  await db("orders").insertMany([
    sale,
    {
      ...sale,
      number: "duplicate",
      ref: "duplicate",
      paymentState: "duplicate-review",
    },
    {
      ...sale,
      number: "expired",
      ref: "void",
      paid: false,
      paymentState: "expired",
    },
    { ...sale, number: "mirror", ref: "test-v2", purchaseVersion: 2 },
  ]);
  await db("purchase_v2_orders").insertOne({
    id: "mirror",
    studentId: "test",
    quote: { fiscal, amountToman: 1000000 },
    payment: {
      state: "verified",
      confirmation: {
        verifiedAt: +when,
        amountToman: 1000000,
        verificationId: "test-v2",
      },
    },
  });
  const period = { period: p };
  const ref = {
    order: "ordinary",
    evidence: "mock bank detail",
    date: when.toISOString(),
    receipt: "incoming-12345",
    reference: sale.ref,
    amount: "990000",
    settled: "990000",
    fee: "10000",
    tax: "accepted",
    ...period,
  };
  assert.equal(
    (await ok(a, "reconcile", { ...ref, amount: "90000" })).matched,
    false,
  );
  assert.equal((await ok(a, "reconcile", ref)).matched, true);
  await a.post("f2.reconcile", ref).expect(409);
  const file = (await makePdf("قرارداد آزمایشی", ["سند تست"], "abc")).toString(
    "base64",
  );
  await table("rates").insertOne({
    _id: "rates",
    effective: new Date(0),
    status: "published",
    rates: [],
  });
  const account = "123456789012345678901234";
  const iban =
    "IR" +
    String(98n - (BigInt(account + "182700") % 97n)).padStart(2, "0") +
    account;
  const base = {
    iban,
    account,
    nationalId: "0000000000",
    identity: "مشاور نمونه",
    insurance: "ثبت شده",
    deduction: "بدون کسر",
    deadline: "سررسید ثبت شده",
    start: "2024-01-01T00:00:00.000Z",
    end: "2024-12-01T00:00:00.000Z",
    book: "rates",
    file,
  };
  for (const [member, amount] of [
    [m.id, "1000000"],
    [n.id, "2000000"],
  ] as const) {
    await ok(a, "contract", { ...base, member, number: member });
    await table("tasks").insertOne({
      _id: member,
      period: p,
      participants: [member],
      allocated: { [member]: amount },
      microCP: amount,
      rate: { title: "بررسی گزارش" },
      code: "C07",
      by: member,
      status: "underReview",
      performed: when,
      book: "rates",
      history: [],
    });
    await a.post("task.approve", { id: member }).expect(200);
    await a.post("task.approve", { id: member }).expect(409);
  }
  await ok(a, "hold", { id: n.id, frozen: true });
  assert.equal((await a.get()).body.summary.units, "1000000");
  await ok(a, "hold", { id: n.id, frozen: false });
  await m.post("f2.open", config).expect(403);
  await ok(a, "refund", {
    ...period,
    order: "ordinary",
    amount: "100000",
    date: when.toISOString(),
    receipt: "return-123",
    evidence: "bank evidence",
  });
  await ok(a, "reserve", {
    ...period,
    year: "1403",
    amount: "100000",
    evidence: "tax estimate signed",
  });
  await ok(a, "deduction", {
    ...period,
    member: m.id,
    amount: "100",
    title: "بیمه",
    evidence: "document-id",
  });
  const expense = await ok(a, "expense", {
    ...period,
    amount: "11000",
    inputVat: "1000",
    category: "server",
    invoice: "inv-471",
    receipt: "cost-888",
    title: "سرور",
    supplier: "عرضه‌کننده",
    payer: "مدیر",
    date: when.toISOString(),
    file,
  });
  await ok(b, "accept", { ...expense, tax: "accepted" });
  const extra = await ok(a, "deduction", {
    ...period,
    member: m.id,
    amount: "20",
    title: "ثبت نادرست",
    evidence: "incorrect insurance",
  });
  const reversal = {
    ...period,
    original: extra.id,
    evidence: "cancelled insurance",
  };
  await ok(b, "reverseDeduction", reversal);
  await b.post("f2.reverseDeduction", reversal).expect(409);
  const view = (await a.get()).body;
  assert.equal(view.summary.net, "1800000");
  assert.equal(view.summary.advisors, "1170000");
  assert.equal(view.summary.expenses, "20000");
  assert.equal(view.sales.length, 2);
  const record = view.sales.find((s: any) => s.order === "ordinary");
  assert.deepEqual(
    [record.fee, record.settled, record.refunded],
    ["10000", "990000", "100000"],
  );
  await table("tasks").insertOne({
    _id: "unfinished",
    rate: { title: "بازبینی گزارش", cp: "1", unit: "item" },
    performed: when,
    code: "C07",
    book: "rates",
    period: p,
    participants: [m.id],
    status: "draft",
    by: m.id,
    history: [],
  });
  await a.post("f2.review", period).expect(409);
  await ok(a, "exclude", { id: "unfinished" });
  await ok(a, "review", period);
  await ok(a, "calculate", period);
  await a.post("f2.approve", period).expect(403);
  await ok(b, "approve", period);
  await ok(a, "publish", period);
  const coach = (await m.get()).body;
  const root = "/api/economy/v2/";
  const path = root + "file/documents/" + coach.documents[0]._id;
  await api.get(path).set("Authorization", n.auth).expect(403);
  const pdf = await api.get(path).set("Authorization", m.auth).expect(200);
  assert.equal(pdf.body.subarray(0, 4).toString(), "%PDF");
  for (const format of ["csv", "pdf"]) {
    const report = root + "report?period=" + p + "&scope=year&format=" + format;
    await api.get(report).set("Authorization", m.auth).expect(403);
    const r = await api.get(report).set("Authorization", a.auth).expect(200);
    if (format === "csv") assert.match(r.text, /گزارش|ناخالص/);
  }
  if (process.env.FINANCE_E2E_DIR) {
    const { writeFile } = await import("node:fs/promises");
    await writeFile(
      process.env.FINANCE_E2E_DIR + "/finance-coach.json",
      JSON.stringify(coach),
    );
    await writeFile(
      process.env.FINANCE_E2E_DIR + "/finance-admin.json",
      JSON.stringify((await a.get()).body),
    );
    await writeFile(
      process.env.FINANCE_E2E_DIR + "/finance-test.pdf",
      pdf.body,
    );
  }
  assert(
    !coach.sales &&
      !coach.summary &&
      coach.contracts.length === 1 &&
      !coach.contracts[0].private,
  );
  assert.equal(coach.documents.length, 1);
  assert.equal(coach.statements.length, 1);
  assert.deepEqual(Object.keys(coach.statements[0].value), ["value"]);
  assert.deepEqual(Object.keys(coach.personal.value), ["value"]);
  assert.equal(coach.statements[0].due, "389900");
  if (process.env.FINANCE_BROWSER === "1") {
    const { financeBrowser } = await import("../deploy/finance2-browser");
    await financeBrowser(app, a.auth, m.auth, m.id);
  }
  await n.get().query({ member: m.id }).expect(400);
  for (const st of (await a.get()).body.statements) {
    const receipt = "bank-" + st.member;
    await importCleared([
      {
        receipt,
        target: st._id,
        kind: "payment.record",
        amount: st.due,
        unit: "TOMAN",
        posted: new Date().toISOString(),
        verifiedBy: b.id,
        sourceDocument: "statement-test",
        status: "cleared",
      },
    ]);
    const pay = () => a.post("f2.pay", { id: st._id, receipt });
    const pair = await Promise.all([pay(), pay()]);
    assert.deepEqual(
      pair.map((r) => r.status).sort(),
      [200, 409],
      JSON.stringify(pair.map((r) => r.body)),
    );
  }
  await ok(a, "settle", period);
  await ok(b, "close", period);
  assert.equal((await a.get()).body.vault.frozen, "10000000000");
  await a.post("f2.calculate", period).expect(409);
  const { backupFinancialData } = await import("../api/economy/backup");
  const { mkdir, readFile, rm } = await import("node:fs/promises");
  const output = process.cwd() + "/build/finance2-backups";
  await mkdir(output, { recursive: true });
  const backup = await backupFinancialData(output);
  const manifest = JSON.parse(
    await readFile(backup.folder + "/manifest.json", "utf8"),
  );
  assert(
    manifest.manifest.some(
      (r: any) => r.name === "consult_econ_payments" && r.rows === 2,
    ),
  );
  await rm(backup.folder, { recursive: true });
  const old = await table("periods").findOne({ _id: p });
  const newer = (await ok(a, "open", { ...config, month: 2 })).id;
  await ok(b, "correction", {
    period: newer,
    original: p,
    amount: "20000",
    vat: "0",
    direction: "increase",
    evidence: "correction-proof",
  });
  assert.deepEqual(await table("periods").findOne({ _id: p }), old);
  const reserve = {
    period: newer,
    year: "1402",
    amount: "10000",
    evidence: "previous-year-license",
  };
  const nonce = randomUUID();
  const saved = await a.post("f2.reserve", reserve, nonce).expect(200);
  assert.equal(
    (await a.post("f2.reserve", reserve, nonce).expect(200)).body.id,
    saved.body.id,
  );
  await a
    .post("f2.reserve", { ...reserve, amount: "20000" }, nonce)
    .expect(409);
  await ok(b, "assessment", {
    period: newer,
    year: "1402",
    amount: "4000",
    evidence: "tax-final-decision",
  });
  await b
    .post("f2.assessment", {
      period: newer,
      year: "1402",
      amount: "2000",
      evidence: "tax-final-decision",
    })
    .expect(409);
  const pending = (await a.get()).body.summary;
  assert.deepEqual(
    [pending.reserve, pending.net, pending.unallocated],
    ["4000", "16000", "10400"],
  );
  for (const [actor, op] of [
    [a, "review"],
    [a, "calculate"],
    [b, "approve"],
    [a, "publish"],
    [a, "settle"],
    [b, "close"],
  ] as const)
    await ok(actor, op, { period: newer });
  const balance = (await a.get()).body.ledger;
  assert.equal(balance.incomePayable, "4000");
  assert.equal(balance.taxReserve, "100000");
  const next = (await ok(a, "open", { ...config, month: 3 })).id;
  const carry = {
    period: next,
    original: newer,
    amount: "10400",
    evidence: "carry forward",
  };
  await ok(b, "release", carry);
  await b.post("f2.release", carry).expect(409);
  assert.equal((await a.get()).body.summary.budget, "10400");
  const final = (await m.get()).body;
  assert.equal(final.documents.length, 2);
  assert.equal((await a.post("reconcile", {})).body.ok, true);
});
