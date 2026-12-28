import {
  assertZibalFixtureAttempt, assertZibalFixtureTransition, fixtureTrackId, nextZibalFixtureAttempt,
  type ZibalFixtureAttempt, type ZibalFixtureMappingRepository,
} from "./purchaseZibalMapping";
import { zibalClient, zibalConfig } from "./zibal";
import { confirmPurchase, persistPurchaseTransition, type PurchaseRepositoryV2 } from "../purchaseAggregateV2";
import type { OrderServiceV2 } from "../orderServiceV2";

type StudentScope = Readonly<{ role: "student"; studentId: string }>;
function need(value: unknown, message: string): asserts value {
  if (!value) throw Error(message);
}
function syntheticScope() {
  need(process.env.NODE_ENV === "test", "SYNTHETIC_ZIBAL_PURCHASE_ONLY");
}
const validId = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0 && v.length <= 160;
type Dependencies = {
  purchases: PurchaseRepositoryV2;
  mappings: ZibalFixtureMappingRepository;
  now: () => number;
  // Mandatory injected fixture transport. Never use a live merchant or fetch.
  transport: typeof fetch;
};

/** Independently verified, test-only Zibal purchase adapter. No live app,
 * callback route, merchant credential, payment redirect or production DB.
 * The persisted mapping controls retries across adapter instances. */
