/* Versioned public educational metadata registry. Application data and secrets never enter it.
 * Each kind/year ledger is atomically compare-and-set; active pointers refer only to immutable reviewed data. */
import {createHash} from "node:crypto";
import {readFile} from "node:fs/promises";
import {parseKnowledgeInput,kindSchema,academicYearSchema,fieldSchema,gradeSchema,KNOWLEDGE_KINDS,type KnowledgeKind,type KnowledgePayload,type SaieField,type SaieGrade,type CurriculumPayload,type CalendarPayload,type PhasesPayload,type EvidencePayload,type RulesPayload,type CoveragePayload} from "./knowledgeSchema";
export type KnowledgeActor={id:string;role:"admin"|"other"};
export type KnowledgeReview={reviewedBy:string;reviewedAt:string;rightsConfirmed:true;sourceReviewRef:string;educationalReviewRef:string};
export type KnowledgeVersion={
 id:string;version:string;digest:string;importedAt:string;importedBy:string;
 status:"draft"|"approved"|"quarantined";payload:KnowledgePayload;review?:KnowledgeReview;
};
export type KnowledgeEvent={revision:number;action:"import"|"approve"|"activate"|"rollback"|"quarantine";at:string;actor:string;versionId:string;before:string|null;after:string|null;reason?:string};
export type KnowledgeLedger={kind:KnowledgeKind;academicYear:string;revision:number;activeId:string|null;versions:KnowledgeVersion[];history:KnowledgeEvent[]};
export interface KnowledgeReader {get(kind:KnowledgeKind,academicYear:string):Promise<KnowledgeLedger|null>}
export interface KnowledgeRepository extends KnowledgeReader {compareAndSet(expectedRevision:number,next:KnowledgeLedger):Promise<boolean>}
export type KnowledgeFaultCode="FORBIDDEN"|"INVALID_DOCUMENT"|"STALE_REVISION"|"VERSION_CONFLICT"|"NOT_FOUND"|"REVIEW_REQUIRED"|"REVIEW_CONFLICT"|"LIMIT"|"UNAVAILABLE";
export class KnowledgeFault extends Error {constructor(readonly code:KnowledgeFaultCode,message:string){super(message);this.name="KnowledgeFault";}}
const MAX_VERSIONS=12,MAX_EVENTS=180,NORMAL_EVENT_LIMIT=160;
const canonical=(value:unknown):string=>{
 if(Array.isArray(value))return "["+value.map(canonical).join(",")+"]";
 if(value&&typeof value==="object")return "{"+Object.keys(value).sort().filter(k=>(value as Record<string,unknown>)[k]!==undefined).map(k=>JSON.stringify(k)+":"+canonical((value as Record<string,unknown>)[k])).join(",")+"}";
 return JSON.stringify(value)??"null";
};
const digestFor=(payload:KnowledgePayload)=>createHash("sha256").update(canonical(payload)).digest("hex");
const time=(clock:()=>Date)=>{const t=clock();if(!(t instanceof Date)||!Number.isFinite(t.valueOf()))throw new KnowledgeFault("UNAVAILABLE","زمان ثبت معتبر نیست.");return t.toISOString();};
const actorOk=(actor:KnowledgeActor)=>{if(actor?.role!=="admin"||typeof actor.id!=="string"||actor.id.trim().length<1||actor.id.length>160)throw new KnowledgeFault("FORBIDDEN","دسترسی مدیریت لازم است.");};
const refOk=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>=6&&v.length<=240;
const revisionOk=(n:unknown):n is number=>Number.isSafeInteger(n)&&Number(n)>=0;
const isId=(v:unknown):v is string=>typeof v==="string"&&/^kv-[0-9a-f]{64}$/.test(v);
function emptyLedger(kind:KnowledgeKind,academicYear:string):KnowledgeLedger{return {kind,academicYear,revision:0,activeId:null,versions:[],history:[]};}
function keyCheck(kind:KnowledgeKind,academicYear:string){if(!kindSchema.safeParse(kind).success||!academicYearSchema.safeParse(academicYear).success)throw new KnowledgeFault("INVALID_DOCUMENT","نوع داده یا سال تحصیلی معتبر نیست.");}
function checkRevision(ledger:KnowledgeLedger,expected:number){if(!revisionOk(expected)||ledger.revision!==expected)throw new KnowledgeFault("STALE_REVISION","نسخه تغییر کرده است؛ اطلاعات را دوباره دریافت کن.");}
// Cache only immutable APPROVED public metadata, not student-derived snapshots.
// Current active pointer and raw digest are checked on every read. Small TTL/LRU.
const approvedPayloadCache=new Map<string,{payload:KnowledgePayload;expiresAt:number}>();
const CACHE_TTL_MS=60000,CACHE_LIMIT=8;
function verifiedPayload(v:KnowledgeVersion,kind:KnowledgeKind,year:string):KnowledgePayload|null{
 try{
  if(!isId(v.id)||v.payload.kind!==kind||v.version!==v.payload.data.version)return null;
  const hash=digestFor(v.payload);
  if(v.digest!==hash||v.id!=="kv-"+hash)return null;
  const key=kind+":"+year+":"+hash,now=Date.now(),cached=approvedPayloadCache.get(key);
  if(v.status==="approved"&&cached&&cached.expiresAt>now){approvedPayloadCache.delete(key);approvedPayloadCache.set(key,cached);return structuredClone(cached.payload);}
  const parsed=parseKnowledgeInput(kind,year,v.payload.data);
  if(digestFor(parsed)!==hash)return null;
  if(v.status==="approved"){
   approvedPayloadCache.delete(key);approvedPayloadCache.set(key,{payload:structuredClone(parsed),expiresAt:now+CACHE_TTL_MS});
   while(approvedPayloadCache.size>CACHE_LIMIT)approvedPayloadCache.delete(approvedPayloadCache.keys().next().value!);
  }
  return parsed;
 }catch{return null;}
}
function validReview(v:KnowledgeVersion){
 return v.status==="approved"&&v.review?.rightsConfirmed===true&&typeof v.review.reviewedBy==="string"&&v.review.reviewedBy!==v.importedBy&&
  v.review.reviewedBy.trim().length>0&&refOk(v.review.sourceReviewRef)&&refOk(v.review.educationalReviewRef)&&Number.isFinite(Date.parse(v.review.reviewedAt));
}
function getVersion(ledger:KnowledgeLedger,id:string){
 const v=ledger.versions.find(x=>x.id===id);
 if(!v||!verifiedPayload(v,ledger.kind,ledger.academicYear))throw new KnowledgeFault("NOT_FOUND","نسخه پیدا نشد یا یکپارچگی آن قابل تأیید نیست.");
 return v;
}
export function activeKnowledge(ledger:KnowledgeLedger|null):KnowledgeVersion|null{
 if(!ledger||!isId(ledger.activeId))return null;
 const v=ledger.versions.find(x=>x.id===ledger.activeId);
 if(!v||!validReview(v)||!verifiedPayload(v,ledger.kind,ledger.academicYear))return null;
 // A current pointer without its matching activation audit is inconsistent.
 const last=[...ledger.history].reverse().find(e=>["activate","rollback","quarantine"].includes(e.action)&&e.before!==e.after);
 if(!last||last.after!==v.id||last.revision>ledger.revision)return null;
 return structuredClone(v);
}
export type KnowledgeVersionMeta={id:string;version:string;kind:KnowledgeKind;academicYear:string;digest:string;state:"approved"|"bundled-draft";reviewedAt?:string;importedAt?:string};
function metadata(v:KnowledgeVersion,kind:KnowledgeKind,academicYear:string):KnowledgeVersionMeta{
 return {id:v.id,version:v.version,kind,academicYear,digest:v.digest,state:"approved",reviewedAt:v.review?.reviewedAt,importedAt:v.importedAt};
}
function adminVersion(v:KnowledgeVersion){return {id:v.id,version:v.version,digest:v.digest,status:v.status,importedAt:v.importedAt,importedBy:v.importedBy,review:v.review,kind:v.payload.kind};}
function audit(ledger:KnowledgeLedger,action:KnowledgeEvent["action"],actor:KnowledgeActor,at:string,versionId:string,before:string|null,after:string|null,reason?:string){
 if(ledger.history.length>=MAX_EVENTS||ledger.history.length>=NORMAL_EVENT_LIMIT&&!["rollback","quarantine"].includes(action))throw new KnowledgeFault("LIMIT","ظرفیت تاریخچهٔ این مجموعه پر شده است؛ بایگانی کنترل‌شده لازم است.");
 ledger.revision++;ledger.history.push({revision:ledger.revision,action,actor:actor.id,at,versionId,before,after,...(reason?{reason}:{})});
}
export function createKnowledgeService(repo:KnowledgeRepository,clock:()=>Date=()=>new Date()){
 const read=async(kind:KnowledgeKind,year:string)=>{
  keyCheck(kind,year);const ledger=await repo.get(kind,year)??emptyLedger(kind,year);
  if(ledger.kind!==kind||ledger.academicYear!==year||!revisionOk(ledger.revision)||!Array.isArray(ledger.versions)||!Array.isArray(ledger.history))
   throw new KnowledgeFault("UNAVAILABLE","وضعیت ذخیرهٔ دانش قابل تأیید نیست.");
  return structuredClone(ledger);
 };
 const persist=async(expected:number,next:KnowledgeLedger)=>{
  if(!await repo.compareAndSet(expected,next))throw new KnowledgeFault("STALE_REVISION","نسخه هم‌زمان تغییر کرده است؛ دوباره دریافت کن.");
  return next;
 };
 return {
  async list(actor:KnowledgeActor,kind:KnowledgeKind,academicYear:string){
   actorOk(actor);const a=await read(kind,academicYear);
   return {kind,academicYear,revision:a.revision,activeId:activeKnowledge(a)?.id??null,storedActiveId:a.activeId,versions:a.versions.map(adminVersion),history:a.history};
  },
  async inspect(actor:KnowledgeActor,kind:KnowledgeKind,academicYear:string,versionId:string){
   actorOk(actor);const a=await read(kind,academicYear);const v=getVersion(a,versionId);
   return {revision:a.revision,activeId:a.activeId,version:structuredClone(v)};
  },
  async importDraft(actor:KnowledgeActor,input:{kind:KnowledgeKind;academicYear:string;expectedRevision:number;data:unknown}){
   actorOk(actor);keyCheck(input.kind,input.academicYear);
   let payload:KnowledgePayload;try{payload=parseKnowledgeInput(input.kind,input.academicYear,input.data);}catch(e){
    // Return a bounded schema/error location, not the raw uploaded content.
    const issue=(e as {issues?:{path?:unknown[];code?:string}[]}).issues?.[0];
    const details=issue?(" ("+(issue.path||[]).map(x=>String(x).slice(0,60)).join(".")+" / "+(issue.code||"invalid")+")"):"";
    throw new KnowledgeFault("INVALID_DOCUMENT","ساختار یا شواهد دادهٔ آموزشی معتبر نیست."+details);
   }
   const digest=digestFor(payload),id="kv-"+digest,a=await read(input.kind,input.academicYear),same=a.versions.find(v=>v.id===id);
   if(same){if(!verifiedPayload(same,input.kind,input.academicYear))throw new KnowledgeFault("VERSION_CONFLICT","نسخهٔ همسان قابل بازخوانی نیست.");return {revision:a.revision,version:adminVersion(same),idempotent:true};}
   checkRevision(a,input.expectedRevision);
   if(a.versions.some(v=>v.version===payload.data.version))throw new KnowledgeFault("VERSION_CONFLICT","شناسهٔ این نسخه قبلاً با محتوای دیگری ثبت شده است.");
   if(a.versions.length>=MAX_VERSIONS)throw new KnowledgeFault("LIMIT","تعداد نسخه‌های این مجموعه پر شده است؛ بایگانی کنترل‌شده لازم است.");
   const at=time(clock),v:KnowledgeVersion={id,version:payload.data.version,digest,importedAt:at,importedBy:actor.id,status:"draft",payload};
   a.versions.push(v);audit(a,"import",actor,at,id,a.activeId,a.activeId);
   await persist(input.expectedRevision,a);return {revision:a.revision,version:adminVersion(v),idempotent:false};
  },
  async approve(actor:KnowledgeActor,input:{kind:KnowledgeKind;academicYear:string;expectedRevision:number;versionId:string;digest:string;confirmed:boolean;rightsConfirmed:boolean;sourceReviewRef:string;educationalReviewRef:string}){
   actorOk(actor);const a=await read(input.kind,input.academicYear);checkRevision(a,input.expectedRevision);
   const v=getVersion(a,input.versionId);
   if(v.status!=="draft"||v.importedBy===actor.id)throw new KnowledgeFault("REVIEW_CONFLICT","بازبینی مستقل پیش‌نویس لازم است.");
   if(input.confirmed!==true||input.rightsConfirmed!==true||input.digest!==v.digest||!refOk(input.sourceReviewRef)||!refOk(input.educationalReviewRef))throw new KnowledgeFault("REVIEW_REQUIRED","تأیید صریح محتوای همین نسخه، حقوق استفاده و شواهد بازبینی لازم است.");
   const at=time(clock);v.review={reviewedBy:actor.id,reviewedAt:at,rightsConfirmed:true,sourceReviewRef:input.sourceReviewRef.trim(),educationalReviewRef:input.educationalReviewRef.trim()};v.status="approved";
   audit(a,"approve",actor,at,v.id,a.activeId,a.activeId);await persist(input.expectedRevision,a);
   return {revision:a.revision,version:adminVersion(v),activeId:a.activeId};
  },
  async activate(actor:KnowledgeActor,input:{kind:KnowledgeKind;academicYear:string;expectedRevision:number;versionId:string;confirmed:boolean;reason:string;rollback?:boolean}){
   actorOk(actor);const a=await read(input.kind,input.academicYear);checkRevision(a,input.expectedRevision);
   const v=getVersion(a,input.versionId);
   if(input.confirmed!==true||!refOk(input.reason)||!validReview(v))throw new KnowledgeFault("REVIEW_REQUIRED","نسخه باید بازبینی‌شده باشد و تغییر فعال‌سازی صریحاً تأیید شود.");
   if(input.rollback===true&&!a.history.some(e=>(e.action==="activate"||e.action==="rollback")&&e.after===v.id))throw new KnowledgeFault("REVIEW_REQUIRED","بازگشت فقط به نسخهٔ فعال‌شدهٔ قبلی ممکن است.");
   if(a.activeId===v.id){if(activeKnowledge(a))return {revision:a.revision,activeId:v.id,idempotent:true};throw new KnowledgeFault("UNAVAILABLE","اشاره‌گر فعال با تاریخچه سازگار نیست؛ نسخه را قرنطینه یا به نسخهٔ معتبر قبلی بازگردان.");}
   const before=a.activeId;a.activeId=v.id;audit(a,input.rollback?"rollback":"activate",actor,time(clock),v.id,before,v.id,input.reason.trim());
   await persist(input.expectedRevision,a);return {revision:a.revision,activeId:v.id,idempotent:false};
  },
  async quarantine(actor:KnowledgeActor,input:{kind:KnowledgeKind;academicYear:string;expectedRevision:number;versionId:string;confirmed:boolean;reason:string}){
   actorOk(actor);const a=await read(input.kind,input.academicYear);checkRevision(a,input.expectedRevision);const v=a.versions.find(v=>v.id===input.versionId);
   if(!v||!isId(input.versionId))throw new KnowledgeFault("NOT_FOUND","نسخه پیدا نشد.");
   if(input.confirmed!==true||!refOk(input.reason))throw new KnowledgeFault("REVIEW_REQUIRED","دلیل و تأیید لغو استفاده لازم است.");
   if(v.status==="quarantined"&&a.activeId!==v.id)return {revision:a.revision,activeId:a.activeId,idempotent:true};
   const before=a.activeId;v.status="quarantined";if(a.activeId===v.id)a.activeId=null;
   audit(a,"quarantine",actor,time(clock),v.id,before,a.activeId,input.reason.trim());
   await persist(input.expectedRevision,a);return {revision:a.revision,activeId:a.activeId,idempotent:false};
  },
 };
}
export type SaieKnowledgeTopic={
 id:string;bookId:string;subject:string;title:string;grade:10|11|12;fields:SaieField[];pageStart:number|null;pageEnd:number|null;
 sourceIds:string[];status:"verified";estimatedMinutes:number|null;
};
export type SaieKnowledgeExam={
 id:string;provider:"kanoon"|"maz"|"national";date:string;jalaliDate:string|null;scope:{topicIds:string[];kind:"new"|"review"|"mixed";scopeStatus:"verified"}[];
 sourceIds:string[];scopeIncomplete:boolean;documentEvidence?:{documentId:string;pdfPageNumbers:number[]}[];dateCertainty?:"scheduled";
};
export type SaieKnowledgeSnapshot={
 grade:SaieGrade;field:SaieField;academicYear:string;asOf:string;ready:boolean;gaps:string[];
 versions:Record<KnowledgeKind,KnowledgeVersionMeta|null>;
 bundledDrafts:KnowledgeVersionMeta[];
 topics:SaieKnowledgeTopic[];
 dependencies:CurriculumPayload["dependencies"];
 exams:SaieKnowledgeExam[];
 phase:PhasesPayload["phases"][number]|null;
 phaseOptions:PhasesPayload["phases"];
 evidenceRules:EvidencePayload["rules"];
 planningPolicy:RulesPayload["policy"]|null;
 ruleActivation:{enabled:string[];disabled:string[]}|null;
 sources:CurriculumPayload["sources"];
};
export type SaieKnowledgeInput={grade:SaieGrade;field:SaieField;academicYear:string;asOf:string};
type BundleReader=(kind:KnowledgeKind,academicYear:string)=>Promise<KnowledgePayload|null>;
const bundleFiles:Partial<Record<KnowledgeKind,string>>={curriculum:"curriculum-v1405.json",calendar:"calendar-v1405.json",phases:"academic-phases-v1.json",evidence:"evidence-v1.json",coverage:"coverage-v1405.json"};
export async function readBundledSaieResearch(kind:KnowledgeKind,academicYear:string):Promise<KnowledgePayload|null>{
 // Only the checked-in research versions and a fixed path set are read. These
 // are DRAFT references and cannot become active without independent approval.
 const name=bundleFiles[kind];
 if(!name||((kind==="evidence"||kind==="phases")?academicYear!=="general":academicYear!=="1405-1406"))return null;
 const relative=new URL(import.meta.url).pathname.endsWith("/api/start.mjs")?"../data/saie/":"../../data/saie/";
 try{const content=await readFile(new URL(relative+name,import.meta.url),"utf8");return parseKnowledgeInput(kind,academicYear,JSON.parse(content));}
 catch{return null;}
}
export function previewKnowledgeImport(kind:KnowledgeKind,academicYear:string,data:unknown){
 const p=parseKnowledgeInput(kind,academicYear,data),digest=digestFor(p);
 return {kind,academicYear,digest,id:"kv-"+digest,version:p.data.version,state:"draft" as const,bytes:Buffer.byteLength(canonical(p),"utf8")};
}
export async function previewBundledSaieResearch(kind:KnowledgeKind,academicYear:string){
 const p=await readBundledSaieResearch(kind,academicYear);if(!p)return null;
 return {kind,academicYear,digest:digestFor(p),version:p.data.version,data:p.data,state:"bundled-draft" as const};
}
function dateValid(value:string){const n=Date.parse(value);return /^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===value;}
type PayloadMap={curriculum:CurriculumPayload;calendar:CalendarPayload;phases:PhasesPayload;evidence:EvidencePayload;rules:RulesPayload;coverage:CoveragePayload};
function selectPayload<K extends KnowledgeKind>(v:KnowledgeVersion|null,kind:K):PayloadMap[K]|null{
 if(!v||v.payload.kind!==kind)return null;
 return v.payload.data as PayloadMap[K];
}
export async function loadSaieKnowledge(input:SaieKnowledgeInput,reader?:KnowledgeReader,bundleReader?:BundleReader):Promise<SaieKnowledgeSnapshot>{
 const grade=gradeSchema.parse(input.grade),field=fieldSchema.parse(input.field),year=academicYearSchema.parse(input.academicYear);
 if(year==="general"||!dateValid(input.asOf))throw new KnowledgeFault("INVALID_DOCUMENT","سال تحصیلی و تاریخ ارزیابی لازم است.");
 const gaps:string[]=[],versions=Object.fromEntries(KNOWLEDGE_KINDS.map(k=>[k,null])) as SaieKnowledgeSnapshot["versions"];
 const bundledDrafts:KnowledgeVersionMeta[]=[],active={} as Record<KnowledgeKind,KnowledgeVersion|null>;
 let source:KnowledgeReader;
 try{source=reader??(await import("./knowledgeRuntime")).mongoKnowledgeRepository;}catch{source={get:async()=>null};gaps.push("پایگاه دانش فعال در دسترس نیست؛ موتور محلی بدون این داده‌ها ادامه می‌دهد.");}
 const bundles=bundleReader??(reader?undefined:readBundledSaieResearch);
 const readVersion=async(k:KnowledgeKind,y:string)=>{let timer:ReturnType<typeof setTimeout>|undefined;try{return activeKnowledge(await Promise.race([source.get(k,y),new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error("knowledge timeout")),2000);})]));}finally{if(timer)clearTimeout(timer);}};
 await Promise.all(KNOWLEDGE_KINDS.map(async kind=>{
  const primaryYear=kind==="evidence"||kind==="phases"?"general":year;
  let v:KnowledgeVersion|null=null,acceptedYear=primaryYear;
  try{
   // Dated phases/rules are exact-year overrides; never reuse another year.
   if(kind==="phases"){v=await readVersion(kind,year);if(v)acceptedYear=year;}
   if(!v)v=await readVersion(kind,primaryYear);
   if(!v&&kind==="rules"){v=await readVersion(kind,"general");if(v)acceptedYear="general";}
  }catch{gaps.push("خواندن نسخهٔ "+kind+" ممکن نشد؛ داده‌ای فرض نمی‌شود.");}
  active[kind]=v;
  if(v){versions[kind]=metadata(v,kind,acceptedYear);return;}
  if(bundles){
   try{const p=await bundles(kind,primaryYear);if(p&&p.kind===kind){const digest=digestFor(p);bundledDrafts.push({id:"kv-"+digest,version:p.data.version,kind,academicYear:primaryYear,digest,state:"bundled-draft"});}}
   catch{/* Draft research is optional; no fallback into decisions. */}
  }
 }));
 const curriculum=selectPayload(active.curriculum,"curriculum"),calendar=selectPayload(active.calendar,"calendar");
 const phases=selectPayload(active.phases,"phases"),evidence=selectPayload(active.evidence,"evidence"),rules=selectPayload(active.rules,"rules");
 const profileId=grade+"-"+field,p=curriculum?.profiles.find(p=>p.id===profileId&&p.status==="verified");
 const topics:SaieKnowledgeTopic[]=[];
 if(!curriculum)gaps.push("نسخهٔ تأییدشدهٔ کتاب‌های سال تحصیلی در دسترس نیست.");
 else if(!p)gaps.push("پوشش کتاب‌های این پایه و رشته هنوز تأیید نشده است.");
 else for(const b of curriculum.books.filter(b=>p.bookIds.includes(b.id)&&b.status==="verified")){
  for(const t of b.topics.filter(t=>t.status==="verified"))topics.push({id:t.id,bookId:b.id,subject:b.title,title:t.title,grade:b.grade,fields:b.fields,pageStart:t.pageStart,pageEnd:t.pageEnd,sourceIds:t.sourceIds,status:"verified",estimatedMinutes:t.estimatedMinutes??null});
 }
 if(p&&!topics.length)gaps.push("مبحث تأییدشده برای این پایه و رشته ثبت نشده است.");
 const topicIds=new Set(topics.map(t=>t.id));
 const dependencies=(curriculum?.dependencies||[]).filter(d=>d.status==="verified"&&topicIds.has(d.fromTopicId)&&topicIds.has(d.toTopicId)&&!d.inferred);
 const exams:SaieKnowledgeExam[]=[];
 if(!calendar)gaps.push("نسخهٔ تأییدشدهٔ تقویم این سال تحصیلی در دسترس نیست.");
 else {
  const upper=new Date(Date.parse(input.asOf)+90*86400000).toISOString().slice(0,10);
  const upcoming=calendar.exams.filter(e=>e.status==="verified"&&e.date&&e.date>=input.asOf&&e.date<=upper&&e.profiles.includes(profileId));
  if(upcoming.some(e=>e.dateCertainty==="tentative"))gaps.push("تاریخ بعضی آزمون‌های منتشرشده موقتی است و مهلت قطعی محسوب نمی‌شود.");
  const events=upcoming.filter(e=>e.dateCertainty!=="tentative").sort((a,b)=>a.date!.localeCompare(b.date!)).slice(0,40);
  for(const e of events){
   const scopes=e.scope.filter(s=>s.scopeStatus==="verified"&&s.kind!=="unknown"&&s.topicIds.length>0&&s.topicIds.every(id=>topicIds.has(id))).map(s=>({topicIds:s.topicIds,kind:s.kind as "new"|"review"|"mixed",scopeStatus:"verified" as const}));
   const scopeIncomplete=scopes.length!==e.scope.length||!scopes.length;
   exams.push({id:e.id,provider:e.provider,date:e.date!,jalaliDate:e.jalaliDate,scope:scopes,sourceIds:e.sourceIds,scopeIncomplete,documentEvidence:e.documentEvidence,dateCertainty:e.dateCertainty==="scheduled"?"scheduled":undefined});
  }
  if(!events.length)gaps.push("آزمون آیندهٔ تأییدشده برای این پایه و رشته در بازهٔ ۹۰ روزه ثبت نشده است.");
  if(exams.some(e=>e.scopeIncomplete))gaps.push("تاریخ بعضی آزمون‌ها تأیید شده ولی بودجه‌بندی دقیق آن‌ها کامل یا منطبق با مباحث نیست.");
 }
 const evidenceSourceIds=new Set(evidence?.sources.map(s=>s.id)||[]);
 const phaseOptions=(phases?.phases||[]).filter(p=>p.sourceIds.length>0&&p.sourceIds.every(id=>evidenceSourceIds.has(id)));
 if(phases&&phaseOptions.length!==phases.phases.length)gaps.push("برخی راهبردهای فاز، مرجع علمی فعال و منطبق ندارند.");
 const matchingPhases=phaseOptions.filter(p=>p.startDate&&p.endDate&&p.startDate<=input.asOf&&p.endDate>=input.asOf&&!!p.dateSourceIds?.length&&p.dateSourceIds.every(id=>calendar?.sources.some(s=>s.id===id&&s.status==="verified"&&["official","provider"].includes(s.kind)))&&(!p.profiles||p.profiles.includes(profileId)));
 const phase=matchingPhases.length===1?matchingPhases[0]:null;
 if(!phase)gaps.push("فاز تاریخ‌دار و تأییدشدهٔ یکتا برای هفتهٔ فعلی ثبت نشده است.");
 if(!evidence)gaps.push("نسخهٔ بازبینی‌شدهٔ شواهد علمی هنوز فعال نیست.");
 if(!rules)gaps.push("پیکربندی وزن‌ها از پایگاه دانش فعال نشده است؛ فقط سیاست محلیِ نسخه‌دار موتور قابل استفاده است.");
 const sources=[...(curriculum?.sources||[]),...(calendar?.sources||[])].filter(s=>s.status==="verified").filter((s,i,a)=>a.findIndex(v=>v.id===s.id&&v.url===s.url)===i);
 return {grade,field,academicYear:year,asOf:input.asOf,ready:!!p&&topics.length>0&&exams.some(e=>e.scope.length>0),
  gaps:[...new Set(gaps)].sort(),versions,bundledDrafts:bundledDrafts.sort((a,b)=>a.kind.localeCompare(b.kind)),topics,dependencies,exams,phase,phaseOptions,
  evidenceRules:evidence?.rules||[],planningPolicy:rules?.policy??null,ruleActivation:rules?{enabled:rules.enabledRules,disabled:rules.disabledRules}:null,sources};
}
