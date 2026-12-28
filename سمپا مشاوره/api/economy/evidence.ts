import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { z } from "zod";
import { check, hash, key, Tx, rights, permit, table, label } from "./store";
import { id } from "../db";

function secret() {
  const key = Buffer.from(process.env.FINANCE_DOCUMENT_KEY ?? "", "base64");
  check(key.length === 32, "کلید حفاظت از اسناد مالی تنظیم نشده است.", 503);
  return key;
}
export function seal(id: string, data: Buffer) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", secret(), iv);
  cipher.setAAD(Buffer.from(id));
  const body = Buffer.concat([cipher.update(data), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), body]).toString("base64");
}
export function readProtected(id: string, encrypted: string) {
  const buf = Buffer.from(encrypted, "base64"),
    d = createDecipheriv("aes-256-gcm", secret(), buf.subarray(0, 12));
  d.setAAD(Buffer.from(id));
  d.setAuthTag(buf.subarray(12, 28));
  return Buffer.concat([d.update(buf.subarray(28)), d.final()]);
}
export const file = z
  .string()
  .max(8000000)
  .regex(/^[A-Za-z0-9+/]+={0,2}$/);
export async function upload(t: Tx, base64: string, member = "") {
  const b = Buffer.from(base64, "base64");
  const type =
    b.subarray(0, 5).toString() === "%PDF-"
      ? "application/pdf"
      : b.subarray(0, 8).toString("hex") === "89504e470d0a1a0a"
        ? "image/png"
        : b.subarray(0, 3).toString("hex") === "ffd8ff"
          ? "image/jpeg"
          : "";
  check(type && b.length >= 64, "فقط تصویر یا سند PDF معتبر قابل قبول است.");
  return t.add("attachments", t.tx, {
    member,
    type,
    data: seal(t.tx, b),
    digest: hash(base64),
  });
}
const contract = z
  .object({
    member: id,
    identity: label,
    nationalId: z.string().regex(/^\d{10}$/),
    iban: z.string().regex(/^IR\d{26}$/),
    account: z.string().regex(/^\d{4,30}$/),
    number: key,
    book: key,
    start: z.string().datetime(),
    end: z.string().datetime(),
    insurance: label,
    deduction: label,
    deadline: label,
    file,
    previous: key.optional(),
  })
  .strict();
export async function manageContract(t: Tx, body: unknown) {
  permit(t.uid, "money");
  if (t.op === "f2.terminate") {
    const d = z
      .object({ id: key, end: z.string().datetime() })
      .strict()
      .parse(body);
    const c = await t.need("contracts", d.id);
    check(
      c.status === "active" &&
        new Date(d.end) > c.start &&
        new Date(d.end) < c.end,
    );
    check(
      !(await table("periods").findOne(
        {
          version: 2,
          status: { $nin: ["open", "review"] },
          end: { $gt: new Date(d.end) },
        },
        t.opts(),
      )),
      "پایان قرارداد با دورهٔ محاسبه‌شده تداخل دارد.",
    );
    await t.edit("contracts", d.id, {
      status: "terminated",
      originalEnd: c.end,
      end: new Date(d.end),
      terminatedAt: t.at,
    });
    return;
  }
  const { iban, nationalId, account, file: data, ...c } = contract.parse(body);
  const start = new Date(c.start),
    end = new Date(c.end);
  check(
    BigInt(iban.slice(4) + "1827" + iban.slice(2, 4)) % 97n === 1n,
    "شماره شبا معتبر نیست.",
  );
  check(
    rights(c.member).includes("advise") &&
      start < end &&
      (await t.need("rates", c.book)).status === "published",
    "مشاور، نرخ‌نامه یا تاریخ قرارداد معتبر نیست.",
  );
  check(
    !(await table("contracts").findOne(
      { member: c.member, start: { $lt: end }, end: { $gt: start } },
      t.opts(),
    )),
    "قرارداد هم‌زمان مجاز نیست.",
  );
  if (c.previous) {
    const old = await t.need("contracts", c.previous);
    check(old.member === c.member && old.end <= start);
  }
  await t.reference("contract:" + c.number);
  const attachment = await upload(t, data, c.member);
  return {
    id: await t.add("contracts", t.tx, {
      ...c,
      attachment,
      start,
      end,
      status: "active",
      structure: "30/5/65-v2",
      renewedAt: c.previous ? t.at : null,
      masked: "IR…" + iban.slice(-4),
      private: seal(
        t.tx,
        Buffer.from(JSON.stringify({ iban, nationalId, account })),
      ),
    }),
  };
}
