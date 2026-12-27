import { test } from "node:test";
import assert from "node:assert/strict";
import { enrollmentSnapshot } from "../enrollmentSnapshot";
test("enrollment snapshot counts unique people, paid vs free and pending steps separately",()=>{
  const counts=enrollmentSnapshot([
    {student:"a",profile:{profileComplete:true},lifecycle:{status:"active",billing:{status:"active-paid"}}},
    {student:"b",profile:{profileComplete:true},lifecycle:{status:"active",billing:{status:"active-grant"}}},
    {student:"c",lifecycle:{status:"paid-profile-pending",billing:{status:"active-paid"}}},
    {student:"d",profile:{profileComplete:true},lifecycle:{status:"subscribed-awaiting-counselor",billing:{status:"active-paid"}}},
    {student:"e",lifecycle:{status:"registered",billing:{status:"none"}}}
  ],[
    {student:"a",paid:true,amount:100},{student:"a",paid:true,amount:100},{student:"b",paid:true,amount:0},
    {student:"c",paid:true,amount:100},{student:"d",paid:true,amount:100},{student:"e",paid:false,amount:100},
    {student:"unrelated",paid:true,amount:999},{student:"e",paid:true,amount:20,kind:"upgrade"}
  ]);
  assert.deepEqual(counts,{accountsAndCases:5,everPaid:3,completeProfiles:3,activePaidService:1,activeGrantedService:1,waitingProfile:1,waitingCoach:1});
});
