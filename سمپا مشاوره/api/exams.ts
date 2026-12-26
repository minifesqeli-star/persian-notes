import { Router, raw } from "express";
import { z } from "zod";
import { access, ApiError, db, handle, line, oid, Req, text } from "./db";
import { feature, level } from "./billing";
import { score, sheet } from "../academic";
import { EXAM_SOURCES, EXAM_DIFFICULTIES, EXTERNAL_SCORE_RULE, isExamDate } from "../externalExamInput";
import { approvedResourceFields, draftResourceFields, visibleResourceFilter } from "../resourcePublication";
import { examMetadataIndexes, registerExamMetadataRoutes } from "./examMetadataRoutes";
export const exams = Router(),
  library = Router();
export async function examIndexes() {
  await examMetadataIndexes();
  await db("results").createIndex({ student: 1, coach: 1, at: -1 });
  await db("results").createIndex(
    { student: 1, paper: 1 },
    { unique: true, partialFilterExpression: { paper: { $type: "objectId" } } },
  );
  await db("files").createIndex({ student: 1, coach: 1, at: -1 });
}
const resource = z.object({
  kind: z.enum(["منبع", "بودجه‌بندی", "آزمون"]),
  title: line,
  date: z.string().max(40),
  body: text,
  source: line.optional(),
  edition: line.optional(),
  pages: line.optional(),
  difficulty: line.optional(),
  prerequisite: line.optional(),
  duration: z
    .string()
    .regex(/^(?:[1-9]\d?|[12]\d\d|3[0-5]\d|360)$/)
    .optional(),
  items: sheet.optional(),
});
library.post(
  "/",
  handle(async (req: Req, res) => {
    const entry = resource.parse(req.body);
    if ((entry.kind === "آزمون") !== !!entry.items)
      throw new ApiError(400, "سؤالات آزمون را بررسی کن.");
    await db("resources").insertOne({
      ...entry,
      ...draftResourceFields(),
      at: new Date(),
      createdBy: req.user!.id,
    });
    res.json({ ok: true });
  }),
);
library.get(
  "/",
  handle(async (_, res) => res.json(await db("resources").find({}, {
    projection: { kind: 1, title: 1, body: 1, date: 1, publicationState: 1, hidden: 1, publishedAt: 1 },
  }).sort({ at: -1 }).limit(150).toArray())),
);
library.get(
  "/draft/:key",
  handle(async (req, res) => {
    const draft = await db("resources").findOne(
      { _id: oid(req.params.key), publicationState: "draft", hidden: { $ne: true } },
      { projection: { kind: 1, title: 1, body: 1, date: 1, items: 1, source: 1, edition: 1, pages: 1 } },
    );
    if (!draft) throw new ApiError(404, "پیش‌نویس در دسترس نیست.");
    res.json(draft);
  }),
);
library.post(
  "/publish",
  handle(async (req: Req, res) => {
    const fields = approvedResourceFields(req.body, req.user!.id, new Date());
    const result = await db("resources").updateOne(
      { _id: oid(req.body.key), publicationState: "draft", hidden: { $ne: true } },
      { $set: fields },
    );
    if (!result.matchedCount) throw new ApiError(409, "پیش‌نویس تغییر کرده یا بایگانی شده است.");
    res.json({ ok: true });
  }),
);
library.post(
  "/archive",
  handle(async (req, res) => {
    await db("resources").updateOne(
      { _id: oid(req.body.key) },
      { $set: { hidden: true } },
    );
    res.json({ ok: true });
  }),
);
export const catalog = handle(async (_, res) =>
  res.json(
    await db("resources")
      .find(
        visibleResourceFilter(),
        { projection: { items: 0, createdBy: 0, rights: 0, educationalReview: 0, publishedBy: 0 } },
      )
      .sort({ at: -1 })
      .limit(150)
      .toArray(),
  ),
);
exams.get(
  "/:sid",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const query = { student, coach };
    const tier=await level(student),canReadPrivateMetadata=req.user!.id===coach&&tier>=2;
    const results = await db("results")
      .find(query, { projection: { answers: 0, ...(canReadPrivateMetadata?{}:{metadataSourceRef:0,metadataAnnotations:0,metadataImportDigest:0,metadataReviewedAt:0,metadataDeclaredCounts:0,metadataDeclaredPercent:0}) } })
      .sort({ at: -1 })
      .limit(30)
      .toArray();
    const files = await db("files")
      .find(query, { projection: { bytes: 0 } })
      .sort({ at: -1 })
      .limit(20)
      .toArray();
    res.json({ results, files, level:tier });
  }),
);
exams.get(
  "/:sid/test/:paper",
  handle(async (req: Req, res) => {
    const { student } = await access(req.user!.id, req.params.sid, "student");
    await feature(student, 3);
    const paper = await db("resources").findOne(
      { _id: oid(req.params.paper), ...visibleResourceFilter(), kind: "آزمون" },
      { projection: { "items.answer": 0, "items.explanation": 0 } },
    );
    if (!paper) throw new ApiError(404, "آزمون در دسترس نیست.");
    res.json({ title: paper.title, items: paper.items });
  }),
);
exams.post(
  "/:sid/submit",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(
      req.user!.id,
      req.params.sid,
      "student",
    );
    await feature(student, 3);
    const paper = oid(req.body.paper);
    const test = await db("resources").findOne({
      _id: paper,
      ...visibleResourceFilter(),
      kind: "آزمون",
    });
    if (!test) throw new ApiError(404, "آزمون در دسترس نیست.");
    const answers = z
      .array(z.number().int().min(0).max(4))
      .length(test.items.length)
      .parse(req.body.answers);
    const result = score(test.items, answers);
    await db("results").insertOne({
      student,
      coach,
      at: new Date(),
      title: test.title,
      paper,
      answers,
      ...result,
    });
    res.json(result);
  }),
);
exams.get(
  "/:sid/review/:key",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const result = await db("results").findOne({
      student,
      coach,
      _id: oid(req.params.key),
    });
    if (!result?.paper) throw new ApiError(404, "پاسخ‌نامه پیدا نشد.");
    const paper = await db("resources").findOne({ _id: result.paper });
    res.json({ items: paper!.items, answers: result.answers });
  }),
);
// External answer sheets require an explicit answer key. No difficulty or timing is inferred.
exams.post(
  "/:sid/external",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const { title, subject, topic, difficulty, answers, key, rank, scaled, source, examDate, scoringRule } = z
      .object({
        title: line,
        subject: line,
        rank: z.coerce.number().int().positive().max(9999999).optional(),
        scaled: z.coerce.number().int().min(0).max(99999).optional(),
        topic: line,
        difficulty: z.enum(EXAM_DIFFICULTIES),
        source: z.enum(EXAM_SOURCES).default("نامشخص"),
        examDate: z.string().refine(isExamDate, "تاریخ آزمون معتبر نیست.").optional(),
        scoringRule: z.literal(EXTERNAL_SCORE_RULE).default(EXTERNAL_SCORE_RULE),
        answers: z.string().regex(/^[0-4]{1,200}$/),
        key: z.string().regex(/^[1-4]{1,200}$/),
      })
      .parse(req.body);
    if (key.length !== answers.length)
      throw new ApiError(400, "تعداد پاسخ‌ها با کلید برابر نیست.");
    const result = score(
      [...key].map((k) => ({
        subject,
        topic,
        difficulty,
        answer: +k,
      })),
      [...answers].map(Number),
    );
    await db("results").insertOne({
      student,
      coach,
      at: new Date(),
      title,
      rank,
      scaled,
      source,
      examDate,
      scoringRule,
      ...result,
    });
    res.json(result);
  }),
);
exams.post(
  "/:sid/file",
  raw({ limit: "5mb", type: ["application/pdf", "image/jpeg", "image/png"] }),
  handle(async (req: Req, res) => {
    const { student, coach } = await access(
      req.user!.id,
      req.params.sid,
      "student",
    );
    const bytes = req.body,
      mime = req.get("Content-Type");
    if (
      !Buffer.isBuffer(bytes) ||
      !(
        (mime === "application/pdf" &&
          bytes.subarray(0, 5).toString() === "%PDF-") ||
        (mime === "image/png" &&
          bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") ||
        (mime === "image/jpeg" &&
          bytes.subarray(0, 3).toString("hex") === "ffd8ff")
      )
    )
      throw new ApiError(400, "فایل کارنامه معتبر نیست.");
    if (!coach || (await db("files").countDocuments({ student })) >= 20)
      throw new ApiError(409, "سقف کارنامه‌ها پر شده یا مشاور مشخص نیست.");
    await db("files").insertOne({
      student,
      coach,
      at: new Date(),
      bytes,
      mime,
    });
    res.json({ ok: true });
  }),
);
exams.get(
  "/:sid/file/:key",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const f = await db("files").findOne({
      _id: oid(req.params.key),
      student,
      coach,
    });
    if (!f) throw new ApiError(404, "کارنامه در دسترس نیست.");
    res
      .set("Content-Security-Policy", "sandbox; default-src 'none'")
      .attachment("report." + f.mime.split("/")[1])
      .send(Buffer.from(f.bytes.buffer));
  }),
);
exams.post(
  "/:sid/remove",
  handle(async (req: Req, res) => {
    const { student } = await access(req.user!.id, req.params.sid, "student");
    await db("files").deleteOne({ _id: oid(req.body.key), student });
    res.json({ ok: true });
  }),
);

registerExamMetadataRoutes(exams);
