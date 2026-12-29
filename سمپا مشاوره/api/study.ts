import {activityCaptureEnabled,recordActivity,type AdminActivityType} from "./adminActivity";
import {randomUUID} from "node:crypto";
import {noticeCategoryForEvent} from "../notificationPreferences";
import { diff } from "../revisions";
import type { Plan } from "../plan";
import { signal } from "./live";
import { feature } from "./billing";
import { Router } from "express";
import { z } from "zod";
import { db, access, activeAccess, oid, Req, handle, ApiError, line, text } from "./db";
import { publishable, schema, scheduleError, tasksFor } from "../plan";
export const study = Router();
export async function indexes() {
  await db("drafts").createIndex({ due: 1 }, { sparse: true });
  for (const table of ["versions", "events", "reports", "drafts"])
    await db(table).createIndex({ student: 1, coach: 1, at: -1 });
  await db("drafts").createIndex({ student: 1, coach: 1 }, { unique: true });
  await db("reports").createIndex({ version: 1, key: 1 }, { unique: true });
}
study.get(
  "/:sid",
  handle(async (req: Req, res) => {
    const uid = req.user!.id,
      { student, coach } = await access(uid, req.params.sid);
    const scope = { student, coach },
      owner = coach === uid;
    const [linked, paid, versions, draft, events, reports, templates] =
      await Promise.all([
        owner
          ? db("links").findOne({
              uid: student,
              coach,
              at: { $gte: new Date(Date.now() - 604800000) },
            })
          : null,
        owner
          ? db("orders").findOne(
              { student, kind:{$ne:"upgrade"}, paid: true, until: { $gt: new Date() } },
              { sort: { until: -1 }, projection: { until: 1 } },
            )
          : null,
        db("versions")
          .find(scope, { projection: { "plan.meta": 1, "plan.startDate": 1, "plan.weeksCount": 1, at: 1 } })
          .sort({ at: -1 })
          .limit(100)
          .toArray(),
        db("drafts").findOne(scope, owner ? {} : {
          projection: { _id: 0, rev: 1, due: 1 },
        }),
        db("events")
          .find({
            ...scope,
            ...(owner ? {} : { kind: { $nin: ["private", "analysisDraft"] } }),
          })
          .sort({ at: -1 })
          .limit(200)
          .toArray(),
        db("reports").find(scope).sort({ at: -1 }).limit(1000).toArray(),
        owner
          ? db("templates")
              .find(
                { $or: [{ coach }, { coach: "organization" }] },
                { projection: { title: 1 } },
              )
              .limit(100)
              .toArray()
          : [],
      ]);
    const current = versions.length
      ? await db("versions").findOne({ ...scope, _id: versions[0]._id })
      : null;
    // Report-bearing versions can be older than the history picker cap.
    // Read only case-scoped provenance for analytics; keep raw report/history intact.
    const pairId=(v:string,k:string)=>JSON.stringify([v,k]);
    const seenPairs=new Set<string>(),requestedVersions=new Set<string>();
    const lineage=new Map<string,{_id:string;at:Date;inherited?:Record<string,string>}>();
    const origins=new Map<string,{version:string;key:string;at:Date;recorded?:Date}>();
    let frontier=reports.map(r=>({version:String(r.version),key:String(r.key)}));
    const returned=new Set(frontier.map(r=>pairId(r.version,r.key)));
    for(let depth=0;frontier.length&&depth<100&&seenPairs.size<10000;depth++){
      const pairs=frontier.filter(r=>!seenPairs.has(pairId(r.version,r.key))).slice(0,10000-seenPairs.size);
      if(!pairs.length)break;
      pairs.forEach(r=>seenPairs.add(pairId(r.version,r.key)));
      const ids=[...new Set(pairs.map(r=>r.version).filter(v=>/^[a-f0-9]{24}$/.test(v)&&!requestedVersions.has(v)))];
      ids.forEach(v=>requestedVersions.add(v));
      if(ids.length){const docs=await db("versions").find({...scope,_id:{$in:ids.map(oid)}},{projection:{at:1,inherited:1}}).toArray();for(const d of docs)lineage.set(String(d._id),{_id:String(d._id),at:d.at,inherited:d.inherited});}
      const need=new Map<string,{version:string;key:string}>();
      for(const r of pairs){const source=lineage.get(r.version)?.inherited?.[r.key];if(source){const key=pairId(source,r.key);if(!seenPairs.has(key))need.set(key,{version:source,key:r.key});}}
      frontier=[...need.values()];
      const missing=frontier.filter(r=>!returned.has(pairId(r.version,r.key))&&!origins.has(pairId(r.version,r.key)));
      for(let i=0;i<missing.length;i+=200){const docs=await db("reports").find({...scope,$or:missing.slice(i,i+200)},{projection:{_id:0,version:1,key:1,recorded:1,at:1}}).toArray();for(const d of docs)origins.set(pairId(String(d.version),String(d.key)),{version:String(d.version),key:String(d.key),recorded:d.recorded,at:d.at});}
    }
    const reportLineage=[...lineage.values()],reportOrigins=[...origins.values()];

    res.json({
      noteEdits: linked?.edits,
      noteSync: linked?.at,
      expires: paid?.until,
      versions,
      draft: owner ? draft : null,
      planStatus: !draft || (current && draft.rev <= current.rev)
        ? current ? "published" : "waiting"
        : draft.due ? "scheduled" : "writing",
      events,
      reports,
      reportLineage,reportOrigins,
      templates,
      current,
    });
  }),
);
study.get(
  "/:sid/history/:version",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const doc = await db("versions").findOne({
      student,
      coach,
      _id: oid(req.params.version),
    });
    if (!doc) throw new ApiError(404, "نسخه پیدا نشد.");
    res.json(doc);
  }),
);
study.get(
  "/:sid/template/:key",
  handle(async (req: Req, res) => {
    const { coach } = await access(req.user!.id, req.params.sid, "coach");
    const doc = await db("templates").findOne({
      $or: [{ coach }, { coach: "organization" }],
      _id: oid(req.params.key),
    });
    if (!doc) throw new ApiError(404, "قالب پیدا نشد.");
    res.json(doc.plan);
  }),
);
study.post(
  "/:sid/plan",
  handle(async (req: Req, res) => {
    const { student, coach } = await activeAccess(
      req.user!.id,
      req.params.sid,
      "coach",
    );
    const { plan, rev, mode, reason, due } = z
      .object({
        plan: schema,
        rev: z.number().int().nonnegative(),
        mode: z.enum(["draft", "publish", "template"]),
        reason: z.string().max(300).default(""),
        due: z.string().datetime().optional(),
      })
      .parse(req.body);

    const issue = scheduleError(plan);
    if (issue) throw new ApiError(400, issue);
    const at = new Date();
    if (
      mode === "publish" &&
      (await db("coaches").findOne({ uid: coach, limited: true }))
    )
      throw new ApiError(
        403,
        "مدیر دسترسی انتشار برنامه را برای این حساب فعال نکرده است.",
      );
    if (mode === "template") {
      const template=await db("templates").insertOne({
        coach,
        at,
        title: plan.meta.title,
        plan: {
          ...plan,
          cells: Object.fromEntries(
            Object.entries(plan.cells).map(([k, c]) => [
              k,
              {
                ...c,
                exercise: "",
                instruction: "",
                attachment: "",
                noteUrl: "",
              },
            ]),
          ),
          busy: [],
          meta: { ...plan.meta, student: "", notes: "" },
        },
      });
      await recordActivity({type:"template-created",actorRole:"coach",actorId:coach,resourceId:String(template.insertedId),key:String(template.insertedId),occurredAt:at});
      return res.json({ ok: true });
    }
    if (
      mode === "publish" &&
      process.env.CONSULT_REQUIRE_BASE_SUBSCRIPTION === "true"
    )
      await feature(student, 1);
    if (mode === "publish" && publishable(plan))
      throw new ApiError(400, publishable(plan));
    if (due && (mode !== "publish" || Date.parse(due) <= Date.now()))
      throw new ApiError(400, "زمان آینده را انتخاب کن");
    const result = await db("drafts").updateOne(
      { student, coach, rev },
      {
        $set: { plan, at, reason, ...(due ? { due: new Date(due) } : {}) },
        ...(!due ? { $unset: { due: 1 } } : {}),
        $inc: { rev: 1 },
      },
      { upsert: rev === 0 },
    );
    if (!result.matchedCount && !result.upsertedCount)
      throw new ApiError(
        409,
        "نسخه تغییر کرده، قبل از ادامه یک خروجی بگیر و صفحه را تازه کن.",
      );
    if (mode === "publish" && !due)
      await publish(student, coach, plan, at, rev + 1, reason);
    else await recordActivity({type:due?"plan-scheduled":"plan-draft-saved",actorRole:"coach",actorId:coach,subjectId:student,key:student+":"+String(rev+1),occurredAt:at});
    res.json({ rev: rev + 1 });
  }),
);
study.post(
  "/:sid/report",
  handle(async (req: Req, res) => {
    const { student, coach } = await activeAccess(
      req.user!.id,
      req.params.sid,
      "student",
    );
    const { version, key, ...data } = z
      .object({
        version: line,
        key: line,
        minutes: z.number().int().min(0).max(1440),
        tests: z.number().int().min(0).max(9999),
        correct: z
          .number()
          .int()
          .nonnegative()
          .max(9999)
          .nullable()
          .default(null),
        wrong: z
          .number()
          .int()
          .nonnegative()
          .max(9999)
          .nullable()
          .default(null),
        mastery: z.number().int().min(0).max(5).default(0),
        focus: z.number().int().min(0).max(5).default(0),
        reason: text.max(140).default(""),
        note: text,
        done: z.boolean(),
      })
      .parse(req.body);
    const current = await db("versions").findOne(
      { student, coach },
      { sort: { at: -1 } },
    );
    if ((data.correct ?? 0) + (data.wrong ?? 0) > data.tests)
      throw new ApiError(400, "جمع درست و غلط بیشتر از کل تست‌هاست.");
    const task = current && tasksFor(current.plan).find((t) => t.key === key);
    if (!task || String(current!._id) !== version)
      throw new ApiError(409, "برنامه تغییر کرده. دوباره بررسی کن.");
    const reportWrite=await db("reports").updateOne(
      { version, key },
      {
        $setOnInsert: { recorded: new Date() },
        $set: {
          student,
          coach,
          ...data,
          at: new Date(),
          subject: task.subject,
          topic: task.topic,
        },
      },
      { upsert: true },
    );
    if(reportWrite.modifiedCount||reportWrite.upsertedCount)await recordActivity({type:"study-report",actorRole:"student",actorId:student,key:randomUUID()});
    signal(student,coach,coach,"study");
    res.json({ ok: true });
  }),
);
study.post(
  "/:sid/event",
  handle(async (req: Req, res) => {
    const uid = req.user!.id,
      { student, coach } = await activeAccess(uid, req.params.sid);
    if (!coach) throw new ApiError(409, "هنوز مشاور تعیین نشده.");
    const event = z
      .object({
        kind: z.enum(["message", "private", "meeting", "analysis", "exam"]),
        body: text.min(1),
        reply: z.string().optional(),
        date: z.string().datetime().optional(),
      })
      .parse(req.body);
    if (uid !== coach && !["message", "exam"].includes(event.kind))
      throw new ApiError(403, "اجازه ثبت نداری.");
    if (event.kind === "meeting" && !event.date)
      throw new ApiError(400, "زمان جلسه لازم است.");
    if (
      event.reply &&
      !(await db("events").findOne({
        student,
        coach,
        _id: oid(event.reply),
        kind: { $in: ["message", "exam", "analysis", "meeting"] },
      }))
    )
      throw new ApiError(400, "پیام معتبر نیست.");
    const written=await db("events").insertOne({
      student,
      coach,
      author: uid,
      at: new Date(),
      ...event,
    });
    const type:AdminActivityType|undefined=event.kind==="message"?"message-sent":event.kind==="meeting"?"meeting-updated":event.kind==="analysis"?"exam-analysis":event.kind==="exam"?"exam-report":undefined;
    if(type)await recordActivity({type,actorRole:uid===coach?"coach":"student",actorId:uid,...(uid===coach?{subjectId:student}:{}),key:String(written.insertedId)});
    if (event.kind !== "private")
      signal(student, coach, uid === student ? coach : student,noticeCategoryForEvent(event.kind),event.kind==="message"?event.body:undefined);
    res.json({ ok: true });
  }),
);

