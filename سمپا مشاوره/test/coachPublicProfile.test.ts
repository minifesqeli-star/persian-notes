import test from "node:test";
import assert from "node:assert/strict";
import { reviewedCoachProfile,readApprovedCoachProfile } from "../coachPublicProfile";
import { readPublicCoaches } from "../publicCoach";
const uid="100000000000000000000001";
const draft={fields:["ریاضی"],education:"دانشجوی نمونه",rank:1234,rankContext:"آزمون نمونه",followUp:"پیگیری روزانه"};
test("draft remains private until deliberate review and approved projection contains only allowed fields",()=>{
  assert.throws(()=>reviewedCoachProfile(draft,false,"2026-12-25T00:00:00Z"));
  assert.equal(readApprovedCoachProfile(draft),undefined);
  assert.equal(readPublicCoaches([{uid,name:"مشاور نمونه",publicProfileDraft:draft}])[0].profile,undefined);
  const approved=reviewedCoachProfile(draft,true,"2026-12-25T00:00:00Z");
  const card=readPublicCoaches([{uid,name:"مشاور نمونه",publicProfile:{...approved,privateNote:"never include"},email:"private@example.invalid"}])[0];
  assert.deepEqual(card.profile,approved);
  assert.doesNotMatch(JSON.stringify(card),/privateNote|private@example/);
});
test("unsupported claims and contact details are not public profile records",()=>{
  assert.throws(()=>reviewedCoachProfile({...draft,rankContext:""},true,"2026-12-25T00:00:00Z"));
  assert.throws(()=>reviewedCoachProfile({...draft,followUp:"private@example.invalid"},true,"2026-12-25T00:00:00Z"));
  assert.equal(readApprovedCoachProfile({...draft,approvedAt:"invalid"}),undefined);
});

test("only owner-reviewed same-site static portraits can appear on public cards",()=>{
  const withPhoto={...draft,photoPath:"/coaches/fixture-person.webp"};
  const approved=reviewedCoachProfile(withPhoto,true,"2026-12-25T00:00:00Z");
  assert.equal(approved.photoPath,"/coaches/fixture-person.webp");
  for(const photoPath of ["https://example.invalid/photo.webp","/coaches/../secret.webp","/coaches/photo.webp?token=private","/coaches/photo.svg","//example.invalid/photo.webp"])
    assert.throws(()=>reviewedCoachProfile({...draft,photoPath},true,"2026-12-25T00:00:00Z"));
  assert.equal(readPublicCoaches([{uid,name:"مشاور نمونه",publicProfileDraft:withPhoto}])[0].profile,undefined);
});
