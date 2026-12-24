import { test } from "node:test";
import assert from "node:assert/strict";
import { openSeats, orderState, publicName, stage } from "../purchase";

const coach = (fields: string[], capacity: number, used = 0) => ({
  publicName: "آرمین نمونه",
  published: true,
  active: true,
  fields,
  capacity,
  used,
});
test("seats of a coach with two tracks are never counted twice", () => {
  const shared = [coach(["تجربی", "ریاضی"], 1)];
  assert.deepEqual(openSeats(shared), { تجربی: 1, ریاضی: 1, انسانی: 0 });
  assert.deepEqual(openSeats(shared, { تجربی: 1 }), {
    تجربی: 0,
    ریاضی: 0,
    انسانی: 0,
  });
  const mixed = [...shared, coach(["ریاضی"], 2, 1)];
  assert.deepEqual(openSeats(mixed, { تجربی: 1 }), {
    تجربی: 0,
    ریاضی: 1,
    انسانی: 0,
  });
});
test("inactive, unapproved or full coaches add no seat", () => {
  const base = coach(["انسانی"], 5);
  for (const c of [
    { ...base, active: false },
    { ...base, published: false },
    { ...base, publicName: "coach@example.org" },
    { ...base, fields: [] },
    { ...base, used: 9 },
  ])
    assert.equal(openSeats([c]).انسانی, 0);
});
test("an email or id is not a public name", () => {
  for (const name of ["a@b.ir", "coach_12", "", "  "])
    assert.equal(publicName({ publicName: name, published: true }), "");
  assert.equal(
    publicName({ publicName: " سارا محمدی ", published: true }),
    "سارا محمدی",
  );
  assert.equal(publicName({ publicName: "سارا محمدی" }), "");
});
test("each account state has one stage", () => {
  const now = Date.now(),
    later = new Date(now + 1000),
    past = new Date(now - 1000);
  assert.equal(stage(null, []), "choose");
  assert.equal(stage(null, [{ paid: false }]), "payment");
  assert.equal(stage(null, [{ paid: false, failed: "failed" }]), "choose");
  assert.equal(stage(null, [{ paid: true }]), "profile");
  assert.equal(stage({ coach: "" }, [{ paid: true }]), "assign");
  assert.equal(stage({ coach: "x" }, [{ paid: true, until: later }]), "active");
  assert.equal(stage({ coach: "x" }, [{ paid: true, until: past }]), "ended");
  assert.equal(stage({ coach: "x" }, []), "active");
  assert.equal(orderState({ paid: true, duplicate: true }), "duplicate");
  assert.equal(
    orderState({ paid: true, until: later, refund: { status: "paid" } }),
    "refunded",
  );
});
