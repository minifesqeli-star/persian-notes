import { z } from "zod";
import { rates, units } from "../../economy/rates";
import {
  Tx,
  check,
  key,
  positive,
  label,
  proof,
  natural,
  members,
  permit,
  flags,
} from "./store";
import { id } from "../db";
export const policySchema = z
  .object({
    manager: id,
    reserveBps: natural.refine((v) => BigInt(v) <= 3000n),
    recognition: z.literal("elapsedDays"),
    commission: z.literal("deductContractualPayout"),
    refundDays: z.number().int().min(0).max(365),
    calls: z.enum(["pending", "actualWithEvidence"]),
    mandate: proof,
  })
  .strict();
export const changeRate = z
  .object({
    code: z.string(),
    cp: positive,
    unit: z.enum(units),
    rule: label,
    exclusion: label,
  })
  .strict();
export const draftSchema = z
  .object({
    effective: z.string().datetime(),
    changes: z.array(changeRate).min(1).max(rates.length),
  })
  .strict();
export const target = z.object({ id: key }).strict();
export const configOps = [
  "policy.propose",
  "policy.publish",
  "rate.propose",
  "rate.publish",
];
export async function setup(t: Tx, body: unknown) {
  const k = t.op.startsWith("rate.") ? "rates" : "policy";
  permit(t.uid, k);
  check(flags().v1);
  if (t.op.endsWith("publish")) {
    const { id } = target.parse(body);
    const doc = await t.need(k, id);
    t.independent(doc.by);
    check(doc.status === "proposed");
    const effective = new Date(Math.max(+t.at, +doc.effective));
    if (k === "rates") {
      const current = (await t.list("rates", { status: "published" })).sort(
        (a, b) => +b.effective - +a.effective,
      )[0];
      check(
        (current?._id ?? null) === (doc.baseVersion ?? null) &&
          (!current || +effective > +current.effective),
        "نسخهٔ مبنا یا زمان اعتبار تغییر کرده است. پیشنهاد تازه ثبت کنید.",
      );
    }
    await t.edit(k, id, {
      approvedBy: t.uid,
      approvedAt: t.at,
      status: "published",
      effective,
    });
    return { id };
  }
  const base = { reason: t.reason, status: "proposed", effective: t.at };
  if (k === "policy") {
    const data = policySchema.parse(body);
    check(members()[data.manager], "دریافت‌کننده باید عضو باشد.");
    return { id: await t.add(k, t.tx, { ...base, ...data }) };
  }
  const { effective, changes } = draftSchema.parse(body);
  const list = await t.list("rates", { status: "published" });
  const previous = list.sort((a, b) => +b.effective - +a.effective)[0];
  const original: typeof rates = previous?.rates || rates;
  check(
    !previous || +new Date(effective) > +previous.effective,
    "تاریخ نسخه باید پس از آخرین نسخهٔ مصوب باشد.",
  );
  check(new Set(changes.map((r) => r.code)).size === changes.length);
  for (const change of changes) {
    const row = original.find((x) => x.code === change.code);
    check(row, "این کد در نرخ‌نامه نیست.");
    if (
      [
        "C04",
        "C05",
        "C06",
        "C07",
        "C14",
        "C16",
        "A04",
        "A05",
        "A08",
        "A09",
        "A10",
        "C09",
        "C10",
        "C11",
      ].includes(row.code)
    )
      check(
        change.unit === (row.unit === "pending" ? "item" : row.unit),
        "واحد فعالیت خودکار قابل تغییر نیست.",
      );
  }
  const snapshot = original.map((r) => ({
    ...r,
    ...changes.find((c) => r.code === c.code),
  }));
  return {
    id: await t.add(k, t.tx, {
      ...base,
      effective: new Date(effective),
      rates: snapshot,
      baseVersion: previous?._id ?? null,
    }),
  };
}
export async function latest(t: Tx, k: "rates" | "policy", at = t.at) {
  const doc = (
    await t.list(k, { status: "published", effective: { $lte: at } })
  ).sort(
    (a, b) => +b.effective - +a.effective || +b.approvedAt - +a.approvedAt,
  )[0];
  check(doc, "سیاست یا نرخ‌نامهٔ مصوب برای این تاریخ موجود نیست.");
  return doc;
}
