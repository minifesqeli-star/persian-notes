import test from "node:test";import assert from "node:assert/strict";
import {enrichSaieTopics} from "../saieKnowledgeContext";
import {serial,today} from "../plan";
import type {StrategicTopic} from "../saie/strategicPlanning";
import type {SaieKnowledgeSnapshot} from "../api/saie/knowledgeStore";
const personal:StrategicTopic[]=[{id:"reported-1",subject:"زیست‌شناسی",topic:"مبحث نمونه",action:"review",source:{kind:"reported",ref:"گزارش آزمایشی"},effort:{minutes:25,tests:0,source:"reported"}}];
const knowledge={
 grade:12,field:"experimental",academicYear:"1405-1406",asOf:"2026-12-20",versions:{curriculum:{version:"curr-reviewed"},calendar:{version:"calendar-reviewed"},phases:{version:"phase-reviewed"}},
 topics:[{id:"T1",subject:"زیست‌شناسی",title:"مبحث نمونه",grade:12,status:"verified",sourceIds:["reviewed-ref"],estimatedMinutes:null},{id:"T2",subject:"زیست‌شناسی",title:"موضوع دیگر",grade:12,status:"verified",sourceIds:["reviewed-ref"],estimatedMinutes:null},{id:"T3",subject:"شیمی",title:"موضوع فرضی",grade:12,status:"draft",sourceIds:["draft-ref"],estimatedMinutes:60}],
 dependencies:[{fromTopicId:"T2",toTopicId:"T1",kind:"required",inferred:false,status:"verified",sourceIds:["dep-ref"]}],
 exams:[{id:"E1",provider:"مؤسسه نمونه",date:"2026-12-26",sourceIds:["calendar-ref"],scope:[{topicIds:["T1","T2","T3"],kind:"new",scopeStatus:"verified"}]}],
 phase:{id:"PH",titleFa:"فاز نمونه",sourceIds:["phase-ref"],startDate:"2026-12-01",endDate:"2026-12-31",priorityActivityTypes:["review"]},planningPolicy:null,phaseOptions:[],gaps:[],ready:true,
} as unknown as SaieKnowledgeSnapshot;
test("Only exact reviewed metadata/scope enriches local tasks; no invented effort or fuzzy title",()=>{
 const x=enrichSaieTopics({personal,knowledge,targetDay:serial(today(new Date("2026-12-21T12:00:00Z")))});
 assert.equal(x.topics[0].topicId,"T1");assert.deepEqual(x.topics[0].required,["T2"]);
 assert.equal(x.topics[0].deadlineDay,serial(today(new Date("2026-12-25T12:00:00Z"))));assert.equal(x.topics[0].source.ref,"گزارش آزمایشی");
 assert.equal(x.topics.length,2);assert.equal(x.topics[1].topicId,"T2");assert.equal(x.topics[1].effort,undefined);assert.equal(x.phase?.id,"PH");assert.equal(x.phaseTitle,"فاز نمونه");
 const future=enrichSaieTopics({personal,knowledge,targetDay:serial(today(new Date("2027-01-03T12:00:00Z")))});assert.equal(future.phase,undefined);
 const empty=enrichSaieTopics({personal,knowledge:null});assert.deepEqual(empty.topics,personal);assert.ok(empty.gaps.length);
 const fuzzy=enrichSaieTopics({personal:[{...personal[0],topic:"مبحث نمونه یک"}],knowledge});assert.equal(fuzzy.topics[0].topicId,undefined);
});
