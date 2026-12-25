import {limit,sessions,times,type Plan} from "./plan";
import {loadDay} from "./scheduling";
import {validateLocalPlanSuggestion,type ManualStudyTask} from "./localPlanSuggestion";
import type {Suggestion} from "./suggestions";

export type PlannerScope={kind:"part"|"day"|"week";day:number;part:number};
export const SCOPED_LIMIT=30;
export function scopeDays(p:Plan,s:PlannerScope){
 if(!Number.isInteger(s.day)||s.day<0||s.day>=p.weeksCount*7)return [];
 const day=s.day;
 return s.kind==="week"?Array.from({length:7},(_,i)=>Math.floor(day/7)*7+i):[day];
}
export function scopeSlots(p:Plan,s:PlannerScope,fromDay:number){
 return scopeDays(p,s).flatMap(day=>{
   if(day<fromDay||p.blocked.includes(day))return [];
   return Array.from({length:limit(p,day)},(_,part)=>({day,part,key:day+"_"+part})).filter(x=>(s.kind!=="part"||x.part===s.part)&&!p.cells[x.key]);
 });
}
const dayCap=(p:Plan,d:number,fallback:number)=>{
 const valid=[p.days?.[d]?.capacity,fallback].filter((v):v is number=>typeof v==="number"&&Number.isInteger(v)&&v>0&&v<=1440);
 return valid.length?Math.min(...valid):null;
};
export function scopeSnapshot(p:Plan,s:PlannerScope,fromDay:number,capacity:number,preview?:Plan){
 const available=scopeSlots(p,s,fromDay);
 return scopeDays(p,s).map(day=>{
  const blocked=p.blocked.includes(day),past=day<fromDay,cap=dayCap(p,day,capacity),used=loadDay(p,day),after=preview?loadDay(preview,day):used;
  const slots=Array.from({length:limit(p,day)},(_,part)=>{
   const key=day+"_"+part,c=p.cells[key],proposed=preview?.cells[key];
   const state=c?.locked?"locked":c?.categoryId==="rest"?"rest":c?"existing":proposed?"suggested":blocked||past?"unavailable":available.some(x=>x.key===key)?"open":"unavailable";
   return {key,part,state,subject:proposed?.subject||c?.subject||"",range:times(preview||p,day)[part]?.range||""};
  });
  return {day,blocked,past,capacity:cap,used,after,slots,open:slots.filter(x=>x.state==="open").length,added:slots.filter(x=>x.state==="suggested").length};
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
   const slots=scopeSlots(draft,scope,fromDay).filter(({day})=>{
    const cap=dayCap(draft,day,capacity);return cap!==null&&loadDay(draft,day)+task.minutes<=cap;
   });
   slots.sort((a,b)=>strategy==="early"?a.day-b.day||a.part-b.part:loadDay(draft,a.day)/(dayCap(draft,a.day,capacity)||1)-loadDay(draft,b.day)/(dayCap(draft,b.day,capacity)||1)||a.day-b.day||a.part-b.part);
   let placed=false;
   for(const slot of slots){
    const suggestion:Suggestion={op:"add",key:slot.key,subject:task.subject.trim(),topic:task.topic.trim(),tests:task.tests,duration:task.minutes};
    try{draft=validateLocalPlanSuggestion(draft,suggestion,capacity,weeklyHours);items.push(suggestion);indices.push(index);placed=true;break;}catch{/* never relax constraints */}
   }
   if(!placed)unplaced.push({index,subject:task.subject,topic:task.topic,reason:"پارت آزاد، زمان بدون تداخل یا ظرفیت کافی در محدوده انتخابی پیدا نشد."});
 }
 return {items,indices,unplaced,remaining:Math.max(0,tasks.length-items.length-unplaced.length),plan:draft};
}
export function validateScopedPlanBatch(p:Plan,scope:PlannerScope,fromDay:number,items:Suggestion[],capacity:number,weeklyHours:number){
 if(!items.length||items.length>SCOPED_LIMIT||scope.kind==="part"&&items.length!==1)throw Error("تعداد فعالیت با محدوده انتخابی سازگار نیست.");
 let draft=p;
 for(const item of items){
   if(item.op!=="add"||!scopeSlots(draft,scope,fromDay).some(x=>x.key===item.key))throw Error("یکی از پارت‌ها در محدوده انتخابی آزاد نیست.");
   draft=validateLocalPlanSuggestion(draft,item,capacity,weeklyHours);
 }
 return draft;
}
