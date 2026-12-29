import {recordActivity} from "../adminActivity";
import { finance2 } from "./store";
import { v2Ops, execute, estimate } from "./operationsV2";
import { dashboard, fetchFile, exportReport } from "./dashboardV2";
import { marketGeneration, waitForMarket } from "./market";
import { simulate } from "./simulation";
import { reconcile } from "./reconcile";
import { balances, coins, coinOps, quote } from "./coins";
import { Router } from "express";
import { z } from "zod";
import mongoose from "mongoose";
import { User } from "../../../server/src/models/User.js";
import { verifyToken } from "../../../server/src/middleware/auth.js";
import { rates } from "../../economy/rates";
import { handle, Req, db } from "../db";
import {
  Tx,
  flags,
  enabled,
  table,
  transact,
  rights,
  members,
  check,
  permit,
  key,
  label,
} from "./store";
import { configOps, setup } from "./setup";
import { workOps, work } from "./work";
import { finance, financeOps, preview, available } from "./finance";
import { min } from "../../economy/math";
import { wire } from "./ledger";

export const economy = Router();
export function accessEconomy(uid: string) {
  return enabled() && rights(uid).length > 0;
}
economy.use((req: Req, res, next) => {
  try {
    check(
      accessEconomy(req.user!.id),
      "بخش اقتصادی فعال نیست یا دسترسی ندارید.",
      403,
    );
    next();
  } catch (e) {
    next(e);
  }
});
economy.use((req: Req, res, next) => {
  res.set("Cache-Control", "private, no-store");
  try {
    if (finance2()) {
      const uid = req.user!.id;
      check(
        !rights(uid).includes("advise") || !rights(uid).includes("read"),
        "نقش مدیریت و مشاور باید با حساب‌های جدا استفاده شود.",
        403,
      );
      check(
        !/^\/(quote|market|simulation)/.test(req.path),
        "تبدیل و بازار برای واحدهای عملکرد فعال نیست.",
        403,
      );
    }
    next();
  } catch (e) {
    next(e);
  }
});
economy.post(
  "/v2/estimate",
  handle(async (req: Req, res) => {
    check(finance2());
    permit(req.user!.id, "simulate");
    const session = await mongoose.startSession();
    try {
      res.json(
        await estimate(
          new Tx(session, req.user!.id, "estimate", "", ""),
          req.body,
        ),
      );
    } finally {
      await session.endSession();
    }
  }),
);
economy.get(
  ["/v2/file/:kind/:id", "/v2/report"],
  handle(async (req: Req, res) => {
    check(finance2());
    const session = await mongoose.startSession();
    try {
      const output = await session.withTransaction(
        async () => {
          const t = new Tx(session, req.user!.id, "read", "", "");
          return req.params.kind
            ? fetchFile(t, String(req.params.kind), req.params.id)
            : exportReport(t, req.query);
        },
        { readConcern: { level: "snapshot" } },
      );
      res
        .set({
          "Content-Type": output.type,
          "Content-Disposition": "attachment",
          "X-Content-Type-Options": "nosniff",
        })
        .send(output.bytes);
    } finally {
      await session.endSession();
    }
  }),
);
const marketQuery = z
  .object({
    after: z
      .string()
      .regex(/^\d{1,16}$/)
      .optional(),
  })
  .strict();
