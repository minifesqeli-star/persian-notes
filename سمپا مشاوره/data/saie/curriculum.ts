/** SAIE Phase 03/04: provenance preserving metadata; no internet or model required. */
export type AcademicField = "experimental" | "math" | "humanities";
export type AcademicGrade = 10 | 11 | 12 | "graduate";
export type RecordStatus = "verified" | "partial" | "unverified";
export interface AcademicProfile {
  id: string; grade: AcademicGrade; field: AcademicField; bookIds: string[];
  status: RecordStatus; sourceIds: string[]; note?: string;
}
export interface KnowledgeSource {
  id:string; url:string; publisher:string; kind:"official"|"provider"|"secondary"|"inference";
  status:"verified"|"partial"|"unavailable"; checkedAt:string; note:string;
}
export interface Topic {
  id:string; title:string; kind:"chapter"|"lesson"|"scope"; ordinal:number|null;
  pageStart:number|null; pageEnd:number|null; sourceIds:string[]; status:RecordStatus;
}
export interface Book {
  id:string; title:string; bookCode:string|null; grade:10|11|12; fields:AcademicField[];
  editionYear:number|null; sourceIds:string[]; status:RecordStatus;
  recordKind:"subject"|"textbook-description"|"elective-group"; topics:Topic[];
}
export interface Dependency {
  fromTopicId:string; toTopicId:string; kind:"required"|"recommended";
  confidence:"low"|"medium"|"high"; sourceIds:string[]; inferred:boolean; status:RecordStatus;
}
export interface CurriculumSeed {
  schemaVersion:1; version:string; academicYear:string; retrievedAt:string;
  releaseStatus:"draft"|"approved"; sources:KnowledgeSource[];
  profiles:AcademicProfile[]; books:Book[]; dependencies:Dependency[];
}
export interface ExamScope {
  topicIds:string[]; scopeStatus:RecordStatus; kind:"new"|"review"|"mixed"|"unknown";
  description?:string;
}
export interface CalendarExam {
  id:string; provider:"kanoon"|"maz"|"national"; date:string|null; jalaliDate:string|null;
  profiles:string[]; type:string; scope:ExamScope[]; sourceIds:string[]; status:RecordStatus;
  documentEvidence?:{documentId:string;pdfPageNumbers:number[]}[]; dateCertainty?:"scheduled"|"tentative";
}
export interface ScheduleDocument {
  id:string; provider:"kanoon"|"maz"|"national"; profileId:string; url:string;
  sourceIds:string[]; indexStatus:RecordStatus; contentStatus:RecordStatus|"unavailable";
  versionLabel:string; listedUpdateJalali:string|null;
  contentSha256?:string; pdfPages?:number; documentRole?:"main"|"general"; profiles?:string[];
  evidenceMethod?:"pdf-text"|"pdf-visual"|"pdf-text-and-visual";
}
export interface CalendarSeed {
  schemaVersion:1; version:string; academicYear:string; retrievedAt:string; releaseStatus:"draft"|"approved";
  sources:KnowledgeSource[]; exams:CalendarExam[]; scheduleDocuments:ScheduleDocument[];
}
export interface ValidationIssue { path:string; reason:string }
export interface KnowledgeValidation<T> { ok:boolean; data:T|null; issues:ValidationIssue[] }
const grades:AcademicGrade[]=[10,11,12,"graduate"];
const fieldValues:AcademicField[]=["experimental","math","humanities"];
const statuses=["verified","partial","unverified"] as const;
const providers=["kanoon","maz","national"] as const;
const isObject=(x:unknown):x is Record<string,unknown> => !!x && typeof x==="object" && !Array.isArray(x);
const allStrings=(x:unknown):x is string[] => Array.isArray(x)&&x.every(s=>typeof s==="string"&&s.trim().length>0);
const nonblank=(x:unknown):x is string=>typeof x==="string"&&x.trim().length>0;
const isoDate=(x:unknown):x is string=>{
 if(typeof x!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(x))return false;
 const d=new Date(x+"T12:00:00Z");return !Number.isNaN(+d)&&d.toISOString().slice(0,10)===x;
};
const jalaliDate=(x:unknown):x is string=>typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(x);
const httpUrl=(x:unknown):x is string=> {
 if(!nonblank(x))return false;
 try {const u=new URL(x);return u.protocol==="https:"&&!u.username&&!u.password;}catch{return false;}
};
const enumHas=(xs:readonly unknown[],x:unknown)=>xs.includes(x);
function checkCommon(value:unknown,kind:string,issues:ValidationIssue[]) {
 const issue=(path:string,reason:string)=>issues.push({path,reason});
 if(!isObject(value)){issue(kind,"Expected object");return null;}
 if(value.schemaVersion!==1)issue("schemaVersion","Unsupported version");
 if(!nonblank(value.version))issue("version","Missing version");
 if(!nonblank(value.academicYear)||!/^\d{4}-\d{4}$/.test(value.academicYear)||Number(value.academicYear.slice(5))!==Number(value.academicYear.slice(0,4))+1)issue("academicYear","Invalid academic year");
 if(!isoDate(value.retrievedAt))issue("retrievedAt","Invalid date");
 if(!enumHas(["draft","approved"],value.releaseStatus))issue("releaseStatus","Unknown release state");
 if(!Array.isArray(value.sources)){issue("sources","Expected array");return null;}
 const sourceMap=new Map<string,Record<string,unknown>>();
 for(const [i,s] of value.sources.entries()){
  if(!isObject(s)||!nonblank(s.id)||!httpUrl(s.url)||!nonblank(s.publisher)||!nonblank(s.note)||!isoDate(s.checkedAt)||!enumHas(["official","provider","secondary","inference"],s.kind)||!enumHas(["verified","partial","unavailable"],s.status)){
   issue("sources["+i+"]","Source requires identity, HTTPS locator, kind, check date, status and note");continue;
  }
  if(sourceMap.has(s.id))issue("sources["+i+"]","Duplicate source"); else sourceMap.set(s.id,s);
 }
 const references=(ids:unknown,path:string,verified=false,authorities?:readonly string[])=>{
  if(!allStrings(ids)||!ids.length||new Set(ids).size!==ids.length||ids.some(id=>!sourceMap.has(id))) {issue(path,"Missing, duplicate or unknown source");return;}
  if(verified&&!ids.some(id=>sourceMap.get(id)?.status==="verified"&&(!authorities||authorities.includes(String(sourceMap.get(id)?.kind)))))issue(path,"Verified claim requires a verified primary source");
 };
 return {value,issue,references,sourceMap};
}
function numberOrNull(x:unknown,min=1,max=5000){return x===null||typeof x==="number"&&Number.isInteger(x)&&x>=min&&x<=max;}
export function validateCurriculumSeed(value:unknown):KnowledgeValidation<CurriculumSeed>{
 const issues:ValidationIssue[]=[];
 const c=checkCommon(value,"curriculum",issues);
 const finish=()=>({ok:issues.length===0,data:issues.length?null:value as CurriculumSeed,issues});
 if(!c)return finish();
 const {value:v,issue,references}=c;
 if(!Array.isArray(v.books)||!Array.isArray(v.profiles)||!Array.isArray(v.dependencies)){issue("curriculum","books/profiles/dependencies must be arrays");return finish();}
 const books=new Map<string,Record<string,unknown>>(),topics=new Map<string,Record<string,unknown>>();
 for(const [i,b] of v.books.entries()) {
  const p="books["+i+"]";
  if(!isObject(b)||!nonblank(b.id)||!nonblank(b.title)||!enumHas([10,11,12],b.grade)||!allStrings(b.fields)||!b.fields.length||!b.fields.every(f=>enumHas(fieldValues,f))||new Set(b.fields).size!==b.fields.length||!enumHas(statuses,b.status)||!(b.bookCode===null||nonblank(b.bookCode))||!numberOrNull(b.editionYear,1300,1600)||!enumHas(["subject","textbook-description","elective-group"],b.recordKind)||!Array.isArray(b.topics)){issue(p,"Invalid book");continue;}
  if(books.has(b.id))issue(p,"Duplicate book");else books.set(b.id,b);
  references(b.sourceIds,p+".sourceIds",b.status==="verified",["official"]);
  if(b.status==="verified"&&(!b.bookCode||!b.editionYear||b.recordKind!=="textbook-description"))issue(p,"Verified textbook requires actual code and edition");
  for(const [j,t] of b.topics.entries()) {
   const q=p+".topics["+j+"]";
   if(!isObject(t)||!nonblank(t.id)||!nonblank(t.title)||!enumHas(["chapter","lesson","scope"],t.kind)||!numberOrNull(t.ordinal)||!numberOrNull(t.pageStart)||!numberOrNull(t.pageEnd)||!enumHas(statuses,t.status)){issue(q,"Invalid topic");continue;}
   if(topics.has(t.id))issue(q,"Duplicate topic ID");else topics.set(t.id,t);
   references(t.sourceIds,q+".sourceIds",t.status==="verified",["official"]);
   if((t.pageStart===null)!==(t.pageEnd===null)||typeof t.pageStart==="number"&&typeof t.pageEnd==="number"&&t.pageStart>t.pageEnd)issue(q,"Page range missing endpoint or reversed");
   if(t.status==="verified"&&(b.status!=="verified"||t.pageStart===null||t.pageEnd===null))issue(q,"Verified topic requires verified edition and page range");
  }
 }
 const seenProfiles=new Set<string>();
 for(const [i,p] of v.profiles.entries()){
  const q="profiles["+i+"]";
  if(!isObject(p)||!nonblank(p.id)||!enumHas(grades,p.grade)||!enumHas(fieldValues,p.field)||!allStrings(p.bookIds)||!enumHas(statuses,p.status)){issue(q,"Invalid profile");continue;}
  if(p.id!==p.grade+"-"+p.field||seenProfiles.has(p.id))issue(q,"Mismatched or duplicate profile");seenProfiles.add(p.id);
  references(p.sourceIds,q+".sourceIds",p.status==="verified",["official"]);
  if(new Set(p.bookIds).size!==p.bookIds.length)issue(q,"Duplicate book");
  for(const id of p.bookIds){const b=books.get(id);if(!b||!Array.isArray(b.fields)||!b.fields.includes(p.field)||p.grade!=="graduate"&&b.grade!==p.grade)issue(q,"Profile book incompatible or missing");}
  if(p.status==="verified"&&(!p.bookIds.length||p.bookIds.some(id=>books.get(id)?.status!=="verified")))issue(q,"Verified profile requires verified books");
 }
 for(const g of grades)for(const f of fieldValues)if(!seenProfiles.has(g+"-"+f))issue("profiles","Coverage missing "+g+"-"+f);
 const graph=new Map<string,string[]>(),edges=new Set<string>();
 for(const [i,e] of v.dependencies.entries()){
  const q="dependencies["+i+"]";
  if(!isObject(e)||!nonblank(e.fromTopicId)||!nonblank(e.toTopicId)||!topics.has(e.fromTopicId)||!topics.has(e.toTopicId)||e.fromTopicId===e.toTopicId||!enumHas(["required","recommended"],e.kind)||!enumHas(["low","medium","high"],e.confidence)||typeof e.inferred!=="boolean"||!enumHas(statuses,e.status)){issue(q,"Invalid dependency");continue;}
  references(e.sourceIds,q+".sourceIds",e.status==="verified"&&!e.inferred,["official"]);
  if(e.inferred&&(e.kind==="required"||e.status==="verified"))issue(q,"Inferred dependency cannot be mandatory or verified");
  if(e.kind==="required"&&e.status!=="verified")issue(q,"Required dependency must be verified");
  const key=e.fromTopicId+">"+e.toTopicId;if(edges.has(key))issue(q,"Conflicting or duplicate edge");edges.add(key);
  if(e.kind==="required"){graph.set(e.fromTopicId,[...(graph.get(e.fromTopicId)??[]),e.toTopicId]);}
 }
 const active=new Set<string>(),done=new Set<string>();
 function dfs(id:string):boolean{if(active.has(id))return false;if(done.has(id))return true;active.add(id);for(const to of graph.get(id)??[])if(!dfs(to))return false;active.delete(id);done.add(id);return true;}
 for(const k of graph.keys())if(!dfs(k)){issue("dependencies","Mandatory dependency cycle");break;}
 return finish();
}
function gregorianToPersianDate(date:string){
 const fmt=new Intl.DateTimeFormat("en-u-ca-persian",{timeZone:"Asia/Tehran",year:"numeric",month:"2-digit",day:"2-digit"});
 const parts=Object.fromEntries(fmt.formatToParts(new Date(date+"T12:00:00Z")).map(p=>[p.type,p.value]));
 return parts.year+"-"+parts.month+"-"+parts.day;
}
export function validateCalendarSeed(value:unknown,curriculum:CurriculumSeed):KnowledgeValidation<CalendarSeed>{
 const issues:ValidationIssue[]=[];
 const c=checkCommon(value,"calendar",issues);
 const finish=()=>({ok:issues.length===0,data:issues.length?null:value as CalendarSeed,issues});
 if(!c)return finish();
 const {value:v,issue,references}=c;
 if(v.academicYear!==curriculum.academicYear)issue("academicYear","Curriculum year mismatch");
 if(!Array.isArray(v.exams)||!Array.isArray(v.scheduleDocuments)){issue("calendar","exams and scheduleDocuments must be arrays");return finish();}
 const profileMap=new Map(curriculum.profiles.map(p=>[p.id,p]));
 const topicMap=new Map(curriculum.books.flatMap(b=>b.topics.map(t=>[t.id,{t,b}] as const)));
 const ids=new Set<string>(),times=new Set<string>();
 for(const [i,e] of v.exams.entries()){
  const q="exams["+i+"]";
  if(!isObject(e)||!nonblank(e.id)||!enumHas(providers,e.provider)||!allStrings(e.profiles)||!e.profiles.length||new Set(e.profiles).size!==e.profiles.length||e.profiles.some(x=>!profileMap.has(x))||!(e.date===null||isoDate(e.date))||!(e.jalaliDate===null||jalaliDate(e.jalaliDate))||!nonblank(e.type)||!enumHas(statuses,e.status)||!Array.isArray(e.scope)){issue(q,"Invalid exam");continue;}
  if(ids.has(e.id))issue(q,"Duplicate exam ID");ids.add(e.id);
  if(e.date&&e.jalaliDate&&gregorianToPersianDate(e.date as string)!==e.jalaliDate)issue(q,"Gregorian/Jalali dates conflict");
  if(e.status==="verified"&&(!e.date||!e.jalaliDate))issue(q,"Verified exam requires complete date");
  if(e.dateCertainty!==undefined&&!enumHas(["scheduled","tentative"],e.dateCertainty))issue(q,"Invalid date certainty");
  if(e.dateCertainty==="tentative"&&e.status==="verified")issue(q,"Tentative exam must not be verified");
  references(e.sourceIds,q+".sourceIds",e.status==="verified",["official","provider"]);
  if(e.date)for(const p of e.profiles){const key=e.provider+"|"+e.date+"|"+e.type+"|"+p;if(times.has(key))issue(q,"Duplicate calendar event; review conflict");times.add(key);}
  for(const [j,s] of e.scope.entries()){
   const r=q+".scope["+j+"]";
   if(!isObject(s)||!allStrings(s.topicIds)||new Set(s.topicIds).size!==s.topicIds.length||!enumHas(statuses,s.scopeStatus)||!enumHas(["new","review","mixed","unknown"],s.kind)){issue(r,"Invalid scope");continue;}
   for(const id of s.topicIds){const t=topicMap.get(id);if(!t||!e.profiles.some(p=>profileMap.get(p)?.bookIds.includes(t.b.id)))issue(r,"Topic not mapped to exam profile");}
   if(s.scopeStatus==="verified"&&(!s.topicIds.length||e.status!=="verified"||s.topicIds.some(id=>topicMap.get(id)?.t.status!=="verified")))issue(r,"Verified scope requires verified exam and mapped verified topics");
  }
 }
 for(const [i,d] of v.scheduleDocuments.entries()){
  const q="scheduleDocuments["+i+"]";
  if(!isObject(d)||!nonblank(d.id)||!enumHas(providers,d.provider)||!nonblank(d.profileId)||!profileMap.has(d.profileId)||!httpUrl(d.url)||!enumHas(statuses,d.indexStatus)||!enumHas([...statuses,"unavailable"],d.contentStatus)||!nonblank(d.versionLabel)||!(d.listedUpdateJalali===null||jalaliDate(d.listedUpdateJalali))){issue(q,"Invalid schedule document");continue;}
  if(ids.has(d.id))issue(q,"Duplicate document ID");ids.add(d.id);
  references(d.sourceIds,q+".sourceIds",d.indexStatus==="verified",["official","provider"]);
  if(d.profiles!==undefined&&(!allStrings(d.profiles)||!d.profiles.includes(d.profileId)||new Set(d.profiles).size!==d.profiles.length||d.profiles.some(x=>!profileMap.has(x))))issue(q,"Invalid document profiles");
  if(d.documentRole!==undefined&&!enumHas(["main","general"],d.documentRole))issue(q,"Invalid document role");
  if(d.contentSha256!==undefined&&(typeof d.contentSha256!=="string"||!/^[a-f0-9]{64}$/.test(d.contentSha256)))issue(q,"Invalid PDF SHA-256");
  if(d.pdfPages!==undefined&&(typeof d.pdfPages!=="number"||!Number.isInteger(d.pdfPages)||d.pdfPages<1))issue(q,"Invalid PDF page count");
  if(d.evidenceMethod!==undefined&&!enumHas(["pdf-text","pdf-visual","pdf-text-and-visual"],d.evidenceMethod))issue(q,"Invalid evidence method");
  // Link existence is not proof of PDF content. Explicit primary evidence is needed before considering contents verified.
  if(d.contentStatus==="verified"){
   if(d.indexStatus!=="verified")issue(q,"Content requires verified link");
   if(!d.contentSha256||!d.pdfPages||!d.evidenceMethod)issue(q,"Content requires checksum, page count and evidence method");
   references(d.sourceIds,q+".sourceIds",true,["official","provider"]);
   if(!Array.isArray(d.sourceIds)||!d.sourceIds.some(id=>c.sourceMap.get(String(id))?.url===d.url&&c.sourceMap.get(String(id))?.status==="verified"))issue(q,"Verified PDF content requires verified direct document source");
  }
 }
 // Cross-check document references separately, after document validation.
 const documents=new Map((v.scheduleDocuments as ScheduleDocument[]).filter(d=>d&&typeof d.id==="string").map(d=>[d.id,d]));
 for(const [i,e] of (v.exams as CalendarExam[]).entries()){
  if(!e||!Array.isArray(e.profiles)||!Array.isArray(e.sourceIds))continue;
  const q="exams["+i+"].documentEvidence";
  if(e.type==="provider-calendar"&&(!Array.isArray(e.documentEvidence)||!e.documentEvidence.length))issue(q,"Provider calendar needs PDF page evidence");
  if(e.documentEvidence===undefined)continue;
  if(!Array.isArray(e.documentEvidence)){issue(q,"Invalid document evidence");continue;}
  const seen=new Set<string>();
  for(const ev of e.documentEvidence){
   const d=ev&&documents.get(ev.documentId);
   if(!d||seen.has(ev.documentId)||d.provider!==e.provider||!e.profiles.some(p=>(d.profiles||[d.profileId]).includes(p))||!d.sourceIds.some(s=>e.sourceIds.includes(s))||!d.pdfPages||!Array.isArray(ev.pdfPageNumbers)||!ev.pdfPageNumbers.length||new Set(ev.pdfPageNumbers).size!==ev.pdfPageNumbers.length||ev.pdfPageNumbers.some(p=>!Number.isInteger(p)||p<1||p>d.pdfPages!))issue(q,"Document/page/source/profile evidence conflict");
   if(ev)seen.add(ev.documentId);
  }
 }
 return finish();
}
const normalize=(s:unknown)=>typeof s==="string"?s.normalize("NFKC").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\u200c\u200e\u200f]/g," ").replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).trim().replace(/\s+/g," "):"";
const gradeAliases:Record<string,AcademicGrade>={"10":10,"دهم":10,"11":11,"یازدهم":11,"12":12,"دوازدهم":12,"graduate":"graduate","فارغ التحصیل":"graduate","پشت کنکوری":"graduate","فارغ‌التحصیل":"graduate"};
const fieldAliases:Record<string,AcademicField>={"experimental":"experimental","تجربی":"experimental","علوم تجربی":"experimental","math":"math","ریاضی":"math","ریاضی فیزیک":"math","ریاضی و فیزیک":"math","ریاضی-فیزیک":"math","humanities":"humanities","انسانی":"humanities","علوم انسانی":"humanities","ادبیات و علوم انسانی":"humanities"};
/** Strict aliases only: conflicting or missing values yield null; no inference of grade/field from goals. */
export function parseAcademicProfile(grade:unknown,field?:unknown):{id:string;grade:AcademicGrade;field:AcademicField}|null {
 const g=normalize(typeof grade==="number"?String(grade):grade),f=normalize(field);
 const distinct: {grade:AcademicGrade;field:AcademicField}[]=[];
 if(f&&gradeAliases[g]&&fieldAliases[f])distinct.push({grade:gradeAliases[g],field:fieldAliases[f]});
 for(const [ga,gv] of Object.entries(gradeAliases))for(const [fa,fv] of Object.entries(fieldAliases)){
  if(g===ga+" "+fa||g===ga+"-"+fa){if(f&&fieldAliases[f]!==fv)return null;distinct.push({grade:gv,field:fv});}
 }
 const vals=[...new Map(distinct.map(v=>[v.grade+"-"+v.field,v])).values()];
 return vals.length===1?{id:vals[0].grade+"-"+vals[0].field,...vals[0]}:null;
}
export function curriculumForProfile(seed:CurriculumSeed,grade:unknown,field?:unknown){
 const recognized=parseAcademicProfile(grade,field),profile=seed.profiles.find(p=>p.id===recognized?.id);
 if(!profile)return{profile:null,books:[] as Book[],verifiedTopics:[] as Topic[],warning:"پایه یا رشته مشخص نیست؛ داده تأییدشده‌ای برای پیشنهاد مبحث در دسترس نیست."};
 const books=seed.books.filter(b=>profile.bookIds.includes(b.id));
 const verifiedTopics=books.filter(b=>b.status==="verified").flatMap(b=>b.topics.filter(t=>t.status==="verified"));
 return {profile,books,verifiedTopics,warning:profile.status!=="verified"?"فهرست دروس اولیه و ناقص است؛ نسخه چاپ، بودجه‌بندی و انتخاب درس را مشاور تأیید کند.":null};
}
/** Upcoming events; date validity is separate from scope validity. Unknown scope cannot be used as chapter data. */
export function upcomingExams(seed:CalendarSeed,profileId:string,fromDate:string,selectedProviders:readonly CalendarExam["provider"][]):CalendarExam[]{
 if(!isoDate(fromDate)||!selectedProviders.length)return [];
 return seed.exams.filter(e=>e.status==="verified"&&e.dateCertainty!=="tentative"&&e.date&&e.date>=fromDate&&e.profiles.includes(profileId)&&selectedProviders.includes(e.provider)).sort((a,b)=>a.date!.localeCompare(b.date!)||a.id.localeCompare(b.id));
}
export function compareExamScopes(a:CalendarExam,b:CalendarExam){
 if(!a.scope.length||!b.scope.length||a.scope.some(s=>s.scopeStatus!=="verified")||b.scope.some(s=>s.scopeStatus!=="verified"))
  return {status:"unknown" as const,common:[] as string[],onlyA:[] as string[],onlyB:[] as string[],conflicts:[] as string[]};
 const amap=new Map(a.scope.flatMap(s=>s.topicIds.map(id=>[id,s.kind] as const))),bmap=new Map(b.scope.flatMap(s=>s.topicIds.map(id=>[id,s.kind] as const)));
 const common=[...amap.keys()].filter(id=>bmap.has(id));
 return {status:"verified" as const,common,onlyA:[...amap.keys()].filter(id=>!bmap.has(id)),onlyB:[...bmap.keys()].filter(id=>!amap.has(id)),conflicts:common.filter(id=>(amap.get(id)==="new"&&bmap.get(id)==="review")||(amap.get(id)==="review"&&bmap.get(id)==="new"))};
}
