import { handle, Req, db } from "./db";
import { sessions, today, serial } from "../plan";
export const pulse = handle(async (req: Req, res) => {
  const uid = req.user!.id;
  const coach = !!(await db("coaches").findOne({ uid, active: true }));
  const cases = await db("cases")
    .find(coach ? { coach: uid } : { student: uid }, {
      projection: { student: 1, coach: 1, name: 1 },
    })
    .toArray();
  const scope = coach
    ? { coach: uid, student: { $in: cases.map((c) => c.student) } }
    : { student: uid, coach: cases[0]?.coach || "" };
  const [plans, events, reports, meetings, results, tags, lastEvents] =
    await Promise.all([
      db("versions")
        .aggregate([
          { $match: scope },
          { $sort: { at: -1 } },
          {
            $group: {
              _id: "$student",
              plan: { $first: "$plan" },
              version: { $first: "$_id" },
              at: { $first: "$at" },
            },
          },
        ])
        .toArray(),
      db("events")
        .find(
          {
            ...scope,
            author: { $ne: uid },
            kind: { $in: ["message", "analysis", "exam", "meeting"] },
          },
          { projection: { student: 1, at: 1, kind: 1 } },
        )
        .sort({ at: -1 })
        .limit(5000)
        .toArray(),
      db("reports")
        .aggregate([
          {
            $match: scope,
          },
          {
            $group: {
              _id: "$version",
              at: { $max: "$at" },
              done: { $addToSet: { $cond: ["$done", "$key", null] } },
            },
          },
        ])
        .toArray(),
      db("events")
        .find(
          {
            ...scope,
            kind: "meeting",
            date: { $gte: new Date().toISOString() },
          },
          { projection: { student: 1, date: 1 } },
        )
        .sort({ date: 1 })
        .limit(5000)
        .toArray(),
      db("results")
        .find(scope, { projection: { student: 1, at: 1, percent: 1 } })
        .sort({ at: -1 })
        .limit(150)
        .toArray(),
      coach ? db("tags").find(scope).toArray() : [],
      db("events")
        .aggregate([
          {
            $match: {
              ...scope,
              kind: { $in: ["message", "exam", "analysis"] },
            },
          },
          { $sort: { at: -1 } },
          {
            $group: {
              _id: { student: "$student", kind: "$kind" },
              at: { $first: "$at" },
              author: { $first: "$author" },
            },
          },
        ])
        .toArray(),
    ]);
  const now = serial(today());
  res.json(
    cases.map((c) => {
      const plan = plans.find((p) => p._id === c.student),
        report = reports.find((r) => r._id === String(plan?.version));
      const day = plan ? now - serial(plan.plan.startDate) : 0;
      const due = plan
        ? sessions(plan.plan).filter(
            (t) =>
              t.day <= day &&
              t.categoryId !== "rest" &&
              !report?.done.includes(t.key),
          )
        : [];
      const last = (kind: string) =>
        lastEvents.find(
          (e) => e._id.student === c.student && e._id.kind === kind,
        );
      const scores = results.filter((v) => v.student === c.student);
      const analysis = last("analysis")?.at;
      return {
        tag: tags.find((t) => t.student === c.student)?.tag,
        unanswered: last("message")?.author === c.student,
        review: [last("exam")?.at, scores[0]?.at].some(
          (t) => t && (!analysis || t > analysis),
        ),
        drop: scores.length >= 2 && scores[0].percent + 10 <= scores[1].percent,
        student: c.student,
        name: c.name,
        assigned: !!c.coach,
        remaining: plan ? plan.plan.weeksCount * 7 - day : null,
        pending: due.length,
        latest: report?.at,
        published: plan?.at,
        event: events.find((e) => e.student === c.student),
        meeting: meetings.find((m) => m.student === c.student)?.date,
        score: results.find((r) => r.student === c.student),
      };
    }),
  );
});
export const insights = handle(async (_, res) => {
  const since = new Date(Date.now() - 30 * 86400000);
  const totals = await Promise.all(
    ["versions", "results", "reports"].map((t) =>
      db(t).countDocuments({ at: { $gte: since } }),
    ),
  );
  const income = await db("orders")
    .aggregate([
      { $match: { paid: true, at: { $gte: since } } },
      {
        $group: {
          _id: null,
          amount: { $sum: "$amount" },
          payout: { $sum: "$payout" },
        },
      },
    ])
    .toArray();
  const ai = await db("usage")
    .aggregate([
      { $match: { day: { $gte: since.toISOString().slice(0, 10) } } },
      {
        $group: {
          _id: null,
          calls: { $sum: "$calls" },
          tokens: { $sum: "$tokens" },
        },
      },
    ])
    .toArray();
  res.json([
    ...totals,
    income[0]?.amount || 0,
    income[0]?.payout || 0,
    ai[0]?.calls || 0,
    ai[0]?.tokens || 0,
  ]);
});