economy.get(
  "/market/watch",
  handle(async (req: Req, res) => {
    check(flags().scm, "سمپا کوین فعال نیست.", 403);
    const { after } = marketQuery.parse(req.query);
    const controller = new AbortController();
    res.once("close", () => controller.abort());
    const read = async () => {
      const gate = await table("control").findOne(
        { _id: "gate", schema: 1 },
        { projection: { marketRevision: 1 } },
      );
      check(gate, "گزارش قیمت در دسترس نیست.", 503);
      return gate.marketRevision ?? 0;
    };
    const generation = marketGeneration();
    let revision = await read();
    if (after !== undefined && revision === Number(after)) {
      await waitForMarket(generation, controller.signal);
      if (controller.signal.aborted) return;
      revision = await read();
    }
    res.json({ revision, asOf: new Date() });
  }),
);
const query = z.object({ period: key.optional() }).strict();
economy.get(
  "/",
  handle(async (req: Req, res) => {
    const uid = req.user!.id,
      perms = rights(uid),
      can = (p: string) => perms.includes(p);
    const { period } = query.parse(req.query);
    const people =
      can("assign") || can("read")
        ? await User.find({
            _id: { $in: Object.keys(members()) },
            blocked: { $ne: true },
          })
            .select("_id name")
            .lean()
        : [];
    const session = await mongoose.startSession();
    try {
      const output = await session.withTransaction(
        async () => {
          const t = new Tx(session, uid, "dashboard", "", "");
          const control = await t.get("control", "gate");
          check(control?.schema === 1, "مهاجرت اقتصادی اجرا نشده است.", 503);
          const options = t.opts();
          const scope = can("read") ? {} : { member: uid };
          const periods = await table("periods")
            .find(
              {},
              {
                ...options,
                projection: { title: 1, start: 1, end: 1, status: 1 },
              },
            )
            .sort({ start: -1 })
            .limit(120)
            .toArray();
          const p =
            period || periods[0]
              ? await t.need("periods", period || periods[0]._id)
              : null;
          const filter = { period: p?._id };
          const books = await table("rates")
            .find({}, options)
            .sort({ effective: -1 })
            .limit(30)
            .toArray();
          const active = await table("rates").findOne(
            { status: "published", effective: { $lte: t.at } },
            { ...options, sort: { effective: -1, approvedAt: -1 } },
          );
          const tasks = p
            ? await t.list(
                "tasks",
                can("review") || can("read")
                  ? filter
                  : { ...filter, participants: uid },
              )
            : [];
          const costs = p
            ? await t.list(
                "costs",
                can("read") ? filter : { ...filter, by: uid },
              )
            : [];
          const statements = p
            ? await t.list("statements", {
                ...scope,
                ...filter,
                ...(!can("read") ? { status: { $ne: "locked" } } : {}),
              })
            : [];
          const payments = p
            ? await t.list("payments", { ...scope, ...filter })
            : [];
          const notices = await table("notices")
            .find({ member: uid }, options)
            .sort({ at: -1 })
            .limit(30)
            .toArray();
          const disputes = await table("disputes")
            .find(scope, options)
            .sort({ at: -1 })
            .limit(100)
            .toArray();
          const audit = can("audit")
            ? await table("audit")
                .find(
                  {},
                  { ...options, projection: { input: 0, fingerprint: 0 } },
                )
                .sort({ at: -1 })
                .limit(100)
                .toArray()
            : [];
          const policy = can("read")
            ? await table("policy")
                .find({}, options)
                .sort({ at: -1 })
                .limit(20)
                .toArray()
            : [];
          let summary = p?.summary,
            sales: unknown[] = [],
            estimates: unknown[] = [];
          if (
            !finance2() &&
            p &&
            p.version !== 2 &&
            flags().v1 &&
            flags().payroll
          ) {
            if (["open", "review"].includes(p.status)) {
              const estimate = await preview(t, p);
              summary = estimate.summary;
              if (can("read")) sales = estimate.sales;
              estimates = estimate.items.filter(
                (s) => can("read") || s.member === uid,
              );
            } else if (can("read")) sales = await t.list("revenue", filter);
          }
          const sources: Record<string, unknown> = {};
          if (can("advise") && flags().contribution && p?.status === "open") {
            const cases = await db("cases")
              .find(
                { coach: uid, closed: { $ne: true } },
                { ...options, projection: { student: 1, name: 1 } },
              )
              .toArray();
            sources.cases = cases;
            for (const name of ["versions", "reports", "results"]) {
              sources[name] = await db(name)
                .find(
                  { student: { $in: cases.map((c) => c.student) }, coach: uid },
                  {
                    ...options,
                    projection: {
                      student: 1,
                      at: 1,
                      topic: 1,
                      title: 1,
                      "plan.meta.title": 1,
                      "rows.status": 1,
                      "rows.number": 1,
                    },
                  },
                )
                .sort({ at: -1 })
                .limit(250)
                .toArray();
            }
          }
          const journal =
            can("audit") && p
              ? await table("journal")
                  .find(filter, options)
                  .sort({ at: -1 })
                  .limit(250)
                  .toArray()
              : [];
          if (finance2())
            return wire({
              uid,
              perms,
              people,
              notices,
              periods,
              period: p?._id,
              status: p?.status,
              estimates: [],
              checks: [],
              sources,
              rates: active?.rates || rates,
              books: can("rates") || can("money") ? books : [],
              published: !!active,
              ...(await dashboard(t, p)),
            });
          return wire({
            scm: await balances(t, p?._id),
            marketRevision: control.marketRevision ?? 0,
            marketAsOf: t.at,
            uid,
            perms,
            flags: flags(),
            halt: control.halt,
            incident: can("reconcile") ? control.incident : undefined,
            checks:
              can("audit") || can("reconcile")
                ? await table("checks")
                    .find({}, options)
                    .sort({ at: -1 })
                    .limit(12)
                    .toArray()
                : [],
            people,
            notices,
            periods,
            period: p?._id,
            status: p?.status,
            canSettle: can("pay") && p?.approvedBy !== uid,
            canApprove: can("approve") && p?.lockedBy !== uid,
            canClose:
              can("money") && statements.every((s) => s.remaining === "0"),
            settlement:
              can("read") && statements.length
                ? {
                    outstanding: statements.reduce(
                      (a, s) => a + BigInt(s.remaining),
                      0n,
                    ),
                    paid: statements.reduce((a, s) => a + BigInt(s.paid), 0n),
                    converted: statements.reduce(
                      (a, s) => a + BigInt(s.converted),
                      0n,
                    ),
                    settled: statements.filter((s) => s.status === "settled")
                      .length,
                    count: statements.length,
                  }
                : undefined,
            summary: can("read") ? summary : undefined,
            sales,
            estimates,
            tasks,
            costs,
            statements: statements.map((st) => ({
              ...st,
              availableCash: String(available(st)),
              cashActivity: String(
                min(
                  available(st),
                  BigInt(st.activity) - BigInt(st.converted) - BigInt(st.held),
                ),
              ),
            })),
            payments,
            disputes,
            audit,
            journal,
            policy,
            sources,
            rates: active?.rates || rates,
            books: can("rates") ? books : [],
            published: !!active,
          });
        },
        { readConcern: { level: "snapshot" } },
      );
      res.json(output);
    } finally {
      await session.endSession();
    }
  }),
);
economy.post(
  "/quote/:kind",
  handle(async (req: Req, res) => {
    const session = await mongoose.startSession();
    try {
      const response = await session.withTransaction(
        async () =>
          quote(
            new Tx(session, req.user!.id, "quote", "", ""),
            String(req.params.kind),
            req.body,
          ),
        { readConcern: { level: "snapshot" } },
      );
      res.json(response);
    } finally {
      await session.endSession();
    }
  }),
);
economy.post(
  "/simulation",
  handle(async (req: Req, res) => {
    permit(req.user!.id, "simulate");
    res.json(simulate(req.body));
  }),
);
const envelope = z
  .object({
    nonce: z.string().uuid(),
    reason: label,
    input: z.record(z.string(), z.unknown()),
  })
  .strict();
