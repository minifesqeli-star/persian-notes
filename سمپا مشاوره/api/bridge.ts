import {recordActivity} from "./adminActivity";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { z } from "zod";
import { env } from "../../server/src/config/env.js";
import { User } from "../../server/src/models/User.js";
import { db, ApiError, id, handle, Req } from "./db";
export const enabled = () =>
  !!process.env.SAMPA_BRIDGE_SECRET &&
  process.env.SAMPA_BRIDGE_SECRET.length >= 48 &&
  process.env.SAMPA_BRIDGE_SECRET !== env.jwtSecret;
export async function bridgeIndexes() {
  for (const key of ["uid", "sub"])
    await db("links").createIndex({ [key]: 1 }, { unique: true });
  await db("proofs").createIndex({ jti: 1 }, { unique: true });
  await db("proofs").createIndex({ expires: 1 }, { expireAfterSeconds: 0 });
}
export const redeem = handle(async (req: Req, res) => {
  if (!enabled()) throw new ApiError(503, "اتصال فعال نیست");
  const state = z.string().uuid().parse(req.body.state);
  let payload;
  try {
    payload = jwt.verify(req.body.proof, process.env.SAMPA_BRIDGE_SECRET!, {
      algorithms: ["HS256"],
      issuer: "sampanote.ir",
      audience: "my.sampanote.ir",
      maxAge: 90,
    });
  } catch {
    throw new ApiError(403, "تأییدیه منقضی یا نامعتبر است.");
  }
  const { sub, jti, edits, until } = z
    .object({
      state: z.literal(state),
      sub: id,
      jti: z.string().uuid(),
      edits: z.number().int().nonnegative().optional(),
      until: z.number().optional(),
    })
    .parse(payload);
  const link = await db("links").findOne({ sub });
  const uid = req.user?.id || link?.uid;
  if (!uid || (link && link.uid !== uid))
    throw new ApiError(403, "ابتدا از پروندهٔ مشاوره حساب‌ها را متصل کن.");
  const user = await User.findOne({
    _id: uid,
    role: "user",
    blocked: { $ne: true },
  });
  if (
    !user ||
    env.adminEmails.includes(user.email.toLowerCase()) ||
    (await db("coaches").findOne({ uid }))
  )
    throw new ApiError(403, "ورود یکپارچه فقط برای دانش‌آموز است.");
  await db("proofs").insertOne({ jti, expires: new Date(Date.now() + 180000) });
  const s = await db("cases").findOne({ student: uid });
  const at = new Date();
  const data = {
    at,
    edits: edits ?? null,
    coach: s?.coach || "",
    until: new Date(Math.min(until || 0, Date.now() + 86400000)),
  };
  const change = await db("links").updateOne(
    { uid, sub },
    { $set: data },
    { upsert: !!req.user },
  );
  if (!change.matchedCount && !change.upsertedCount)
    throw new ApiError(403, "اتصال لغو شده.");
  if(req.user&&change.upsertedCount)await recordActivity({type:"account-status-changed",actorRole:"student",actorId:uid,key:randomUUID()});
  res.json({
    ok: true,
    token: req.user
      ? undefined
      : jwt.sign(
          {
            sub: uid,
            email: user.email,
            ver: user.tokenVersion,
            jti: randomUUID(),
          },
          env.jwtSecret,
          { expiresIn: "1d", algorithm: "HS256" },
        ),
  });
});
export const unlink = handle(async (req: Req, res) => {
  const removed=await db("links").deleteOne({ uid: req.user!.id });
  await User.updateOne({ _id: req.user!.id }, { $inc: { tokenVersion: 1 } });
  if(removed.deletedCount)await recordActivity({type:"account-status-changed",actorRole:"student",actorId:req.user!.id,key:randomUUID()});
  res.json({ ok: true });
});
