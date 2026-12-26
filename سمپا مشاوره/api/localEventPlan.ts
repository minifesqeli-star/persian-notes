// Local-only route; same deterministic policy and history functions as the existing advisor route.
import { z } from "zod";
import { db, access, ApiError, handle, Req, line } from "./db";
import { feature } from "./billing";
import { schema,cell } from "../plan";
import { studyDraft } from "../studyPolicy";
import { planningHistory } from "../studyHistory";
import { knowledgeVersion,policyVersion,profileContext } from "../studyKnowledge";
const localRequest=z.object({
  plan:schema,
  scope:z.object({kind:z.enum(["part","day","week"]),day:z.number().int().min(0).max(13),part:z.number().int().min(0).max(13).optional()}),
  level:z.enum(["weak","medium","strong"]),
  finalsOnly:z.boolean().default(false),mode:z.enum(["konkur","hybrid","finals"]).default("hybrid"),testCap:z.number().int().min(0).max(200).multipleOf(5).optional(),
  requests:z.array(z.object({subject:line,topic:line,maxTests:z.number().int().min(0).max(500).multipleOf(5),studyMinutes:z.number().int().min(0).max(360).multipleOf(5),examAnalysis:z.boolean().optional(),activity:z.enum(["learning","review","written"]).optional(),source:line.optional(),deadlineDay:z.number().int().min(0).max(13).optional(),scopeSource:cell.shape.scopeSource,eventScope:cell.shape.eventScope,coachRate:cell.shape.coachRate})).min(1).max(12),
});
export const localEventPlan=handle(async(req:Req,res)=>{
  const record=await access(req.user!.id,req.params.sid,"coach");
  const {student,coach,dailyMinutes}=record;
  if(!coach) throw new ApiError(403,"پرونده مشاور لازم است.");
  await feature(student,2);
  const v=localRequest.parse(req.body);
  if(!v.requests.some(r=>r.eventScope))throw new ApiError(400,"برای این مسیر یک آزمون هدف صریح لازم است.");
  try{
    const profile=profileContext({grade:record.grade,field:record.field,level:record.level,goal:record.goal});
    if(profile.field&&v.requests.some(r=>r.scopeSource&&r.scopeSource.field!==profile.field))throw Error("رشته کتاب با رشته ثبت‌شده پرونده سازگار نیست.");
    const scope={student,coach};
    const stored=await db("versions").find(scope,{projection:{_id:1,plan:1,at:1,inherited:1}}).sort({at:-1}).limit(100).toArray();
    const versions=stored.flatMap(doc=>{const parsed=schema.safeParse(doc.plan);return parsed.success?[{_id:String(doc._id),at:doc.at as Date,plan:parsed.data,inherited:doc.inherited as Record<string,string>|undefined}]:[];});
    const rows=versions.length?await db("reports").find({...scope,version:{$in:versions.map(x=>x._id)}},{projection:{_id:0,version:1,key:1,at:1,recorded:1,subject:1,topic:1,done:1,minutes:1,tests:1,correct:1,wrong:1}}).sort({at:-1}).limit(1000).toArray():[];
    const reports=rows.map(r=>({version:String(r.version),key:String(r.key),at:r.at as Date,recorded:r.recorded as Date|undefined,subject:typeof r.subject==="string"?r.subject:"",topic:typeof r.topic==="string"?r.topic:"",done:r.done as boolean,minutes:r.minutes as number,tests:r.tests as number,correct:r.correct as number|null|undefined,wrong:r.wrong as number|null|undefined}));
    const hints=planningHistory(v.requests,versions,reports);
    const draft=studyDraft(v.plan,v.requests.map((r,i)=>({...r,historyPriority:hints[i]?.status==="unfinished"?2:0})),v.scope,v.level,dailyMinutes??0,{finalsOnly:v.finalsOnly,mode:v.mode,testCap:v.testCap});
    res.json({...draft,context:{profile,hints,legacyExamCount:await db("results").countDocuments(scope),knowledgeVersion,policyVersion,historyLimit:"7 کامل گذشته؛ حداکثر ۱۰۰ نسخه و ۱۰۰۰ گزارش، نتیجه غایب نامعلوم است."}});
  }catch(e){throw new ApiError(422,(e as Error).message);}
});
