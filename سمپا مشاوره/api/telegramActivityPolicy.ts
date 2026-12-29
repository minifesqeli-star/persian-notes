import type {TelegramActivityType} from "./telegramActivityProvider";
export type TelegramDeliveryMode="hybrid"|"instant"|"digest";
export type TelegramPolicy={mode:TelegramDeliveryMode;quietStart:number;quietEnd:number};
export const defaultTelegramPolicy:TelegramPolicy={mode:"hybrid",quietStart:22*60,quietEnd:8*60};
const parseMinute=(value:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(value)?Number(value.slice(0,2))*60+Number(value.slice(3)):null;
export function readTelegramPolicy(env:NodeJS.ProcessEnv):TelegramPolicy|null{
 const raw=env.CONSULT_TELEGRAM_DELIVERY_MODE??"hybrid",start=parseMinute(env.CONSULT_TELEGRAM_QUIET_START??"22:00"),end=parseMinute(env.CONSULT_TELEGRAM_QUIET_END??"08:00");
 if(!["hybrid","instant","digest"].includes(raw)||start===null||end===null||start===end)return null;
 return {mode:raw as TelegramDeliveryMode,quietStart:start,quietEnd:end};
}
const gregorian=new Intl.DateTimeFormat("en-US-u-ca-gregory-nu-latn",{timeZone:"Asia/Tehran",calendar:"gregory",numberingSystem:"latn",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
function parts(at:Date){const p=Object.fromEntries(gregorian.formatToParts(at).map(({type,value})=>[type,Number(value)]));return {year:p.year,month:p.month,day:p.day,hour:p.hour,minute:p.minute,second:p.second};}
function asUTC(p:ReturnType<typeof parts>){return Date.UTC(p.year,p.month-1,p.day,p.hour,p.minute,p.second);}
// Calendar days, not +/-24 actual hours. Tehran 21:00 is a non-ambiguous
// wall-clock time; Intl handles historical/future civil timezone offsets.
function closeForDay(at:Date,shift:number){
 const p=parts(at),nominal=Date.UTC(p.year,p.month-1,p.day+shift,21,0,0);let utc=nominal;
 for(let i=0;i<4;i++){const seen=asUTC(parts(new Date(utc))),delta=nominal-seen;if(delta===0)return new Date(utc);utc+=delta;}
 throw Error("Unresolvable Telegram digest wall time");
}
export function digestWindow(at:Date){const p=parts(at),shift=p.hour>=21?1:0;return {from:closeForDay(at,shift-1),to:closeForDay(at,shift)};}
export function quietAt(at:Date,policy:TelegramPolicy){const p=parts(at),minute=p.hour*60+p.minute;return policy.quietStart<policy.quietEnd?minute>=policy.quietStart&&minute<policy.quietEnd:minute>=policy.quietStart||minute<policy.quietEnd;}
const immediate=new Set<TelegramActivityType>(["payment-verified","upgrade-verified","payment-review","upgrade-review"]);
export function telegramRoute(type:TelegramActivityType,policy:TelegramPolicy):"instant"|"digest"{
 return policy.mode==="instant"||policy.mode==="hybrid"&&immediate.has(type)?"instant":"digest";
}