export function createPurchaseZibalFixture(d: Dependencies) {
  syntheticScope();
  need(typeof d.transport === "function" && d.transport !== globalThis.fetch, "SYNTHETIC_ZIBAL_TRANSPORT_REQUIRED");
  const config = zibalConfig({ NODE_ENV: "test", CONSULT_ZIBAL_MODE: "sandbox" });
  need(config?.mode === "sandbox", "SYNTHETIC_ZIBAL_PURCHASE_ONLY");
  const provider = zibalClient(config, d.transport);
  function time() {
    const now = d.now();
    need(Number.isSafeInteger(now) && now >= 0, "INVALID_ZIBAL_FIXTURE_TIME");
    return now;
  }
  async function currentOrder(orderId: string) {
    const state = await d.purchases.read();
    const order = state.orders.find(o => o.id === orderId);
    need(order, "ORDER_NOT_FOUND");
    return order;
  }
  function checkMapping(mapping: ZibalFixtureAttempt, order: OrderServiceV2) {
    assertZibalFixtureAttempt(mapping);
    need(mapping.orderId === order.id && mapping.quoteId === order.quote.id &&
      mapping.amountToman === order.quote.amountToman, "ZIBAL_FIXTURE_MAPPING_CONFLICT");
  }
  async function change(before: ZibalFixtureAttempt, patch: Parameters<typeof nextZibalFixtureAttempt>[1]) {
    const next = nextZibalFixtureAttempt(before, patch);
    need(await d.mappings.compareAndSet(before, next), "ZIBAL_FIXTURE_MAPPING_CONFLICT");
    return next;
  }
  async function review(before: ZibalFixtureAttempt) {
    // If persistence itself failed, the prior requesting/verifying state
    // intentionally remains unresolved and prevents an automatic duplicate.
    try { await change(before, { phase: "review", updatedAt: time() }); }
    catch { /* controlled review; no repeat request */ }
  }

  async function requestForStudent(scope: StudentScope, orderId: string) {
    syntheticScope();
    need(scope?.role === "student" && validId(scope.studentId) && validId(orderId), "ORDER_NOT_FOUND");
    const order = await currentOrder(orderId);
    need(order.studentId === scope.studentId, "ORDER_NOT_FOUND");
    const existing = await d.mappings.byOrder(orderId);
    if (existing) {
      checkMapping(existing, order);
      need(existing.phase === "tracked" || existing.phase === "verified", "ZIBAL_FIXTURE_REVIEW_REQUIRED");
      return; // idempotent; no second provider request
    }
    const now = time();
    need(order.payment.state === "pending", "ORDER_NOT_AWAITING_PAYMENT");
    // An expired pre-payment hold cannot start a new provider request.
    // It is not itself a verified cancellation of the domain order.
    need(now < order.quote.expiresAt && now < order.reservation.reservedUntil, "CAPACITY_UNAVAILABLE");
    const pending: ZibalFixtureAttempt = {
      version: 0, orderId, quoteId: order.quote.id, amountToman: order.quote.amountToman,
      createdAt: now, updatedAt: now, phase: "requesting",
    };
    assertZibalFixtureAttempt(pending);
    if (!await d.mappings.claim(pending)) {
      const raced = await d.mappings.byOrder(orderId);
      need(raced, "ZIBAL_FIXTURE_MAPPING_CONFLICT");
      checkMapping(raced, order);
      need(raced.phase === "tracked" || raced.phase === "verified", "ZIBAL_FIXTURE_REVIEW_REQUIRED");
      return;
    }
    // Claim precedes provider call. An unknown result must not trigger a
    // second request after restart/timeout.
    try {
      const issued = await provider.request(order.id, pending.amountToman);
      need(fixtureTrackId(issued.trackId), "INVALID_ZIBAL_TRACK");
      await change(pending, { phase: "tracked", updatedAt: time(), trackId: issued.trackId });
    } catch {
      await review(pending);
      throw Error("ZIBAL_FIXTURE_REVIEW_REQUIRED");
    }
  }

  async function applyEvidence(mapping: ZibalFixtureAttempt) {
    const evidence = mapping.evidence;
    need(mapping.phase === "verified" && evidence, "VERIFIED_OUTCOME_REQUIRED");
    // Mapping evidence is durable first. If aggregate persistence loses a
    // race/crashes, a later reconciliation uses this same evidence and never
    // asks the provider for another charge or ambiguous already-verified result.
    for (let i = 0; i < 3; i++) {
      const state = await d.purchases.read();
      try {
        await persistPurchaseTransition(d.purchases, state.version, s => confirmPurchase(s, evidence));
        return;
      } catch (error) {
        if (!(error instanceof Error) || error.message !== "STALE_PURCHASE_VERSION") throw error;
      }
    }
    throw Error("STALE_PURCHASE_VERSION");
  }

  async function reconcileOrder(orderId: string) {
    syntheticScope();
    need(validId(orderId), "ORDER_NOT_FOUND");
    let mapping = await d.mappings.byOrder(orderId);
    need(mapping, "ZIBAL_FIXTURE_MAPPING_REQUIRED");
    const order = await currentOrder(orderId);
    checkMapping(mapping, order);
    if (mapping.phase === "verified") return applyEvidence(mapping);
    need(mapping.phase === "tracked" && mapping.trackId, "ZIBAL_FIXTURE_REVIEW_REQUIRED");
    const trackId = mapping.trackId;
    const verifying = await change(mapping, { phase: "verifying", updatedAt: time() });
    let verified: ZibalFixtureAttempt;
    try {
      // Exact expected identifiers and amount come only from the saved mapping.
      const verificationId = await provider.verifyBound(mapping.orderId, trackId, mapping.amountToman);
      const verifiedAt = time();
      verified = await change(verifying, {
        phase: "verified", updatedAt: verifiedAt,
        evidence: { orderId: mapping.orderId, quoteId: mapping.quoteId,
          amountToman: mapping.amountToman, verificationId, verifiedAt },
      });
    } catch {
      await review(verifying);
      throw Error("ZIBAL_FIXTURE_REVIEW_REQUIRED");
    }
    await applyEvidence(verified);
  }
  // Server-only lookup. A track identifier selects a persisted mapping; it
  // never proves a payment. No browser-success signal or callback is consumed.
  async function reconcileTrack(trackId: string) {
    syntheticScope();
    need(fixtureTrackId(trackId), "INVALID_ZIBAL_TRACK");
    const mapping = await d.mappings.byTrack(trackId);
    need(mapping, "ZIBAL_FIXTURE_MAPPING_REQUIRED");
    return reconcileOrder(mapping.orderId);
  }

  return { requestForStudent, reconcileOrder, reconcileTrack };
}
