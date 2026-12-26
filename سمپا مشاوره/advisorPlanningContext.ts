import { dayString, schema, sessions, when, type Plan } from "./plan";
import { loadDay } from "./scheduling";
import { propose, type Suggestion } from "./suggestions";
export const PLANNING_AI_CONTEXT_VERSION="planning-history-v1";
export function consultAiAvailability(eligible:boolean,consented:boolean,version:unknown){
  const available=eligible&&consented;
  return {eligible,consented,available,examAvailable:available,
    planningAvailable:available&&version===PLANNING_AI_CONTEXT_VERSION,
    planningConsentRequired:available&&version!==PLANNING_AI_CONTEXT_VERSION};
}
const positive=(v:unknown,maximum:number)=>typeof v==="number"&&Number.isFinite(v)&&v>0&&v<=maximum?v:null;
export function planningCapacity(value:{weekly?:unknown;dailyMinutes?:unknown}){
  return {weeklyHours:positive(value.weekly,168),dailyMinutes:positive(value.dailyMinutes,1440)};
}
const educationalText=(v:string)=>v.trim().length>0&&!/https?:|@|[+]?\d[\d\s-]{8,}/.test(v)?v.trim().slice(0,140):"";
export function approvedLessonHistory(versions:unknown[]){
  // Leave raw metadata (including names, notes, identifiers, links and attachments) behind.
  return versions.slice(0,3).flatMap(v=>{
    if(!v||typeof v!=="object")return [];
    const raw=(v as {plan?:unknown}).plan;
    const parsed=schema.safeParse(raw);if(!parsed.success)return [];
    const p=parsed.data;
    const lessons=sessions(p).slice(0,35).map(s=>({
      date:dayString(when(p.startDate,s.day)),part:s.part,subject:educationalText(s.subject),topic:educationalText(s.topic),duration:s.duration,tests:s.tests,
    })).filter(r=>r.subject&&r.topic);
    return [{startDate:dayString(p.startDate),lessons}];
  });
}
export function enforcePlanningCapacity(original:Plan,next:Plan,capacity:ReturnType<typeof planningCapacity>){
  for(let week=0;week<original.weeksCount;week++){
    let prior=0,proposed=0;
    for(let d=week*7;d<(week+1)*7;d++){
      const before=loadDay(original,d),after=loadDay(next,d);
      const limits=[capacity.dailyMinutes,original.days?.[d]?.capacity].filter((v):v is number=>typeof v==="number"&&v>0);
      if(limits.length&&after>Math.max(before,Math.min(...limits)))throw Error("ظرفیت ثبت‌شدهٔ روز کافی نیست.");
      prior+=before;proposed+=after;
    }
    if(capacity.weeklyHours!==null&&proposed>Math.max(prior,capacity.weeklyHours*60))throw Error("ظرفیت ثبت‌شدهٔ هفته کافی نیست.");
  }
  return next;
}
export function validateExternalRevision(plan:Plan,items:Suggestion[],capacity:ReturnType<typeof planningCapacity>){
  for(const item of items){
    const c=plan.cells[item.key];
    if(item.op!=="add"&&(c?.locked||c?.chain||c?.reviewOf||c?.priority==="ضروری"))throw Error("پارت محافظت‌شده تغییر نمی‌کند.");
  }
  const next=propose(plan,items,capacity.dailyMinutes||1440);
  enforcePlanningCapacity(plan,next,capacity);
  return items;
}
