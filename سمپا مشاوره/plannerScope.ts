import {limit,serial,times,type Plan} from "./plan";
import {loadDay} from "./scheduling";
import {validateLocalPlanSuggestion,type ManualStudyTask} from "./localPlanSuggestion";
import type {Suggestion} from "./suggestions";

export type PlannerScope={kind:"part"|"day"|"week";day:number;part:number};
export const SCOPED_LIMIT=30;
export function calendarScopeWeeks(p:Plan){
 const first=-((serial(p.startDate)+2)%7);
 const groups:{start:number;days:number[];anchor:number}[]=[];
 for(let start=first;start<p.weeksCount*7;start+=7){
   const days=Array.from({length:7},(_,i)=>start+i).filter(d=>d>=0&&d<p.weeksCount*7);
   if(days.length)groups.push({start,days,anchor:days[0]});
 }
 return groups;
}
const calendarWeek=(p:Plan,day:number)=>calendarScopeWeeks(p).find(x=>x.days.includes(day));
/** Choose the current/next eligible date without moving recorded offsets.
 * Expired plans stay expired; selecting their final day is display-only. */
export function preferredPlanningDay(p:Plan,fromDay:number,requested=fromDay){
 const end=p.weeksCount*7;
 const start=Math.max(0,Math.min(end-1,Number.isFinite(fromDay)?Math.trunc(fromDay):0));
 if(Number.isInteger(requested)&&requested>=Math.max(0,fromDay)&&requested<end&&!p.blocked.includes(requested))return requested;
 for(let d=Math.max(0,Math.trunc(fromDay));d<end;d++)if(!p.blocked.includes(d))return d;
 return start;
}
export function normalizedPlanningFromDay(p:Plan,fromDay:number){return Math.max(0,Math.min(p.weeksCount*7,Math.trunc(fromDay)));}
export function scopeDays(p:Plan,s:PlannerScope){
 if(!Number.isInteger(s.day)||s.day<0||s.day>=p.weeksCount*7)return [];
 return s.kind==="week"?calendarWeek(p,s.day)?.days||[]:[s.day];
}
function withinCalendarCap(p:Plan,day:number,minutes:number,weeklyHours:number){
 const group=calendarWeek(p,day);
 if(!group||!Number.isFinite(weeklyHours)||weeklyHours<=0||weeklyHours>168)return true;
 return group.days.reduce((n,d)=>n+loadDay(p,d),0)+minutes<=weeklyHours*60;
}
export function scopeSlots(p:Plan,s:PlannerScope,fromDay:number){
 return scopeDays(p,s).flatMap(day=>{
   if(day<fromDay||p.blocked.includes(day))return [];
   return Array.from({length:limit(p,day)},(_,part)=>({day,part,key:day+"_"+part})).filter(x=>(s.kind!=="part"||x.part===s.part)&&!p.cells[x.key]);
 });
}
export const dayCap=(p:Plan,d:number,fallback:number)=>{
 const valid=[p.days?.[d]?.capacity,fallback].filter((v):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>0&&v<=1440);
 return valid.length?Math.min(...valid):null;
};
/** Readiness distinguishes absent inputs from legitimately closed days. */
export function scopeReadiness(p:Plan,s:PlannerScope,fromDay:number,capacity:number){
 const days=scopeDays(p,s),eligible=days.filter(d=>d>=fromDay&&!p.blocked.includes(d));
 const slots=scopeSlots(p,s,fromDay);
 return {eligible,slots,missingCapacity:eligible.filter(d=>dayCap(p,d,capacity)===null),
  configuredSlots:slots.filter(x=>dayCap(p,x.day,capacity)!==null),
  expired:fromDay>=p.weeksCount*7};
}
export function scopeSnapshot(p:Plan,s:PlannerScope,fromDay:number,capacity:number,preview?:Plan){
 const available=scopeSlots(p,s,fromDay);
 const week=s.kind==="week"?calendarWeek(p,s.day):undefined;
 const displayed=week?Array.from({length:7},(_,i)=>week.start+i):scopeDays(p,s);
 return displayed.map(day=>{
  const outside=day<0||day>=p.weeksCount*7;
  if(outside)return {day,outside:true,blocked:false,past:false,capacity:null,used:0,after:0,slots:[],open:0,added:0};
  const blocked=p.blocked.includes(day),past=day<fromDay,cap=dayCap(p,day,capacity),used=loadDay(p,day),after=preview?loadDay(preview,day):used;
  const slots=Array.from({length:limit(p,day)},(_,part)=>{
   const key=day+"_"+part,c=p.cells[key],proposed=preview?.cells[key];
   const state=c?.locked?"locked":c?.categoryId==="rest"?"rest":c?"existing":proposed?"suggested":blocked||past?"unavailable":available.some(x=>x.key===key)?"open":"unavailable";
   return {key,part,state,subject:proposed?.subject||c?.subject||"",range:times(preview||p,day)[part]?.range||""};
  });
  return {day,outside:false,blocked,past,capacity:cap,used,after,slots,open:slots.filter(x=>x.state==="open").length,added:slots.filter(x=>x.state==="suggested").length};
 });
}
/** Add only to real free slots in the selected scope; never move, overwrite or
 * unlock. Known quantities are supplied by recorded evidence or explicit coach input. */
