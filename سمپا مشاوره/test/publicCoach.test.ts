import { test } from "node:test";
import assert from "node:assert/strict";
import { readPublicCoaches } from "../publicCoach";

const uid = "100000000000000000000001";
const other = "100000000000000000000002";

test("public coach projection never returns internal account details", () => {
  assert.deepEqual(
    readPublicCoaches([{ uid, name: "  مشاور آزمون  ", bio: "تجربی", email: "private@example.org", active: true, capacity: 12 }]),
    [{ uid, name: "مشاور آزمون", bio: "تجربی" }],
  );
});

test("email names, empty names and invalid coach identifiers are excluded", () => {
  assert.deepEqual(
    readPublicCoaches([
      { uid, name: "private@example.org", bio: "" },
      { uid: other, name: "  ", bio: "" },
      { uid: "unrecognized", name: "مشاور", bio: "" },
      null,
    ]),
    [],
  );
});

test("valid active roster response retains names and ignores duplicates", () => {
  assert.deepEqual(readPublicCoaches([
    { uid, name: "آرمین", bio: "انسانی" },
    { uid, name: "نام دیگر", bio: "" },
    { uid: other, name: "مشاور ریاضی" },
  ]), [
    { uid, name: "آرمین", bio: "انسانی" },
    { uid: other, name: "مشاور ریاضی", bio: "" },
  ]);
});

test("failed response shape is distinct from an empty public roster", () => {
  assert.throws(() => readPublicCoaches({ error: "unavailable" }));
  assert.deepEqual(readPublicCoaches([]), []);
});

test("owner-confirmed roster preserves field scope and does not invent public biographies",()=>{
  const roster=readPublicCoaches([
    {uid,name:"آرمین کهندل",bio:""},
    {uid:other,name:"پرهام حاجی‌آقا",bio:""},
  ]);
  assert.deepEqual(roster[0].serviceFields,["انسانی"]);
  assert.deepEqual(roster[1].serviceFields,["ریاضی","تجربی"]);
  assert.equal(roster[0].profile,undefined);
  assert.equal(roster[1].profile,undefined);
});
