import { allocateRewards } from "./rewards";
import { z } from "zod";
import { db, oid, id } from "../db";
import { serial, tasksFor } from "../../plan";
import { distribute, sum, bps } from "../../economy/math";
import { Rate } from "../../economy/rates";
import {
  Tx,
  Row,
  check,
  permit,
  members,
  rights,
  key,
  proof,
  label,
  hash,
  flags,
  transact,
  table,
} from "./store";
import { latest, target } from "./setup";

const allocations = z.record(id, z.number().int().positive().max(10000));
const description = z.string().trim().min(10).max(2000);
const duration = z.number().int().positive().max(60000);
const create = z
  .object({
    title: label,
    description,
    code: z.string(),
    period: key,
    output: proof,
    shares: allocations,
    quantity: duration,
    estimated: duration,
    due: z.string().datetime(),
  })
  .strict();
const submission = target.extend({
  evidence: proof,
  deliverable: proof,
  actual: duration,
});
const review = z
  .object({
    period: key,
    code: z.enum(["C05", "C06", "C07", "C09", "C10", "C11", "C14", "C16"]),
    student: id,
    source: key,
    analysis: description,
    question: z.number().int().positive().optional(),
    actual: duration.optional(),
    at: z.string().datetime().optional(),
    evidence: proof.optional(),
  })
  .strict();