export function placeScopedTasks(p:Plan,scope:PlannerScope,fromDay:number,tasks:ManualStudyTask[],capacity:number,weeklyHours:number,strategy:"balanced"|"early"="balanced"){
 const items:Suggestion[]=[],indices:number[]=[],unplaced:{index:number;subject:string;topic:string;reason:string}[]=[];
 let draft=p;
 const pool=tasks.slice(0,SCOPED_LIMIT);
 for(const [index,task] of pool.entries()){
   if(scope.kind==="part"&&items.length)break;
   const readiness=scopeReadiness(draft,scope,fromDay,capacity);
   const slots=readiness.configuredSlots.filter(({day})=>{
    const cap=dayCap(draft,day,capacity);return cap!==null&&loadDay(draft,day)+task.minutes<=cap&&withinCalendarCap(draft,day,task.minutes,weeklyHours);
   });
   const usedDays=new Set(items.map(x=>Number(x.key.split("_")[0])));
   slots.sort((a,b)=>strategy==="early"?a.day-b.day||a.part-b.part:(scope.kind==="week"?Number(usedDays.has(a.day))-Number(usedDays.has(b.day)):0)||loadDay(draft,a.day)/(dayCap(draft,a.day,capacity)||1)-loadDay(draft,b.day)/(dayCap(draft,b.day,capacity)||1)||a.day-b.day||a.part-b.part);
   let placed=false;let rejection="";
   for(const slot of slots){
    const suggestion:Suggestion={op:"add",key:slot.key,subject:task.subject.trim(),topic:task.topic.trim(),tests:task.tests,duration:task.minutes};
    try{draft=validateLocalPlanSuggestion(draft,suggestion,capacity,weeklyHours);items.push(suggestion);indices.push(index);placed=true;break;}catch(e){if(!rejection&&e instanceof Error)rejection=e.message;/* never relax constraints */}
   }
   if(!placed)unplaced.push({index,subject:task.subject,topic:task.topic,reason:!readiness.eligible.length?"در محدودهٔ انتخابی روز قابل برنامه‌ریزی وجود ندارد.":!p.parts.length?"ابتدا تعداد و مدت پارت‌ها را مشخص کن.":!readiness.slots.length?"پارت خالی وجود ندارد.":!readiness.configuredSlots.length?"ظرفیت مطالعهٔ روزهای انتخابی ثبت نشده است.":rejection||"ظرفیت کافی برای مدت فعالیت در محدودهٔ انتخابی وجود ندارد."});
 }
 return {items,indices,unplaced,remaining:Math.max(0,tasks.length-items.length-unplaced.length),plan:draft};
}
export function validateScopedPlanBatch(p:Plan,scope:PlannerScope,fromDay:number,items:Suggestion[],capacity:number,weeklyHours:number,fixedStarts?:ReadonlyMap<string,string>){
 if(!items.length||items.length>SCOPED_LIMIT||scope.kind==="part"&&items.length!==1)throw Error("تعداد فعالیت با محدوده انتخابی سازگار نیست.");
 let draft=p;
 for(const item of items){
   if(item.op!=="add"||!scopeSlots(draft,scope,fromDay).some(x=>x.key===item.key))throw Error("یکی از پارت‌ها در محدوده انتخابی آزاد نیست.");
   if(!withinCalendarCap(draft,Number(item.key.split("_")[0]),item.duration,weeklyHours))throw Error("ظرفیت هفتهٔ تقویمی کافی نیست.");
   draft=validateLocalPlanSuggestion(draft,item,capacity,weeklyHours,fixedStarts);
 }
 return draft;
}

export function compareScopedPlan(before:Plan,after:Plan,daily:number,weeklyHours:number){
 const days=Array.from({length:before.weeksCount*7},(_,day)=>({day,before:loadDay(before,day),after:loadDay(after,day),capacity:dayCap(before,day,daily)})).filter(x=>x.before!==x.after);
 const weeks=calendarScopeWeeks(before).map((w,week)=>({week,before:w.days.reduce((n,d)=>n+loadDay(before,d),0),after:w.days.reduce((n,d)=>n+loadDay(after,d),0),capacity:weeklyHours>0&&weeklyHours<=168?weeklyHours*60:null})).filter(x=>x.before!==x.after);
 return {days,weeks};
}
