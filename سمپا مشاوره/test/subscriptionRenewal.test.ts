
import {test} from "node:test";
import assert from "node:assert/strict";
import {DAY_MS,knownRenewalOffer,remainingDays,renewalWindow} from "../subscriptionRenewal";
test("remaining days and exact five-day lead never imply active or invent an expiry",()=>{
 const now=1_800_000_000_000;
 assert.equal(remainingDays(now+5*DAY_MS,now),5);
 assert.equal(remainingDays(now+1,now),1);
 assert.equal(remainingDays(now,now),0);
 assert.equal(remainingDays(NaN,now),null);
 assert.equal(renewalWindow(now+5*DAY_MS+1,now),false);
 assert.equal(renewalWindow(now+5*DAY_MS,now),true);
 assert.equal(renewalWindow(now,now),false);
});
test("renewal tariff must be positive, enabled, and appropriate to the existing cycle",()=>{
 const valid={tier:"smart",amount:2490000,days:30,enabled:true};
 assert.equal(knownRenewalOffer(valid,"smart",true),true);
 for(const offer of [null,{...valid,enabled:false},{...valid,amount:0},{...valid,amount:Infinity},{...valid,days:31},{...valid,tier:"base"}])assert.equal(knownRenewalOffer(offer,"smart",true),false);
 assert.equal(knownRenewalOffer({...valid,days:45},"smart",false),true);
});
