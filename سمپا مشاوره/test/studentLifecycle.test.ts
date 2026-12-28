import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deriveLifecycle, hasCompleteProfile, summarizeSubscription,
  type LifecycleOrder, type LifecycleProfile,
} from "../studentLifecycle";
const now = Date.parse("2026-12-25T00:00:00Z");
const activeTime = "2027-01-01T00:00:00Z";
const inactiveTime = "2026-12-24T00:00:00Z";
const coaches = new Set(["coach"]);
const paid: LifecycleOrder = {
  student: "student", tier: "base", paid: true, amount: 1190000, until: activeTime,
};
const profile: LifecycleProfile = { coach: "", profileComplete: true, accountPresent: true };
const stage = (
  p: LifecycleProfile | undefined, orders: LifecycleOrder[] = [], blocked = false,
) => deriveLifecycle(p, blocked, orders, coaches, now).status;

test("account only stays distinct from completed profile and assigned case", () => {
  assert.equal(stage(undefined), "registered");
  assert.equal(stage(profile), "profile-awaiting-counselor");
  assert.equal(stage({ ...profile, coach: "coach" }), "assigned-no-subscription");
  assert.equal(stage({ ...profile, profileComplete: false }), "profile-incomplete");
});
test("valid paid account is routed by actual profile and assignment evidence", () => {
  assert.equal(stage(undefined, [paid]), "paid-profile-pending");
  assert.equal(stage({ ...profile, profileComplete: false }, [paid]), "paid-profile-pending");
  assert.equal(stage(profile, [paid]), "subscribed-awaiting-counselor");
  assert.equal(stage({ ...profile, coach: "coach" }, [paid]), "active");
});
test("free access is active but never misrepresented as a paid order", () => {
  const grant = { ...paid, amount: 0 };
  assert.equal(summarizeSubscription([grant], now).status, "active-grant");
  assert.equal(stage({ ...profile, coach: "coach" }, [grant]), "active");
  assert.equal(summarizeSubscription([paid], now).status, "active-paid");
});
test("unconfirmed payment is pending and expiry boundary is exact", () => {
  assert.equal(stage(profile, [{ ...paid, paid: false }]), "payment-pending");
  assert.equal(stage(profile, [{ ...paid, until: inactiveTime }]), "expired");
  assert.equal(stage(profile, [{ ...paid, until: new Date(now).toISOString() }]), "expired");
  assert.equal(stage(profile, [{ ...paid, until: inactiveTime }, { ...paid, paid: false }]), "payment-pending");
  assert.equal(stage(profile, [paid, { ...paid, paid: false }]), "subscribed-awaiting-counselor");
});
test("missing expiry, unknown account or inactive counselor does not look healthy", () => {
  assert.equal(stage(profile, [{ ...paid, until: undefined }]), "review");
  assert.equal(stage({ ...profile, accountPresent: false }, [paid]), "review");
  assert.equal(stage({ ...profile, coach: "inactive" }, [paid]), "review");
  assert.equal(stage(profile, [paid], true), "blocked");
  assert.equal(stage({ ...profile, closed: true }, [paid]), "archived");
});
test("completeness requires existing required data and consent", () => {
  assert.equal(hasCompleteProfile({ grade: "دوازدهم", goal: "پیشرفت", consent: true }), true);
  assert.equal(hasCompleteProfile({ grade: "دوازدهم", goal: "", consent: true }), false);
  assert.equal(hasCompleteProfile({ grade: "دوازدهم", goal: "پیشرفت" }), false);
});
test("overlapping orders retain highest active tier without losing latest expiry", () => {
  const info = summarizeSubscription([
    { ...paid, tier: "all", until: "2026-12-30T00:00:00Z" },
    { ...paid, tier: "base" },
  ], now);
  assert.equal(info.current?.tier, "all");
  assert.equal(info.lastExpiry, Date.parse(activeTime));
});

test("Astra terminal payment failure stays historical rather than inflating pending",()=>{
  const failed:LifecycleOrder={...paid,paid:false,paymentState:"failed"};
  assert.equal(stage(undefined,[failed]),"registered");
  assert.equal(stage(profile,[failed]),"profile-awaiting-counselor");
  assert.equal(summarizeSubscription([failed],now).pending,false);
  assert.equal(stage(profile,[{...failed,paymentState:"verifying"}]),"payment-pending");
  assert.equal(stage(profile,[failed,{...paid,paid:false}]),"payment-pending");
  assert.equal(stage(profile,[failed,{...paid,until:inactiveTime}]),"expired");
});

test("supplemental upgrade needs its paid base receipt and a valid tier chain",()=>{
 const base:LifecycleOrder={...paid,_id:"cycle",coach:"coach",ref:"confirmed-base"};
 const supplement:LifecycleOrder={...paid,_id:"upgrade",kind:"upgrade",upgradeState:"applied",upgradeCycleId:"cycle",upgradeFrom:"base",tier:"smart",coach:"coach",ref:"confirmed-upgrade",paymentState:"paid",at:"2026-12-25T00:00:00Z"};
 assert.equal(summarizeSubscription([base,supplement],now).current?.tier,"smart");
 assert.equal(summarizeSubscription([supplement],now).status,"review");
 assert.equal(summarizeSubscription([base,{...supplement,upgradeFrom:"all"}],now).current?.tier,"base");
 assert.equal(summarizeSubscription([base,{...supplement,upgradeState:"review",until:undefined}],now).current?.tier,"base");
});
