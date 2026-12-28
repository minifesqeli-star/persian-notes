import mongoose from "mongoose";
import { z } from "zod";
import { ApiError } from "../../server/src/middleware/error.js";
export {
  asyncHandler as handle,
  ApiError,
} from "../../server/src/middleware/error.js";
export type { AuthRequest as Req } from "../../server/src/middleware/auth.js";
export const db = (key: string) =>
  mongoose.connection.collection("consult_" + key);
export const id = z.string().regex(/^[a-f0-9]{24}$/);
export const oid = (v: unknown) => new mongoose.Types.ObjectId(id.parse(v));
export const line = z.string().trim().min(1).max(140),
  text = z.string().trim().max(2000);
export async function access(
  uid: string,
  sid: unknown,
  only?: "student" | "coach",
) {
  const student = id.parse(sid);
  const record = await db("cases").findOne({ student });
  if (
    !record ||
    !(
      (uid === student && only !== "coach") ||
      (uid === record.coach &&
        only !== "student" &&
        (await db("coaches").findOne({ uid, active: true })))
    )
  )
    throw new ApiError(403, "پرونده در دسترس نیست.");
  return record;
}

// Archived files remain readable by their authorised parties. New service
// activity must not be written once the case is closed.
export async function activeAccess(uid:string,sid:unknown,only?:"student"|"coach"){
  const record=await access(uid,sid,only);
  if(record.closed===true)throw new ApiError(409,"پرونده بایگانی شده است؛ ثبت فعالیت جدید ممکن نیست.");
  return record;
}
