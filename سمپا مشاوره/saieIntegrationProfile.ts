/** Shared normalization for existing free-text profile fields. Never infer missing grade, field, level or goal. */
export type SaieGrade=10|11|12|"graduate";
export type SaieField="experimental"|"math"|"humanities";
export type SaieLevel="weak"|"average"|"strong"|"unknown";
export type SaieGoal="konkur"|"finals"|"balanced";
const normalize=(v:unknown)=>typeof v==="string"?v.trim().replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).replace(/[٠-٩]/g,c=>String("٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/[\s\u200c\u200f]+/g," "):"";
export function saieProfileSelection(p:{grade?:unknown;level?:unknown;goal?:unknown}){
 const g=normalize(p.grade),level=normalize(p.level),goal=normalize(p.goal);
 const grades:SaieGrade[]=[];
 if(/(?:^|\s)(?:دهم|10)(?:\s|$)/.test(g))grades.push(10);
 if(/(?:^|\s)(?:یازدهم|11)(?:\s|$)/.test(g))grades.push(11);
 if(/(?:^|\s)(?:دوازدهم|12)(?:\s|$)/.test(g))grades.push(12);
 if(/فارغ التحصیل|فارغ التحصيل|پشت کنکور/.test(g))grades.push("graduate");
 const fields:SaieField[]=[];
 if(/(?:^|\s)تجربی(?:\s|$)/.test(g))fields.push("experimental");
 if(/(?:^|\s)ریاضی(?:\s|$)/.test(g))fields.push("math");
 if(/(?:^|\s)انسانی(?:\s|$)/.test(g))fields.push("humanities");
 const l:SaieLevel=level==="ضعیف"?"weak":level==="متوسط"?"average":level==="قوی"?"strong":"unknown";
 const konkurs=/کنکور/.test(goal),finals=/نهایی/.test(goal);
 // Negative or ambiguous free text remains unclassified: the coach can set
 // this recommendation's objective explicitly instead of overwriting profile.
 const explicitGoal:SaieGoal|null=/(?:^|\s)(?:نه|بدون|نیست|فعلا|فعلاً|یا)(?:\s|$)|(?:^|\s)نمی/.test(goal)?null:konkurs&&finals?"balanced":konkurs?"konkur":finals?"finals":null;
 return {grade:grades.length===1?grades[0]:null,field:fields.length===1?fields[0]:null,level:l,goal:explicitGoal};
}
/** Interpret only an explicit learner-level phrase in the coach's brief,
 * not a weak/strong subject or a guessed ability from a report. */
export function requestedLevel(text:string):Exclude<SaieLevel,"unknown">|undefined {
 const v=normalize(text);
 const levels=new Set([...v.matchAll(/(?:دانش[ ‌-]*[اآ]موز(?:ی)?|سطح(?: فعلی)?)\s*(?:با\s*)?(?:سطح\s*)?(ضعیف|متوسط|قوی)(?![\p{L}])/gu)].map(m=>m[1]));
 if(levels.size!==1 || /(?:نه|بدون|نیست)\s*(?:ضعیف|متوسط|قوی)|(?:ضعیف|متوسط|قوی)\s*(?:نیست|یا)/.test(v))return;
 return ({ضعیف:"weak",متوسط:"average",قوی:"strong"} as const)[[...levels][0] as "ضعیف"|"متوسط"|"قوی"];
}
export function saieTehranDay(at:Date){
 if(!Number.isFinite(at.valueOf()))throw Error("تاریخ معتبر نیست.");
 const parts=(calendar:string)=>Object.fromEntries(new Intl.DateTimeFormat("en-US",{calendar,numberingSystem:"latn",timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"}).formatToParts(at).map(p=>[p.type,p.value]));
 const p=parts("persian"),g=parts("gregory"),y=Number(p.year)-(Number(p.month)<7?1:0);
 return {academicYear:y+"-"+(y+1),asOf:g.year+"-"+g.month+"-"+g.day};
}
