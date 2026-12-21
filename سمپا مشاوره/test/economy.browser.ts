import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";
import { app, init } from "../api/app";
import { migrate } from "../api/economy/store";
import request from "supertest";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";

if (process.env.NODE_ENV !== "test") throw Error("Requires NODE_ENV=test");
const mongo = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
try {
  await mongoose.connect(mongo.getUri());
  await init();
  await migrate();
  const password = randomUUID();
  const { body } = await request(app)
    .post("/api/auth/register")
    .send({ name: "کاربر آزمایش", email: "economy@example.org", password })
    .expect(201);
  process.env.ECONOMY_ROLES = JSON.stringify({ [body.user.id]: ["owner"] });
  for (const f of [
    "economy_v1",
    "contribution_engine",
    "payroll_engine",
    "scm_v2",
    "scm_wallet",
  ])
    process.env[f + "_enabled"] = "true";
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
