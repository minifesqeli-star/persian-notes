import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";

import request from "supertest";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";

if (process.env.NODE_ENV !== "test") throw Error("Requires NODE_ENV=test");
process.env.ADMIN_EMAILS = "economy@example.org";
const { app, init } = await import("../api/app");
const { migrate } = await import("../api/economy/store");
const { db } = await import("../api/db");
const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
try {
  await mongoose.connect(mongo.getUri());
  await init();
  await migrate();
  const password = randomUUID();
  const { body } = await request(app)
    .post("/api/auth/register")
    .send({ name: "مدیر نمونه", email: "economy@example.org", password })
    .expect(201);
  const mentor = await request(app)
    .post("/api/auth/register")
    .send({ name: "مشاور نمونه", email: "mentor@example.org", password })
    .expect(201);
  const coach = mentor.body.user.id;
  await db("coaches").insertOne({
    uid: coach,
    active: true,
    name: "مشاور نمونه",
    capacity: 6,
    bio: "مشاوره",
    email: "mentor@example.org",
  });
  for (const [i, name] of [
    "نیلوفر کریمی",
    "آریا صادقی",
    "سارا محمدی",
  ].entries()) {
    const student = new mongoose.Types.ObjectId().toHexString();
    const at = new Date(Date.now() - (i + 1) * 86400000);
    await db("cases").insertOne({
      student,
      coach,
      name,
      closed: false,
      grade: "دوازدهم",
      goal: "پزشکی",
      updated: at,
    });
    await db("orders").insertOne({
      coach,
      student,
      at,
      paid: true,
      tier: ["smart", "base", "all"][i],
      amount: [1790000, 890000, 2690000][i],
      payout: [895000, 445000, 1345000][i],
      number: randomUUID(),
      until: new Date(+at + 30 * 86400000),
      ...(i === 1
        ? { requested: at }
        : i === 2
          ? { settled: at, receipt: "sample-11" }
          : {}),
    });
  }
  process.env.ECONOMY_ROLES = JSON.stringify({
    [body.user.id]: ["owner"],
    [coach]: ["advisor"],
  });
  for (const f of [
    "economy_v1",
    "contribution_engine",
    "payroll_engine",
    "scm_v2",
    "scm_wallet",
  ])
    process.env[f + "_enabled"] =
      process.env.TEST_BASE === "1" ? "false" : "true";
  delete process.env.SCM_AUTHORIZATION;
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const addr = server.address();
    if (!addr || typeof addr === "string") throw Error("No port");
    const runner = spawn("python3", ["test/economy_browser.py"], {
      env: {
        ...process.env,
        TEST_PASSWORD: password,
        TEST_PORT: String(addr.port),
      },
      stdio: "inherit",
    });
    const [status] = await once(runner, "exit");
    if (status !== 0) throw Error("Browser tests failed");
  } finally {
    server.close();
  }
} finally {
  await mongoose.disconnect();
  await mongo.stop();
}
