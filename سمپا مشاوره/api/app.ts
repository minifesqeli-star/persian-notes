import { firstMonthPrice } from "./launchPricing";
import { accessEconomy, economy } from "./economy/routes";
import { monitor, health } from "./health";
import { redeem, enabled, bridgeIndexes, unlink } from "./bridge";
import { verify } from "./zarin";
import { office, service, audit } from "./office";
import { live } from "./live";
import { groups, addTemplate } from "./groups";
import { pulse, insights } from "./insights";
import { advisor, advisorIndexes } from "./advisor";
import { exams, library, catalog, examIndexes } from "./exams";
import {
  financeIndexes,
  billing,
  checkoutOpen,
  finance,
  callback,
} from "./billing";
import { study, indexes } from "./study";
import { support, supportDesk, supportIndexes } from "./support";
import { funnel, funnelIndexes } from "./funnel";
import { publicCoaches, seats } from "./capacity";
import { startWaiting } from "./orders";
import { publicName, stage, tracks } from "../purchase";
import express from "express";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { ratings } from "../src/types";
import auth from "../../server/src/routes/auth.js";
import { User } from "../../server/src/models/User.js";
import { publicInput } from "../../server/src/middleware/publicInput.js";
import { requireAuth, requireAdmin } from "../../server/src/middleware/auth.js";
import { errorHandler, notFound } from "../../server/src/middleware/error.js";
import { db, handle, Req, id, ApiError, line, text } from "./db";
export const app = express();
app.enable("consulting password admin");
export async function init() {
  await indexes();
  await bridgeIndexes();
  await db("coupons").createIndex({ code: 1 }, { unique: true });
  await db("ratings").createIndex({ student: 1, coach: 1 }, { unique: true });
  await db("push").createIndex({ endpoint: 1 }, { unique: true });
  await db("media").createIndex({ author: 1, at: -1 });
  await db("events").createIndex({ student: 1, coach: 1, kind: 1, at: -1 });
  await db("events").createIndex({ kind: 1, date: 1 });
  await db("tags").createIndex({ coach: 1, student: 1 }, { unique: true });
  await advisorIndexes();
  await examIndexes();
  await financeIndexes();
  await supportIndexes();
  await funnelIndexes();
  for (const [table, key] of [
    ["coaches", "uid"],
    ["cases", "student"],
  ])
    await db(table).createIndex({ [key]: 1 }, { unique: true });
  await db("cases").createIndex(
    { coach: 1, slot: 1 },
    { unique: true, partialFilterExpression: { slot: { $type: "number" } } },
  );
}
app.disable("x-powered-by");
app.set("query parser", "simple");
if (process.env.TRUSTED_PROXY_CIDRS)
  app.set(
    "trust proxy",
    process.env.TRUSTED_PROXY_CIDRS.split(",")
      .map((s) => s.trim())
      .filter(Boolean),
  );
