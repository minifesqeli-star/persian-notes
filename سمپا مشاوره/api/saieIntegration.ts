import type {Req} from "./db";
import {access,db,handle,oid,ApiError} from "./db";
import {level,feature} from "./billing";
import {z} from "zod";
import {buildExamReviewWorkspace} from "../examAnalysisWorkspace";
import {createSaieHybridForCase} from "./saie/hybridRuntime";
import {schema} from "../plan";
import type {Version,Report,Student} from "../src/types";
import type {Result} from "../academic";
import {saieProfileSelection,saieTehranDay} from "../saieIntegrationProfile";
import {buildSaieStudentProfile} from "./saie/student";
import {analyzeSaieExam} from "./saie/exam";
import {loadSaieKnowledge} from "./saie/knowledgeStore";
import type {SaieContextView} from "../saieIntegrationView";

const safeDate=(v:unknown)=>{const d=v instanceof Date?v:new Date(typeof v==="string"?v:"");return Number.isFinite(d.valueOf())?d.toISOString():"";};
export const readSaieContext=handle(async(req:Req,res)=>{
 // The existing case guard enforces authenticated assigned active coach.
 // No unscoped query, provider call, enrollment mutation or new write.
 const current=await access(req.user!.id,req.params.sid,"coach");
 if(current.closed===true)throw new ApiError(403,"پرونده بسته است.");
 const scope={student:current.student,coach:current.coach};
 const at=new Date(),calendar=saieTehranDay(at),selection=saieProfileSelection({grade:current.grade,level:current.level,goal:current.goal});
 const profile=Object.fromEntries(["grade","goal","level","dailyMinutes","weekly","subjects","availability","school","average","resources","books","courses","exams","examResult"].filter(k=>current[k]!==undefined).map(k=>[k,current[k]])) as Partial<Student>;
 const service=await level(scope.student);
 const [versionDocs,reportDocs,resultDocs,knowledge]=await Promise.all([
   db("versions").find(scope,{projection:{plan:1,at:1,inherited:1}}).sort({at:-1}).limit(30).toArray(),
   db("reports").find(scope,{projection:{version:1,key:1,done:1,minutes:1,tests:1,correct:1,wrong:1,mastery:1,at:1,subject:1,topic:1,recorded:1}}).sort({at:-1}).limit(1000).toArray(),
   service>=2?db("results").find(scope,{projection:{title:1,at:1,paper:1,source:1,examDate:1,scoringRule:1,rows:1,correct:1,wrong:1,blank:1,percent:1,rank:1,scaled:1,metadataOrigin:1,stateBasis:1,officialVerification:1,metadataSourceRef:1,metadataAnnotations:1}}).sort({at:-1}).limit(12).toArray():Promise.resolve([]),
   selection.grade!==null&&selection.field!==null?loadSaieKnowledge({grade:selection.grade,field:selection.field,...calendar}).catch(()=>null):Promise.resolve(null),
 ]);
 const versions:Version[]=versionDocs.flatMap(v=>{const p=schema.safeParse(v.plan),date=safeDate(v.at);return p.success&&date?[{_id:String(v._id),plan:p.data,at:date,inherited:v.inherited}]:[];});
 const reports=reportDocs.map(({_id,...r})=>({...r,version:String(r.version??""),at:safeDate(r.at),note:""})) as Report[];
 const exams=resultDocs.map(({_id,paper,at,...r})=>({...r,_id:String(_id),paper:paper?String(paper):undefined,at:safeDate(at)})) as Result[];
 const student=buildSaieStudentProfile({profile,versions,reports,exams:service>=2?exams:undefined,asOf:at});
 const summary={version:student.version,academic:student.academic,capacity:student.capacity,history:{window:student.history.window,totals:student.history.totals},subjects:student.subjects.slice(0,20),examSummary:{status:student.examSummary.status,unavailable:student.examSummary.unavailable,records:student.examSummary.records.length},limitations:student.limitations};
 const exam=service>=2&&exams[0]?analyzeSaieExam({result:exams[0],history:exams.slice(1)}):null;
 res.set("Cache-Control","private, no-store");
 const latestExam=exam?.status==="ready"?{status:exam.status,score:exam.score,actions:exam.actions.slice(0,10),limitations:exam.limitations}:exam;
 const view:SaieContextView={version:"saie-context-v1",mode:"local",calendar,selection,serviceLevel:service,profile:summary,latestExam,knowledge,
  limitations:[...(service<2?["تحلیل توسعه‌یافته آزمون برای سطح اشتراک فعلی در دسترس نیست."]:[]),...(versionDocs.length!==versions.length?["بخشی از نسخه‌های تاریخی معتبر نبود و کنار گذاشته شد."]:[]),...(!knowledge?[selection.grade===null||selection.field===null?"پایه یا رشتهٔ پرونده برای تطبیق پایگاه دانش مشخص نیست.":"پایگاه دانش تکمیلی در دسترس نیست؛ شواهد محلی حفظ شده‌اند."]:[])]};
 res.json(view);
});