async function publish(
  student: string,
  coach: string,
  plan: Plan,
  at: Date,
  rev: number,
  reason: string,
) {
  const prev = await db("versions").findOne(
    { student, coach },
    { sort: { at: -1 } },
  );
  const changes = prev ? diff(prev.plan, plan) : [];
  const inherited: Record<string, string> = {};
  if (prev) {
    const reports = await db("reports")
      .find({ student, coach, version: String(prev._id) })
      .toArray();
    for (const t of tasksFor(plan))
      if (!changes.some((c) => c.key === t.key)) {
        const source = reports.some((r) => r.key === t.key)
          ? String(prev._id)
          : prev.inherited?.[t.key];
        if (source) inherited[t.key] = source;
      }
  }
  const version=await db("versions").insertOne({
    student,
    coach,
    plan,
    at,
    rev,
    reason,
    inherited,
    changes: changes.map((t) => t.key),
    ...(activityCaptureEnabled()?{activityCaptureVersion:1,activityType:prev?"plan-revised":"plan-published"}:{}),
  });
  await recordActivity({type:prev?"plan-revised":"plan-published",actorRole:"coach",actorId:coach,subjectId:student,resourceId:String(version.insertedId),key:String(version.insertedId),occurredAt:at});
  signal(student, coach, student,"study");
}
export async function publishDue() {
  const due = await db("drafts")
    .find({ due: { $lte: new Date() } })
    .sort({ due: 1 })
    .limit(100)
    .toArray();
  for (const job of due) {
    const { student, coach, rev } = job;
    const filter = { _id: job._id, rev, due: job.due };
    try {
      await activeAccess(coach, student, "coach");
      if (await db("coaches").findOne({ uid: coach, limited: true }))
        throw new ApiError(403, "محدودیت انتشار");
      if (process.env.CONSULT_REQUIRE_BASE_SUBSCRIPTION === "true")
        await feature(student, 1);
      if (publishable(job.plan)) throw new ApiError(400, "برنامه معتبر نیست");
      const lease = new Date(Date.now() + 300000);
      if (
        !(await db("drafts").updateOne(filter, { $set: { due: lease } }))
          .modifiedCount
      )
        continue;
      const prior=await db("versions").findOne({student,coach,rev},{projection:{_id:1,at:1,activityCaptureVersion:1,activityType:1}});
      if(!prior)await publish(student,coach,job.plan,new Date(),rev,job.reason);
      else if(prior.activityCaptureVersion===1&&(prior.activityType==="plan-published"||prior.activityType==="plan-revised"))
        await recordActivity({type:prior.activityType,actorRole:"coach",actorId:coach,subjectId:student,resourceId:String(prior._id),key:String(prior._id),occurredAt:prior.at});
      await db("drafts").updateOne(
        { ...filter, due: lease },
        { $unset: { due: 1 } },
      );
    } catch (e) {
      if (e instanceof ApiError)
        await db("drafts").updateOne(filter, { $unset: { due: 1 } });
      else console.warn("scheduled publication retry");
    }
  }
}
