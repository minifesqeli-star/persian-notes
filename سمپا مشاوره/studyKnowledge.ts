// Active Sampa policy and owner-approved provisional bibliographic metadata.
// The official original was inaccessible. This is NOT a verified current textbook map.
export const knowledgeVersion="sampa-study-1406-provisional-v1";
export const policyVersion="sampa-coach-volume-1405-10-v1";
export type Field="math"|"experimental"|"humanities";
export type Grade=10|11|12;
const lists:Record<Field,Record<Grade,number[]>>={
 math:{10:[110211,110213,110209,110210],11:[111213,111215,111214,111209,111210],12:[112214,112213,112215,112209,112210]},
 experimental:{10:[110211,110216,110214,110210],11:[111237,111211,111216,111244,111210],12:[112211,112216,112244,112210]},
 humanities:{10:[110212,110221,110203,110207,110219,110218,110220,110223],11:[111212,111203,111207,111219,111218,111222,111226,111224],12:[112212,112203,112207,112219,112218,112222,112226]}
};
const editions:Record<Grade,number>={10:1403,11:1404,12:1405};
export const sources={
 mirror:{url:"https://www.irib-news.ir/media/9336e2b8ZDo1NjczOTI2NC5wZGZ8Zjo1NjczOTI2NC5wZGZ8ZnVpOjU2NzM4MTEyfGw6ZmF8djox.pdf",status:"owner-approved-provisional",verifiedTopicCount:0},
 official:{url:"https://www.sanjesh.org/_sanjesh/documents/%D9%81%D9%87%D8%B1%D8%B3%D8%AA%20%D8%AF%D8%B1%D9%88%D8%B3%20%D8%A2%D8%B2%D9%85%D9%88%D9%86%20%D8%B3%D8%B1%D8%A7%D8%B3%D8%B1%DB%8C%20%D8%B3%D8%A7%D9%84%2014061406.pdf",status:"official-url-observed-content-unverified"},
 finals:{url:"https://azmoon.medu.gov.ir/",status:"content-unverified"},
 maz:{url:"https://biomaze.ir/schedule",status:"reference-only"},
 kanoon:{url:"https://www.kanoon.ir/Barname/63",status:"reference-only"},
 kanoonSpecial:{url:"https://www.kanoon.ir/Article/489316",status:"special-school-mcq-reference-only",days:["1405/10/4","1405/10/11"],autoDeadline:false}
} as const;
export type SourceScope={targetYear:1406;field:Field;grade:Grade;bookCode:number;edition:number;confirmed:true;version:string;status:"owner-approved-provisional"};
export type CoachRate={minutesPer5:number;source:string;confirmed:true;version:string};
const titles:Record<number,string>={"110203":"علوم و فنون ادبی۱","110207":"عربی زبان قرآن۱ (تخصصی)","110209":"فیزیک۱","110210":"شیمی۱","110211":"ریاضی۱","110212":"ریاضی و آمار۱","110213":"هندسه۱","110214":"فیزیک۱","110216":"زیست‌شناسی۱","110218":"جغرافیای ایران","110219":"تاریخ۱ ایران و جهان باستان","110220":"جامعه‌شناسی۱","110221":"اقتصاد","110223":"منطق","111203":"علوم و فنون ادبی۲","111207":"عربی زبان قرآن۲ (تخصصی)","111209":"فیزیک۲","111210":"شیمی۲","111211":"ریاضی۲","111212":"ریاضی و آمار۲","111213":"هندسه۲","111214":"حسابان۱","111215":"آمار و احتمال","111216":"زیست‌شناسی۲","111218":"جغرافیا۲","111219":"تاریخ۲","111222":"جامعه‌شناسی۲","111224":"روان‌شناسی","111226":"فلسفه۱","111237":"زمین‌شناسی","111244":"فیزیک۲","112203":"علوم و فنون ادبی۳","112207":"عربی زبان قرآن۳ (تخصصی)","112209":"فیزیک۳","112210":"شیمی۳","112211":"ریاضی۳","112212":"ریاضی و آمار۳","112213":"هندسه۳","112214":"حسابان۲","112215":"ریاضیات گسسته","112216":"زیست‌شناسی۳","112218":"جغرافیا۳","112219":"تاریخ۳","112222":"جامعه‌شناسی۳","112226":"فلسفه۲","112244":"فیزیک۳"};
const courses:Record<number,string>={"110203":"علوم و فنون ادبی","110207":"عربی","110209":"فیزیک","110210":"شیمی","110211":"ریاضی","110212":"ریاضی و آمار","110213":"هندسه","110214":"فیزیک","110216":"زیست‌شناسی","110218":"جغرافیا","110219":"تاریخ","110220":"جامعه‌شناسی","110221":"اقتصاد","110223":"منطق","111203":"علوم و فنون ادبی","111207":"عربی","111209":"فیزیک","111210":"شیمی","111211":"ریاضی","111212":"ریاضی و آمار","111213":"هندسه","111214":"حسابان","111215":"آمار","111216":"زیست‌شناسی","111218":"جغرافیا","111219":"تاریخ","111222":"جامعه‌شناسی","111224":"روان‌شناسی","111226":"فلسفه","111237":"زمین‌شناسی","111244":"فیزیک","112203":"علوم و فنون ادبی","112207":"عربی","112209":"فیزیک","112210":"شیمی","112211":"ریاضی","112212":"ریاضی و آمار","112213":"هندسه","112214":"حسابان","112215":"گسسته","112216":"زیست‌شناسی","112218":"جغرافیا","112219":"تاریخ","112222":"جامعه‌شناسی","112226":"فلسفه","112244":"فیزیک"};
export const bookMemberships=(Object.keys(lists) as Field[]).flatMap(field=>([10,11,12] as Grade[]).flatMap(grade=>lists[field][grade].map(bookCode=>({targetYear:1406 as const,field,grade,bookCode,title:titles[bookCode],subject:courses[bookCode],edition:editions[grade],version:knowledgeVersion,status:"owner-approved-provisional" as const}))));
export function validScope(value:SourceScope) {
 return value.confirmed===true && value.version===knowledgeVersion && value.status==="owner-approved-provisional" &&
  bookMemberships.some(b=>b.targetYear===value.targetYear&&b.field===value.field&&b.grade===value.grade&&b.bookCode===value.bookCode&&b.edition===value.edition);
}
export function scopeLabel(value:SourceScope){const b=bookMemberships.find(x=>x.targetYear===value.targetYear&&x.field===value.field&&x.grade===value.grade&&x.bookCode===value.bookCode&&x.edition===value.edition);return b?b.title+" | چاپ "+b.edition+" | "+b.bookCode:"";}
export function validCoachRate(value:CoachRate) {
 return value.confirmed===true&&value.version===policyVersion&&Number.isInteger(value.minutesPer5)&&value.minutesPer5>=5&&value.minutesPer5<=180&&value.minutesPer5%5===0&&!!value.source.trim();
}
const normalized=(v:unknown)=>typeof v==="string"?v.trim().toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))):"";
export function profileContext(record:{grade?:unknown;field?:unknown;level?:unknown;goal?:unknown}) {
  const gradeText=normalized(record.grade),fieldText=normalized(record.field),level=normalized(record.level),goal=normalized(record.goal);
  const gradeTokens=gradeText.split(/[\s/،,;|_-]+/).filter(Boolean);
  const gradeMatches=new Set<Grade|"graduate">();
  for(const token of gradeTokens){
    if(["دهم","10"].includes(token))gradeMatches.add(10);
    if(["یازدهم","11"].includes(token))gradeMatches.add(11);
    if(["دوازدهم","12"].includes(token))gradeMatches.add(12);
    if(["graduate","فارغ‌التحصیل","فارغالتحصیل"].includes(token))gradeMatches.add("graduate");
  }
  if(/فارغ\s+التحصیل/.test(gradeText))gradeMatches.add("graduate");
  const grade=gradeMatches.size===1?[...gradeMatches][0]:null;
  const fieldMatches=new Set<Field>();
  const fieldTokens=(gradeText+" "+fieldText).split(/[\s/،,;|_-]+/).filter(Boolean);
  for(const token of fieldTokens){
    if(["تجربی","experimental"].includes(token))fieldMatches.add("experimental");
    if(["ریاضی","math"].includes(token))fieldMatches.add("math");
    if(["انسانی","humanities"].includes(token))fieldMatches.add("humanities");
  }
  const field=fieldMatches.size===1?[...fieldMatches][0]:null;
  return {grade,field,level:["ضعیف","weak"].includes(level)?"weak":["متوسط","average","medium"].includes(level)?"medium":["قوی","strong"].includes(level)?"strong":null,goal:["کنکور","konkur"].includes(goal)?"konkur":["نهایی","finals"].includes(goal)?"finals":["کنکور و نهایی","hybrid","balanced"].includes(goal)?"hybrid":null};
}

export type EventScope={provider:"maz"|"kanoon"|"school"|"manual";kind:"regular"|"special-school-mcq"|"school"|"manual";date:string;source:string;enrollmentConfirmed:true;topicScopeConfirmed:true;end?:string;version:string};
export function validEventScope(v:EventScope){
 const date=normalized(v.date).split("/").map(Number).join("/");
 return v.version===knowledgeVersion&&v.enrollmentConfirmed===true&&v.topicScopeConfirmed===true&&!!v.source.trim()&&/^\d{4}\/\d{1,2}\/\d{1,2}$/.test(date)&&
  (v.kind==="special-school-mcq"?v.provider==="kanoon"&&sources.kanoonSpecial.days.some(d=>d===date)&&v.source===sources.kanoonSpecial.url:v.kind==="regular"?["maz","kanoon"].includes(v.provider):v.kind===v.provider)&&
  (!v.end||/^([01]\d|2[0-3]):[0-5]\d$/.test(v.end));
}
