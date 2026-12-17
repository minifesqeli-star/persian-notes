import jwt from "jsonwebtoken";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import { asyncHandler, ApiError } from "../middleware/error.js";
import type { AuthRequest } from "../middleware/auth.js";
import { Note } from "../models/Note.js";
import { Subscription } from "../models/Subscription.js";
import { env } from "../config/env.js";
export const consultProof = asyncHandler(async (req: AuthRequest, res) => {
  const secret = process.env.SAMPA_BRIDGE_SECRET;
  if (!secret || secret.length < 48 || secret === env.jwtSecret)
    throw new ApiError(503, "اتصال مشاوره تنظیم نشده.");
  const { state, share } = z
    .object({ state: z.string().uuid(), share: z.boolean() })
    .parse(req.body);
  const uid = req.user!.id;
  const edits = share
    ? await Note.countDocuments({
        userId: uid,
        trashed: false,
        updatedAt: { $gte: new Date(Date.now() - 604800000) },
      })
    : undefined;
  const bundle = process.env.SAMPA_BUNDLE_PLAN_ID;
  const active = bundle
    ? await Subscription.findOne({
        userId: uid,
        planId: bundle,
        status: "active",
        startDate: { $lte: new Date() },
        endDate: { $gt: new Date() },
      }).select("endDate")
    : null;
  const proof = jwt.sign(
    { state, edits, until: active?.endDate.getTime() },
    secret,
    {
      subject: uid,
      issuer: "sampanote.ir",
      audience: "my.sampanote.ir",
      expiresIn: 90,
      jwtid: randomUUID(),
      algorithm: "HS256",
    },
  );
  res.json({ proof });
});
