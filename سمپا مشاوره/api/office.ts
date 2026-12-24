import { stats } from "./health";
import { User } from "../../server/src/models/User.js";
import { Router, type RequestHandler } from "express";
import { db, access, ApiError, handle, Req, text, line, oid } from "./db";
import { z } from "zod";
export const office = Router(),
  service = Router();
export const audit: RequestHandler = (req: Req, res, next) => {
  if (req.method === "POST") {
    const target = ["student", "order", "key", "coach", "tier", "kind"]
      .map((k) => req.body?.[k])
      .find((v) => typeof v === "string" && v.length <= 40);
    res.once("finish", () => {
      void db("audit")
        .insertOne({
          actor: req.user!.id,
          path: req.originalUrl.split("?")[0].slice(0, 100),
          at: new Date(),
          status: res.statusCode,
          target,
        })
        .catch(() => console.warn("audit unavailable"));
    });
  }
  next();
};
export const code = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9_-]{3,30}$/);
office.post(
  "/coupon",
  handle(async (req, res) => {
    const c = z
      .object({
        code,
        percent: z.number().int().min(1).max(95),
        days: z.number().int().min(0).max(365),
      })
      .parse(req.body);
    await db("coupons").updateOne(
      { code: c.code },
      { $set: { ...c, expires: new Date(Date.now() + c.days * 86400000) } },
      { upsert: true },
    );
    res.json({ ok: true });
  }),
);
office.post(
  "/cost",
  handle(async (req: Req, res) => {
    const item = z
      .object({ title: line, amount: z.number().int().positive().max(1e12) })
      .parse(req.body);
    await db("costs").insertOne({
      ...item,
      at: new Date(),
      actor: req.user!.id,
    });
    res.json({ ok: true });
  }),
);
office.get(
  "/",
  handle(async (_, res) => {
    const since = new Date(Date.now() - 30 * 86400000);
    const [
      costs,
      coupons,
      logs,
      tickets,
      plans,
      reviews,
      convos,
      monthly,
      expenses,
    ] = await Promise.all([
      db("costs").find().sort({ at: -1 }).limit(50).toArray(),
      db("coupons")
        .find({ expires: { $gt: new Date() } })
        .toArray(),
      db("audit").find().sort({ at: -1 }).limit(100).toArray(),
      db("tickets")
        .find({ closed: { $exists: false } })
        .sort({ at: 1 })
        .limit(200)
        .toArray(),
      db("versions")
        .aggregate([
          { $match: { at: { $gte: since } } },
          { $group: { _id: "$coach", count: { $sum: 1 } } },
        ])
        .toArray(),
      db("ratings")
        .aggregate([
          {
            $group: {
              _id: "$coach",
              rating: { $avg: "$rating" },
              votes: { $sum: 1 },
            },
          },
        ])
        .toArray(),
      db("events")
        .find(
          { kind: "message", at: { $gte: since } },
          { projection: { student: 1, coach: 1, author: 1, at: 1 } },
        )
        .sort({ at: 1 })
        .toArray(),
      db("orders")
        .aggregate([
          { $match: { paid: true } },
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$at",
                  timezone: "Asia/Tehran",
                },
              },
              income: {
                $sum: { $subtract: ["$amount", { $ifNull: ["$refund.paid", 0] }] },
              },
              share: { $sum: "$payout" },
            },
          },
        ])
        .toArray(),
      db("costs")
        .aggregate([
          {
            $group: {
              _id: {
                $dateToString: {
                  format: "%Y-%m",
                  date: "$at",
                  timezone: "Asia/Tehran",
                },
              },
              cost: { $sum: "$amount" },
            },
          },
        ])
        .toArray(),
    ]);
    const waiting = new Map<string, number>(),
      times: Record<string, { sum: number; n: number }> = {};
    for (const m of convos) {
      const key = m.coach + m.student;
      if (m.author === m.student) {
        if (!waiting.has(key)) waiting.set(key, +m.at);
      } else if (waiting.has(key)) {
        const t = (times[m.coach] ??= { sum: 0, n: 0 });
        t.n++;
        t.sum += +m.at - waiting.get(key)!;
        waiting.delete(key);
      }
    }
    res.json({
      costs,
      coupons,
      health: stats(),
      logs,
      tickets,
      plans,
      reviews,
      times,
      monthly,
      expenses,
    });
  }),
);
office.post(
  "/resolve",
  handle(async (req: Req, res) => {
    const r = await db("tickets").updateOne(
      { _id: oid(req.body.key), closed: { $exists: false } },
      {
        $set: {
          closed: new Date(),
          by: req.user!.id,
          result: line.parse(req.body.result),
        },
      },
    );
    if (!r.matchedCount) throw new ApiError(409, "درخواست قبلاً بسته شده");
    res.json({ ok: true });
  }),
);
service.post(
  "/rating",
  handle(async (req: Req, res) => {
    const student = req.user!.id,
      { coach } = await access(student, student, "student");
    if (!coach) throw new ApiError(409, "مشاور تعیین نشده");
    await db("ratings").updateOne(
      { student, coach },
      {
        $set: {
          rating: z.number().int().min(1).max(5).parse(req.body.rating),
          at: new Date(),
        },
      },
      { upsert: true },
    );
    res.json({ ok: true });
  }),
);
service.post(
  "/request",
  handle(async (req: Req, res) => {
    const student = req.user!.id,
      coach = (await db("cases").findOne({ student }))?.coach || "";
    const data = z
      .object({
        kind: z.enum([
          "تغییر مشاور",
          "انصراف",
          "اصلاح اطلاعات",
          "حذف اطلاعات",
        ]),
        reason: text.min(1),
      })
      .parse(req.body);
    if (
      await db("tickets").findOne({
        student,
        kind: data.kind,
        closed: { $exists: false },
      })
    )
      throw new ApiError(409, "درخواست در حال بررسی است");
    await db("tickets").insertOne({ student, coach, ...data, at: new Date() });
    res.json({ ok: true });
  }),
);
service.get(
  "/",
  handle(async (req: Req, res) =>
    res.json(
      await db("tickets")
        .find(
          { student: req.user!.id },
          { projection: { kind: 1, result: 1, at: 1 } },
        )
        .sort({ at: -1 })
        .limit(20)
        .toArray(),
    ),
  ),
);
service.get(
  "/privacy",
  handle(async (req: Req, res) => {
    const uid = req.user!.id;
    const [user, record] = await Promise.all([
      User.findById(uid).select("marketingOptIn"),
      db("cases").findOne({ student: uid }, { projection: { ai: 1 } }),
    ]);
    res.json({
      marketing: !!user?.marketingOptIn,
      ai: !!record?.ai,
      external: process.env.CONSULT_EXTERNAL_AI === "true",
    });
  }),
);
service.post(
  "/privacy",
  handle(async (req: Req, res) => {
    const uid = req.user!.id;
    const { marketing, ai } = z
      .object({
        marketing: z.boolean().optional(),
        // Consent is given beside the assistant. Here it can only be withdrawn.
        ai: z.literal(false).optional(),
      })
      .strict()
      .parse(req.body);
    if (marketing !== undefined)
      await User.updateOne({ _id: uid }, { $set: { marketingOptIn: marketing } });
    if (ai === false)
      await db("cases").updateOne({ student: uid }, { $set: { ai: false } });
    res.json({ ok: true });
  }),
);
/** The student's own copy. Private notes of the coach are not included. */
service.get(
  "/export",
  handle(async (req: Req, res) => {
    const student = req.user!.id;
    const hide = { _id: 0, coach: 0, slot: 0 };
    const [user, record, orders, reports, results, tickets, messages] =
      await Promise.all([
        User.findById(student).select("name email createdAt marketingOptIn"),
        db("cases").findOne({ student }, { projection: hide }),
        db("orders")
          .find(
            { student },
            {
              projection: {
                at: 1,
                paidAt: 1,
                until: 1,
                tier: 1,
                amount: 1,
                paid: 1,
                contract: 1,
                terms: 1,
                refund: 1,
              },
            },
          )
          .toArray(),
        db("reports").find({ student }, { projection: hide }).toArray(),
        db("results").find({ student }, { projection: hide }).toArray(),
        db("tickets").find({ student }, { projection: hide }).toArray(),
        db("events")
          .find(
            { student, author: student },
            { projection: { _id: 0, at: 1, kind: 1, body: 1 } },
          )
          .toArray(),
      ]);
    for (const o of orders) if (o.refund) delete o.refund.by;
    for (const t of tickets) delete t.by;
    res.json({
      at: new Date(),
      user,
      profile: record,
      orders,
      reports,
      results,
      requests: tickets,
      messages,
    });
  }),
);
service.post(
  "/settlement",
  handle(async (req: Req, res) => {
    if (!(await db("coaches").findOne({ uid: req.user!.id, active: true })))
      throw new ApiError(403, "فقط مشاور فعال می‌تواند درخواست تسویه کند.");
    const r = await db("orders").updateOne(
      {
        _id: oid(req.body.order),
        coach: req.user!.id,
        paid: true,
        payout: { $gt: 0 },
        settled: { $exists: false },
        requested: { $exists: false },
      },
      { $set: { requested: new Date() } },
    );
    if (!r.modifiedCount)
      throw new ApiError(409, "امکان درخواست تسویه وجود ندارد.");
    res.json({ ok: true });
  }),
);
