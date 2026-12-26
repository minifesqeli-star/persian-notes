import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {compareExamScopes,curriculumForProfile,parseAcademicProfile,upcomingExams,validateCalendarSeed,validateCurriculumSeed} from "../data/saie/curriculum";
const read=(name:string)=>JSON.parse(readFileSync(new URL("../data/saie/"+name,import.meta.url),"utf8"));
const curriculum=read("curriculum-v1405.json"), calendar=read("calendar-v1405.json"), coverage=read("coverage-v1405.json");
test("SAIE seed has 9 school and 3 graduate profiles; partial evidence is not promoted",()=>{
 const r=validateCurriculumSeed(curriculum);
 assert.equal(r.ok,true,JSON.stringify(r.issues)); assert.equal(r.data!.profiles.length,12);
 assert.ok(r.data!.books.every(b=>b.status==="partial"&&b.bookCode===null&&b.editionYear===null));
 assert.equal(curriculumForProfile(r.data!,"دوازدهم تجربی").verifiedTopics.length,0);
 assert.ok(curriculumForProfile(r.data!,"دوازدهم تجربی").books.length>0);
 assert.equal(coverage.profiles.length,12);
 assert.ok(coverage.profiles.every((p:{currentEditionVerified:number;verifiedPageRanges:number})=>p.currentEditionVerified===0&&p.verifiedPageRanges===0));
});
test("strict grade/field parsing and graduate handling",()=>{
 assert.deepEqual(parseAcademicProfile("۱۲","علوم تجربی"),{id:"12-experimental",grade:12,field:"experimental"});
 assert.equal(parseAcademicProfile("فارغ‌التحصیل","ریاضی و فیزیک")?.id,"graduate-math");
 assert.equal(parseAcademicProfile("یازدهم علوم انسانی")?.id,"11-humanities");
 for(const args of [["دوازدهم"],["پشت کنکوری"],["دوازدهم تجربی","ریاضی"],["تا دوازدهم تجربی؟"],["حسابان"],["12","unknown"]])assert.equal(parseAcademicProfile(args[0],args[1]),null);
});
test("reject ungrounded verified metadata, wrong profile, duplicate books, ranges and inferred mandatory dependency",()=>{
 for(const mutate of [(x:any)=>x.books[0].status="verified",(x:any)=>x.books[0].sourceIds=["fake"],(x:any)=>x.profiles[0].bookIds.push(x.profiles.find((p:any)=>p.id==="12-humanities").bookIds[0]),(x:any)=>x.books.push(x.books[0]),(x:any)=>{const t=x.books.find((b:any)=>b.topics.length).topics[0];t.pageStart=20;t.pageEnd=4},(x:any)=>x.dependencies[0].kind="required"]){const x=structuredClone(curriculum);mutate(x);assert.equal(validateCurriculumSeed(x).ok,false);}
});
test("calendar index is not content; dates correct; unknown scope cannot fabricate intersection",()=>{
 const r=validateCalendarSeed(calendar,curriculum);assert.equal(r.ok,true,JSON.stringify(r.issues));
 assert.equal(r.data!.scheduleDocuments.length,24);
 assert.equal(r.data!.scheduleDocuments.filter(d=>d.contentStatus==="verified").length,24);
 assert.ok(r.data!.scheduleDocuments.every(d=>d.contentSha256?.length===64&&d.pdfPages!>0));
 assert.equal(r.data!.exams.filter(e=>e.provider==="maz"&&e.status==="verified").length,162);
 assert.equal(r.data!.exams.filter(e=>e.provider==="kanoon"&&e.status==="verified").length,203);
 const exams=upcomingExams(r.data!,"12-experimental","2026-12-26",["kanoon","maz"]);
 assert.ok(exams.length>1);assert.equal(exams[0].date,"2027-01-01");
 assert.ok(upcomingExams(r.data!,"12-experimental","2026-12-26",["maz"]).length>0);
 assert.ok(exams.every(e=>e.dateCertainty!=="tentative"));
 assert.equal(upcomingExams(r.data!,"graduate-experimental","2026-12-26",["maz","kanoon"]).length,0);
 assert.equal(compareExamScopes(r.data!.exams[0],r.data!.exams[1]).status,"unknown");
});
test("reject source/date/scope conflicts, unknown topic, duplicate events, incorrect academic year, and PDF content status promotion",()=>{
 for(const mutate of [(x:any)=>x.exams[0].jalaliDate="1405-10-05",(x:any)=>x.exams[0].scope[0].scopeStatus="verified",(x:any)=>x.exams[0].sourceIds=["fake"],(x:any)=>x.exams[0].scope[0].topicIds=["no-topic"],(x:any)=>{const e=structuredClone(x.exams[0]);e.id="duplicate";x.exams.push(e)},(x:any)=>x.academicYear="1406-1407",(x:any)=>{x.scheduleDocuments[0].contentStatus="verified";x.scheduleDocuments[0].contentSha256=null},(x:any)=>x.scheduleDocuments[0].contentSha256="bad",(x:any)=>x.exams.find((e:any)=>e.type==="provider-calendar").documentEvidence[0].pdfPageNumbers=[999],(x:any)=>x.exams.find((e:any)=>e.type==="provider-calendar").documentEvidence[0].documentId="unknown",(x:any)=>x.exams.find((e:any)=>e.type==="provider-calendar").dateCertainty="tentative"]){const x=structuredClone(calendar);mutate(x);assert.equal(validateCalendarSeed(x,curriculum).ok,false);}
});
test("verified scope comparison distinguishes shared, disjoint and new vs review",()=>{
 const a={...calendar.exams[0],scope:[{scopeStatus:"verified",kind:"new",topicIds:["a","b"]}]};
 const b={...calendar.exams[1],scope:[{scopeStatus:"verified",kind:"review",topicIds:["a","c"]}]};
 assert.deepEqual(compareExamScopes(a,b),{status:"verified",common:["a"],onlyA:["b"],onlyB:["c"],conflicts:["a"]});
});