const operations = [
  ...v2Ops,
  ...configOps,
  ...workOps,
  ...financeOps,
  ...coinOps,
  "reconcile",
  "reconcile.clear",
];
economy.post(
  "/:op",
  handle(async (req: Req, res) => {
    const op = String(req.params.op);
    check(operations.includes(op), "عملیات ناشناخته است.", 404);
    const { nonce, reason, input } = envelope.parse(req.body);
    const uid = req.user!.id;
    permit(uid, "member");
    if (v2Ops.includes(op)) check(finance2(), "ساختار جدید فعال نیست.", 403);
    if (finance2())
      check(
        v2Ops.includes(op) ||
          workOps.includes(op) ||
          op.startsWith("rate.") ||
          op.startsWith("reconcile"),
        "عملیات متعلق به ساختار پیشین است.",
        403,
      );
    if (
      (op.startsWith("f2.") && op !== "f2.dispute") ||
      /^(period|payment|policy|rate|scm|reconcile)\.|\.(approve|pay|verify)$/.test(
        op,
      )
    ) {
      const verified = verifyToken(req.headers.authorization!.slice(7)) as {
        iat?: number;
      } | null;
      check(
        verified?.iat && Date.now() - verified.iat * 1000 < 900000,
        "برای عملیات حساس دوباره وارد حساب شوید.",
        403,
      );
    }
    const run = v2Ops.includes(op)
      ? execute
      : op.startsWith("reconcile")
        ? reconcile
        : coinOps.includes(op)
          ? coins
          : configOps.includes(op)
            ? setup
            : workOps.includes(op)
              ? work
              : finance;
    const output = await transact(uid, op, nonce, reason, input, async (t) => {
      const result=await run(t,input);
      // Only a new, committed coach work submission is represented. Audit
      // nonce replays skip this callback; never copy evidence, financial fields
      // or student identifiers out of the economy ledger.
      if((op==="task.submit"||op==="activity.record")&&await db("coaches").findOne({uid,active:true},{session:t.session,projection:{_id:1}}))
        await recordActivity({type:"coach-work-recorded",actorRole:"coach",actorId:uid,key:t.tx,occurredAt:t.at},t.session);
      return result;
    });
    res.json(output);
  }),
);
