import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {issuePurchaseQuote} from "../api/purchaseQuotePolicy";
import {createCapacityState} from "../capacityV2";
const text="شرایط قرارداد نمونه مصنوعی";
const now=1000;
const fixture=()=>({id:"fixture-quote",studentId:"fixture-student",field:"math" as const,tier:"smart" as const,now,quoteLifetimeMs:1000,
 tariff:{tier:"smart" as const,periodDays:30 as const,listAmountToman:2490000,firstAmountToman:1790000,active:true,version:"fixture-tariff",approvalRef:"fixture-approval"},
 terms:{version:"fixture-terms",content:text,contentDigest:createHash("sha256").update(text).digest("hex"),approvalRef:"fixture-terms-approval",validFrom:0,validUntil:1800},
 buyer:{studentId:"fixture-student",decisionId:"fixture-decision",status:"approved" as const,validUntil:1600},
 firstPurchase:{studentId:"fixture-student",status:"eligible" as const,reviewRef:"fixture-history-review"},
 capacity:createCapacityState("fixture-capacity",[{id:"fixture-coach",eligible:true,approvedFields:["math"],approvedLimit:1}])});
test("approved synthetic quote preserves the published tariff snapshot and expires at earliest validity limit",()=>{
 const i=fixture(),q=issuePurchaseQuote(i);
 assert.equal(q.amountToman,1790000);assert.equal(q.listAmountToman,2490000);
 assert.equal(q.discountToman,700000);assert.equal(q.introductory,true);
 assert.equal(q.expiresAt,1600);assert.equal(q.termsDigest,i.terms.contentDigest);
 assert.equal(Object.isFrozen(q),true);
 assert.equal(issuePurchaseQuote({...i,firstPurchase:{...i.firstPurchase,status:"ineligible"}}).amountToman,2490000);
});
test("quote issuance waits for terms, approved tariff, buyer decision, first-purchase review and capacity",()=>{
 const i=fixture();
 assert.throws(()=>issuePurchaseQuote({...i,tariff:{...i.tariff,active:false}}),/TARIFF_APPROVAL_REQUIRED/);
 assert.throws(()=>issuePurchaseQuote({...i,terms:{...i.terms,content:"شرایط متفاوت"}}),/TERMS_APPROVAL_REQUIRED/);
 assert.throws(()=>issuePurchaseQuote({...i,buyer:{...i.buyer,status:"pending"}}),/BUYER_NOT_CONFIRMED/);
 assert.throws(()=>issuePurchaseQuote({...i,firstPurchase:{...i.firstPurchase,status:"unknown"}}),/FIRST_PURCHASE_REVIEW_REQUIRED/);
 assert.throws(()=>issuePurchaseQuote({...i,capacity:createCapacityState("fixture-capacity",[])}),/CAPACITY_UNAVAILABLE/);
});
