import { serial, tasksFor, today, when, type Plan } from "./plan";
import type { RecordData, Report, Student, Version } from "./src/types";
import { reportFor } from "./revisions";
import { validPriorReport } from "./planningHistoryEvidence";
import { localPlanSuggestion, validateLocalPlanSuggestion, type ManualStudyTask } from "./localPlanSuggestion";
import type { Suggestion } from "./suggestions";
import type { Result } from "./academic";
import { analyzeExamEvidence } from "./examEvidence";

export const personalLimit = 5;
const normalize=(x:string)=>x.trim().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c]+/g," ");
const sig=(s:string,t:string)=>normalize(s)+"|"+normalize(t);
const integer=(n:unknown,max:number):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=0&&n<=max;
const exactTests=(s:string)=>/^\d+$/.test(s.replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).trim());
export function historyWindow(p:Plan,now=today()){
 const fromDay=Math.max(0,serial(now)-serial(p.startDate));
 const anchor=Math.min(serial(now),serial(p.startDate)+Math.min(fromDay,p.weeksCount*7));
 return {fromDay,first:anchor-7,anchor};
}
export function historyIds(p:Plan,versions:Version[],now=today()){
 const { first }=historyWindow(p,now);
 return [...new Set(Array.from({length:7},(_,i)=>versions.find(v=>{
   if(!v.plan?.startDate)return false;
   const d=first+i-serial(v.plan.startDate);
   return d>=0&&d<7*v.plan.weeksCount;
 })?._id).filter((id):id is string=>!!id))];
}
export type PersonalEvidence={
 id:string;subject:string;topic:string;kind:"unfinished"|"review"|"coach";
 task:ManualStudyTask;source:string;reason:string;date:string;priority:number;profileMatch?:boolean;examErrors?:number;examTotal?:number;
};
export type PersonalMissing={subject:string;topic:string;reason:string;actionable?:boolean;source?:string};
export type PersonalContext={candidates:PersonalEvidence[];missing:PersonalMissing[];covered:number;reported:number;unreported:number;unfinished:number;done:number;fromDay:number;plannedMinutes:number;actualMinutes:number;profileWeak:number;examMatches:number;examReview:number};
type PriorTask=ReturnType<typeof tasksFor>[number];
type Row={t:PriorTask;r:Report|undefined;v:Version;index:number};
export function buildPersonalContext(p:Plan,profile:Student,history:Version[],reports:Report[],now=today(),exams:Result[]=[],maxCandidates=personalLimit):PersonalContext{
 const {first,fromDay}=historyWindow(p,now);
 const rows:Row[]=[];let covered=0;
 for(let i=0;i<7;i++){
   const v=history.find(v=>{const d=first+i-serial(v.plan.startDate);return d>=0&&d<7*v.plan.weeksCount});
   if(!v)continue;
   covered++;
   const d=first+i-serial(v.plan.startDate);
   for(const t of tasksFor(v.plan).filter(t=>t.day===d&&t.categoryId!=="rest"))
     rows.push({t,r:reportFor(reports,v,t.key),v,index:i});
 }
 const weak=(profile.subjects||[]).filter(s=>s.subject.trim()&&((s.weak||'').trim()||["شروع نکرده‌ام","نیاز به تمرین"].includes(s.rating)));
 const missing:PersonalMissing[]=[];const candidates:PersonalEvidence[]=[];
 const newest=[...exams].sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0];
 const assessed=newest?analyzeExamEvidence(newest):undefined;
 const examTopics=assessed?.status==="ready"?assessed.topics.filter(t=>t.wrong+t.blank>0):[];
 const verifiedTopics=examTopics.filter(t=>!t.sampleSmall);
 let examMatches=0;
 const existing=new Set(tasksFor(p).map(t=>sig(t.subject,t.topic.replace(/^مرور · /,""))));
 let reported=0,unreported=0,done=0,unfinished=0,plannedMinutes=0,actualMinutes=0;
 const latest=new Map<string,Row>();
 for(const row of rows){
   const {t,r}=row;plannedMinutes+=t.duration;
   if(t.part>=0&&t.subject.trim()&&t.topic.trim())latest.set(sig(t.subject,t.topic),row);
   if(!validPriorReport(r)){unreported++;continue;}
   reported++; actualMinutes+=r.minutes;
   if(r.done)done++;else unfinished++;
 }
 for(const [key,row] of latest){
   const {t,r,v}=row;if(!r||!validPriorReport(r)||existing.has(key))continue;
   const match=weak.find(s=>normalize(s.subject)===normalize(t.subject));
   const date=when(v.plan.startDate,t.day).caption;
   const exam=verifiedTopics.find(x=>sig(x.subject,x.topic)===key);
   const examReason=exam?" آخرین آزمون: "+exam.wrong+" غلط / "+exam.blank+" نزده از "+exam.total+" سؤال؛ در اولویت قرار گرفت.":"";
   if(!integer(r.minutes,1440)||!integer(r.tests,500)||!integer(t.tests,500)||(!exactTests(t.testCount)&&(t.tests>0||v.plan.categories.some(c=>c.id===t.categoryId&&c.hasTest)))){
      missing.push({subject:t.subject,topic:t.topic,reason:"زمان یا تعداد تست گزارش معتبر نیست؛ با مشاور بررسی شود."});continue;
   }
   const source=date+" · برنامه و گزارش ثبت‌شده · "+(r.done?"انجام‌شده":"ناتمام");
   const common={id:v._id+":"+t.key,subject:t.subject,topic:t.topic,date,source,profileMatch:!!match,examErrors:exam?exam.wrong+exam.blank:undefined,examTotal:exam?.total};
   if(!r.done){
      const minutes=t.duration-r.minutes,tests=Math.max(0,t.tests-r.tests);
      if(!integer(minutes,360)||minutes===0||r.tests>t.tests){
        missing.push({subject:t.subject,topic:t.topic,reason:"فعالیت ناتمام است اما زمان باقی‌مانده قابل اتکا نیست؛ مدت را مشاور تعیین کند.",actionable:true,source:date+" · ناتمام گزارش‌شده"});continue;
      }
      candidates.push({...common,kind:"unfinished",priority:exam?0:match?1:2,task:{subject:t.subject,topic:t.topic.slice(0,300),minutes,tests},reason:"برنامه "+t.duration+" دقیقه / "+t.tests+" تست؛ گزارش "+r.minutes+" دقیقه / "+r.tests+" تست. فقط باقیمانده پیشنهاد شده."+(match?" درس در نقاط ضعف پرونده هم ثبت شده.":"")+examReason});
   }else if(r.minutes>0&&r.minutes<=360){
      candidates.push({...common,kind:"review",priority:exam?1:match?3:4,task:{subject:t.subject,topic:("مرور · "+t.topic).slice(0,300),minutes:r.minutes,tests:r.tests},reason:"مرور مبحث انجام‌شده با زمان و تعداد تست ثبت‌شده در گزارش؛ مدت پیشنهادی برآورد اولیه است."+(match?" این درس در اولویت پرونده قرار دارد.":"")+examReason});
   }
   if(exam&&candidates.some(c=>c.id===common.id))examMatches++;
 }
 if(newest&&assessed?.status==="unavailable")missing.push({subject:"آزمون اخیر",topic:"شواهد سؤال‌به‌سؤال",reason:"نتیجه فاقد ردیف معتبر یا سازگار است؛ پیشنهاد موضوعی ساخته نشد."});
 for(const topic of examTopics){
   if(topic.sampleSmall)missing.push({subject:topic.subject,topic:topic.topic,reason:"نمونه آزمون کمتر از پنج سؤال است؛ فقط بررسی شواهد بیشتر، نه نتیجه‌گیری درباره تسلط.",actionable:!existing.has(sig(topic.subject,topic.topic)),source:"آزمون اخیر · نمونه کم؛ بررسی بیشتر"});
   else if(!candidates.some(c=>sig(c.subject,c.topic)===sig(topic.subject,topic.topic))&&!existing.has(sig(topic.subject,topic.topic)))missing.push({subject:topic.subject,topic:topic.topic,reason:"آزمون نیاز به بررسی نشان می‌دهد اما گزارش زمان و حجم برای این مبحث وجود ندارد؛ مشاور باید حجم را تعیین کند.",actionable:true,source:"آزمون اخیر · غلط یا نزده"});
 }
 for(const s of weak){
   if(!candidates.some(c=>normalize(c.subject)===normalize(s.subject))&&!tasksFor(p).some(t=>normalize(t.subject)===normalize(s.subject)))
      missing.push({subject:s.subject,topic:(s.weak||"").trim()||"نیاز به تعیین مبحث",reason:"نقطه ضعف پرونده ثبت شده، اما زمان یا فعالیت هم‌خوان گزارش نشده؛ مشاور باید حجم را تعیین کند.",actionable:!!(s.weak||"").trim(),source:"پروفایل دانش‌آموز · نقطه ضعف ثبت‌شده"});
 }
 const uniqueMissing=[...new Map(missing.map(x=>[sig(x.subject,x.topic),x])).values()];
 return {candidates:candidates.reverse().sort((a,b)=>a.priority-b.priority).slice(0,Math.max(1,Math.min(30,maxCandidates))),missing:uniqueMissing.slice(0,10),covered,reported,unreported,unfinished,done,fromDay,plannedMinutes,actualMinutes,profileWeak:weak.length,examMatches,examReview:examTopics.length};
}
export function placePersonalContext(p:Plan,context:PersonalContext,capacity:number,weeklyHours?:number,strategy:"balanced"|"early"="balanced"){
 let draft=p;
 const items:Suggestion[]=[], evidence:PersonalEvidence[]=[],unplaced:{index:number;subject:string;topic:string;reason?:string}[]=[];
 for(const [index,c] of context.candidates.entries()){
   let item:Suggestion|null=null;
   try{item=localPlanSuggestion(draft,c.task,capacity,context.fromDay,weeklyHours,strategy);}catch{/* missing capacity or no eligible days */}
   if(!item){unplaced.push({index,subject:c.subject,topic:c.topic,reason:"ظرفیت روز/هفته یا پارت آزاد در روزهای باقی‌مانده کافی نیست."});continue;}
   draft=validateLocalPlanSuggestion(draft,item,capacity,weeklyHours);
   items.push(item);evidence.push(c);
 }
 return {items,evidence,unplaced};
}
