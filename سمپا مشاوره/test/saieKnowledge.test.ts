import {test} from "node:test";
import assert from "node:assert/strict";
import express from "express";
import {once} from "node:events";
import {existsSync} from "node:fs";
import {mkdtemp,writeFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
import {knowledgeManagementHandlers} from "../api/saie/knowledgeAdminRoutes";
import {parseKnowledgeInput,MAX_KNOWLEDGE_BYTES,type KnowledgeKind} from "../api/saie/knowledgeSchema";
import {activeKnowledge,createKnowledgeService,loadSaieKnowledge,previewKnowledgeImport,readBundledSaieResearch,KnowledgeFault,type KnowledgeRepository,type KnowledgeLedger,type KnowledgeActor} from "../api/saie/knowledgeStore";

const year="1405-1406",now=new Date("2026-12-26T00:00:00Z"),clock=()=>new Date(now);
const importer:KnowledgeActor={id:"fixture-importer",role:"admin"},reviewer:KnowledgeActor={id:"fixture-independent-reviewer",role:"admin"};
const superuser:KnowledgeActor={id:"fixture-student",role:"other"};
const source={id:"official-fixture",url:"https://example.invalid/fixture",publisher:"Synthetic fixture only",kind:"official" as const,checkedAt:"2026-12-26",status:"verified" as const,note:"Not a real educational source."};
const common=(version:string)=>({schemaVersion:1 as const,version,academicYear:year,retrievedAt:"2026-12-26",sources:[{...source}],releaseStatus:"draft" as const});
const topic=(id:string,title:string)=>({id,title,kind:"lesson" as const,pageStart:1,pageEnd:2,sourceIds:[source.id],status:"verified" as const,estimatedMinutes:25});
const curriculum=(version="fixture-c1")=>({...common(version),profiles:[{id:"10-experimental",grade:10,field:"experimental",bookIds:["book-fixture"],status:"verified",sourceIds:[source.id]}],
 books:[{id:"book-fixture",title:"Fixture subject",bookCode:"fixture-book-code",grade:10,fields:["experimental"],editionYear:1405,sourceIds:[source.id],status:"verified",topics:[topic("topic-a","Fixture lesson A"),topic("topic-b","Fixture lesson B")]}],
 dependencies:[{fromTopicId:"topic-a",toTopicId:"topic-b",kind:"required",confidence:"high",sourceIds:[source.id],inferred:false,status:"verified"}]});
const calendar=(version="fixture-cal1")=>({...common(version),exams:[{id:"exam-fixture",provider:"national",date:"2026-12-30",jalaliDate:null,profiles:["10-experimental"],scope:[{topicIds:["topic-b"],scopeStatus:"verified",kind:"new"}],sourceIds:[source.id],status:"verified"}]});
const evidence={version:"fixture-e1",status:"research-review-required",sources:[{id:"research-fixture",authors:"Synthetic author",year:2000,title:"Fixture only",doi:null,url:"https://example.invalid/paper",design:"synthetic",verification:"synthetic-reviewed",findingFa:"not a real finding"}],
 rules:[{id:"retrieval-fixture",principle:"fixture",titleFa:"fixture principle",confidence:"low",overlapGroup:"fixture",sourceIds:["research-fixture"],evidenceSummary:"fixture",conditions:"fixture",limitations:"fixture",contentTypes:["fixture"],learnerLevels:["fixture"],rule:{when:"fixture",actions:["review"],inputMetrics:["fixture"],evaluation:"fixture",guardrails:"fixture"},engineeringHeuristic:true,coachReview:"required",missingDataPolicy:"fixture"}]};
const phases={version:"fixture-p1",status:"research-review-required",phases:[{id:"phase-fixture",titleFa:"Fixture phase",objective:"fixture",activationSignals:"fixture",exitSignals:"fixture",priorityActivityTypes:["review"],ratioPolicy:"fixture",backlogPolicy:"fixture",flexibility:"fixture",levelAdjustments:"fixture",studentStatusAdjustments:"fixture",sourceIds:["research-fixture"],engineeringHeuristic:true,coachReview:"required",startDate:"2026-12-25",endDate:"2026-12-31",profiles:["10-experimental"],dateSourceIds:[source.id]}]};
const rules={schemaVersion:1,version:"fixture-policy-v1",academicYear:year,retrievedAt:"2026-12-26",sources:[{...source}],
 policy:{version:"fixture-policy-v1",weights:{goal:11,deadline:16,exam:15,weakness:12,catchup:12,spacing:9,prerequisite:9,importance:7,phase:6,competition:0,level:4},minimumReviewGapDays:2,examMinSample:5,adaptationMinReports:4,lowCompletion:.6,lowTimeRatio:.75,reserveRatio:.1},
 enabledRules:["goal","deadline","exam","weakness","catchup","spacing","prerequisite","importance","phase","level"],disabledRules:["competition"]};
export class FixtureKnowledgeRepository implements KnowledgeRepository{
 ledgers=new Map<string,KnowledgeLedger>();
 key(kind:KnowledgeKind,y:string){return kind+":"+y;}
 async get(kind:KnowledgeKind,y:string){const row=this.ledgers.get(this.key(kind,y));return row?structuredClone(row):null;}
 async compareAndSet(expectedRevision:number,next:KnowledgeLedger){
  const key=this.key(next.kind,next.academicYear),old=this.ledgers.get(key);
  if((old?.revision??0)!==expectedRevision||next.revision!==expectedRevision+1)return false;
  this.ledgers.set(key,structuredClone(next));return true;
 }
}
const reason="fixture approved version change";
const input=(kind:KnowledgeKind,academicYear:string,expectedRevision:number)=>({kind,academicYear,expectedRevision});
function fault(code:KnowledgeFault["code"]){return (e:unknown)=>e instanceof KnowledgeFault&&e.code===code;}
async function approveAndActivate(service:ReturnType<typeof createKnowledgeService>,kind:KnowledgeKind,academicYear:string,data:unknown,rev=0){
 const added=await service.importDraft(importer,{...input(kind,academicYear,rev),data});
 const v=added.version;
 await service.approve(reviewer,{...input(kind,academicYear,added.revision),versionId:v.id,digest:v.digest,confirmed:true,rightsConfirmed:true,sourceReviewRef:"fixture source review",educationalReviewRef:"fixture educator review"});
 const a=await service.activate(reviewer,{...input(kind,academicYear,added.revision+1),versionId:v.id,confirmed:true,reason});
 return {version:v,revision:a.revision};
}
test("metadata import validates references, official edition, no private fields, no required cycles",()=>{
 assert.equal(parseKnowledgeInput("curriculum",year,curriculum()).kind,"curriculum");
 assert.equal(parseKnowledgeInput("calendar",year,calendar()).kind,"calendar");
 assert.throws(()=>parseKnowledgeInput("curriculum",year,{...curriculum(),studentId:"synthetic private fixture"}));
 assert.throws(()=>parseKnowledgeInput("curriculum",year,{...curriculum(),textbookText:"raw"}));
 assert.throws(()=>parseKnowledgeInput("curriculum",year,{...curriculum(),unknown:"x".repeat(MAX_KNOWLEDGE_BYTES)}));
 const missing=curriculum();missing.books[0].topics[0].sourceIds=["unknown-ref"];assert.throws(()=>parseKnowledgeInput("curriculum",year,missing));
 const cycle=curriculum();cycle.dependencies.push({...cycle.dependencies[0],fromTopicId:"topic-b",toTopicId:"topic-a"});assert.throws(()=>parseKnowledgeInput("curriculum",year,cycle));
 const inferred=curriculum();inferred.dependencies[0].inferred=true;assert.throws(()=>parseKnowledgeInput("curriculum",year,inferred));
 const noEdition=curriculum();(noEdition.books[0] as any).editionYear=null;assert.throws(()=>parseKnowledgeInput("curriculum",year,noEdition));
 const noDate=calendar();(noDate.exams[0] as any).date=null;assert.throws(()=>parseKnowledgeInput("calendar",year,noDate));
 const wrongDate=calendar();(wrongDate.exams[0] as any).jalaliDate="1405-01-01";assert.throws(()=>parseKnowledgeInput("calendar",year,wrongDate));
 const pdf=calendar() as any;pdf.scheduleDocuments=[{id:"fixture-pdf",provider:"national",profileId:"10-experimental",url:"https://example.invalid/pdf",sourceIds:[source.id],indexStatus:"verified",contentStatus:"verified",contentSha256:"a".repeat(64),pdfPages:2,evidenceMethod:"pdf-text"}];pdf.exams[0].documentEvidence=[{documentId:"fixture-pdf",pdfPageNumbers:[2]}];assert.equal(parseKnowledgeInput("calendar",year,pdf).kind,"calendar");pdf.exams[0].documentEvidence[0].pdfPageNumbers=[3];assert.throws(()=>parseKnowledgeInput("calendar",year,pdf));
 const gap=curriculum();(gap.sources[0] as any).status="unavailable";(gap.profiles[0] as any).status="partial";(gap.books[0] as any).status="partial";for(const t of gap.books[0].topics)(t as any).status="partial";(gap.dependencies[0] as any).status="partial";
 assert.equal(parseKnowledgeInput("curriculum",year,gap).kind,"curriculum");
});
test("draft import is immutable, idempotent, independent review does not activate",async()=>{
 const repo=new FixtureKnowledgeRepository(),s=createKnowledgeService(repo,clock);
 await assert.rejects(()=>s.importDraft(superuser,{...input("curriculum",year,0),data:curriculum()}),fault("FORBIDDEN"));
 const draft=await s.importDraft(importer,{...input("curriculum",year,0),data:curriculum()});
 assert.equal(draft.version.status,"draft");assert.equal(draft.revision,1);assert.equal(activeKnowledge(await repo.get("curriculum",year)),null);
 assert.equal(previewKnowledgeImport("curriculum",year,curriculum()).digest,draft.version.digest);
 const retry=await s.importDraft(importer,{...input("curriculum",year,0),data:curriculum()});assert.equal(retry.idempotent,true);assert.equal(retry.revision,1);
 const conflict=curriculum();conflict.books[0].title="Different fixture";await assert.rejects(()=>s.importDraft(importer,{...input("curriculum",year,1),data:conflict}),fault("VERSION_CONFLICT"));
 const approve={...input("curriculum",year,1),versionId:draft.version.id,digest:draft.version.digest,confirmed:true,rightsConfirmed:true,sourceReviewRef:"fixture review ref",educationalReviewRef:"fixture educational ref"};
 await assert.rejects(()=>s.approve(importer,approve),fault("REVIEW_CONFLICT"));
 await assert.rejects(()=>s.approve(reviewer,{...approve,rightsConfirmed:false}),fault("REVIEW_REQUIRED"));
 await assert.rejects(()=>s.approve(reviewer,{...approve,digest:"0".repeat(64)}),fault("REVIEW_REQUIRED"));
 await s.approve(reviewer,approve);assert.equal(activeKnowledge(await repo.get("curriculum",year)),null);
 await assert.rejects(()=>s.activate(reviewer,{...input("curriculum",year,1),versionId:draft.version.id,confirmed:true,reason}),fault("STALE_REVISION"));
 await s.activate(reviewer,{...input("curriculum",year,2),versionId:draft.version.id,confirmed:true,reason});
 assert.equal(activeKnowledge(await repo.get("curriculum",year))?.id,draft.version.id);
});
test("atomic CAS catches two concurrent imports, rollback only to prior active approved and quarantine clears pointer",async()=>{
 const repo=new FixtureKnowledgeRepository(),s=createKnowledgeService(repo,clock);
 const first=await approveAndActivate(s,"curriculum",year,curriculum());
 const concurrent=await Promise.allSettled([s.importDraft(importer,{...input("curriculum",year,3),data:curriculum("fixture-c2")}),s.importDraft(importer,{...input("curriculum",year,3),data:curriculum("fixture-c3")})]);
 assert.equal(concurrent.filter(r=>r.status==="fulfilled").length,1);assert.equal(concurrent.filter(r=>r.status==="rejected").length,1);
 const list=await s.list(reviewer,"curriculum",year),v=list.versions.find(v=>v.status==="draft")!;
 await assert.rejects(()=>s.activate(reviewer,{...input("curriculum",year,4),versionId:v.id,confirmed:true,reason,rollback:true}),fault("REVIEW_REQUIRED"));
 await s.approve(reviewer,{...input("curriculum",year,4),versionId:v.id,digest:v.digest,confirmed:true,rightsConfirmed:true,sourceReviewRef:"fixture source review",educationalReviewRef:"fixture educator review"});
 await assert.rejects(()=>s.activate(reviewer,{...input("curriculum",year,5),versionId:v.id,confirmed:true,reason,rollback:true}),fault("REVIEW_REQUIRED"));
 await s.activate(reviewer,{...input("curriculum",year,5),versionId:v.id,confirmed:true,reason});
 assert.equal(activeKnowledge(await repo.get("curriculum",year))?.id,v.id);
 await s.activate(reviewer,{...input("curriculum",year,6),versionId:first.version.id,confirmed:true,reason,rollback:true});
 assert.equal(activeKnowledge(await repo.get("curriculum",year))?.id,first.version.id);
 await s.quarantine(reviewer,{...input("curriculum",year,7),versionId:first.version.id,confirmed:true,reason:"fixture withdrawn metadata"});
 assert.equal(activeKnowledge(await repo.get("curriculum",year)),null);
 const after=await s.list(reviewer,"curriculum",year);
 assert.equal(after.activeId,null);assert.equal(after.history.at(-1)?.action,"quarantine");assert.equal(after.history.length,8);
 await assert.rejects(()=>s.activate(reviewer,{...input("curriculum",year,8),versionId:first.version.id,confirmed:true,reason,rollback:true}),fault("REVIEW_REQUIRED"));
});
test("exact approved versions produce only matching topic/scope, no auto-current phase, rules version explicit",async()=>{
 const repo=new FixtureKnowledgeRepository(),s=createKnowledgeService(repo,clock);
 const q={grade:10 as const,field:"experimental" as const,academicYear:year,asOf:"2026-12-26"};
 const raw=await s.importDraft(importer,{...input("curriculum",year,0),data:curriculum()});
 const draftOnly=await loadSaieKnowledge(q,repo,async kind=>kind==="curriculum"?parseKnowledgeInput("curriculum",year,curriculum()):null);
 assert.equal(draftOnly.topics.length,0);assert.equal(draftOnly.versions.curriculum,null);assert.equal(draftOnly.ready,false);
 await s.approve(reviewer,{...input("curriculum",year,1),versionId:raw.version.id,digest:raw.version.digest,confirmed:true,rightsConfirmed:true,sourceReviewRef:"fixture official source",educationalReviewRef:"fixture educator"});
 await s.activate(reviewer,{...input("curriculum",year,2),versionId:raw.version.id,confirmed:true,reason});
 await approveAndActivate(s,"calendar",year,calendar());
 await approveAndActivate(s,"phases",year,phases);
 const missingEvidence=await loadSaieKnowledge(q,repo);
 assert.equal(missingEvidence.phase,null);assert.equal(missingEvidence.phaseOptions.length,0);
 await approveAndActivate(s,"evidence","general",evidence);
 await approveAndActivate(s,"rules",year,rules);
 const snap=await loadSaieKnowledge(q,repo);
 assert.equal(snap.ready,true);assert.deepEqual(snap.topics.map(t=>t.id),["topic-a","topic-b"]);
 assert.equal(snap.dependencies[0].fromTopicId,"topic-a");
 assert.equal(snap.exams[0].scope[0].topicIds[0],"topic-b");
 assert.equal(snap.phase?.id,"phase-fixture");assert.equal(snap.planningPolicy?.weights.competition,0);assert.deepEqual(snap.ruleActivation?.disabled,["competition"]);
 assert.ok(!JSON.stringify(snap).includes(importer.id));assert.ok(!JSON.stringify(snap).includes(reviewer.id));
 const another=await loadSaieKnowledge({...q,academicYear:"1404-1405"},repo);assert.equal(another.topics.length,0);assert.equal(another.exams.length,0);assert.equal(another.phase,null);assert.equal(another.planningPolicy,null);
 const mismatch=await loadSaieKnowledge({...q,field:"math"},repo);assert.equal(mismatch.ready,false);assert.equal(mismatch.topics.length,0);
 const future=await loadSaieKnowledge({...q,asOf:"2027-01-01"},repo);assert.equal(future.phase,null);
});
test("ambiguous scopes, partial textbooks and tampered ledger never create actionable evidence",async()=>{
 const repo=new FixtureKnowledgeRepository(),s=createKnowledgeService(repo,clock);
 const partial=curriculum();(partial.profiles[0] as any).status="partial";(partial.books[0] as any).status="partial";partial.books[0].topics.forEach(t=>(t as any).status="partial");(partial.dependencies[0] as any).status="partial";
 await approveAndActivate(s,"curriculum",year,partial);
 const c=calendar();c.exams[0].scope[0].topicIds=["unknown-topic"];(c.exams as any[]).push({...c.exams[0],id:"tentative-fixture",dateCertainty:"tentative"});await approveAndActivate(s,"calendar",year,c);
 const snap=await loadSaieKnowledge({grade:10,field:"experimental",academicYear:year,asOf:"2026-12-26"},repo);
 assert.equal(snap.topics.length,0);assert.equal(snap.exams[0].scope.length,0);assert.equal(snap.exams[0].scopeIncomplete,true);assert.equal(snap.exams.length,1);assert.ok(snap.gaps.some(g=>g.includes("موقتی")));assert.equal(snap.ready,false);
 const ledger=repo.ledgers.get("calendar:"+year)!;ledger.versions[0].digest="bad";assert.equal(activeKnowledge(ledger),null);
 await s.quarantine(reviewer,{...input("calendar",year,3),versionId:ledger.versions[0].id,confirmed:true,reason:"fixture corrupted digest withdrawal"});assert.equal((await s.list(reviewer,"calendar",year)).storedActiveId,null);
 const hidden=await loadSaieKnowledge({grade:10,field:"experimental",academicYear:year,asOf:"2026-12-26"},repo);assert.equal(hidden.exams.length,0);
 const badRules=structuredClone(rules);badRules.policy.weights.competition=1;assert.throws(()=>parseKnowledgeInput("rules",year,badRules));
});

test("actual management HTTP handlers use synthetic repository; explicit independent approval and CAS",async()=>{
 const repo=new FixtureKnowledgeRepository(),app=express();app.use(express.json({limit:"1mb"}));
 // Fixture only. Production uses requireAuth + requireAdmin (verified factor).
 app.use((req,res,next)=>{const who=req.header("x-fixture-actor");(req as any).user=who==="importer"?{id:importer.id,role:"admin"}:who==="reviewer"?{id:reviewer.id,role:"admin"}:{id:"fixture-outsider",role:"user"};next();});
 app.use("/api/admin/saie",knowledgeManagementHandlers(repo,clock));
 const server=app.listen(0,"127.0.0.1");await once(server,"listening");
 const address=server.address();if(!address||typeof address==="string")throw Error("fixture server");
 const base="http://127.0.0.1:"+address.port+"/api/admin/saie";
 const get=async(path:string,who="reviewer")=>{const r=await fetch(base+path,{headers:{"x-fixture-actor":who}});return {status:r.status,data:await r.json() as any};};
 const post=async(path:string,body:unknown,who="reviewer")=>{const r=await fetch(base+path,{method:"POST",headers:{"content-type":"application/json","x-fixture-actor":who},body:JSON.stringify(body)});return {status:r.status,data:await r.json() as any};};
 const query="?kind=curriculum&academicYear="+year;
 try{
  assert.equal((await get("/ledger"+query,"outsider")).status,403);
  assert.equal((await post("/import",{...input("curriculum",year,0),data:curriculum()},"outsider")).status,403);
  const added=await post("/import",{...input("curriculum",year,0),data:curriculum()},"importer");
  assert.equal(added.status,200);assert.equal(added.data.version.status,"draft");
  const v=added.data.version;
  let ledger=await get("/ledger"+query);assert.equal(ledger.data.activeId,null);assert.equal(ledger.data.revision,1);
  const approved={...input("curriculum",year,1),versionId:v.id,digest:v.digest,confirmed:true,rightsConfirmed:true,sourceReviewRef:"fixture source ref",educationalReviewRef:"fixture education ref"};
  assert.equal((await post("/approve",approved,"importer")).status,409);
  assert.equal((await post("/approve",{...approved,confirmed:false})).status,400);
  assert.equal((await post("/approve",approved)).status,200);
  ledger=await get("/ledger"+query);assert.equal(ledger.data.activeId,null);
  assert.equal((await post("/activate",{...input("curriculum",year,1),versionId:v.id,confirmed:true,reason})).status,409);
  assert.equal((await post("/activate",{...input("curriculum",year,2),versionId:v.id,confirmed:true,reason})).status,200);
  ledger=await get("/ledger"+query);assert.equal(ledger.data.activeId,v.id);assert.equal(ledger.data.history.at(-1).action,"activate");
  const detail=await get("/versions/"+encodeURIComponent(v.id)+query);assert.equal(detail.data.version.payload.kind,"curriculum");
  assert.equal((await post("/quarantine",{...input("curriculum",year,3),versionId:v.id,confirmed:true,reason})).status,200);
  ledger=await get("/ledger"+query);assert.equal(ledger.data.activeId,null);assert.equal(ledger.data.versions[0].status,"quarantined");
 }finally{await new Promise<void>((resolve,reject)=>server.close(e=>e?reject(e):resolve()));}
});

test("bundled actual research documents remain draft; if present they validate through the same import schema",async t=>{
 const candidates:[KnowledgeKind,string,string][]=[["curriculum",year,"curriculum-v1405.json"],["calendar",year,"calendar-v1405.json"],["coverage",year,"coverage-v1405.json"],["evidence","general","evidence-v1.json"],["phases","general","academic-phases-v1.json"]];
 let n=0;
 for(const [kind,y,file] of candidates){
  if(!existsSync(new URL("../data/saie/"+file,import.meta.url)))continue;
  n++;assert.ok(await readBundledSaieResearch(kind,y),"bundled file must pass registry schema: "+file);
 }
 if(!n){t.skip("independent Phase10 branch does not include curriculum research bundle");return;}
 const snap=await loadSaieKnowledge({grade:10,field:"experimental",academicYear:year,asOf:"2026-12-26"},new FixtureKnowledgeRepository(),readBundledSaieResearch);
 assert.equal(snap.bundledDrafts.length,n);assert.equal(snap.topics.length,0);assert.equal(snap.exams.length,0);assert.equal(snap.ready,false);
});
test("operator dry-run CLI validates an explicit JSON file without approval or database write",async()=>{
 const dir=await mkdtemp(join(tmpdir(),"saie-knowledge-fixture-"));
 try{
  const path=join(dir,"fixture.json");await writeFile(path,JSON.stringify(curriculum()),"utf8");
  const cli=fileURLToPath(new URL("../deploy/saie-knowledge-import.ts",import.meta.url));
  const good=spawnSync(process.execPath,["--import","tsx",cli,"curriculum",year,path],{encoding:"utf8",timeout:20000});
  assert.equal(good.status,0,good.stderr);const result=JSON.parse(good.stdout);
  assert.equal(result.state,"draft");assert.equal(result.authorization,"none");assert.equal(result.digest,previewKnowledgeImport("curriculum",year,curriculum()).digest);
  await writeFile(path,JSON.stringify({...curriculum(),studentId:"synthetic private"}),"utf8");
  const bad=spawnSync(process.execPath,["--import","tsx",cli,"curriculum",year,path],{encoding:"utf8",timeout:20000});
  assert.equal(bad.status,1);assert.equal(JSON.parse(bad.stderr).state,"invalid");
 }finally{await rm(dir,{recursive:true,force:true});}
});
