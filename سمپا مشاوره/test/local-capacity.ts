/** Ephemeral synthetic users and loopback only. No target URL, account or database inputs. */
import { MongoMemoryServer } from "mongodb-memory-server";
import { randomBytes } from "node:crypto";
import { once } from "node:events";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import { blank, serial, today } from "../plan";
const secret = randomBytes(48).toString("hex");
const mongo = await MongoMemoryServer.create();
Object.assign(process.env, {
  NODE_ENV: "production",
  JWT_SECRET: secret,
  CONSULT_MONGO_URI: mongo.getUri(),
  MAIL_DEBUG: "false",
  AUTH_REDIS_URL: "",
});
const { app, init } = await import("../api/app");
const { db } = await import("../api/db");
await mongoose.connect(mongo.getUri());
await init();
const users = Array.from({ length: 1000 }, (_, i) => ({
  _id: new mongoose.Types.ObjectId(),
  email: "study" + i + "@example.invalid",
  role: "user",
  tokenVersion: 0,
  blocked: false,
}));
const coach = String(new mongoose.Types.ObjectId());
await mongoose.connection.collection("users").insertMany(users);
const cases = users.map(({ _id }) => ({ student: String(_id), coach }));
await db("cases").insertMany(cases);
const plan = blank();
const currentDay=serial(today())-serial(plan.startDate);
if(currentDay<0||currentDay>6)throw Error("QA period invalid");
for (let day = currentDay; day < 14; day++)
  for (let part = 0; part < 5; part++)
    plan.cells[day + "_" + part] = {
      subject: "زیست‌شناسی",
      categoryId: "review_test",
      testCount: "15",
      topic: "مرور",
    };
await db("versions").insertMany(
  cases.map((s) => ({ ...s, at: new Date(), plan })),
);
const headers = cases.map(({ student }) => ({
  Authorization:
    "Bearer " + jwt.sign({ sub: student, ver: 0 }, secret, { expiresIn: 120 }),
}));
const server = app.listen(0, "127.0.0.1", 2048);
await once(server, "listening");
const addr = server.address();
if (!addr || typeof addr === "string") throw Error("listen");
try {
  const start = performance.now();
  const settled = await Promise.allSettled(
    headers.map(async (h, i) => {
      const path = ["desk", "pulse", "study/" + cases[i].student][i % 3];
      const t = performance.now();
      const response = await fetch(
        "http://127.0.0.1:" + addr.port + "/api/" + path,
        { headers: h, signal: AbortSignal.timeout(30000) },
      );
      const data = (await response.json()) as { student: string }[] & {
        cases: { student: string }[];
        current: { student: string };
      };
      const record =
        path === "desk"
          ? data.cases[0]
          : path === "pulse"
            ? data[0]
            : data.current;
      if (!response.ok || record.student !== cases[i].student)
        throw Error("Unexpected response");
      if (process.argv.includes("--journey")) {
        const load = async (path: string, body?: object) => {
          const r = await fetch(
            "http://127.0.0.1:" + addr.port + "/api/" + path,
            {
              headers: { ...h, "Content-Type": "application/json" },
              signal: AbortSignal.timeout(60000),
              method: body ? "POST" : "GET",
              body: body ? JSON.stringify(body) : undefined,
            },
          );
          if (!r.ok) throw Error(path + " " + r.status);
          return await r.json();
        };
        const base = "study/" + cases[i].student;
        const current = await load(base);
        await load(base + "/report", {
          version: current.current._id,
          key: currentDay+"_0",
          minutes: 55,
          tests: 15,
          note: "",
          done: true,
        });
        const pulse = await load("pulse");
        if (pulse[0].pending !== 4||pulse[0].scheduled!==5) throw Error("wrong workload: "+JSON.stringify({pending:pulse[0].pending,scheduled:pulse[0].scheduled,currentDay}));
      }
      return Math.round(performance.now() - t);
    }),
  );
  const stats=settled.flatMap(r=>r.status==="fulfilled"?[r.value]:[]);
  const errors=settled.filter(r=>r.status==="rejected");
  if(errors.length){console.error({completed:stats.length,failed:errors.length,firstError:String(errors[0].reason)});throw Error("Synthetic journey failed");}
  stats.sort((a, b) => a - b);
  console.log({
    users: stats.length,
    requests: stats.length * (process.argv.includes("--journey") ? 4 : 1),
    totalMs: Math.round(performance.now() - start),
    p50: stats[499],
    p95: stats[949],
    p99: stats[989],
  });
} finally {
  server.close();
  server.closeAllConnections();
  await mongoose.disconnect();
  await mongo.stop();
}
