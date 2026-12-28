import {test} from "node:test";
import assert from "node:assert/strict";
import {score} from "../academic";
import {examReviewDraft} from "../examReviewDraft";
const question=(topic:string)=>({subject:"درس نمونه",topic,answer:1,difficulty:"متوسط" as const});
test("exam review checklist groups only observed wrong or blank topics and withholds thin-sample certainty",()=>{
 const scored=score([...Array.from({length:5},()=>question("مبحث الف")),question("مبحث ب"),question("مبحث پ")],[1,1,2,0,1,0,1]);
 const result=examReviewDraft(scored);
 assert.equal(result.status,"ready");
 if(result.status!=="ready")throw Error("unavailable");
 assert.deepEqual(result.actions.map(x=>[x.topic,x.kind,x.wrong,x.blank,x.questionNumbers]),[
  ["مبحث الف","review-errors",1,1,[1,2,3,4,5]],
  ["مبحث ب","more-evidence",0,1,[6]],
 ]);
 assert.equal(examReviewDraft({...scored,percent:999}).status,"unavailable");
 assert.equal(examReviewDraft({...scored,scoringRule:"unavailable"}).status,"unavailable");
});
