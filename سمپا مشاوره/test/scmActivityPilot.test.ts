import {test} from "node:test";
import assert from "node:assert/strict";
import {supply,micro} from "../economy/math";
import {createPilot,awardPilotActivity,pilotInvariant,pilotSummary,type PilotPolicy,type PilotEvidence} from "../economy/scmActivityPilot";
const policy:PilotPolicy={mode:"synthetic",id:"fixture_policy",period:"fixture_period",ownerDecision:"fixture_owner",independentDecision:"fixture_approval",budget:3n*micro,
 rules:[{code:"C04",microScmPerUnit:micro,maxQuantity:1},{code:"C16",microScmPerUnit:micro/10n,maxQuantity:10}]};
const evidence:PilotEvidence={reference:"fixture_week_1",member:"fixture_member",code:"C04",quantity:1,period:policy.period,policyId:policy.id,reviewedBy:"fixture_reviewer",originator:"fixture_origin"};
test("synthetic approved activity allocation conserves the fixed 10,000 SCM supply and has no price",()=>{
 const initial=createPilot(),next=awardPilotActivity(initial,policy,evidence);
 assert.equal(pilotInvariant(next),true);
 assert.equal(initial.unallocated,supply);
 assert.equal(next.unallocated,supply-micro);
 assert.equal(next.wallets[evidence.member],micro);
 assert.equal(pilotSummary(next).priceToman,null);
 assert.equal(awardPilotActivity(next,policy,evidence),next);
});
test("synthetic activity allocation cannot invent a CP-to-SCM exchange rate, repeat a reference, or exceed budget",()=>{
 const state=awardPilotActivity(createPilot(),policy,evidence);
 assert.throws(()=>awardPilotActivity(state,policy,{...evidence,member:"fixture_other_member"}),/PILOT_REFERENCE_CONFLICT/);
 assert.throws(()=>awardPilotActivity(state,policy,{...evidence,reference:"fixture_pending",code:"T01"}),/PILOT_ACTIVITY_NOT_APPROVED/);
 assert.throws(()=>awardPilotActivity(state,{...policy,rules:[...policy.rules,{code:"T01",microScmPerUnit:micro,maxQuantity:1}]},{...evidence,code:"T01"}),/PILOT_UNIT_NOT_APPROVED/);
 assert.throws(()=>awardPilotActivity(state,{...policy,budget:micro},{...evidence,reference:"fixture_week_2"}),/PILOT_PERIOD_POLICY_CHANGED/);
 const filled=awardPilotActivity(awardPilotActivity(state,policy,{...evidence,reference:"fixture_week_2"}),policy,{...evidence,reference:"fixture_week_3"});
 assert.throws(()=>awardPilotActivity(filled,policy,{...evidence,reference:"fixture_week_4"}),/PILOT_BUDGET_EXHAUSTED/);
 assert.throws(()=>awardPilotActivity(state,policy,{...evidence,reference:"fixture_self",reviewedBy:evidence.member}),/INDEPENDENT_ACTIVITY_REVIEW_REQUIRED/);
 assert.equal(pilotInvariant(state),true);
});