export const reviewSaieExam=handle(async(req:Req,res)=>{
 const uid=req.user!.id,record=await access(uid,req.params.sid,"coach");
 await feature(record.student,2);
 if(record.closed===true)throw new ApiError(403,"پرونده بسته است.");
 const body=z.object({resultId:z.string().regex(/^[a-f0-9]{24}$/),signature:z.string().regex(/^[a-f0-9]{1,8}$/),requestExternal:z.boolean().default(false)}).strict().parse(req.body);
 const r=await db("results").findOne({student:record.student,coach:record.coach,_id:oid(body.resultId)},{projection:{_id:1,title:1,at:1,paper:1,source:1,examDate:1,scoringRule:1,rows:1,correct:1,wrong:1,blank:1,percent:1}});
 if(!r)throw new ApiError(404,"کارنامه در دسترس نیست.");
 const result={...r,_id:String(r._id),paper:r.paper?String(r.paper):undefined,at:safeDate(r.at)} as unknown as Result;
 const workspace=buildExamReviewWorkspace(result);
 if(workspace.status!=="ready")throw new ApiError(422,"دادهٔ کارنامه معتبر نیست.");
 if(workspace.signature!==body.signature)throw new ApiError(409,"کارنامه تغییر کرده است؛ دوباره دریافت کن.");
 const reviewed=await createSaieHybridForCase({uid,sid:record.student}).reviewExam({workspace,requestExternal:body.requestExternal});
 res.set("Cache-Control","private, no-store");
 res.json({...reviewed,signature:workspace.signature});
});

const rankingCandidate=z.object({id:z.string().regex(/^P[1-5]$/),action:z.enum(["learn","review","catchup","test","written","diagnostic","timed"]),score:z.number().finite().min(0).max(500),minutes:z.number().int().min(1).max(360).optional(),tests:z.number().int().min(0).max(500).optional(),examErrors:z.number().int().min(0).max(500).optional(),examTotal:z.number().int().min(1).max(500).optional(),tieGroup:z.string().regex(/^T[1-5]$/).optional()}).strict().refine(x=>(x.examErrors===undefined&&x.examTotal===undefined)||(x.examErrors!==undefined&&x.examTotal!==undefined&&x.examErrors<=x.examTotal));
export const rankSaiePlan=handle(async(req:Req,res)=>{
 const uid=req.user!.id,record=await access(uid,req.params.sid,"coach");
 await feature(record.student,2);if(record.closed===true)throw new ApiError(403,"پرونده بسته است.");
 // Temporary candidate IDs and numeric preview are not authoritative evidence.
 // Runtime maps these to its own opaque references and only reorders tie bands.
 const body=z.object({candidates:z.array(rankingCandidate).min(2).max(5),requestExternal:z.boolean().default(false)}).strict().parse(req.body);
 if(new Set(body.candidates.map(x=>x.id)).size!==body.candidates.length)throw new ApiError(422,"شناسه پیشنهاد تکراری است.");
 const result=await createSaieHybridForCase({uid,sid:record.student}).rank(body);
 res.set("Cache-Control","private, no-store");res.json(result);
});
