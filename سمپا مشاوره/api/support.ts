import { createHash, createHmac, randomInt } from "node:crypto";
import { Router } from "express";
import { z } from "zod";
import { env } from "../../server/src/config/env.js";
import { ApiError, db, handle, line, oid, Req, text } from "./db";

export const support = Router(),
  supportDesk = Router();
export const categories = [
  "ورود و حساب",
  "مالی و سفارش",
  "کیفیت مشاوره",
  "حریم خصوصی",
  "فنی",
  "رفتار نامناسب یا خطر",
] as const;
const sensitive = categories[5];
const statuses = [
  "ثبت‌شده",
  "در بررسی",
  "نیاز به اطلاعات",
  "حل‌شده",
  "اعتراض",
] as const;
// Safeguarding reports need named recipients. Without them the option stays off.
const guardians = () =>
  (process.env.CONSULT_SAFEGUARD_EMAILS || "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
const hours = () => {
  const n = Number(process.env.CONSULT_SUPPORT_HOURS);
  return Number.isInteger(n) && n > 0 && n <= 720 ? n : null;
};
export async function supportIndexes() {
  await db("support").createIndex({ code: 1 }, { unique: true });
  await db("support").createIndex({ status: 1, at: 1 });
  for (const table of ["support", "supportTries"])
    await db(table).createIndex({ source: 1, at: -1 });
}
const letters = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const random = (n: number) =>
  Array.from({ length: n }, () => letters[randomInt(letters.length)]).join("");
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const codeInput = z
  .string()
  .max(40)
  .transform((s) => s.toUpperCase().replace(/[^A-Z0-9]/g, ""))
  .refine((s) => s.length === 16);
const source = (req: Req) =>
  createHmac("sha256", env.jwtSecret)
    .update("support." + (req.ip || ""))
    .digest("hex");
async function throttle(req: Req, table: string, max: number) {
  const key = source(req);
  const at = { $gt: new Date(Date.now() - 3600000) };
  if ((await db(table).countDocuments({ source: key, at })) >= max)
    throw new ApiError(429, "درخواست‌ها زیاد است. یک ساعت دیگر تلاش کن.");
  return key;
}
const view = (t: Record<string, any>) => ({
  ref: t.ref,
  category: t.category,
  status: t.status,
  at: t.at,
  due: t.due || null,
  history: t.history,
});

support.get("/options", (_, res) =>
  res.json({
    categories: categories.filter((c) => c !== sensitive || guardians().length),
    hours: hours(),
  }),
);
support.post(
  "/",
  handle(async (req: Req, res) => {
    const data = z
      .object({
        category: z.enum(categories),
        body: text.min(10, "توضیح را کمی کامل‌تر بنویس."),
        contact: z.string().trim().min(5).max(200),
      })
      .strict()
      .parse(req.body);
    if (data.category === sensitive && !guardians().length)
      throw new ApiError(503, "این مسیر هنوز مسئول تعیین‌شده ندارد.");
    const key = await throttle(req, "support", 5);
    const at = new Date(),
      ref = random(6),
      secret = random(10),
      due = hours();
    await db("support").insertOne({
      ...data,
      ref,
      code: digest(ref + secret),
      source: key,
      at,
      status: statuses[0],
      confidential: data.category === sensitive,
      priority: data.category === sensitive ? "فوری" : "عادی",
      owner: "",
      due: due ? new Date(+at + due * 3600000) : null,
      history: [{ at, status: statuses[0], text: "" }],
      notes: [],
    });
    // The full code is shown once. Only its hash is stored.
    res.status(201).json({ ref, code: ref + "-" + secret, hours: due });
  }),
);
async function mine(req: Req) {
  const key = await throttle(req, "supportTries", 40);
  const code = codeInput.safeParse(req.body.code);
  const found = code.success
    ? await db("support").findOne({ code: digest(code.data) })
    : null;
  if (!found) {
    await db("supportTries").insertOne({ source: key, at: new Date() });
    throw new ApiError(404, "کد پیگیری درست نیست.");
  }
  return found;
}
support.post(
  "/track",
  handle(async (req: Req, res) => res.json(view(await mine(req)))),
);
support.post(
  "/reply",
  handle(async (req: Req, res) => {
    const body = text.min(3).parse(req.body.body),
      found = await mine(req);
    if (found.history.length >= 60)
      throw new ApiError(409, "برای ادامه، درخواست تازه ثبت کن.");
    const status = found.status === "حل‌شده" ? "اعتراض" : "در بررسی";
    await db("support").updateOne(
      { _id: found._id },
      {
        $set: { status },
        $push: {
          history: { at: new Date(), status, text: body, from: "user" },
        } as never,
      },
    );
    res.json({ ok: true, status });
  }),
);

const allowed = (req: Req) =>
  guardians().includes(req.user!.email.toLowerCase());
supportDesk.get(
  "/",
  handle(async (req: Req, res) => {
    const open = { status: { $ne: "حل‌شده" } };
    const tickets = await db("support")
      .find(allowed(req) ? {} : { confidential: false }, {
        projection: { code: 0, source: 0 },
      })
      .sort({ at: -1 })
      .limit(200)
      .toArray();
    res.json({
      tickets,
      statuses,
      hidden: allowed(req)
        ? 0
        : await db("support").countDocuments({ ...open, confidential: true }),
    });
  }),
);
supportDesk.post(
  "/",
  handle(async (req: Req, res) => {
    const data = z
      .object({
        key: z.string(),
        status: z.enum(statuses),
        priority: z.enum(["عادی", "مهم", "فوری"]),
        owner: line,
        reply: text.default(""),
        note: text.default(""),
      })
      .strict()
      .parse(req.body);
    if (data.status === "حل‌شده" && !data.reply)
      throw new ApiError(400, "برای بستن درخواست، نتیجه را بنویس.");
    const now = new Date();
    const push = {
      ...(data.reply || data.note === ""
        ? { history: { at: now, status: data.status, text: data.reply } }
        : {}),
      ...(data.note
        ? { notes: { at: now, by: req.user!.email, text: data.note } }
        : {}),
    };
    const result = await db("support").updateOne(
      {
        _id: oid(data.key),
        ...(allowed(req) ? {} : { confidential: false }),
      },
      {
        $set: {
          status: data.status,
          priority: data.priority,
          owner: data.owner,
          touched: now,
        },
        ...(Object.keys(push).length ? { $push: push as never } : {}),
      },
    );
    if (!result.matchedCount) throw new ApiError(404, "درخواست پیدا نشد.");
    res.json({ ok: true });
  }),
);
