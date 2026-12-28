import { visibleResourceFilter } from "../resourcePublication";
import { signal } from "./live";
import { Router } from "express";
import { z } from "zod";
import { db, Req, handle, id, oid, ApiError, text } from "./db";
import { saturday, today, schema, scheduleError } from "../plan";
export const groups = Router();
groups.get(
  "/",
  handle(async (req: Req, res) => {
    const coach = req.user!.id;
    if (!(await db("coaches").findOne({ uid: coach, active: true })))
      throw new ApiError(403, "فقط مشاور");
    res.json(
      await db("templates")
        .find(
          { $or: [{ coach }, { coach: "organization" }] },
          { projection: { title: 1 } },
        )
        .sort({ at: -1 })
        .limit(100)
        .toArray(),
    );
  }),
);
groups.post(
  "/",
  handle(async (req: Req, res) => {
    const coach = req.user!.id,
      at = new Date();
    const data = z
      .object({
        students: z.array(id).min(1).max(500),
        kind: z.enum(["message", "template", "exam", "tag"]),
        value: text,
      })
      .parse(req.body);
    const ids = [...new Set(data.students)];
    const owner = await db("coaches").findOne({ uid: coach, active: true });
    const cases = await db("cases")
      .find({ coach, student: { $in: ids },closed:{$ne:true} })
      .toArray();
    if (!owner || cases.length !== ids.length)
      throw new ApiError(403, "ابتدا فهرست پرونده‌ها را تازه کن.");
    const { kind, value } = data;
    if (owner.limited)
      throw new ApiError(403, "عملیات گروهی برای این مشاور فعال نیست.");
    if (kind === "template") {
      const doc = await db("templates").findOne({
        _id: oid(value),
        $or: [{ coach }, { coach: "organization" }],
      });
      if (!doc) throw new ApiError(404, "قالب پیدا نشد");
      const plan = schema.parse(doc.plan);
      const issue = scheduleError(plan);
      if (issue) throw new ApiError(400, issue);

      const result = await db("drafts").bulkWrite(
        cases.map((s) => ({
          updateOne: {
            filter: { student: s.student, coach },
            update: {
              $setOnInsert: {
                rev: 1,
                at,
                plan: {
                  ...plan,
                  startDate: saturday(),
                  meta: {
                    ...plan.meta,
                    student: s.name,
                    grade: s.grade,
                    counselor: owner.name,
                  },
                },
              },
            },
            upsert: true,
          },
        })),
      );
      return res.json({ count: result.upsertedCount });
    }
    if (kind === "tag") {
      const tag = z.string().max(40).parse(value);
      await db("tags").bulkWrite(
        ids.map((student) => ({
          updateOne: {
            filter: { coach, student },
            update: { $set: { tag } },
            upsert: true,
          },
        })),
      );
    } else {
      const paper =
        kind === "exam"
          ? await db("resources").findOne({
              _id: oid(value),
              kind: "آزمون",
              ...visibleResourceFilter(),
            })
          : null;
      if (kind === "exam" && !paper) throw new ApiError(404, "آزمون پیدا نشد");
      const body = paper
        ? "آزمون پیشنهادی مشاور • " + paper.title
        : text.min(1).parse(value);
      await db("events").insertMany(
        ids.map((student) => ({
          student,
          coach,
          author: coach,
          at,
          body,
          kind: paper ? "analysis" : "message",
          ...(paper ? { paper: paper._id } : {}),
        })),
      );
    }
    if (kind !== "tag")
      ids.forEach((student) => signal(student, coach, student,kind==="exam"?"exams":"messages"));
    res.json({ count: ids.length });
  }),
);
import { handle as wrap } from "./db";
export const addTemplate = wrap(async (req, res) => {
  const plan = schema.parse(req.body.plan);
  const issue = scheduleError(plan);
  if (issue) throw new ApiError(400, issue);

  const title =
    "مجموعه • " + z.string().trim().min(1).max(125).parse(req.body.title);
  await db("templates").insertOne({
    coach: "organization",
    at: new Date(),
    title,
    plan: {
      ...plan,
      busy: [],
      meta: { student: "", grade: "", counselor: "", title, notes: "" },
    },
  });
  res.json({ ok: true });
});
