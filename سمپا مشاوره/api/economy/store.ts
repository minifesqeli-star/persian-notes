import { marketChanged } from "./market";
import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { z } from "zod";
import { ApiError, id } from "../db";
import { signal } from "../live";
import { supply } from "../../economy/math";

export function check(
  value: unknown,
  message = "وضعیت این عملیات معتبر نیست.",
  status = 409,
): asserts value {
  if (!value) throw new ApiError(status, message);
}
export const finance2 = () => process.env.finance_v2_enabled === "true";
export const flags = () => ({
  finance2: finance2(),
  v1: finance2() || process.env.economy_v1_enabled === "true",
  contribution:
    finance2() || process.env.contribution_engine_enabled === "true",
  payroll: process.env.payroll_engine_enabled === "true",
  scm: process.env.scm_v2_enabled === "true",
  wallet: process.env.scm_wallet_enabled === "true",
  conversion: process.env.scm_conversion_enabled === "true",
  redemption: process.env.scm_redemption_enabled === "true",
  reserve: process.env.scm_reserve_contribution_enabled === "true",
});
export const enabled = () => flags().v1 || flags().scm;
export const positive = z.string().regex(/^[1-9]\d{0,16}$/);
export const natural = positive.or(z.literal("0"));
export const basis = natural.refine((s) => BigInt(s) <= 10000n);
export const label = z.string().trim().min(3).max(240);
export const proof = z.string().trim().min(6).max(500);
export const key = z.string().regex(/^[a-zA-Z0-9_:-]{1,125}$/);
export const hash = (value: unknown) =>
  createHash("sha256").update(JSON.stringify(value)).digest("hex");
const roles = [
  "owner",
  "economic",
  "finance",
  "reviewer",
  "advisor",
  "technical",
  "content",
  "auditor",
] as const;
const grants = z.record(id, z.array(z.enum(roles)).nonempty());
export function members() {
  return grants.parse(JSON.parse(process.env.ECONOMY_ROLES || "{}"));
}
const permissions = {
  owner: [
    "read",
    "policy",
    "rates",
    "assign",
    "lock",
    "approve",
    "review",
    "expense",
    "money",
    "audit",
    "reserve",
    "scmApprove",
    "pay",
    "reconcile",
    "simulate",
  ],
  economic: ["read", "rates", "assign", "review", "lock", "simulate"],
  finance: [
    "read",
    "expense",
    "money",
    "approve",
    "pay",
    "reserve",
    "scmApprove",
    "reconcile",
    "simulate",
  ],
  reviewer: ["review", "assign"],
  advisor: ["advise"],
  technical: [],
  content: [],
  auditor: ["read", "audit", "simulate"],
} as const;
export function rights(uid: string): string[] {
  const list = members()[uid];
  return list
    ? [...new Set(["member", ...list.flatMap((r) => [...permissions[r]])])]
    : [];
}
export function permit(uid: string, right: string) {
  check(rights(uid).includes(right), "مجوز این عملیات را ندارید.", 403);
}
type Table = (typeof tables)[number];
const tables = [
  "control",
  "taxPolicies",
  "contracts",
  "attachments",
  "adjustments",
  "reconciliation",
  "documents",
  "valuations",
  "audit",
  "policy",
  "rates",
  "tasks",
  "periods",
  "costs",
  "revenue",
  "statements",
  "journal",
  "notices",
  "disputes",
  "treasury",
  "wallets",
  "requests",
  "prices",
  "checks",
  "references",
  "preferences",
  "payments",
  "attribution",
  "bank",
] as const;
export type Row = { _id: string; [field: string]: any };
export const table = (k: Table) =>
  mongoose.connection.db!.collection<Row>("consult_econ_" + k);
