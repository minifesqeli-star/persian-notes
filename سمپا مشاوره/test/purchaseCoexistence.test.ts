import {test} from "node:test";
import assert from "node:assert/strict";
import {purchaseCoexistence} from "../purchaseCoexistence";
import {createCapacityState} from "../capacityV2";
import {newPurchaseAggregate,beginPurchase,confirmPurchase,completePurchaseProfile,activatePurchase} from "../purchaseAggregateV2";
import {readStudentPurchase} from "../purchaseReadModel";
const now=1000;
const empty=()=>newPurchaseAggregate(createCapacityState("policy",[{id:"fixture-coach",eligible:true,approvedFields:["math"],approvedLimit:1}]));
const input={id:"fixture-order",studentId:"fixture-student",now,quote:{
 id:"fixture-quote",studentId:"fixture-student",field:"math" as const,tier:"base" as const,periodDays:30 as const,
 pricingVersion:"fixture-pricing",termsVersion:"fixture-terms",termsDigest:"a".repeat(64),listAmountToman:1990000,discountToman:0,amountToman:1990000,introductory:false,issuedAt:now-1,expiresAt:now+1000},
 expectedAmountToman:1990000,terms:{version:"fixture-terms",contentDigest:"a".repeat(64),acceptedAt:now},
 buyerEligibilityDecisionId:"fixture-eligible",reservation:{id:"fixture-hold",field:"math" as const,reservedUntil:now+1000}};
function active(){
 let s=beginPurchase(empty(),input);
 s=confirmPurchase(s,{orderId:input.id,quoteId:input.quote.id,amountToman:input.quote.amountToman,verificationId:"fixture-payment",verifiedAt:now+1});
 s=completePurchaseProfile(s,input.id,{studentId:input.studentId,revisionId:"fixture-profile",completedAt:now+2});
 return activatePurchase(s,{orderId:input.id,selectedCoachId:"fixture-coach",assignmentId:"fixture-assignment",commitId:"fixture-capacity",now:now+3});
}
test("rollout respects an existing legacy service and never starts another V2 order",()=>{
 const v2=readStudentPurchase(empty(),input.studentId,now);
 assert.equal(purchaseCoexistence({legacy:{state:"active"},v2,newV2OrdersEnabled:true}).existingAccess,"legacy-existing");
 assert.equal(purchaseCoexistence({legacy:{state:"active"},v2,newV2OrdersEnabled:true}).allowNewV2Purchase,false);
 assert.equal(purchaseCoexistence({legacy:{state:"not-present"},v2,newV2OrdersEnabled:false}).allowNewV2Purchase,false);
 assert.equal(purchaseCoexistence({legacy:{state:"expired"},v2,newV2OrdersEnabled:true}).allowNewV2Purchase,true);
 assert.equal(purchaseCoexistence({legacy:{state:"unknown"},v2,newV2OrdersEnabled:true}).needsReview,true);
});
test("rollback stops new orders while preserving active V2 entitlement and order visibility",()=>{
 const v2=readStudentPurchase(active(),input.studentId,now+4);
 const rollback=purchaseCoexistence({legacy:{state:"not-present"},v2,newV2OrdersEnabled:false});
 assert.equal(rollback.existingAccess,"v2-existing");assert.equal(rollback.showV2Order,true);assert.equal(rollback.allowNewV2Purchase,false);
 const overlap=purchaseCoexistence({legacy:{state:"active"},v2,newV2OrdersEnabled:true});
 assert.equal(overlap.existingAccess,"legacy-existing");assert.equal(overlap.needsReview,true);assert.equal(overlap.v2ActivePreserved,true);assert.equal(overlap.allowNewV2Purchase,false);
});
