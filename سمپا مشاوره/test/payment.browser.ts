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
process.env.CONSULT_ZIBAL_MERCHANT = randomUUID();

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
    const base = "https://gateway.zibal.ir/v1/";
    assert.equal(data.merchant, process.env.CONSULT_ZIBAL_MERCHANT);
    if (url === base + "request") {
      assert.equal(data.amount, 14320000);
      callback = new URL(data.callbackUrl);
      assert.equal(callback.href, "https://sampastudy.ir/api/payments/zibal");
      const trackId = 15966442233310 + ++calls;
      callback.searchParams.set("trackId", String(trackId));
      callback.searchParams.set("orderId", data.orderId);
      callback.searchParams.set("success", calls === 1 ? "0" : "1");
      callback.searchParams.set("status", calls === 1 ? "3" : "2");
      return Response.json({ result: 100, trackId });
    }
    const orderId = callback?.searchParams.get("orderId");
    assert.equal(String(data.trackId), callback?.searchParams.get("trackId"));
    if (url === base + "inquiry")
      return Response.json({
        result: 100,
        orderId,
        status: -1,
        amount: 14320000,
        refNumber: null,
      });
    assert.equal(url, base + "verify");
    return Response.json({
      result: 100,
      orderId,
      status: 1,
      amount: 14320000,
      refNumber: 873411,
    });
  };
  const server = createServer(async (req, res) => {
    if(req.url==="/mock-expire"&&callback){
      await db("orders").updateOne({number:callback.searchParams.get("orderId")},{$set:{paymentLinkStartedAt:new Date(Date.now()-300001)}});
      res.writeHead(204);res.end();return;
    }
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
    assert.equal(await db("orders").countDocuments({student,paid:false,paymentState:"expired"}),1);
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
