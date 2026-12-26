import test from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { randomUUID } from "node:crypto";
import { analyzeSaieExam } from "../api/saie/exam";
import { metadataRowSignature } from "../api/saie/examMetadata";
import { EXTERNAL_SCORE_RULE } from "../externalExamInput";
test("structured exam drafts and explicit review are assigned coach/feature scoped, idempotent and private",async t=>{
 process.env.ADMIN_EMAILS="metadata-manager@example.org";
 process.env.CONSULT_EXTERNAL_AI_ENABLED="false";
 const expiryKeys=["CONSULT_EXAM_METADATA_EXPIRY_APPROVED","CONSULT_EXAM_METADATA_REVIEW_WINDOW_DAYS","CONSULT_EXAM_METADATA_EXPIRY_POLICY_REF"];
 const previousExpiry=Object.fromEntries(expiryKeys.map(key=>[key,process.env[key]]));for(const key of expiryKeys)delete process.env[key];
 t.after(()=>{for(const key of expiryKeys){if(previousExpiry[key]===undefined)delete process.env[key];else process.env[key]=previousExpiry[key]}});
 const {app,init}=await import("../api/app");
 const mongo=await MongoMemoryServer.create();
 t.after(async()=>{await mongoose.disconnect();await mongo.stop()});
 await mongoose.connect(mongo.getUri());await init();
 const api=request(app);
 const register=async(name:string)=>{
   const {body}=await api.post("/api/auth/register").send({name,email:name+"@example.org",password:randomUUID()}).expect(201);
   const auth="Bearer "+body.token;
   return {id:body.user.id as string,get:(p:string)=>api.get("/api/"+p).set("Authorization",auth),post:(p:string,v:object)=>api.post("/api/"+p).set("Authorization",auth).send(v)};
 };
 const manager=await register("metadata-manager"),coach=await register("metadata-coach"),otherCoach=await register("metadata-othercoach"),student=await register("metadata-student"),other=await register("metadata-other");
 await manager.post("admin/coach",{email:"metadata-coach@example.org",bio:"نمونه",capacity:3,active:true}).expect(200);
 await manager.post("admin/coach",{email:"metadata-othercoach@example.org",bio:"نمونه",capacity:3,active:true}).expect(200);
 for(const u of [student,other]){
   await u.post("profile",{grade:"دوازدهم تجربی",goal:"نمونه",availability:"",resources:"",level:"",consent:true,preferred:coach.id}).expect(200);
   await manager.post("admin/assign",{student:u.id,coach:u===student?coach.id:otherCoach.id}).expect(200);
 }
 const rows=[
  {number:1,subject:"زیست‌شناسی",topic:"نمونه الف",state:"wrong",difficulty:"آسان",difficultySource:"report-label",difficultyRef:"DIFF-1",classificationSource:"coach-classified",classificationRef:"REF-1",cause:"concept",causeSource:"coach-reviewed",causeRef:"CAUSE-1",timeSeconds:30,timeSource:"timer-log-reported",timeRef:"CLOCK-1"},
  {number:2,subject:"شیمی",topic:"نمونه ب",state:"correct",difficulty:"نامشخص",classificationSource:"report-label",classificationRef:"REF-2"},
  {number:3,subject:"شیمی",topic:"نمونه ب",state:"blank",difficulty:"نامشخص",classificationSource:"report-label",classificationRef:"REF-2"}
 ];
 const payload={title:"کارنامه ساختگی",source:"سایر",examDate:"2026-12-20",sourceRef:"SHEET-1",stateBasis:"provided-key",format:"json",raw:JSON.stringify(rows),expectedTotal:3,expectedCounts:{correct:1,wrong:1,blank:1},scoringRule:EXTERNAL_SCORE_RULE};
 const route="exams/"+student.id+"/metadata",resultPath="exams/"+student.id,otherPath="exams/"+other.id+"/metadata";
 await api.get("/api/"+route).expect(401);
 await student.post(route,payload).expect(403);
 await otherCoach.post(route,payload).expect(403);
 await manager.post(route,payload).expect(403);
 await coach.post(otherPath,payload).expect(403);
 await coach.post(route,payload).expect(403); // no subscription
 const orders=mongoose.connection.collection("consult_orders");
 await orders.insertOne({student:student.id,coach:coach.id,tier:"base",paid:true,amount:0,until:new Date(Date.now()+86400000)});
 await coach.post(route,payload).expect(403); // base subscription insufficient
 await orders.updateOne({student:student.id},{$set:{tier:"smart"}});
 const drafts=mongoose.connection.collection("consult_exam_metadata_drafts"),results=mongoose.connection.collection("consult_results");
 await coach.post(route,{...payload,officialVerification:"reviewed"}).expect(400);
 await coach.post(route,{...payload,raw:JSON.stringify([rows[0],rows[0],rows[2]])}).expect(400);
 assert.equal(await drafts.countDocuments(),0);
 const created=(await coach.post(route,payload).expect(201)).body;
 assert.equal(created.status,"draft");assert.equal(created.expiresAt,null);assert.equal(created.preview.officialVerification,"unverified-coach-import");
 assert.equal(created.preview.score.percent,22.2);assert.equal(created.preview.rows.length,3);
 assert.match(created.draftDigest,/^[a-f0-9]{64}$/);
 assert.equal(await results.countDocuments(),0);
 assert.equal((await coach.get(resultPath)).body.results.length,0);
 const stored=await drafts.findOne({_id:new mongoose.Types.ObjectId(created.draftId)});
 assert.equal("raw" in stored!.payload,false);assert.equal(stored!.status,"draft");
 const reviewPath=route+"/"+created.draftId+"/review";
 await student.get(route).expect(403);
 await otherCoach.get(route+"/"+created.draftId).expect(403);
 await coach.post(reviewPath,{confirmed:false,draftDigest:created.draftDigest}).expect(400);
 await coach.post(reviewPath,{confirmed:true,draftDigest:"0".repeat(64)}).expect(409);
 assert.equal(await results.countDocuments(),0);
 const paired=await Promise.all([coach.post(reviewPath,{confirmed:true,draftDigest:created.draftDigest}),coach.post(reviewPath,{confirmed:true,draftDigest:created.draftDigest})]);
 assert.ok(paired.every(r=>r.status===200),JSON.stringify(paired.map(r=>[r.status,r.body])));
 assert.equal(await results.countDocuments(),1);
 assert.ok(paired.every(r=>r.body.resultId===created.draftId));
 const committed=(await coach.get(route+"/"+created.draftId).expect(200)).body;
 assert.equal(committed.status,"committed");assert.equal(committed.preview,null);
 assert.equal((await drafts.findOne({_id:new mongoose.Types.ObjectId(created.draftId)}))?.payload,undefined);
 const retried=(await coach.post(reviewPath,{confirmed:true,draftDigest:created.draftDigest}).expect(200)).body;
 assert.equal(retried.recovered,true);assert.equal(await results.countDocuments(),1);
 const result=(await coach.get(resultPath).expect(200)).body.results[0];
 assert.equal(result.officialVerification,"unverified-coach-import");assert.equal(result.rows.length,3);
 for(const key of ["metadataSourceRef","metadataAnnotations","metadataImportDigest","metadataReviewedAt","metadataDeclaredCounts","metadataDeclaredPercent"])assert.equal(key in result,false,key);
 const selectedPath=route+"/result/"+result._id;
 await student.get(selectedPath).expect(403);await manager.get(selectedPath).expect(403);await otherCoach.get(selectedPath).expect(403);
 await coach.get(route+"/result/"+new mongoose.Types.ObjectId()).expect(404);
 const selected=(await coach.get(selectedPath).expect(200)).body;
 assert.equal(selected.resultId,result._id);assert.equal(selected.rowSignature,metadataRowSignature(result.rows));assert.equal(selected.metadataSourceRef,"SHEET-1");assert.equal(selected.metadataAnnotations[0].cause.code,"concept");
 assert.equal("rows" in selected,false);assert.equal("metadataImportDigest" in selected,false);
 assert.doesNotMatch(JSON.stringify(selected),/"raw":|"answers":|"key":|"prompt":/);
 const outcome=analyzeSaieExam({result:{...result,...selected}});assert.equal(outcome.status,"ready");
 if(outcome.status==="ready"){assert.equal(outcome.source.importedMetadataStatus,"ready");assert.equal(outcome.timeSummary.recordedCount,0);assert.equal(outcome.timeSummary.reportedCount,1);assert.equal(outcome.subjects.length,2);assert.equal(outcome.questions[0].cause?.certainty,"hypothesis");assert.equal(outcome.source.reviewedMetadata,null)}
 const storedResult=await results.findOne({_id:new mongoose.Types.ObjectId(result._id)});
 await results.updateOne({_id:new mongoose.Types.ObjectId(result._id)},{$set:{metadataAnnotations:[]}});
 const malformed=await coach.get(selectedPath).expect(409);assert.match(malformed.body.error,/فراداده سؤال‌به‌سؤال کامل یا سازگار نیست/);
 await results.updateOne({_id:new mongoose.Types.ObjectId(result._id)},{$set:{metadataAnnotations:storedResult!.metadataAnnotations}});
 // An assigned coach with access to two students still cannot select the
 // result ID through another subject-scoped student route.
 await manager.post("admin/assign",{student:other.id,coach:coach.id,expected:otherCoach.id}).expect(200);
 await orders.insertOne({number:"metadata-other-fixture",student:other.id,coach:coach.id,tier:"smart",paid:true,amount:0,until:new Date(Date.now()+86400000)});
 await coach.get(otherPath+"/result/"+result._id).expect(404);
 const own=(await student.get(resultPath).expect(200)).body.results[0];
 for(const key of ["metadataSourceRef","metadataAnnotations","metadataImportDigest","metadataReviewedAt","metadataDeclaredCounts","metadataDeclaredPercent"])assert.equal(key in own,false,key);
 assert.equal(own.officialVerification,"unverified-coach-import");
 assert.equal((await coach.get(route).expect(200)).body.drafts[0].status,"committed");
 const discard=(await coach.post(route,payload).expect(201)).body;
 const discardPath=route+"/"+discard.draftId;
 await coach.post(discardPath+"/discard",{confirmed:true,draftDigest:discard.draftDigest}).expect(200);
 await coach.post(discardPath+"/review",{confirmed:true,draftDigest:discard.draftDigest}).expect(404);
 assert.equal(await results.countDocuments(),1);
 // No default period or deletion: only an explicitly configured synthetic
 // approved review window is persisted. Expired drafts cannot be reviewed.
 process.env.CONSULT_EXAM_METADATA_EXPIRY_APPROVED="true";
 await coach.post(route,payload).expect(503); // incomplete owner configuration
 process.env.CONSULT_EXAM_METADATA_REVIEW_WINDOW_DAYS="2";
 process.env.CONSULT_EXAM_METADATA_EXPIRY_POLICY_REF="POLICY-FIXTURE";
 const expired=(await coach.post(route,payload).expect(201)).body;
 assert.ok(Date.parse(expired.expiresAt)>Date.now());
 await drafts.updateOne({_id:new mongoose.Types.ObjectId(expired.draftId)},{$set:{expiresAt:new Date(Date.now()-1000)}});
 const expiredDetail=(await coach.get(route+"/"+expired.draftId).expect(200)).body;
 assert.equal(expiredDetail.status,"expired");assert.equal(expiredDetail.preview,null);
 assert.ok((await coach.get(route).expect(200)).body.drafts.some((d:any)=>d.draftId===expired.draftId&&d.status==="expired"));
 await coach.post(route+"/"+expired.draftId+"/review",{confirmed:true,draftDigest:expired.draftDigest}).expect(409);
 assert.equal(await results.countDocuments(),1);
 await coach.post(route+"/"+expired.draftId+"/discard",{confirmed:true,draftDigest:expired.draftDigest}).expect(200);
 assert.equal((await drafts.findOne({_id:new mongoose.Types.ObjectId(expired.draftId)}))?.payload,undefined);
 // Synthetic crash recovery after a previously confirmed review claim:
 // expiry prevents new claims, not completing a claimed idempotent result.
 const recovery=(await coach.post(route,payload).expect(201)).body;
 await drafts.updateOne({_id:new mongoose.Types.ObjectId(recovery.draftId)},{$set:{status:"reviewing",reviewedBy:coach.id,reviewedAt:new Date(Date.now()-2000),expiresAt:new Date(Date.now()-1000)}});
 await coach.post(route+"/"+recovery.draftId+"/review",{confirmed:true,draftDigest:recovery.draftDigest}).expect(200);
 assert.equal(await results.countDocuments(),2);
 for(const key of expiryKeys)delete process.env[key];
 const cases=mongoose.connection.collection("consult_cases");
 await cases.updateOne({student:student.id},{$set:{closed:true}});
 await coach.get(route).expect(403);
 await coach.get(selectedPath).expect(403);
 await coach.post(route,payload).expect(403);
 await cases.updateOne({student:student.id},{$unset:{closed:1}});
 const pending=(await coach.post(route,payload).expect(201)).body;
 await orders.updateOne({student:student.id},{$set:{tier:"base"}});
 await coach.post(route+"/"+pending.draftId+"/review",{confirmed:true,draftDigest:pending.draftDigest}).expect(403);
 await coach.get(route).expect(403);
 await coach.get(selectedPath).expect(403);
 const downgraded=(await coach.get(resultPath).expect(200)).body.results[0];assert.equal("metadataAnnotations" in downgraded,false);
 await orders.updateOne({student:student.id},{$set:{tier:"smart"}});
 await manager.post("admin/assign",{student:student.id,coach:otherCoach.id,expected:coach.id}).expect(200);
 await coach.get(route).expect(403);
 await coach.post(route+"/"+pending.draftId+"/review",{confirmed:true,draftDigest:pending.draftDigest}).expect(403);
 await otherCoach.get(route+"/"+pending.draftId).expect(404);
 await otherCoach.get(selectedPath).expect(404);
 assert.equal(await results.countDocuments(),2);
});
