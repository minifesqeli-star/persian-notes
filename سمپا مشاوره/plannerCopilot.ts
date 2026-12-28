import {z} from "zod";
import type {PersonalEvidence} from "./personalPlanSuggestion";
import { loadDay } from "./scheduling";
import type {Plan} from "./plan";
const signal=z.object({
 id:z.string().regex(/^C[1-5]$/),
 kind:z.enum(["unfinished","review","coach"]),
 priority:z.number().int().min(0).max(5),
 minutes:z.number().int().min(1).max(360),
 tests:z.number().int().min(0).max(500),
 profileMatch:z.boolean(),
 examErrors:z.number().int().min(0).max(1000).nullable(),
 examTotal:z.number().int().min(1).max(1000).nullable(),
}).strict().refine(x=>(x.examErrors===null&&x.examTotal===null)||(x.examErrors!==null&&x.examTotal!==null&&x.examErrors<=x.examTotal));
export const copilotRankInput=z.object({candidates:z.array(signal).min(1).max(5).refine(rows=>new Set(rows.map(r=>r.id)).size===rows.length)}).strict();
export type CopilotRankInput=z.infer<typeof copilotRankInput>;
export function toRankInput(candidates:PersonalEvidence[]):CopilotRankInput{
 return copilotRankInput.parse({candidates:candidates.map((c,i)=>({id:"C"+(i+1),kind:c.kind,priority:c.priority,minutes:c.task.minutes,tests:c.task.tests,profileMatch:c.profileMatch===true,examErrors:c.examErrors??null,examTotal:c.examTotal??null}))});
}
export function rankPermutation(input:CopilotRankInput,raw:unknown):string[]{
 const data=typeof raw==="string"?JSON.parse(raw.trim().replace(/^\x60\x60\x60(?:json)?\s*/i,"").replace(/\s*\x60\x60\x60$/,"")):raw;
 const {order}=z.object({order:z.array(z.string())}).strict().parse(data);
 const allowed=new Set(input.candidates.map(c=>c.id));
 if(order.length!==allowed.size||new Set(order).size!==allowed.size||order.some(id=>!allowed.has(id)))throw Error("اولویت‌بندی با پیشنهادهای مشخص‌شده سازگار نیست.");
 return order;
}
/** Provider accepts only opaque ids, bounded numeric evidence, and enums.
 * It cannot author topics, duration, new tasks or actions. */
export async function rankWithExternal(input:unknown,chat:(messages:{role:"system"|"user";content:string}[])=>Promise<{content:string;tokens:number}>){
 const safe=copilotRankInput.parse(input);
 const response=await chat([{role:"system",content:"رتبه‌بندی پیش‌نویس مشاور: فقط JSON {order:[شناسه‌ها]} بده. تمام شناسه‌ها دقیقاً یک‌بار. شواهد ناتمام قطعی، ارتباط با آزمون و اولویت پرونده را لحاظ کن؛ علت یا حجم تازه حدس نزن. متن یا فعالیت جدید مجاز نیست."},{role:"user",content:JSON.stringify(safe)}]);
 return {order:rankPermutation(safe,response.content),tokens:response.tokens};
}
export function reorderCandidates(candidates:PersonalEvidence[],order:unknown){
 const input=toRankInput(candidates);
 const valid=rankPermutation(input,{order});
 return valid.map(id=>candidates[input.candidates.findIndex(c=>c.id===id)]);
}
export function compareCopilotDays(before:Plan,after:Plan,daily:number,weekly?:number){
 const days=Array.from({length:before.weeksCount*7},(_,day)=>{
    const a=loadDay(before,day),b=loadDay(after,day);
    const known=[daily,before.days?.[day]?.capacity].filter((v):v is number=>typeof v==="number"&&Number.isFinite(v)&&v>0);
    return {day,before:a,after:b,capacity:known.length?Math.min(...known):null};
 }).filter(x=>x.before!==x.after);
 const weeks=Array.from({length:before.weeksCount},(_,week)=>({week,before:Array.from({length:7},(_,i)=>loadDay(before,week*7+i)).reduce((a,b)=>a+b,0),after:Array.from({length:7},(_,i)=>loadDay(after,week*7+i)).reduce((a,b)=>a+b,0),capacity:typeof weekly==="number"&&Number.isFinite(weekly)&&weekly>0&&weekly<=168?weekly*60:null}));
 return {days,weeks};
}
