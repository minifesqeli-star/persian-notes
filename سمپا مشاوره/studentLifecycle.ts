export type LifecycleTier = "base" | "smart" | "all";
export type LifecycleOrder = {
  student: string;
  tier: LifecycleTier;
  paid: boolean;
  paymentState?: string;
  amount: number;
  until?: string | Date;
};
export type LifecycleProfile = {
  coach: string;
  closed?: boolean;
  profileComplete?: boolean;
  accountBlocked?: boolean;
  accountPresent?: boolean;
};
export type RegisteredAccount = {
  student: string;
  name: string;
  blocked: boolean;
  registeredAt?: string;
};

export const lifecycleLabels = {
  registered: "ثبت‌نام‌شده؛ بدون اشتراک",
  "payment-pending": "سفارش بدون تأیید پرداخت",
  "paid-profile-pending": "اشتراک فعال؛ پرونده ناقص",
  "profile-incomplete": "پرونده ناقص؛ بدون اشتراک فعال",
  "subscribed-awaiting-counselor": "اشتراک فعال؛ منتظر تخصیص",
  "profile-awaiting-counselor": "پرونده تکمیل؛ منتظر تخصیص",
  "assigned-no-subscription": "تخصیص‌یافته؛ بدون اشتراک فعال",
  active: "تخصیص‌یافته؛ اشتراک فعال",
  expired: "اشتراک پایان‌یافته",
  review: "نیازمند بررسی",
  blocked: "حساب مسدود",
  archived: "بایگانی",
} as const;
export type LifecycleStatus = keyof typeof lifecycleLabels;
export const followUpLifecycleStatuses = new Set<LifecycleStatus>([
  "review", "paid-profile-pending", "subscribed-awaiting-counselor",
  "profile-awaiting-counselor", "profile-incomplete",
]);

export function hasCompleteProfile(data: { grade?: unknown; goal?: unknown; consent?: unknown }) {
  return typeof data.grade === "string" && data.grade.trim().length > 0 &&
    typeof data.goal === "string" && data.goal.trim().length > 0 &&
    data.consent === true;
}

const rank: Record<LifecycleTier, number> = { base: 1, smart: 2, all: 3 };
function expiry(value: string | Date | undefined): number {
  if (value instanceof Date) return value.getTime();
  return typeof value === "string" && value ? Date.parse(value) : NaN;
}

export function summarizeSubscription<T extends LifecycleOrder>(orders: T[], now: number) {
  let pending = false;
  let unknownPaid = false;
  let lastExpiry: number | null = null;
  const active: T[] = [];
  for (const order of orders) {
    if (order.paid === false) {
      // Astra records explicit terminal failures without deleting history.
      // An unknown or not-yet-terminal unpaid record remains pending.
      if(order.paymentState!=="failed") pending = true;
      continue;
    }
    if (order.paid !== true || !Object.hasOwn(rank, order.tier) ||
        !Number.isFinite(order.amount) || order.amount < 0) {
      unknownPaid = true;
      continue;
    }
    const until = expiry(order.until);
    if (!Number.isFinite(until)) {
      unknownPaid = true;
      continue;
    }
    lastExpiry = lastExpiry == null ? until : Math.max(until, lastExpiry);
    if (until > now) active.push(order);
  }
  active.sort((a, b) => rank[b.tier] - rank[a.tier] || expiry(b.until) - expiry(a.until));
  const current = active[0];
  const status = current
    ? current.amount === 0 ? "active-grant" : "active-paid"
    : unknownPaid ? "review"
      : pending ? "pending"
        : lastExpiry != null ? "expired" : "none";
  return { status, current, lastExpiry, pending } as const;
}

export function deriveLifecycle<T extends LifecycleOrder>(
  profile: LifecycleProfile | undefined,
  accountBlocked: boolean,
  orders: T[],
  activeCoaches: ReadonlySet<string>,
  now: number,
) {
  const billing = summarizeSubscription(orders, now);
  const subscribed = !!billing.current;
  const complete = profile?.profileComplete === true;
  const assigned = !!profile?.coach;
  let status: LifecycleStatus;
  if (profile?.closed) status = "archived";
  else if (accountBlocked || profile?.accountBlocked) status = "blocked";
  else if (profile?.accountPresent === false ||
           (assigned && !activeCoaches.has(profile!.coach)) ||
           billing.status === "review") status = "review";
  else if (subscribed) {
    status = !complete ? "paid-profile-pending"
      : assigned ? "active" : "subscribed-awaiting-counselor";
  } else if (billing.status === "pending") status = "payment-pending";
  else if (billing.status === "expired") status = "expired";
  else if (!profile) status = "registered";
  else if (!complete) status = "profile-incomplete";
  else status = assigned ? "assigned-no-subscription" : "profile-awaiting-counselor";
  return { status, billing };
}
