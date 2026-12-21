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
  const roles: Record<string, string[]> = {
    [body.user.id]: ["owner"],
    [coach]: ["advisor"],
  };
  delete process.env.SCM_AUTHORIZATION;
  process.env.scm_redemption_enabled = "false";
  if (process.env.TEST_DONUT === "1") {
    // All fixtures live in this process's disposable replica, never the configured database.
    const { table } = await import("../api/economy/store");
    const { User } = await import("../../server/src/models/User.js");
    const { encode } = await import("../api/economy/treasury");
    const { genesis } = await import("../economy/coin");
    const ids = [coach, body.user.id];
    for (const [i, name] of [
      "نیلوفر کریمی",
      "امیر کاظمی",
      "آوا زمانی",
      "آریا صادقی",
      "سارا محمدی",
    ].entries()) {
      const _id = new mongoose.Types.ObjectId();
      await User.collection.insertOne({
        _id,
        name,
        email: "sample" + i + "@example.org",
      });
      roles[String(_id)] = ["advisor"];
      ids.push(String(_id));
    }
    const v = genesis();
    const at = new Date();
    for (const period of ["recent", "earlier"])
      await table("periods").insertOne({
        _id: period,
        title: period === "recent" ? "آذر ۱۴۰۵" : "آبان ۱۴۰۵",
        status: "settled",
        start: new Date(+at - (period === "recent" ? 30 : 60) * 86400000),
      });
    for (const [i, tokens] of [
      247500000n,
      85000000n,
      318200000n,
      174250000n,
      129050000n,
      46000000n,
      0n,
    ].entries()) {
      if (!tokens) continue;
      const member = ids[i];
      v.active += tokens;
      v.frozen -= tokens;
      v.cash += tokens / 1000n;
      await table("wallets").insertOne({
        _id: member,
        active: String(tokens),
        received: String(tokens),
      });
      for (const period of ["recent", "earlier"]) {
        const amount = period === "recent" ? tokens / 4n : (tokens * 3n) / 4n;
        await table("journal").insertOne({
          _id: randomUUID(),
          asset: "MICRO_SCM",
          member,
          period,
          amount: String(amount),
          at,
          op: "scm.confirm",
          credit: "reserved",
          debit: "active:" + member,
        });
      }
    }
    const { consent } = await import("../api/economy/treasury");
    const { hash } = await import("../api/economy/store");
    const { valuation } = await import("../economy/coin");
    const { wire } = await import("../api/economy/ledger");
    const proof = "test only";
    process.env.SCM_AUTHORIZATION = JSON.stringify({
      legal: proof,
      accounting: proof,
      ownerApproval: proof,
      genesisAuthorization: proof,
      reserveOwnership: proof,
      redemptionTerms: proof,
      unallocated: "segregated",
      valuation: "onProcessing",
      initialToman: "1000",
      environment: "test",
    });
    process.env.scm_redemption_enabled = "true";
    const prices = [
      1000000, 1010000, 1045000, 1052000, 1052000, 1076000, 1122000, 1122000,
      1159000, 1171000, 1171000, 1230000, 1250375,
    ];
    for (const [i, cash] of prices.entries()) {
      v.cash = BigInt(cash);
      await table("prices").insertOne({
        _id: randomUUID(),
        price: wire(valuation(v)),
        at: new Date(+at - (prices.length - 1 - i) * 86400000),
        kind: "reserve",
        cash: String(cash),
      });
    }
    await table("treasury").insertOne({
      _id: "SCM",
      ...encode(v),
      policyHash: hash(consent()),
    });
  }
  process.env.ECONOMY_ROLES = JSON.stringify(roles);
  for (const f of [
    "economy_v1",
    "contribution_engine",
    "payroll_engine",
    "scm_v2",
    "scm_wallet",
  ])
    process.env[f + "_enabled"] =
      process.env.TEST_BASE === "1" ? "false" : "true";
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
