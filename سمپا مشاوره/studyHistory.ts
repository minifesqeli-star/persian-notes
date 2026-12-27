import jalali from "jalaali-js";
import { Plan,serial,sessions,times,today } from "./plan";
import { subjectKey, StudyRequest } from "./studyPolicy";
import { scopeLabel } from "./studyKnowledge";
type HistoryVersion={_id:string;at:Date|string;plan:Plan;inherited?:Record<string,string>};
type HistoryReport={version:string;key:string;at:Date|string;recorded?:Date|string;subject:string;topic:string;done:boolean;minutes:number;tests:number;correct?:number|null;wrong?:number|null};
const ms=(s:Date|string)=>s instanceof Date?s.getTime():typeof s==="string"?Date.parse(s):NaN;
const norm=(s:string|undefined)=>(typeof s==="string"?s:"").trim().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/\s+/g," ").replace(/\u200c/g," ");
const midnight=(day:number)=>{const g=jalali.d2g(day);return Date.UTC(g.gy,g.gm-1,g.gd)-210*60000;};
type Task=ReturnType<typeof sessions>[number];
type Candidate={date:number;version:HistoryVersion;task:Task};
function signature(t:Task,date:number) {
 return JSON.stringify([date,subjectKey(t.subject),norm(t.topic),norm(t.source),t.duration,t.categoryId,t.tests,norm(t.testsRange),norm(t.exercise),norm(t.grade),norm(t.chapter),norm(t.pages),t.scopeSource??null,t.eventScope??null]);
}
function validReport(r:HistoryReport,t:Task,date:number,now:number) {
 return typeof r.subject==="string"&&typeof r.topic==="string"&&subjectKey(r.subject)===subjectKey(t.subject)&&norm(r.topic)===norm(t.topic)&&typeof r.done==="boolean"&&
  Number.isInteger(r.minutes)&&r.minutes>=0&&r.minutes<=1440&&Number.isInteger(r.tests)&&r.tests>=0&&r.tests<=9999&&
  (r.correct==null||Number.isInteger(r.correct)&&r.correct>=0)&&(r.wrong==null||Number.isInteger(r.wrong)&&r.wrong>=0)&&
  (r.correct??0)+(r.wrong??0)<=r.tests&&Number.isFinite(ms(r.at))&&ms(r.at)>=midnight(date)&&ms(r.at)<=now&&
  (!r.recorded||Number.isFinite(ms(r.recorded))&&ms(r.recorded)>=midnight(date)&&ms(r.recorded)<=now);
}
export type HistoryHint={subject:string;topic:string;status:"unfinished"|"completed"|"unknown"|"no-match";priorMinutes?:number;priorTests?:number;remainingMinutes?:number;remainingTests?:number;date?:number;matched:number;reason:string};
// A report is an observation of work, not a mastery claim. Unknown ≠ zero.
export function planningHistory(requests:StudyRequest[],versions:HistoryVersion[],reports:HistoryReport[],asOf=today(),now=Date.now()) {
 const end=serial(asOf),start=end-7;
 const valid=versions.filter(v=>Number.isFinite(ms(v.at))&&ms(v.at)<midnight(end)).sort((a,b)=>ms(b.at)-ms(a.at));
 const byId=new Map(valid.map(v=>[String(v._id),v]));
 const planned=new Map<string,Candidate[]>();
 for(const v of valid){
   for(const t of sessions(v.plan)){
     if(["rest","exam_time","exam_analysis"].includes(t.categoryId)||!t.subject||!t.topic)continue;
     const day=serial(v.plan.startDate)+t.day;
     if(day<start||day>=end)continue;
     const slot=times(v.plan,t.day)[t.part];
     if(!slot)continue;
     // Floating task has no trustworthy hour; reject same-day version ambiguity.
     const effective=midnight(day)+(slot.start<0?0:slot.start*60000);
     const newest=valid.find(x=>ms(x.at)<=effective);
     if(!newest||String(newest._id)!==String(v._id))continue;
     const key=day+"_"+t.key;
     planned.set(key,[...(planned.get(key)??[]),{date:day,version:v,task:t}]);
   }
 }
 const observations=[...planned.values()].map(group=>{
   const signatures=new Set(group.map(x=>signature(x.task,x.date)));
   const c=group[0]; const {date,task:t,version:v}=c;
   if(signatures.size!==1)return {...c,status:"unknown" as const};
   const ids=new Set([String(v._id)]);
   const inherited=v.inherited?.[t.key];
   if(inherited){
     const prior=byId.get(String(inherited));
     const old=prior&&sessions(prior.plan).find(x=>x.key===t.key);
     if(old&&prior&&serial(prior.plan.startDate)+old.day===date&&signature(old,date)===signature(t,date))ids.add(String(inherited));
   }
   const matching=reports.filter(r=>ids.has(String(r.version))&&r.key===t.key);
   const qualified=matching.filter(r=>validReport(r,t,date,now));
   if(!matching.length||qualified.length!==matching.length||new Set(qualified.map(r=>JSON.stringify([r.done,r.minutes,r.tests,r.correct??null,r.wrong??null]))).size!==1)return {...c,status:"unknown" as const};
   const r=qualified[0];
   return {...c,status:r.done?"completed" as const:"unfinished" as const,minutes:r.minutes,tests:r.tests,remainingMinutes:Math.max(0,t.duration-r.minutes),remainingTests:Math.max(0,t.tests-r.tests)};
 });
 return requests.map(raw=>{
   const r={...raw,source:raw.scopeSource?scopeLabel(raw.scopeSource):raw.source};
   const found=observations.filter(o=>subjectKey(o.task.subject)===subjectKey(r.subject)&&norm(o.task.topic)===norm(r.topic)&&!!norm(r.source)&&norm(o.task.source)===norm(r.source)&&
     JSON.stringify(o.task.scopeSource??null)===JSON.stringify(r.scopeSource??null)&&JSON.stringify(o.task.eventScope??null)===JSON.stringify(r.eventScope??null)).sort((a,b)=>b.date-a.date);
   const recent=found[0];
   const base={subject:r.subject,topic:r.topic,matched:found.length};
   if(!norm(r.source))return {...base,status:"unknown",reason:"منبع مشخص نیست؛ برای اولویت‌بندی خودکار استفاده نشده."} as HistoryHint;
   if(!recent)return {...base,status:"no-match",reason:"سابقه همسان و قابل تطبیق یافت نشد."} as HistoryHint;
   if(recent.status==="unknown"||found.some(o=>o!==recent&&o.date===recent.date&&(o.status!==recent.status||signature(o.task,o.date)!==signature(recent.task,recent.date)||("minutes" in o&&"minutes" in recent&&(o.minutes!==recent.minutes||o.tests!==recent.tests)))))return {...base,status:"unknown",date:recent.date,reason:"گزارش معتبر یا هویت تاریخی یکتا در دسترس نیست؛ نتیجه‌گیری نشده است."} as HistoryHint;
   return {...base,status:recent.status,priorMinutes:recent.minutes,priorTests:recent.tests,remainingMinutes:recent.remainingMinutes,remainingTests:recent.remainingTests,date:recent.date,reason:recent.status==="unfinished"?"گزارش صریح کار ناتمام در همین مبحث؛ اولویت بررسی بیشتر، نه تغییر خودکار حجم.":"گزارش پایان فعالیت؛ نشانه تسلط قطعی نیست."} as HistoryHint;
 });
}
