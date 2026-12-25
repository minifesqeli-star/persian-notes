import {test} from "node:test";
import assert from "node:assert/strict";
import {blank,cell} from "../plan";
import {planDraftContext,draftContextMatches} from "../planDraftContext";
test("reviewed plan suggestions remain bound to original student, plan and capacity",()=>{
 const p=blank("sample student","دوازدهم","sample coach");
 const draft=planDraftContext("fixture-student",p,180);
 assert.equal(draftContextMatches(draft,planDraftContext("fixture-student",structuredClone(p),180)),true);
 assert.equal(draftContextMatches(draft,planDraftContext("other-student",p,180)),false);
 assert.equal(draftContextMatches(draft,planDraftContext("fixture-student",p,90)),false);
 const edited=structuredClone(p);edited.cells["0_0"]=cell.parse({subject:"sample subject",duration:45,categoryId:"review_book"});
 assert.equal(draftContextMatches(draft,planDraftContext("fixture-student",edited,180)),false);
 assert.equal(draftContextMatches(undefined,planDraftContext("fixture-student",p,180)),false);
});
