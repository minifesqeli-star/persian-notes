import { handle, Req, db } from "./db";
import { tasksFor, today, serial } from "../plan";
export const pulse = handle(async (req: Req, res) => {
  const uid = req.user!.id;
  const coach = !!(await db("coaches").findOne({ uid, active: true }));
  // Each lookup is restricted to the current student/coach pair before limiting.
  function join(
    collection: string,
    as: string,
    pipeline: object[],
    extra: object = {},
  ) {
    return {
      $lookup: {
        from: "consult_" + collection,
        as,
        let: { sid: "$student", cid: "$coach" },
        pipeline: [
          {
            $match: {
              ...extra,
              $expr: {
                $and: [
                  { $eq: ["$student", "$$sid"] },
                  { $eq: ["$coach", "$$cid"] },
                ],
              },
            },
          },
          ...pipeline,
        ],
      },
    };
  }
  const recent = [{ $sort: { at: -1 } }, { $limit: 1 }];
  const cases = await db("cases")
    .aggregate([
      { $match: coach ? { coach: uid } : { student: uid } },
      { $project: { name: 1, student: 1, coach: 1 } },
      join("versions", "plans", [
        ...recent,
        { $project: { at: 1, plan: 1, inherited: 1 } },
      ]),
      { $set: { version: { $toString: { $first: "$plans._id" } } } },
      {
        $lookup: {
          from: "consult_reports",
          as: "reports",
          let: {
            refs: {
              $objectToArray: { $ifNull: [{ $first: "$plans.inherited" }, {}] },
            },
            version: "$version",
            sid: "$student",
            cid: "$coach",
          },
          pipeline: [
            {
              $match: {
                $expr: {
                  $and: [
                    {
                      $or: [
                        { $eq: ["$version", "$$version"] },
                        { $in: [{ k: "$key", v: "$version" }, "$$refs"] },
                      ],
                    },
                    { $eq: ["$student", "$$sid"] },
                    { $eq: ["$coach", "$$cid"] },
                  ],
                },
              },
            },
            { $set: { current: { $eq: ["$version", "$$version"] } } },
            { $sort: { current: -1 } },
            {
              $group: {
                _id: "$key",
                key: { $first: "$key" },
                done: { $first: "$done" },
                at: { $first: "$at" },
              },
            },
            {
              $group: {
                _id: null,
                at: { $max: "$at" },
                done: { $addToSet: { $cond: ["$done", "$key", null] } },
              },
            },
          ],
        },
      },
      join("events", "events", [...recent, { $project: { at: 1, kind: 1 } }], {
        author: { $ne: uid },
        kind: { $in: ["message", "analysis", "exam", "meeting"] },
      }),
      join(
        "events",
        "meetings",
        [{ $sort: { date: 1 } }, { $limit: 1 }, { $project: { date: 1 } }],
        { kind: "meeting", date: { $gte: new Date().toISOString() } },
      ),
      join("results", "scores", [
        { $sort: { at: -1 } },
        { $limit: 2 },
        { $project: { at: 1, percent: 1 } },
      ]),
      ...(coach
        ? [
            join("tags", "tags", [{ $limit: 1 }]),
            ...["message", "analysis", "exam"].map((kind) =>
              join(
                "events",
                kind,
                [...recent, { $project: { at: 1, author: 1 } }],
                {
                  kind,
                  ...(kind === "analysis" ? { paper: { $exists: false } } : {}),
                },
              ),
            ),
          ]
        : []),
    ])
    .toArray();
  const now = serial(today());
  res.json(
    cases.map((c) => {
      const plan = c.plans[0],
        report = c.reports[0];
      const day = plan ? now - serial(plan.plan.startDate) : 0;
      const scheduled = plan
        ? tasksFor(plan.plan).filter(
            (t) => t.day <= day && t.categoryId !== "rest",
          )
        : [];
      const done = new Set(report?.done);
      const due = scheduled.filter((t) => !done.has(t.key));
      const last = (kind: string) => c[kind]?.[0];
      const scores = c.scores;
      const analysis = last("analysis")?.at;
      return {
        tag: c.tags?.[0]?.tag,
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
        scheduled: scheduled.length,
        latest: report?.at,
        published: plan?.at,
        event: c.events[0],
        meeting: c.meetings[0]?.date,
        score: scores[0],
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
      { $match: { paid: true,upgradeState:{$ne:"review"},paymentState:{$ne:"duplicate-review"}, at: { $gte: since } } },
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
