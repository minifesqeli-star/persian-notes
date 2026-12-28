import type {StrategicTopic,StrategicPlanningInput} from "./saie/strategicPlanning";
import {serial,today} from "./plan";
import type {SaieKnowledgeSnapshot} from "./api/saie/knowledgeStore";

const norm=(s:unknown)=>typeof s==="string"?s.trim().replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c]+/g," "):"";
const key=(subject:unknown,title:unknown)=>norm(subject)+"|"+norm(title).replace(/^مرور\s*[·:–-]\s*/,"");
const verified=(row:any)=>row?.status==="verified"&&Array.isArray(row.sourceIds)&&row.sourceIds.some((id:unknown)=>typeof id==="string"&&id.length>0);
const idText=(x:any)=>typeof x==="string"?x:typeof x?.version==="string"?x.version:typeof x?.id==="string"?x.id:"";
const providerLabel=(v:string)=>({kanoon:"قلم‌چی",maz:"ماز",national:"آزمون ملی"} as Record<string,string>)[v]||v;
const sources=(a:string[])=>a.filter(s=>typeof s==="string"&&s.trim()).join("، ").slice(0,160);
const isoSerial=(s:unknown)=>{if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;const d=new Date(s+"T12:00:00Z");return Number.isFinite(d.valueOf())&&d.toISOString().slice(0,10)===s?serial(today(d)):null;};
type Snapshot=SaieKnowledgeSnapshot;
type Topic=Snapshot["topics"][number];
type Exam=Snapshot["exams"][number];
/** Exact, source-bound enrichment of existing candidate evidence. This never
 * treats a curriculum listing, draft, missing exam date or fuzzy title as a
 * current obligation. Only an approved mapped exam scope can introduce a
 * candidate; absent effort remains explicitly unplaced. */
export function enrichSaieTopics({personal,knowledge,targetDay}:{personal:StrategicTopic[];knowledge:Snapshot|null|undefined;targetDay?:number}):{topics:StrategicTopic[];phase?:StrategicPlanningInput["phase"];phaseTitle?:string;config?:StrategicPlanningInput["config"];gaps:string[];nextExam?:{provider:string;date:string;jalaliDate?:string|null}}{
 if(!knowledge)return {topics:personal,gaps:["تقویم و ساختار تأییدشده بارگیری نشده‌اند؛ شواهد ثبت‌شده حفظ می‌شوند."]};
 const curriculumVersion=idText(knowledge.versions?.curriculum),calendarVersion=idText(knowledge.versions?.calendar),gaps:string[]=[];
 const approved=(knowledge.topics||[]).filter(x=>curriculumVersion&&verified(x)),byId=new Map(approved.map(x=>[x.id,x]));
 const groups=new Map<string,Topic[]>();
 for(const t of approved){const k=key(t.subject,t.title);groups.set(k,[...(groups.get(k)||[]),t]);}
 const day=isoSerial(knowledge.asOf);
 const exams=(knowledge.exams||[]).filter(e=>calendarVersion&&Array.isArray(e.sourceIds)&&e.sourceIds.length&&day!==null&&isoSerial(e.date)!==null&&(isoSerial(e.date) as number)>=day).sort((a,b)=>a.date.localeCompare(b.date));
 const scoped=new Map<string,{exam:Exam;kind:string}>();
 for(const exam of exams){
  for(const scope of exam.scope||[]){
   if(scope.scopeStatus!=="verified"||!Array.isArray(scope.topicIds))continue;
   for(const id of scope.topicIds)if(byId.has(id)&&!scoped.has(id))scoped.set(id,{exam,kind:String(scope.kind)});
  }
 }
 function extend(candidate:StrategicTopic,t:Topic){
   const dep=(knowledge!.dependencies||[]).filter(d=>verified(d)&&d.toTopicId===t.id&&byId.has(d.fromTopicId));
   const required=dep.filter(d=>d.kind==="required"&&!d.inferred).map(d=>d.fromTopicId);
   const recommended=dep.filter(d=>d.kind!=="required"||d.inferred).map(d=>d.fromTopicId);
   const deadline=scoped.get(t.id);
   return {...candidate,topicId:t.id,grade:t.grade,field:knowledge!.field,required,recommended,...(deadline?{deadlineDay:isoSerial(deadline.exam.date)!-1,deadlineSource:(providerLabel(String(deadline.exam.provider))+" · "+deadline.exam.date+" · "+sources(deadline.exam.sourceIds)).slice(0,240)}:{})};
 }
 const mapped=new Set<string>();
 const topics:StrategicTopic[]=personal.map(p=>{const matches=groups.get(key(p.subject,p.topic))||[];if(matches.length!==1)return p;const t=matches[0];mapped.add(t.id);return extend(p,t);});
 for(const [id,entry] of scoped){
   if(mapped.has(id))continue;
   const t=byId.get(id)!;
   // Scope type and effort must be explicit; unspecified scope becomes a
   // diagnostic decision for the coach, not an automatic lesson.
   const kind=norm(entry.kind);
   const action:StrategicTopic["action"]=kind==="new"?"learn":kind==="review"?"review":"diagnostic";
   const minutes=t.estimatedMinutes;
   const effort=action!=="diagnostic"&&typeof minutes==="number"&&Number.isInteger(minutes)&&minutes>0&&minutes<=360?{minutes,tests:0,source:"verified" as const,ref:sources(t.sourceIds)}:undefined;
   topics.push(extend({id:"calendar:"+id,subject:t.subject,topic:t.title,action,source:{kind:"verified",ref:("ساختار کتاب تأییدشده · "+sources(t.sourceIds)).slice(0,240),version:curriculumVersion},effort},t));
 }
 if(!approved.length)gaps.push("فهرست موضوعی نسخه‌دارِ تأییدشده برای این پرونده موجود نیست.");
 if(!exams.length)gaps.push("تاریخ آزمون آزمایشیِ تأییدشده برای این بازه موجود نیست.");
 else if(!scoped.size)gaps.push("تاریخ آزمون موجود است؛ بودجه‌بندی موضوعی آن تأیید نشده.");
 const first=exams[0],phaseVersion=idText(knowledge.versions?.phases),phase=knowledge.phase;
 const actions=phase?.priorityActivityTypes?.filter(x=>["learn","review","catchup","test","written","diagnostic","timed"].includes(String(x))).map(x=>x as StrategicTopic["action"])||[];
 const phaseStart=isoSerial(phase?.startDate),phaseEnd=isoSerial(phase?.endDate),target=targetDay??day;
 const phaseBound=phase&&phaseVersion&&phaseStart!==null&&phaseEnd!==null&&target!==null&&target>=phaseStart&&target<=phaseEnd&&Array.isArray(phase.sourceIds)&&phase.sourceIds.length&&actions.length?{id:phase.id,source:sources(phase.sourceIds),version:phaseVersion,priorityActivityTypes:actions}:undefined;
 if(!phaseBound)gaps.push("فاز تقویمی جاری مستقل تأیید نشده؛ مدل آن را حدس نمی‌زند.");
 if(topics.length>60)gaps.push("فهرست موضوعی طولانی است؛ ۶۰ گزینهٔ نخستِ دارای منشأ برای این پیش‌نمایش بررسی می‌شوند.");
 return {topics:topics.slice(0,60),gaps,phase:phaseBound,phaseTitle:phaseBound?phase!.titleFa:undefined,config:knowledge.planningPolicy||undefined,nextExam:first?{provider:providerLabel(String(first.provider)),date:first.date,jalaliDate:first.jalaliDate}:undefined};
}
