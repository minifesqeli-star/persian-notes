import { test } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";

test("public coach list contains only eligible display profiles", async (t) => {
  const mongo = await MongoMemoryServer.create();
  t.after(async () => {
    await mongoose.disconnect();
    await mongo.stop();
  });
  await mongoose.connect(mongo.getUri());
  const { app } = await import("../api/app");
  const { db } = await import("../api/db");
  const { User } = await import("../../server/src/models/User.js");
  const users = await User.create([
    { name: "مشاور واقعی", email: "coach@example.org", passwordHash: "synthetic" },
    { name: "مدیر", email: "admin@example.org", passwordHash: "synthetic", role: "admin" },
    { name: "مسدود", email: "blocked@example.org", passwordHash: "synthetic", blocked: true },
    { name: "غیرفعال", email: "inactive@example.org", passwordHash: "synthetic" },
    { name: "نام خصوصی", email: "private@example.org", passwordHash: "synthetic" },
  ]);
  const fixture = users.map((user, i) => ({
    uid: String(user._id),
    name: i === 4 ? "private@example.org" : user.name,
    bio: "معرفی",
    email: user.email,
    active: i !== 3,
    capacity: 2,
  }));
  await db("coaches").insertMany(fixture);
  const { body } = await request(app).get("/api/coaches").expect(200);
  assert.deepEqual(body, [{ uid: String(users[0]._id), name: "مشاور واقعی", bio: "معرفی" }]);
});
