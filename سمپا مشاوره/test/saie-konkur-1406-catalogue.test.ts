import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
// Bibliographic index of a directly inspected official-document mirror.
// These checks prove internal consistency and conservative scope boundaries,
// not authenticity of the inaccessible primary file or completeness of the school catalogue.
const data=JSON.parse(readFileSync(new URL("../data/saie/current-textbook-catalogue-candidates.json",import.meta.url),"utf8"));
const expected={
 math:["110211","110213","111213","111215","111214","112214","112213","112215","110209","111209","112209","110210","111210","112210"],
 experimental:["111237","110211","111211","112211","110216","111216","112216","110214","111244","112244","110210","111210","112210"],
 humanities:["110212","111212","112212","110221","110203","111203","112203","110207","111207","112207","110219","111219","112219","110218","111218","112218","110220","111222","112222","111226","112226","110223","111224"],
} as const;
test("1406 exam-source mirror: 50 observed and transcribed table rows, 46 distinct codes; exact group membership",()=>{
 assert.equal(data.cataloguePurpose,"konkur-1406-source-editions-not-complete-current-school-catalogue");
 assert.equal(data.examSourceRows.length,50);assert.equal(data.books.length,46);
 for(const [field,codes] of Object.entries(expected)){
  assert.deepEqual(data.examSourceRows.filter((r:any)=>r.field===field).map((r:any)=>r.bookCode).sort(),[...codes].sort());
 }
 const seen=new Set<string>(),bookMap=new Map<string,any>(data.books.map((b:any)=>[b.id,b]));
 for(const r of data.examSourceRows){
  const key=r.field+"_"+r.bookCode;assert(!seen.has(key));seen.add(key);
  assert.match(r.bookCode,/^\d{6}$/);assert([10,11,12].includes(r.grade));
  assert.equal(r.editionYear,r.grade+1393);assert.equal(r.sourcePage,r.field==="humanities"?2:1);
  const b=bookMap.get(r.bookId);assert(b);assert.equal(b.bookCode,r.bookCode);assert.equal(b.grade,r.grade);
  assert.equal(b.editionYear,r.editionYear);assert.equal(b.sourcePage,r.sourcePage);assert(b.fields.includes(r.field));
  assert.equal(r.scope,"konkur-1406-source-edition-only");
 }
 assert.equal(new Set(data.books.map((b:any)=>b.bookCode+"_"+b.editionYear)).size,46);
 // Codes for alternate Islamic studies diplomas, explicitly outside the
 // ordinary humanities field used by SamPa, must not be assigned to it.
 assert(!data.books.some((b:any)=>["110208","111208","112208","110233","111233","112233"].includes(b.bookCode)));
});
test("Exam source index intentionally cannot be mistaken for approved 1405 school-edition coverage or chapters",()=>{
 assert.equal(data.releaseStatus,"draft");assert.equal(data.academicYear,"1405-1406");
 assert(data.books.every((b:any)=>b.status==="partial"&&b.editionPurpose==="konkur-1406-source"&&b.schoolEdition1405Status==="not-verified"&&!b.topics.length));
 assert(data.examSourceRows.every((r:any)=>r.status==="partial"));assert(!data.dependencies.length);
 assert.equal(data.coverage.targetSchoolGradesFields,9);assert.equal(data.coverage.examSourceCombinationsRepresented,9);
 assert.equal(data.coverage.examSourceRowsEdition1405,16);assert.equal(data.examSourceRows.filter((r:any)=>r.editionYear===1405).length,16);
 assert.equal(data.coverage.uniqueExamSourceEdition1405,15);assert.equal(data.books.filter((b:any)=>b.editionYear===1405).length,15);
 assert.equal(data.coverage.currentSchoolCatalogueExpectedBookCount,null);assert.equal(data.coverage.currentSchoolCatalogueVerifiedBookCount,0);
 assert.equal(data.coverage.currentSchoolCatalogueCombinationsFullyVerified,0);assert.equal(data.coverage.currentChapterPageRangesVerified,0);
 assert(data.coverage.perProfile.every((r:any)=>r.schoolEditionVerified===0&&r.chapterPageRangesVerified===0));
});
test("Grade/field partition and graduate profile index preserve exact candidate scope",()=>{
 const fields=["math","experimental","humanities"],grades=[10,11,12,"graduate"];
 assert.equal(data.profiles.length,12);assert.equal(new Set(data.profiles.map((x:any)=>x.id)).size,12);
 const gradeCounts={"10-math":4,"11-math":5,"12-math":5,"10-experimental":4,"11-experimental":5,"12-experimental":4,"10-humanities":8,"11-humanities":8,"12-humanities":7};
 for(const grade of grades)for(const field of fields){
  const p=data.profiles.find((x:any)=>x.id===grade+"-"+field);assert(p);assert.equal(p.grade,grade);assert.equal(p.field,field);assert.equal(p.status,"partial");
  const expectedBooks=data.books.filter((b:any)=>b.fields.includes(field)&&(grade==="graduate"||b.grade===grade));
  assert.deepEqual([...p.bookIds].sort(),expectedBooks.map((b:any)=>b.id).sort());
  if(grade!=="graduate"){
   const c=data.coverage.perProfile.find((x:any)=>x.profileId===p.id);assert.equal(c.examSourceRows,gradeCounts[p.id as keyof typeof gradeCounts]);
  }
 }
});
test("Provenance is explicit, primary locator unavailable, mirror retained as pending review",()=>{
 const sourceMap=new Map<string,any>(data.sources.map((s:any)=>[s.id,s]));
 assert.equal(sourceMap.size,data.sources.length);
 for(const s of data.sources){const u=new URL(s.url);assert.equal(u.protocol,"https:");assert(!u.username&&!u.password);assert.equal(s.checkedAt,"2026-12-26");}
 const mirror=sourceMap.get("sanjesh-1406-irib-pdf"),primary=sourceMap.get("sanjesh-1406-original-pdf");
 assert.equal(mirror.evidenceKind,"official-document-mirror");assert.equal(mirror.status,"partial");
 assert.deepEqual(mirror.observedPages,[1,2]);assert.equal(mirror.documentTotalPages,6);
 assert.equal(primary.kind,"official");assert.equal(primary.status,"unavailable");
 for(const r of [...data.books,...data.profiles,...data.examSourceRows])assert(r.sourceIds.every((id:string)=>sourceMap.has(id)));
 assert(data.sources.filter((s:any)=>["chap-1405-1406","oerp-1405-1406","textbook-sales-1405-1406"].includes(s.id)).every((s:any)=>s.status==="unavailable"));
});
