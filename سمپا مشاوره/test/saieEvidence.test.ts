import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { test } from "node:test";
import { validateEvidenceBundle, validateAcademicPhases } from "../data/saie/evidence-schema.js";
const loadEvidence = () => JSON.parse(readFileSync(new URL("../data/saie/evidence-v1.json",import.meta.url),"utf8"));
const loadPhases = () => JSON.parse(readFileSync(new URL("../data/saie/academic-phases-v1.json",import.meta.url),"utf8"));
test("SAIE research evidence covers every 26 principle and 15 academic phase",()=>{
 const evidence=loadEvidence(), phases=loadPhases(), ids=validateEvidenceBundle(evidence);
 assert.equal(ids.size,34); assert.equal(evidence.rules.length,26); assert.equal(phases.phases.length,15);
 validateAcademicPhases(phases,ids);
});
test("SAIE rejects incomplete evidence, unresolved source references and invalid educational actions",()=>{
 let e=loadEvidence(); e.rules.pop(); assert.throws(()=>validateEvidenceBundle(e),/coverage/);
 e=loadEvidence(); e.rules[0].sourceIds=["unverified"]; assert.throws(()=>validateEvidenceBundle(e),/source not found/);
 e=loadEvidence(); e.rules[0].rule.actions=["automatic-publication"]; assert.throws(()=>validateEvidenceBundle(e),/invalid activity/);
 e=loadEvidence(); e.rules[0].coachReview="none"; assert.throws(()=>validateEvidenceBundle(e),/autonomous/);
});
test("SAIE academic phase rules cannot be fixed dates or universal percentage, and require coach review",()=>{
 const ids=validateEvidenceBundle(loadEvidence());
 let p=loadPhases(); p.phases[0].ratioPolicy=80; assert.throws(()=>validateAcademicPhases(p,ids),/expected nonempty string/);
 p=loadPhases(); p.phases[0].ratioPolicy="80%"; assert.throws(()=>validateAcademicPhases(p,ids),/universal percentage/);
 p=loadPhases(); p.phases[0].fixedDate="2027-01-01"; assert.throws(()=>validateAcademicPhases(p,ids),/unsupported phase field/);
 p=loadPhases(); p.phases[0].coachReview="none"; assert.throws(()=>validateAcademicPhases(p,ids),/autonomous/);
 p=loadPhases(); p.phases.pop(); assert.throws(()=>validateAcademicPhases(p,ids),/coverage/);
});
