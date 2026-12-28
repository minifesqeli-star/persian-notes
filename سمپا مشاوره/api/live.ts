import {readNotificationPreferences} from "./notificationPreferences";
import {pushNoticeBody,type NoticeCategory} from "../notificationPreferences";
import { Router, raw } from "express";
import { EventEmitter } from "node:events";
import { sendNotification } from "web-push";
import { z } from "zod";
import { access, activeAccess, ApiError, db, handle, Req, oid, id } from "./db";
export const live = Router();
const bus = new EventEmitter();
const keys = () => ({
  publicKey: process.env.CONSULT_PUSH_PUBLIC || "",
  privateKey: process.env.CONSULT_PUSH_PRIVATE || "",
  subject: process.env.CONSULT_PUSH_CONTACT || "",
});
export async function push(uid:string,category?:NoticeCategory,preview?:string) {
  const vapidDetails = keys();
  if (!vapidDetails.privateKey) return;
  const body=pushNoticeBody(await readNotificationPreferences(uid),category,preview);
  if(body===null)return;
  for (const s of await db("push").find({ uid }).limit(5).toArray()) {
    try {
      await sendNotification(
        { endpoint: s.endpoint, keys: s.keys },
        JSON.stringify({body}),
        { vapidDetails, TTL: 900, timeout: 5000 },
      );
    } catch (e) {
      if ([404, 410].includes((e as { statusCode: number }).statusCode))
        await db("push").deleteOne({ _id: s._id });
    }
  }
}
export function signal(student: string, coach: string, recipient?: string,category?:NoticeCategory,preview?:string) {
  bus.emit(student + coach);
  if (recipient)
    void push(recipient,category,preview).catch(() => console.warn("push delivery unavailable"));
}
export async function reminders() {
  const date = new Date();
  const meetings = await db("events")
    .find({
      kind: "meeting",
      date: {
        $gte: date.toISOString(),
        $lte: new Date(+date + 900000).toISOString(),
      },
      reminded: { $exists: false },
    })
    .limit(500)
    .toArray();
  for (const m of meetings) {
    if (!(await db("cases").findOne({ coach: m.coach, student: m.student,closed:{$ne:true} })))
      continue;
    if (
      (
        await db("events").updateOne(
          { _id: m._id, reminded: { $exists: false } },
          { $set: { reminded: date } },
        )
      ).modifiedCount
    ) {
      signal(m.student, m.coach, m.student,"meetings");
      void push(m.coach,"meetings").catch(() => {});
    }
  }
}
live.get(
  "/push",
  handle(async (_, res) => {
    const k = keys();
    res.json({ key: k.privateKey && k.subject ? k.publicKey : "" });
  }),
);
live.post(
  "/push",
  handle(async (req: Req, res) => {
    const uid = req.user!.id;
    const endpoint = z
      .string()
      .max(2048)
      .url()
      .refine((s) => {
        const u = new URL(s);
        return (
          u.protocol === "https:" &&
          !u.port &&
          !u.username &&
          !u.password &&
          [
            "fcm.googleapis.com",
            "updates.push.services.mozilla.com",
            "web.push.apple.com",
          ].includes(u.hostname)
        );
      })
      .parse(req.body.endpoint);
    if (req.body.remove) await db("push").deleteOne({ uid, endpoint });
    else {
      const key = z.string().regex(/^[\w-]{16,150}$/);
      const k = z.object({ auth: key, p256dh: key }).parse(req.body.keys);
      if (!keys().privateKey || (await db("push").countDocuments({ uid })) >= 5)
        throw new ApiError(409, "اعلان دستگاه قابل ثبت نیست.");
      await db("push").updateOne(
        { endpoint },
        { $set: { uid, keys: k } },
        { upsert: true },
      );
    }
    res.json({ ok: true });
  }),
);
live.get(
  "/:sid/watch",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const channel = student + coach;
    if (!coach || bus.listenerCount(channel) >= 8)
      throw new ApiError(429, "اتصال هم‌زمان زیاد است");
    res.set({ "Content-Type": "text/event-stream", "X-Accel-Buffering": "no" });
    res.flushHeaders();
    const send = () => {
      res.write("data: reload\n\n");
    };
    bus.on(channel, send);
    const timer = setTimeout(() => res.end(), 50000);
    res.on("close", () => {
      clearTimeout(timer);
      bus.off(channel, send);
    });
    send();
  }),
);
live.post(
  "/:sid/seen",
  handle(async (req: Req, res) => {
    const uid = req.user!.id,
      { student, coach } = await access(uid, req.params.sid);
    const ids = z.array(id).max(200).parse(req.body.ids);
    const r = await db("events").updateMany(
      {
        student,
        coach,
        _id: { $in: ids.map(oid) },
        author: { $ne: uid },
        kind: { $nin: ["private", "analysisDraft"] },
        seen: { $exists: false },
      },
      { $set: { seen: new Date() } },
    );
    if (r.modifiedCount) signal(student, coach);
    res.json({ ok: true });
  }),
);
live.post(
  "/:sid/pin",
  handle(async (req: Req, res) => {
    const { student, coach } = await activeAccess(
      req.user!.id,
      req.params.sid,
      "coach",
    );
    await db("events").updateOne(
      { student, coach, _id: oid(req.body.key), kind: "message" },
      { $set: { pinned: z.boolean().parse(req.body.pinned) } },
    );
    signal(student, coach);
    res.json({ ok: true });
  }),
);
live.post(
  "/:sid/media",
  raw({
    type: [
      "image/png",
      "image/jpeg",
      "application/pdf",
      "audio/webm",
      "audio/mp4",
      "audio/ogg",
    ],
    limit: "5mb",
  }),
  handle(async (req: Req, res) => {
    const uid = req.user!.id,
      { student, coach } = await activeAccess(uid, req.params.sid);
    const bytes = req.body,
      mime = req.get("content-type")?.split(";")[0] || "";
    const magic: Record<string, string> = {
      "image/png": "89504e470d0a1a0a",
      "image/jpeg": "ffd8ff",
      "application/pdf": "255044462d",
      "audio/webm": "1a45dfa3",
      "audio/ogg": "4f676753",
      "audio/mp4": "66747970",
    };
    if (
      !coach ||
      !Buffer.isBuffer(bytes) ||
      !magic[mime] ||
      !bytes
        .subarray(mime === "audio/mp4" ? 4 : 0, 12)
        .toString("hex")
        .startsWith(magic[mime])
    )
      throw new ApiError(400, "نوع یا محتوای فایل معتبر نیست.");
    const at = new Date();
    if (
      (await db("media").countDocuments({
        author: uid,
        at: { $gt: new Date(+at - 86400000) },
      })) >= 20
    )
      throw new ApiError(429, "سقف روزانه فایل پر شده است.");
    const scope = { student, coach, at, author: uid };
    const file = await db("media").insertOne({ ...scope, bytes, mime });
    await db("events").insertOne({
      ...scope,
      kind: "message",
      media: file.insertedId,
      mime,
      body: mime.startsWith("audio") ? "پیام صوتی" : "فایل پیوست",
    });
    signal(student, coach, uid === coach ? student : coach,"messages");
    res.json({ ok: true });
  }),
);
live.get(
  "/:sid/media/:key",
  handle(async (req: Req, res) => {
    const { student, coach } = await access(req.user!.id, req.params.sid);
    const file = await db("media").findOne({
      student,
      coach,
      _id: oid(req.params.key),
    });
    if (!file) throw new ApiError(404, "فایل یافت نشد");
    res
      .set("Content-Security-Policy", "sandbox; default-src 'none'")
      .attachment("sampa." + file.mime.split("/")[1])
      .type(file.mime)
      .send(Buffer.from(file.bytes.buffer));
  }),
);