app.use((req, res, next) => {
  res.set({
    "Content-Security-Policy":
      "default-src 'self'; media-src 'self' blob:; img-src 'self' blob: data: https://trustseal.enamad.ir; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
  });
  if (req.path.startsWith("/api/"))
    res.set("Cache-Control", "private, no-store");
  next();
});
app.use("/api", (_, res, next) => {
  res.set("X-Robots-Tag", "noindex, nofollow");
  next();
});
app.use("/api", express.json({ limit: "1mb" }), publicInput);
app.use("/api", monitor);
app.get("/api/health", health);
app.use("/api/auth", auth);
app.get(
  "/api/coaches",
  handle(async (_, res) => res.json(await publicCoaches())),
);
app.get(
  "/api/capacity",
  handle(async (_, res) =>
    res.json({ seats: await seats(), checkout: checkoutOpen() }),
  ),
);
app.use("/api/support", support);
app.get(
  "/api/offers",
  handle(async (_, res) => {
    const offers = await db("offers")
      .find(
        { enabled: true },
        { projection: { _id: 0, tier: 1, amount: 1, days: 1 } },
      )
      .toArray();
    res.json(
      offers.map((offer) => ({
        ...offer,
        firstMonth: firstMonthPrice({
          tier: String(offer.tier),
          amount: Number(offer.amount),
          days: Number(offer.days),
        }),
      })),
    );
  }),
);
app.post("/api/payments/callback", callback);
app.get("/api/payments/zarin", verify);
app.get("/api/bridge", (_, res) => res.json({ enabled: enabled() }));
app.post("/api/bridge/login", redeem);
app.use("/api", requireAuth);
app.use("/api/economy", economy);
app.get(
  "/api/bridge/status",
  handle(async (req: Req, res) =>
    res.json({
      enabled: enabled(),
      linked: !!(await db("links").findOne({ uid: req.user!.id })),
    }),
  ),
);
app.post("/api/bridge/link", redeem);
app.post("/api/bridge/unlink", unlink);
app.get(
  "/api/desk",
  handle(async (req: Req, res) => {
    const uid = req.user!.id;
    const coach = await db("coaches").findOne({ uid, active: true });
    const cases = await db("cases")
      .find(coach ? { coach: uid } : { student: uid })
      .sort({ updated: -1 })
      .toArray();
    // Which students have a running period. An old assignment alone is not one.
    const orders = await db("orders")
      .find(
        { student: { $in: coach ? cases.map((c) => c.student) : [uid] } },
        {
          projection: {
            student: 1,
            paid: 1,
            until: 1,
            failed: 1,
            duplicate: 1,
            field: 1,
            "refund.status": 1,
          },
        },
      )
      .toArray();
    const now = Date.now();
    const service = (student: string) => {
      const ends = orders
        .filter((o) => o.student === student && o.paid && o.until)
        .map((o) => +o.until);
      return !ends.length ? "none" : Math.max(...ends) > now ? "active" : "ended";
    };
    const own = orders.filter((o) => o.student === uid);
    res.json({
      coach,
      cases: cases.map((c) => ({ ...c, service: service(c.student) })),
      ...(coach
        ? {}
        : {
            checkout: checkoutOpen(),
            stage: stage(cases[0], own),
            field: own.find((o) => o.paid && !o.duplicate)?.field,
          }),
      ...(accessEconomy(uid) ? { economy: true } : {}),
    });
  }),
);
const profile = z.object({
  grade: line,
  track: z.enum(tracks).optional(),
  goal: line,
  school: text.max(140).optional(),
  average: text.max(20).optional(),
  weekly: z.coerce.number().int().min(0).max(168).optional(),
  dailyMinutes: z.number().int().min(0).max(1440).optional(),
  subjects: z
    .array(
      z.object({
        subject: text.max(80).min(1),
        rating: z.enum(ratings).or(z.literal("")),
        strong: text.max(400),
        weak: text.max(400),
      }),
    )
    .max(20)
    .optional(),
  books: text.max(500).optional(),
  courses: text.max(500).optional(),
  exams: text.max(500).optional(),
  examResult: text.max(500).optional(),
  resources: text,
  availability: text,
  level: text,
  preferred: id.or(z.literal("")),
  consent: z.literal(true),
});
app.post(
  "/api/profile",
  handle(async (req: Req, res) => {
    const student = req.user!.id,
      p = profile.parse(req.body);
    // Keep planner, analytics and advisor totals in weekly hours for older clients.
    if (p.dailyMinutes !== undefined) p.weekly = (p.dailyMinutes * 7) / 60;
    else if (p.weekly !== undefined)
      p.dailyMinutes = Math.round((p.weekly * 60) / 7);
    if (await db("coaches").findOne({ uid: student }))
      throw new ApiError(409, "حساب مشاور است.");
    if (checkoutOpen() && !(await db("cases").findOne({ student }))) {
      const bought = await db("orders").findOne({
        student,
        paid: true,
        duplicate: { $ne: true },
        "refund.status": { $ne: "paid" },
      });
      if (!bought)
        throw new ApiError(
          409,
          "فرم کامل بعد از تأیید پرداخت باز می‌شود. اول طرح و رشته را انتخاب کن.",
        );
      if (bought.field && p.track && bought.field !== p.track)
        throw new ApiError(
          409,
          "رشتهٔ فرم با رشتهٔ سفارش (" +
            bought.field +
            ") یکی نیست. برای تغییر رشته به پشتیبانی پیام بده.",
        );
    }
    const user = await User.findById(student).select("name");
    await db("cases").updateOne(
      { student },
      {
        $set: { name: user!.name, ...p, updated: new Date() },
        $setOnInsert: { coach: "", created: new Date() },
      },
      { upsert: true },
    );
    res.json({ ok: true });
  }),
);
app.use("/api/admin", requireAdmin, audit);
app.use("/api/admin/office", office);
app.use("/api/admin/support", supportDesk);
app.get(
  "/api/admin/funnel",
  handle(async (_, res) => res.json(await funnel())),
);
app.use("/api/service", service);
app.post("/api/admin/template", addTemplate);
app.get("/api/admin/insights", insights);
app.use("/api/live", live);
app.use("/api/groups", groups);
app.get("/api/pulse", pulse);
app.use("/api/admin/library", library);
app.get("/api/catalog", catalog);
app.use("/api/exams", exams);
app.use("/api/admin/finance", finance);
app.use("/api/billing", billing);
app.get(
  "/api/admin/overview",
  handle(async (_, res) =>
    res.json({
      cases: await db("cases")
        .find(
          {},
          {
            projection: {
              student: 1,
              name: 1,
              coach: 1,
              grade: 1,
              preferred: 1,
              closed: 1,
            },
          },
        )
        .toArray(),
      coaches: await db("coaches").find().toArray(),
    }),
  ),
);
app.post(
  "/api/admin/coach",
  handle(async (req, res) => {
    const {
      email,
      bio,
      capacity,
      active,
      commission,
      limited,
      publicName: shown,
      fields,
      published,
    } = z
      .object({
        email: z.string().email(),
        bio: line,
        capacity: z.number().int().min(1).max(500),
        active: z.boolean(),
        limited: z.boolean().default(false),
        // Omitted fields keep the values already approved for this coach.
        publicName: z.string().trim().max(80).optional(),
        fields: z.array(z.enum(tracks)).max(3).optional(),
        published: z.boolean().optional(),
        commission: z.number().int().min(0).max(100).nullable().default(null),
      })
      .parse(req.body);
    const user = await User.findOne({
      email: email.trim().toLowerCase(),
      blocked: { $ne: true },
    }).select("name email");
    if (!user || (await db("cases").findOne({ student: String(user._id) })))
      throw new ApiError(
        400,
        "یک حساب ثبت‌شده بدون پروندهٔ دانش‌آموز انتخاب کنید.",
      );
    const uid = String(user._id);
    const assigned = await db("cases").countDocuments({ coach: uid });
    if (assigned > capacity)
      throw new ApiError(409, "ظرفیت از تعداد دانش‌آموزان فعلی کمتر است.");
    if (!active && assigned)
      throw new ApiError(
        409,
        "قبل از غیرفعال‌سازی، دانش‌آموزان را به مشاور دیگری منتقل کنید.",
      );
    if (published) {
      if (!publicName({ publicName: shown, published }))
        throw new ApiError(
          400,
          "برای نمایش در سایت، نام و نام خانوادگی تأییدشده را بنویسید، نه ایمیل یا شناسه.",
        );
      if (!fields?.length)
        throw new ApiError(400, "حداقل یک رشتهٔ مجاز انتخاب کنید.");
    }
    await db("coaches").updateOne(
      { uid },
      {
        $set: {
          email: user.email,
          name: user.name,
          bio,
          capacity,
          active,
          commission,
          limited,
          ...(shown !== undefined ? { publicName: shown } : {}),
          ...(fields ? { fields } : {}),
          ...(published !== undefined ? { published } : {}),
        },
      },
      { upsert: true },
    );
    res.json({ ok: true });
  }),
);
app.post(
  "/api/admin/assign",
  handle(async (req, res) => {
    const { student, coach, expected, closed } = z
      .object({
        student: id,
        coach: id.or(z.literal("")),
        closed: z.boolean().default(false),
        expected: id.or(z.literal("")).optional(),
      })
      .parse(req.body);
    const previous = await db("cases").findOne({ student });
    if (!previous) throw new ApiError(404, "پرونده پیدا نشد.");
    if (expected !== undefined && expected !== previous.coach)
      throw new ApiError(
        409,
        "این پرونده در پنل دیگری تغییر کرده. فهرست را تازه کن.",
      );
    if (closed && coach)
      throw new ApiError(
        400,
        "برای بایگانی، ابتدا گزینهٔ بدون مشاور را انتخاب کن.",
      );
    if (previous.coach !== coach || !!previous.closed !== closed) {
      let slot: number | null = null;
      if (coach) {
        const c = await db("coaches").findOne({ uid: coach, active: true });
        const occupied = new Set(await db("cases").distinct("slot", { coach }));
        if (!c || occupied.size >= c.capacity)
          throw new ApiError(409, "ظرفیت تکمیل شده یا مشاور در دسترس نیست.");
        slot = 0;
        while (occupied.has(slot)) slot++;
      }
      const result = await db("cases").updateOne(
        { student, coach: previous.coach },
        { $set: { coach, slot, closed, updated: new Date() } },
      );
      if (!result.matchedCount)
        throw new ApiError(409, "تخصیص هم‌زمان تغییر کرد.");
    }
    // Also repeated for an unchanged assignment, in case the first try stopped here.
    if (coach) await startWaiting(student, coach);
    res.json({ ok: true });
  }),
);
app.use("/api/advisor", advisor);
app.use("/api/study", study);
app.use("/api", notFound);
const root = fileURLToPath(new URL("../dist/", import.meta.url));
app.get("/index.html", (_, res) => res.redirect(301, "/"));
const verification = process.env.CONSULT_GOOGLE_SITE_VERIFICATION?.trim();
if (verification) {
  if (!/^[a-zA-Z0-9_-]{10,256}$/.test(verification))
    throw Error("Use only the Search Console HTML tag content value");
  app.get(
    "/",
    handle(async (_, res) => {
      const html = await readFile(
        new URL("../dist/index.html", import.meta.url),
        "utf8",
      );
      res
        .type("html")
        .send(
          html.replace(
            "</head>",
            '<meta name="google-site-verification" content="' +
              verification +
              '"></head>',
          ),
        );
    }),
  );
}
app.use(
  express.static(root, {
    setHeaders(res, file) {
      if (
        file.endsWith(".html") ||
        file.endsWith("sitemap.xml") ||
        file.endsWith("robots.txt")
      )
        res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      if (file.endsWith("offline.html"))
        res.setHeader("X-Robots-Tag", "noindex, follow");
    },
  }),
);
app.get("*", (_, res) => {
  res.status(404).set("X-Robots-Tag", "noindex");
  res.sendFile("404.html", { root }, (e) => {
    if (e && !res.headersSent) res.type("text").send("صفحه پیدا نشد.");
  });
});
app.use(errorHandler);