const automatic = [
  "C04",
  "C05",
  "C06",
  "C07",
  "C09",
  "C10",
  "C11",
  "C14",
  "C16",
  "A08",
  "A09",
  "A10",
];
export const workOps = [
  "task.create",
  "task.assign",
  "task.start",
  "task.submit",
  "task.review",
  "task.approve",
  "task.reject",
  "activity.record",
  "activity.sync",
  "acquisition.attribute",
];
export async function open(t: Tx, id: string) {
  const p = await t.need("periods", id);
  check(p.status === "open", "دوره برای ثبت باز نیست.");
  return p;
}
function inside(p: Row, at: Date) {
  check(at >= p.start && at < p.end, "تاریخ خارج از دوره است.");
}
function points(
  rate: Rate,
  quantity: number,
  actual: number,
  shares: Record<string, number>,
) {
  const milli =
    (BigInt(rate.cp) *
      1_000_000n *
      (rate.unit === "hour" ? BigInt(actual) : BigInt(quantity))) /
    (rate.unit === "hour" ? 60n : 1n);
  const weights = Object.fromEntries(
    Object.entries(shares).map(([m, w]) => [m, BigInt(w)]),
  );
  check(sum(Object.values(weights)) === bps, "جمع سهم‌ها باید ۱۰۰ درصد باشد.");
  return {
    microCP: String(milli),
    allocated: Object.fromEntries(
      Object.entries(distribute(milli, weights)).map(([m, v]) => [
        m,
        String(v),
      ]),
    ),
  };
}
function step(t: Tx, status: string) {
  return { at: t.at, actor: t.uid, reason: t.reason, status };
}
async function make(
  t: Tx,
  p: Row,
  operation: string,
  code: string,
  shares: Record<string, number>,
  data: Record<string, any>,
  at: Date,
  manual = false,
) {
  const people = Object.keys(shares);
  check(
    people.length <= 50 && people.every((uid) => members()[uid]),
    "عضو معتبر نیست.",
  );
  if (p.version === 2) {
    inside(p, at);
    check(
      people.every((m) => rights(m).includes("advise")),
      "این فعالیت فقط برای مشاوران قابل ثبت است.",
    );
  }
  const book = await latest(t, "rates", at);
  const rate = book.rates.find((r: Rate) => r.code === code) as
    Rate | undefined;
  check(
    rate && rate.unit !== "pending",
    "واحد این فعالیت هنوز به تصویب نرسیده است.",
  );
  check(
    rate.unit !== "hour" || data.quantity === 1,
    "برای کار ساعتی، زمان واقعی مبناست.",
  );
  const status = manual ? "draft" : "submitted";
  const amounts = points(rate, data.quantity ?? 1, data.actual ?? 0, shares);
  const taskId = hash(operation);
  await t.add("tasks", taskId, {
    ...data,
    operation,
    period: p._id,
    shares,
    participants: people,
    rate,
    book: book._id,
    code,
    status,
    performed: at,
    history: [step(t, status)],
    ...(manual ? {} : amounts),
  });
  return { id: taskId };
}
async function record(t: Tx, body: unknown) {
  permit(t.uid, "advise");
  const data = review.parse(body),
    { code, student, source, question } = data;
  const p = await open(t, data.period);
  const scope = { student, coach: t.uid };
  check(
    await db("coaches").findOne({ uid: t.uid, active: true }, t.opts()),
    "مشاور غیرفعال است.",
    403,
  );
  check(
    await db("cases").findOne({ ...scope, closed: { $ne: true } }, t.opts()),
    "پرونده در دسترس نیست.",
    403,
  );
  let operation = "",
    at = t.at;
  const src = { ...scope, _id: oid(source) };
  if (code === "C07") {
    const r = await db("reports").findOne(src, t.opts());
    check(r, "گزارش معتبر لازم است.");
    const day = new Intl.DateTimeFormat("sv-SE", {
      timeZone: "Asia/Tehran",
    }).format(r.recorded || r.at);
    operation = "report:" + student + ":" + t.uid + ":" + day;
  } else if (code === "C14" || code === "C16") {
    const result = await db("results").findOne(src, t.opts());
    check(result);
    if (code === "C16")
      check(
        question &&
          result.rows.some(
            (r: { number: number; status: string }) =>
              r.number === question && ["غلط", "نزده"].includes(r.status),
          ),
        "فقط سؤال غلط یا نزده مجاز است.",
      );
    operation = "exam:" + source + ":" + (code === "C16" ? question : 0);
  } else if (code === "C05" || code === "C06") {
    const v = await db("versions").findOne(src, t.opts());
    check(v);
    if (code === "C06")
      check(v.changes?.length > 0, "بازطراحی باید تغییر ثبت‌شده داشته باشد.");
    operation = "version:" + source;
    check(!(await isInitial(t, v)), "انتشار اولیه فقط یک امتیاز دارد.");
  } else {
    check(
      p.policy.calls === "actualWithEvidence" &&
        data.actual &&
        data.at &&
        data.evidence,
      "مدت، تاریخ، مدرک و سیاست تماس لازم است.",
    );
    at = new Date(data.at);
    check(at <= t.at);
    operation = "call:" + student + ":" + t.uid + ":" + data.at;
  }
  inside(p, at);
  return make(
    t,
    p,
    operation,
    code,
    { [t.uid]: 10000 },
    {
      ...data,
      callStatus: operation.startsWith("call:") ? "completed" : undefined,
    },
    at,
  );
}
async function isInitial(t: Tx, v: Record<string, any>) {
  const date = v.plan.startDate;
  return !(await db("versions").findOne(
    {
      student: v.student,
      coach: v.coach,
      "plan.startDate.year": date.year,
      "plan.startDate.month": date.month,
      "plan.startDate.day": date.day,
      _id: { $lt: v._id },
    },
    t.opts(),
  ));
}
// Published versions and confirmed subscriptions are durable source events. Replays use semantic IDs.
export async function sync(t: Tx, p: Row) {
  let count = 0;
  const versions = db("versions").find(
    { at: { $gte: p.start, $lt: p.end } },
    t.opts(),
  );
  for await (const v of versions) {
    const op = "version:" + v._id;
    if (
      !rights(v.coach).includes("advise") ||
      !tasksFor(v.plan).length ||
      (await t.get("tasks", hash(op))) ||
      !(await isInitial(t, v))
    )
      continue;
    if (
      !(await table("rates").findOne(
        { status: "published", effective: { $lte: v.at } },
        t.opts(),
      ))
    )
      continue;
    await make(
      t,
      p,
      op,
      "C04",
      { [v.coach]: 10000 },
      {
        source: String(v._id),
        student: v.student,
        title: v.plan.meta.title,
        week: serial(v.plan.startDate),
        event: "WeeklyPlanFinalized",
      },
      v.at,
    );
    count++;
  }
  for (const a of await t.list("attribution", { status: "waiting" })) {
    const order = await db("orders").findOne(
      {
        student: a.student,
        kind: { $ne: "upgrade" },
        paymentState: { $ne: "duplicate-review" },
        paid: true,
        amount: { $gt: 0 },
        ref: { $exists: true },
      },
      { ...t.opts(), sort: { at: 1, _id: 1 } },
    );
    if (!order || order.at < a.at) continue;
    const eligible = new Date(+order.at + p.policy.refundDays * 86400000);
    if (
      eligible > t.at ||
      eligible < p.start ||
      eligible >= p.end ||
      !order.until ||
      order.until <= order.at ||
      order.refunded ||
      order.refundPending
    )
      continue;
    if (
      await table("costs").findOne(
        {
          order: order.number,
          category: "refund",
          status: { $ne: "rejected" },
        },
        t.opts(),
      )
    )
      continue;
    if (
      !(await table("rates").findOne(
        { status: "published", effective: { $lte: eligible } },
        t.opts(),
      ))
    )
      continue;
    const code = (
      { base: "A08", smart: "A09", all: "A10" } as Record<string, string>
    )[order.tier];
    check(code);
    await make(
      t,
      p,
      "acquisition:" + a.student,
      code,
      { [a.member]: 10000 },
      {
        student: a.student,
        source: order.number,
        evidence: a.evidence,
        event: "SubscriptionActivated",
      },
      eligible,
    );
    await t.edit("attribution", a._id, { status: "submitted" });
    count++;
  }
  return { count };
}
export async function work(t: Tx, body: unknown) {
  check(flags().v1 && flags().contribution);
  if (t.op === "activity.record") return record(t, body);
  if (t.op === "activity.sync") {
    permit(t.uid, "assign");
    return sync(t, await open(t, target.parse(body).id));
  }
  if (t.op === "acquisition.attribute") {
    permit(t.uid, "assign");
    const data = z
      .object({ student: id, member: id, evidence: proof })
      .strict()
      .parse(body);
    check(
      members()[data.member] &&
        (await db("cases").findOne({ student: data.student }, t.opts())),
    );
    check(
      !(await db("orders").findOne(
        { student: data.student, paid: true, amount: { $gt: 0 } },
        t.opts(),
      )),
      "خرید قبلی وجود دارد.",
    );
    return {
      id: await t.add("attribution", data.student, {
        ...data,
        status: "waiting",
      }),
    };
  }
  if (t.op === "task.create") {
    const data = create.parse(body);
    check(!automatic.includes(data.code), "ثبت دستی این کد مجاز نیست.");
    if (!Object.keys(data.shares).every((m) => m === t.uid))
      permit(t.uid, "assign");
    const p = await open(t, data.period);
    return make(
      t,
      p,
      "output:" + data.output.normalize("NFKC").toLowerCase(),
      data.code,
      data.shares,
      data,
      t.at,
      true,
    );
  }
  const args =
    t.op === "task.submit" ? submission.parse(body) : target.parse(body);
  const task = await t.need("tasks", args.id);
  const period = await t.need("periods", task.period);
  check(
    period.status === "open" ||
      (period.status === "review" &&
        ["task.review", "task.approve", "task.reject"].includes(t.op)),
  );
  const flow: Record<string, [string, string, string]> = {
    "task.assign": ["draft", "assigned", "assign"],
    "task.start": ["assigned", "inProgress", "member"],
    "task.submit": ["inProgress", "submitted", "member"],
    "task.review": ["submitted", "underReview", "review"],
    "task.approve": ["underReview", "approved", "review"],
    "task.reject": ["underReview", "rejected", "review"],
  };
  const [from, status, right] = flow[t.op];
  permit(t.uid, right);
  check(task.status === from);
  if (right === "member")
    check(task.participants.includes(t.uid), "عضو این کار نیستید.", 403);
  if (right === "review") t.independent(...task.participants, task.by);
  const fields =
    "actual" in args
      ? {
          ...args,
          ...points(
            task.rate,
            task.quantity,
            duration.parse(args.actual),
            task.shares,
          ),
        }
      : {};
  await t.edit("tasks", task._id, {
    status,
    history: [...task.history, step(t, status)],
    ...fields,
  });
  if (["approved", "rejected"].includes(status))
    for (const m of task.participants)
      await t.notify(m, "task." + status, task._id);
  if (period.version === 2 && status === "approved")
    await allocateRewards(t, period);
  return { id: args.id, status };
}
export async function collect() {
  if (!flags().v1 || !flags().contribution) return;
  for (const p of await table("periods").find({ status: "open" }).toArray()) {
    const nonce = "collect:" + p._id + ":" + Math.floor(Date.now() / 300000);
    await transact(
      "system",
      "activity.collect",
      nonce,
      "پردازش رویدادهای ثبت‌شده",
      { period: p._id },
      async (t) => sync(t, await open(t, p._id)),
    );
  }
}
