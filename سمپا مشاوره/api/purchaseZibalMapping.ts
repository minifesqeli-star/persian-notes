import type { VerifiedPaymentEvidence } from "../orderServiceV2";

export type ZibalFixtureAttempt = Readonly<{
  version: number;
  orderId: string;
  quoteId: string;
  amountToman: number;
  createdAt: number;
  updatedAt: number;
  phase: "requesting" | "tracked" | "verifying" | "review" | "verified";
  trackId?: string;
  evidence?: VerifiedPaymentEvidence;
}>;

export interface ZibalFixtureMappingRepository {
  byOrder(orderId: string): Promise<ZibalFixtureAttempt | undefined>;
  byTrack(trackId: string): Promise<ZibalFixtureAttempt | undefined>;
  claim(initial: ZibalFixtureAttempt): Promise<boolean>;
  compareAndSet(before: ZibalFixtureAttempt, next: ZibalFixtureAttempt): Promise<boolean>;
}

function need(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
const id = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 160;
const stamp = (v: number) => Number.isSafeInteger(v) && v >= 0;
export const fixtureTrackId = (v: unknown): v is string =>
  typeof v === "string" && /^[1-9][0-9]{0,15}$/.test(v) && Number.isSafeInteger(Number(v));

export function assertZibalFixtureAttempt(a: ZibalFixtureAttempt) {
  need(Number.isSafeInteger(a.version) && a.version >= 0 && id(a.orderId) && id(a.quoteId) &&
    Number.isSafeInteger(a.amountToman) && a.amountToman > 0 && a.amountToman <= 1_000_000_000 &&
    stamp(a.createdAt) && stamp(a.updatedAt) && a.updatedAt >= a.createdAt &&
    ["requesting", "tracked", "verifying", "review", "verified"].includes(a.phase), "INVALID_ZIBAL_FIXTURE_ATTEMPT");
  need(a.trackId === undefined || fixtureTrackId(a.trackId), "INVALID_ZIBAL_TRACK");
  if (a.phase === "requesting") need(a.version === 0 && a.trackId === undefined, "INVALID_ZIBAL_FIXTURE_ATTEMPT");
  if (a.phase === "tracked" || a.phase === "verifying" || a.phase === "verified")
    need(a.trackId !== undefined, "INVALID_ZIBAL_FIXTURE_ATTEMPT");
  if (a.phase === "verified") {
    const e = a.evidence;
    need(e && e.orderId === a.orderId && e.quoteId === a.quoteId && e.amountToman === a.amountToman &&
      id(e.verificationId) && /^zb_[A-Za-z0-9_-]+$/.test(e.verificationId) &&
      stamp(e.verifiedAt) && e.verifiedAt >= a.createdAt && e.verifiedAt <= a.updatedAt,
      "INVALID_ZIBAL_FIXTURE_EVIDENCE");
  } else need(a.evidence === undefined, "INVALID_ZIBAL_FIXTURE_ATTEMPT");
}

export function nextZibalFixtureAttempt(before: ZibalFixtureAttempt, patch: {
  phase: ZibalFixtureAttempt["phase"]; updatedAt: number; trackId?: string; evidence?: VerifiedPaymentEvidence;
}) {
  const next: ZibalFixtureAttempt = { ...before, ...patch, version: before.version + 1 };
  assertZibalFixtureTransition(before, next);
  return Object.freeze(next);
}

export function assertZibalFixtureTransition(before: ZibalFixtureAttempt, next: ZibalFixtureAttempt) {
  assertZibalFixtureAttempt(before);
  assertZibalFixtureAttempt(next);
  need(next.version === before.version + 1 && next.orderId === before.orderId &&
    next.quoteId === before.quoteId && next.amountToman === before.amountToman &&
    next.createdAt === before.createdAt && next.updatedAt >= before.updatedAt &&
    (before.trackId === undefined || next.trackId === before.trackId), "ZIBAL_FIXTURE_MAPPING_CONFLICT");
  const allowed: Record<ZibalFixtureAttempt["phase"], readonly ZibalFixtureAttempt["phase"][]> = {
    requesting: ["tracked", "review"],
    tracked: ["verifying"],
    verifying: ["verified", "review"],
    review: [],
    verified: [],
  };
  need(allowed[before.phase].includes(next.phase), "ZIBAL_FIXTURE_MAPPING_CONFLICT");
}
