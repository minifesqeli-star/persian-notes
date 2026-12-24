/** Rules shared by checkout, assignment, public pages and the student panel. */
export const termsVersion = "2026-12-24-v3";
export const reservationMinutes = 30;
export const tracks = ["تجربی", "ریاضی", "انسانی"] as const;
export type Track = (typeof tracks)[number];

export type Seat = {
  uid?: string;
  publicName?: string;
  active?: boolean;
  published?: boolean;
  fields?: string[];
  capacity: number;
  used: number;
};

/** An account id must never be presented as the name of a person. */
export function publicName(coach: {
  publicName?: string;
  published?: boolean;
}) {
  const name = coach.publicName?.trim() || "";
  return coach.published === true &&
    /\p{L}{2}/u.test(name) &&
    !/[@\d_]|https?:/u.test(name)
    ? name
    : "";
}

/**
 * Seats that can be sold in each track. A coach serving two tracks owns one
 * shared pool, so every combination of tracks is checked, not only the sum.
 */
export function openSeats(coaches: Seat[], held: Record<string, number> = {}) {
  const pools = coaches
    .filter((c) => c.active && publicName(c))
    .map((c) => ({
      fields: (c.fields || []).filter((f) => tracks.includes(f as Track)),
      free: Math.max(0, c.capacity - c.used),
    }));
  const open = Object.fromEntries(tracks.map((t) => [t, Infinity])) as Record<
    Track,
    number
  >;
  for (let mask = 1; mask < 1 << tracks.length; mask++) {
    const group = tracks.filter((_, i) => mask & (1 << i));
    const free = pools
      .filter((p) => p.fields.some((f) => group.includes(f as Track)))
      .reduce((n, p) => n + p.free, 0);
    const taken = group.reduce((n, t) => n + (held[t] || 0), 0);
    for (const t of group)
      open[t] = Math.min(open[t], Math.max(0, free - taken));
  }
  return open;
}

export type OrderFacts = {
  paid?: boolean;
  until?: string | Date | null;
  failed?: string;
  duplicate?: boolean;
  coach?: string;
  refund?: { status: string } | null;
  [key: string]: unknown;
};
export type OrderState =
  | "pending"
  | "failed"
  | "cancelled"
  | "duplicate"
  | "refunded"
  | "waiting"
  | "active"
  | "ended";
export const orderLabels: Record<OrderState, string> = {
  pending: "در انتظار تأیید پرداخت",
  failed: "پرداخت ناموفق",
  cancelled: "پرداخت لغو شد",
  duplicate: "پرداخت تکراری، در صف بازگشت وجه",
  refunded: "وجه برگشت داده شد",
  waiting: "پرداخت شد، در انتظار شروع دوره",
  active: "دورهٔ فعال",
  ended: "دوره تمام شده",
};
export function orderState(o: OrderFacts, now = Date.now()): OrderState {
  if (o.refund?.status === "paid") return "refunded";
  if (!o.paid)
    return o.failed === "cancelled"
      ? "cancelled"
      : o.failed
        ? "failed"
        : "pending";
  if (o.duplicate) return "duplicate";
  if (!o.until) return "waiting";
  return +new Date(o.until) > now ? "active" : "ended";
}

export type Stage =
  "choose" | "payment" | "profile" | "assign" | "active" | "ended";
export const stageText: Record<
  Stage,
  { title: string; body: string; action: string; page: string }
> = {
  choose: {
    title: "طرح و رشته‌ات رو انتخاب کن",
    body: "بعد از تأیید پرداخت، فرم اطلاعات تحصیلی باز می‌شه و مشاورت تعیین می‌شه.",
    action: "انتخاب طرح",
    page: "امور مالی",
  },
  payment: {
    title: "پرداختت هنوز تأیید نشده",
    body: "اگر مبلغ از حسابت کم شده، دوباره پرداخت نکن. وضعیت همون سفارش رو بررسی کن.",
    action: "بررسی سفارش",
    page: "امور مالی",
  },
  profile: {
    title: "پرداختت تأیید شد، حالا فرم رو کامل کن",
    body: "با پایه، هدف و ساعت‌های آزادت، مشاور مناسب تعیین می‌شه. زمان دوره هنوز شروع نشده.",
    action: "تکمیل اطلاعات",
    page: "پرونده",
  },
  assign: {
    title: "اطلاعاتت ثبت شد",
    body: "در صف تعیین مشاوری. اگر طرح خریدی، دوره‌ات از روز تعیین مشاور شروع می‌شه.",
    action: "مشاهدهٔ سفارش",
    page: "امور مالی",
  },
  active: {
    title: "دوره‌ات فعاله",
    body: "برنامه، گفت‌وگو و گزارش روزانه در دسترسه.",
    action: "رفتن به خانه",
    page: "خانه",
  },
  ended: {
    title: "دوره‌ات تموم شده",
    body: "سوابقت محفوظه. برای ادامه، طرح بعدی رو انتخاب کن.",
    action: "تمدید",
    page: "امور مالی",
  },
};
export function stage(
  record: { coach?: string; [key: string]: unknown } | null | undefined,
  orders: OrderFacts[],
  now = Date.now(),
): Stage {
  const states = orders.map((o) => orderState(o, now));
  if (states.includes("active")) return "active";
  if (states.includes("waiting")) return record ? "assign" : "profile";
  if (states.includes("pending")) return "payment";
  if (states.includes("ended")) return "ended";
  return record?.coach ? "active" : record ? "assign" : "choose";
}
