export type LifecycleTier = "base" | "smart" | "all";
export type LifecycleOrder = {
  student: string;
  tier: LifecycleTier;
  paid: boolean;
  paymentState?: string;
  amount: number;
  until?: string | Date;
  _id?:string;coach?:string;ref?:string;at?:string|Date;
  kind?:string;upgradeState?:string;upgradeCycleId?:string;upgradeFrom?:LifecycleTier;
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
  // A verified supplemental receipt is not a new subscription. Match it
  // to the original paid cycle and validate the monotonically raised tier.
  const applied=new Set<T>();
  for(const base of orders.filter(o=>o.kind!=="upgrade"&&o.paid&&o.amount>0&&o.ref&&o._id&&Object.hasOwn(rank,o.tier))){
    let tier=base.tier;
    const chain=orders.filter(o=>o.kind==="upgrade"&&o.paid&&o.paymentState==="paid"&&o.upgradeState==="applied"&&
      o.student===base.student&&o.coach===base.coach&&o.upgradeCycleId===String(base._id)&&expiry(o.until)===expiry(base.until)&&o.ref&&
      Number.isFinite(o.amount)&&o.amount>0&&Object.hasOwn(rank,o.tier))
      .sort((a,b)=>expiry(a.at)-expiry(b.at)||String(a._id).localeCompare(String(b._id)));
    for(const o of chain)if(o.upgradeFrom===tier&&rank[o.tier]>rank[tier]){applied.add(o);tier=o.tier;}
  }
  for (const order of orders) {
    if(order.kind==="upgrade"&&order.paid&&!applied.has(order)){unknownPaid=true;continue;}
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
