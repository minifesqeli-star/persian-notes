// Run after a production build with NODE_ENV=test and Python Playwright.
// Both sides of the bank redirect are local. Never use a real merchant here.
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import request from "supertest";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";

if (process.env.NODE_ENV !== "test") throw Error("Requires NODE_ENV=test");
process.env.CONSULT_ZARIN_MERCHANT = randomUUID();
process.env.CONSULT_ZARIN_SANDBOX = "false";
const { app, init } = await import("../api/app");
const { db } = await import("../api/db");
const mongo = await MongoMemoryServer.create();
const original = globalThis.fetch;
try {
  await mongoose.connect(mongo.getUri());
  await init();
  const password = randomUUID();
  const { body } = await request(app)
    .post("/api/auth/register")
    .send({
      name: "کاربر نمونه",
      email: "checkout@example.org",
      password,
    })
    .expect(201);
  const student = body.user.id,
    coach = new mongoose.Types.ObjectId().toHexString();
  await db("coaches").insertOne({
    uid: coach,
    active: true,
    name: "مشاور نمونه",
    capacity: 10,
    bio: "مشاوره",
  });
  await db("cases").insertOne({
    student,
    coach,
    name: "کاربر نمونه",
    grade: "دوازدهم تجربی",
    goal: "پزشکی",
    closed: false,
    updated: new Date(),
  });
  await db("offers").insertOne({
    tier: "smart",
    days: 30,
    share: 40,
    amount: 2490000,
    enabled: true,
  });
  await db("coupons").insertOne({
    code: "SALE",
    percent: 20,
    expires: new Date(Date.now() + 86400000),
  });
  let calls = 0,
    callback: URL | undefined;
  globalThis.fetch = async (url, options) => {
    const data = JSON.parse(String(options?.body));
    const base = "https://payment.zarinpal.com/pg/v4/payment/";
    if (url === base + "request.json") {
      assert.equal(data.amount, 14320000);
      callback = new URL(data.callback_url);
      assert.equal(callback.origin, "https://sampastudy.ir");
      const authority = String(++calls).padStart(36, "A");
      callback.searchParams.set("Authority", authority);
      callback.searchParams.set("Status", calls === 1 ? "NOK" : "OK");
      return Response.json({ data: { code: 100, authority } });
    }
    if (url === base + "inquiry.json")
      return Response.json({ data: { code: 100, status: "FAILED" } });
    assert.equal(url, base + "verify.json");
    assert.equal(data.amount, 14320000);
    return Response.json({ data: { code: 100, ref_id: 873411 } });
  };
  const server = createServer((req, res) => {
    if (req.url === "/mock-return" && callback) {
      res.writeHead(302, { Location: callback.pathname + callback.search });
      res.end();
    } else app(req, res);
  }).listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error("No port");
    const runner = spawn("python3", ["test/payment_browser.py"], {
      env: {
        PATH: process.env.PATH,
        CHROMIUM_PATH: process.env.CHROMIUM_PATH,
        TEST_PASSWORD: password,
        TEST_PORT: String(addr.port),
      },
      stdio: "inherit",
    });
    const [exit] = await once(runner, "exit");
    assert.equal(exit, 0);
    assert.equal(calls, 2);
    assert.equal(
      await db("orders").countDocuments({
        student,
        paid: true,
        amount: 1432000,
      }),
      1,
    );
  } finally {
    server.close();
  }
} finally {
  globalThis.fetch = original;
  await mongoose.disconnect();
  await mongo.stop();
}