const nonnegative = ["frozen", "reserved", "active", "locked"];
const constraint = {
  $and: [
    { _id: "SCM" },
    ...nonnegative.map((k) => ({ [k]: { $type: "long", $gte: 0 } })),
    {
      $expr: {
        $eq: [{ $add: nonnegative.map((k) => "$" + k) }, Number(supply)],
      },
    },
  ],
};
export async function migrate() {
  const conn = mongoose.connection.db!;
  const hello = await conn.admin().command({ hello: 1 });
  check(
    hello.setName || hello.msg === "isdbgrid",
    "موتور مالی به تراکنش MongoDB نیاز دارد.",
    503,
  );
  for (const name of tables) {
    const coll = table(name).collectionName;
    try {
      await conn.createCollection(
        coll,
        name === "treasury" ? { validator: constraint } : {},
      );
    } catch (e) {
      if ((e as { code: number }).code !== 48) throw e;
    }
  }
  await conn.command({
    collMod: table("treasury").collectionName,
    validator: constraint,
    validationLevel: "strict",
    validationAction: "error",
  });
  for (const k of [
    "tasks",
    "costs",
    "revenue",
    "statements",
    "journal",
    "payments",
    "bank",
  ] as const)
    await table(k).createIndex({ period: 1, status: 1 });
  for (const k of [
    "notices",
    "statements",
    "requests",
    "payments",
    "disputes",
    "costs",
  ] as const)
    await table(k).createIndex({ member: 1, at: -1 });
  await table("bank").createIndex(
    { target: 1, kind: 1 },
    {
      unique: true,
      partialFilterExpression: {
        kind: {
          $in: [
            "conversion",
            "redemption",
            "reserve",
            "payment.reverse",
            "cost.pay",
          ],
        },
      },
    },
  );
  await table("taxPolicies").createIndex({ effectiveAt: 1 }, { unique: true });
  await table("reconciliation").createIndex({ order: 1, kind: 1 });
  await table("contracts").createIndex({ member: 1, start: -1 });
  await table("adjustments").createIndex({ period: 1, kind: 1 });
  await table("documents").createIndex({ member: 1, period: 1 });
  await table("tasks").createIndex({ participants: 1, at: -1 });
  await table("journal").createIndex({ asset: 1, member: 1, at: -1 });
  await table("journal").createIndex({ asset: 1, debit: 1 });
  await table("journal").createIndex({ asset: 1, credit: 1 });
  await table("requests").createIndex({ kind: 1, status: 1 });
  await table("prices").createIndex({ at: -1 });
  await table("audit").createIndex({ at: -1 });
  if (finance2()) {
    check(
      !(await table("periods").findOne({
        version: { $ne: 2 },
        status: { $ne: "settled" },
      })),
      "ابتدا دوره‌های قبلی را تسویه کنید.",
    );
    check(
      !(await table("requests").findOne({
        status: { $in: ["reserved", "locked", "approved", "processing"] },
      })),
      "ابتدا درخواست‌های قبلی را تعیین تکلیف کنید.",
    );
  }
  await table("control").updateOne(
    { _id: "gate" },
    {
      $setOnInsert: { sequence: 0, halt: false },
      $set: { schema: 1, ...(finance2() ? { financeVersion: 2 } : {}) },
    },
    { upsert: true },
  );
}
// Reversible logical migration. Financial history and integrity constraints survive rollback.
export async function rollback() {
  check(!enabled(), "ابتدا هر دو نسخه را خاموش کنید.");
  await table("control").updateOne({ _id: "gate" }, { $set: { schema: 0 } });
}
export async function verifyFinanceMode() {
  const gate = await table("control").findOne({ _id: "gate" });
  if (finance2()) {
    check(
      gate?.schema === 1 && gate.financeVersion === 2,
      "پیش از فعال‌سازی، مهاجرت مالی نسخه دو باید اجرا شود.",
      503,
    );
    check(
      Buffer.from(process.env.FINANCE_DOCUMENT_KEY ?? "", "base64").length ===
        32,
      "کلید حفاظت از اسناد مالی تنظیم نشده است.",
      503,
    );
  } else {
    check(
      gate?.financeVersion !== 2 &&
        !(await table("periods").findOne({ version: 2 })),
      "بازگشت خودکار از نسخه دوم مالی مجاز نیست.",
      503,
    );
  }
}
export class Tx {
  recipients = new Set<string>();
  index = 0;
  constructor(
    public session: mongoose.ClientSession,
    public uid: string,
    public op: string,
    public tx: string,
    public reason: string,
    public at = new Date(),
  ) {}
  opts() {
    return { session: this.session };
  }
  async get(k: Table, id: string) {
    return table(k).findOne({ _id: id }, this.opts());
  }
  async need(k: Table, id: string) {
    const doc = await this.get(k, id);
    check(doc, "رکورد پیدا نشد.", 404);
    return doc;
  }
  async list(k: Table, q: object = {}) {
    return table(k).find(q, this.opts()).toArray();
  }
  async add(k: Table, id: string, data: object) {
    await table(k).insertOne(
      { at: this.at, by: this.uid, ...data, _id: id },
      this.opts(),
    );
    return id;
  }
  async edit(
    k: Exclude<
      Table,
      | "bank"
      | "audit"
      | "taxPolicies"
      | "adjustments"
      | "reconciliation"
      | "documents"
      | "attachments"
      | "valuations"
      | "journal"
      | "prices"
      | "payments"
      | "references"
      | "checks"
      | "revenue"
    >,
    id: string,
    data: object,
  ) {
    const r = await table(k).updateOne(
      { _id: id },
      { $set: data },
      this.opts(),
    );
    check(r.matchedCount);
  }
  async notify(member: string, event: string, ref: string) {
    await this.add("notices", this.tx + ":" + this.index++, {
      member,
      event,
      ref,
    });
    this.recipients.add(member);
  }
  independent(...actors: string[]) {
    check(!actors.includes(this.uid), "تأییدکننده باید شخص دیگری باشد.", 403);
  }
  async reference(ref: string) {
    await this.add("references", hash(ref.trim().toLowerCase()), {
      tx: this.tx,
      ref,
    });
  }
}
export async function transact(
  uid: string,
  op: string,
  nonce: string,
  reason: string,
  input: unknown,
  run: (t: Tx) => Promise<unknown>,
) {
  const tx = hash([uid, nonce]),
    fingerprint = hash([op, reason, input]);
  const session = await mongoose.startSession();
  let recipients: string[] = [];
  let publish = false;
  const affectsMarket = [
    "scm.confirm",
    "scm.redemption",
    "scm.fail",
    "scm.cancel",
    "scm.genesisApprove",
    "reconcile",
    "reconcile.clear",
  ].includes(op);
  try {
    const result = await session.withTransaction(
      async () => {
        recipients = [];
        publish = false;
        const gate = await table("control").findOneAndUpdate(
          { _id: "gate", schema: 1 },
          { $inc: { sequence: 1 } },
          { session, returnDocument: "after" },
        );
        check(gate, "مهاجرت اقتصادی اجرا نشده است.", 503);
        const t = new Tx(session, uid, op, tx, reason);
        const seen = await t.get("audit", tx);
        if (seen) {
          check(
            seen.fingerprint === fingerprint,
            "این شناسه برای درخواست دیگری استفاده شده.",
          );
          return seen.result;
        }
        check(
          !gate.halt || op === "reconcile" || op === "reconcile.clear",
          "عملیات تا بررسی مغایرت متوقف است.",
          423,
        );
        const result = (await run(t)) ?? { ok: true };
        await t.add("audit", tx, {
          op,
          reason,
          fingerprint,
          result,
          sequence: gate.sequence,
          input: op.startsWith("f2.") ? { ref: (input as any)?.id } : input,
        });
        if (affectsMarket) {
          await t.edit("control", "gate", {
            marketRevision: (gate.marketRevision ?? 0) + 1,
          });
          publish = true;
        }
        recipients = [...t.recipients];
        return result;
      },
      {
        readConcern: { level: "snapshot" },
        writeConcern: { w: "majority" },
        readPreference: "primary",
      },
    );
    if (publish) marketChanged();
    for (const member of recipients) signal("economy:", member, member);
    console.info(JSON.stringify({ event: "economy", op, tx, uid }));
    return result;
  } catch (e) {
    if ((e as { code?: number }).code === 11000)
      throw new ApiError(409, "سند، عملیات یا مرجع قبلاً ثبت شده است.");
    throw e;
  } finally {
    await session.endSession();
  }
}
