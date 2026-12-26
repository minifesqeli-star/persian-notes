import { EXAM_DIFFICULTIES, EXAM_SOURCES, EXTERNAL_SCORE_RULE, isExamDate } from "../../externalExamInput";
import { netPercent } from "../../examEvidence";
import type { CauseCode, QuestionAnnotation } from "./exam";

export const STRUCTURED_EXAM_ORIGIN="coach-structured-v1";
export const MAX_METADATA_QUESTIONS=200;
export const MAX_METADATA_BYTES=128*1024;
export const METADATA_HEADERS=["number","subject","topic","state","classificationSource","classificationRef","difficulty","difficultySource","difficultyRef","skill","skillSource","skillRef","timeSeconds","timeSource","timeRef","cause","causeSource","causeRef"] as const;
const REQUIRED_HEADERS=METADATA_HEADERS.slice(0,7);
export const METADATA_CSV_TEMPLATE=METADATA_HEADERS.join(",")+"\n";
const STATES={correct:"درست",wrong:"غلط",blank:"نزده","درست":"درست","غلط":"غلط","نزده":"نزده"} as const;
type Status=typeof STATES[keyof typeof STATES];
type ClassificationSource="coach-classified"|"report-label";
type LabelSource="coach-provided"|"report-label";
type TimeSource="student-reported"|"coach-reported"|"timer-log-reported";
type CauseSource="student-reported"|"coach-reviewed";
type StateBasis="provided-key"|"score-sheet";
type Source=typeof EXAM_SOURCES[number];
type Difficulty=typeof EXAM_DIFFICULTIES[number];

export class ExamMetadataError extends Error {
 constructor(message:string,readonly row?:number){super(row===undefined?message:"ردیف "+row+": "+message);this.name="ExamMetadataError";}
}
const invalid=(message:string,row?:number):never=>{throw new ExamMetadataError(message,row)};
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const text=(v:unknown)=>typeof v==="string"?v.trim():"";
const absent=(v:unknown)=>v===undefined||v===null||typeof v==="string"&&!v.trim();
const digits=(v:string)=>v.replace(/[۰-۹٠-٩]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".includes(c)?"۰۱۲۳۴۵۶۷۸۹".indexOf(c):"٠١٢٣٤٥٦٧٨٩".indexOf(c)));
const number=(v:unknown)=>typeof v==="number"?v:typeof v==="string"&&/^-?\d+(?:\.\d+)?$/.test(digits(v.trim()))?Number(digits(v.trim())):NaN;
const int=(v:unknown,lo:number,hi:number)=>{const n=number(v);return Number.isInteger(n)&&n>=lo&&n<=hi?n:null};
const decimal=(v:unknown,lo:number,hi:number)=>{const n=number(v);return Number.isFinite(n)&&n>=lo&&n<=hi?n:null};
const oneOf=<T extends string>(values:readonly T[],v:unknown):T|null=>values.find(x=>x===text(v))??null;
const KEYS=new Set<string>(METADATA_HEADERS);
const CLASSIFICATIONS:readonly ClassificationSource[]=["coach-classified","report-label"];
const LABELS:readonly LabelSource[]=["coach-provided","report-label"];
const TIMES:readonly TimeSource[]=["student-reported","coach-reported","timer-log-reported"];
const CAUSES:readonly CauseCode[]=["concept","calculation","retrieval","time","reading","strategy"];
const CAUSE_SOURCES:readonly CauseSource[]=["student-reported","coach-reviewed"];
const BASIS:readonly StateBasis[]=["provided-key","score-sheet"];

/** References are opaque internal evidence IDs, not account credentials,
 * phone numbers, full URLs, personal documents or copyrighted question text. */
function ref(v:unknown,field:string,row?:number){
 const value=text(v),normalized=digits(value);
 if(!value||value.length>120||!/^[-_:.\p{L}\p{N}\p{Zs}]+$/u.test(value)||/\d{7,}/.test(normalized)||/^https?:/i.test(value))invalid(field+" باید شناسه داخلی کوتاه و بدون اطلاعات تماس باشد.",row);
 return value;
}
function label(v:unknown,field:string,maximum:number,row?:number){
 const value=text(v);
 if(!value||value.length>maximum||/[\r\n\t@؟?]/.test(value)||/https?:\/\//i.test(value)||/^[-+=@]/.test(value)||/\d{7,}/.test(digits(value)))invalid(field+" باید یک عنوان کوتاه آموزشی، بدون سؤال کامل یا اطلاعات تماس باشد.",row);
 return value;
}
/** Strict CSV line parser. Quoted commas and doubled quotes allowed; newline
 * within any metadata field deliberately rejected. No formula evaluation. */
function csvLine(line:string,row:number):string[]{
 const fields:string[]=[];let current="",quoted=false,closed=false;
 for(let i=0;i<line.length;i++){
  const ch=line[i];
  if(quoted){
   if(ch==='"'&&line[i+1]==='"'){current+='"';i++}
   else if(ch==='"'){quoted=false;closed=true}
   else current+=ch;
  }else if(ch===","){fields.push(current.trim());current="";closed=false}
  else if(ch==='"'&&!current.trim()&&!closed){current="";quoted=true}
  else if(closed){if(ch!==" "&&ch!=="\t")invalid("نحوه نقل‌قول CSV معتبر نیست.",row)}
  else if(ch==='"')invalid("نحوه نقل‌قول CSV معتبر نیست.",row);
  else current+=ch;
 }
 if(quoted)invalid("نقل‌قول CSV بسته نشده است؛ فیلد چندخطی مجاز نیست.",row);
 fields.push(current.trim());return fields;
}
function parseRows(format:unknown,raw:unknown):unknown[]{
 if(typeof raw!=="string"||!raw.trim()||new TextEncoder().encode(raw).length>MAX_METADATA_BYTES)invalid("فایل یا متن فراداده خالی یا بیش از ۱۲۸ کیلوبایت است.");
 const input=(raw as string).replace(/^\uFEFF/,"").trim();
 if(format==="json"){
   let parsed:unknown;try{parsed=JSON.parse(input)}catch{invalid("JSON معتبر نیست؛ آرایهٔ ردیف‌های سؤال ارائه کن.")}
   if(!Array.isArray(parsed))invalid("JSON باید فقط آرایهٔ ردیف‌های سؤال باشد.");
   return parsed as unknown[];
 }
 if(format!=="csv")return invalid("قالب ورودی باید CSV یا JSON باشد.");
 const lines=input.split(/\r?\n/).filter(l=>l.trim());
 const headers=csvLine(lines[0],1);
 if(new Set(headers).size!==headers.length||headers.some(h=>!KEYS.has(h))||REQUIRED_HEADERS.some(h=>!headers.includes(h)))invalid("سرستون‌های CSV ناقص، تکراری یا غیرمجازند.",1);
 if(lines.length-1>MAX_METADATA_QUESTIONS)invalid("حداکثر ۲۰۰ سؤال مجاز است.");
 return lines.slice(1).map((line,i)=>{
   const values=csvLine(line,i+2);
   if(values.length!==headers.length)invalid("تعداد ستون‌های ردیف با سرستون برابر نیست.",i+2);
   return Object.fromEntries(headers.map((h,j)=>[h,values[j]]));
 });
}

export type ImportedQuestionMetadata={
 number:number;subject:string;topic:string;status:Status;difficulty:Difficulty;
 classification:{source:ClassificationSource;reference:string};
 difficultyEvidence:{source:LabelSource;reference:string}|null;
 skill:{label:string;source:LabelSource;reference:string}|null;
 timing:{seconds:number;source:TimeSource;reference:string}|null;
 cause:{code:CauseCode;source:CauseSource;reference:string}|null;
};
export type StructuredExamDraft={
 origin:typeof STRUCTURED_EXAM_ORIGIN;title:string;source:Source;examDate:string;
 scoringRule:typeof EXTERNAL_SCORE_RULE;sourceRef:string;stateBasis:StateBasis;
 expectedTotal:number;expectedCounts?:{correct:number;wrong:number;blank:number};
 expectedPercent?:number;rank?:number;scaled?:number;
 rows:ImportedQuestionMetadata[];
 score:{correct:number;wrong:number;blank:number;total:number;percent:number};
 officialVerification:"unverified-coach-import";
};
function normalizeRow(raw:unknown,index:number):ImportedQuestionMetadata{
 if(!object(raw)||Object.keys(raw).some(k=>!KEYS.has(k)))invalid("فقط فراداده تعریف‌شده مجاز است؛ متن سؤال، گزینه، کلید یا شناسه رسمی وارد نکن.",index);
 const o=raw as Record<string,unknown>;
 const n=int(o.number,1,MAX_METADATA_QUESTIONS),state=oneOf(Object.keys(STATES),o.state);
 if(n===null||!state)invalid("شماره یا وضعیت پاسخ معتبر نیست.",index);
 const classificationSource=oneOf(CLASSIFICATIONS,o.classificationSource);
 if(!classificationSource)invalid("منشأ دسته‌بندی درس و مبحث لازم است.",index);
 const difficulty=oneOf(EXAM_DIFFICULTIES,o.difficulty);
 if(!difficulty)invalid("سطح دشواری ثبت‌شده یا «نامشخص» را مشخص کن.",index);
 let difficultyEvidence:ImportedQuestionMetadata["difficultyEvidence"]=null;
 if(difficulty!=="نامشخص"){
   const source=oneOf(LABELS,o.difficultySource);
   if(!source)invalid("منشأ برچسب دشواری لازم است.",index);
   difficultyEvidence={source:source!,reference:ref(o.difficultyRef,"مرجع دشواری",index)};
 }else if(!absent(o.difficultySource)||!absent(o.difficultyRef))invalid("برای دشواری نامشخص، شاهد ساختگی ثبت نکن.",index);
 let skill:ImportedQuestionMetadata["skill"]=null;
 if(!absent(o.skill)||!absent(o.skillSource)||!absent(o.skillRef)){
   const source=oneOf(LABELS,o.skillSource);
   if(!source)invalid("منشأ مهارت لازم است.",index);
   skill={label:label(o.skill,"عنوان مهارت",80,index),source:source!,reference:ref(o.skillRef,"مرجع مهارت",index)};
 }
 let timing:ImportedQuestionMetadata["timing"]=null;
 if(!absent(o.timeSeconds)||!absent(o.timeSource)||!absent(o.timeRef)){
   const seconds=decimal(o.timeSeconds,0,14400),source=oneOf(TIMES,o.timeSource);
   if(seconds===null||!source)invalid("زمان (ثانیه) و منشأ گزارش زمان را کامل وارد کن؛ زمان اندازه‌گیری‌شده رسمی از این فرم قابل تأیید نیست.",index);
   timing={seconds:seconds!,source:source!,reference:ref(o.timeRef,"مرجع زمان",index)};
 }
 let cause:ImportedQuestionMetadata["cause"]=null;
 if(!absent(o.cause)||!absent(o.causeSource)||!absent(o.causeRef)){
   const code=oneOf(CAUSES,o.cause),source=oneOf(CAUSE_SOURCES,o.causeSource);
   if(!code||!source||STATES[state as keyof typeof STATES]==="درست")invalid("علت احتمالی فقط برای غلط یا نزده و با منشأ بازبینی یا گزارش دانش‌آموز مجاز است.",index);
   cause={code:code!,source:source!,reference:ref(o.causeRef,"مرجع علت احتمالی",index)};
 }
 return {number:n!,subject:label(o.subject,"درس",80,index),topic:label(o.topic,"مبحث",140,index),status:STATES[state as keyof typeof STATES],
   difficulty:difficulty!,classification:{source:classificationSource!,reference:ref(o.classificationRef,"مرجع طبقه‌بندی",index)},
   difficultyEvidence,skill,timing,cause};
}
const INPUT_KEYS=new Set(["title","source","examDate","scoringRule","sourceRef","stateBasis","format","raw","expectedTotal","expectedCounts","expectedPercent","rank","scaled"]);
export function parseStructuredExamImport(raw:unknown):StructuredExamDraft{
 if(!object(raw)||Object.keys(raw).some(key=>!INPUT_KEYS.has(key)))invalid("ورودی فراداده معتبر نیست؛ کلید رسمی یا مجوز تأیید رسمی از این فرم پذیرفته نمی‌شود.");
 const input=raw as Record<string,unknown>;
 const source=oneOf(EXAM_SOURCES,input.source),examDate=text(input.examDate),basis=oneOf(BASIS,input.stateBasis);
 if(!source||!isExamDate(examDate)||!basis)invalid("منبع، تاریخ معتبر و مبنای وضعیت پاسخ باید مشخص باشند.");
 if(input.scoringRule!==EXTERNAL_SCORE_RULE)invalid("قاعده نمره‌دهی باید صریحاً تأیید شود؛ فقط نمره منفی یک‌سوم پشتیبانی می‌شود.");
 const expectedTotal=int(input.expectedTotal,1,MAX_METADATA_QUESTIONS);
 if(expectedTotal===null)invalid("تعداد کل سؤال باید بین ۱ تا ۲۰۰ و مطابق کارنامه باشد.");
 const rows=parseRows(input.format,input.raw);
 if(rows.length!==expectedTotal)invalid("تعداد ردیف‌ها با تعداد کل سؤال اعلام‌شده برابر نیست.");
 const normalized=rows.map((r,i)=>normalizeRow(r,i+1)).sort((a,b)=>a.number-b.number);
 if(new TextEncoder().encode(JSON.stringify(flattenRows(normalized))).length>MAX_METADATA_BYTES)invalid("حجم فراداده پس از بازکردن ستون‌ها بیش از ۱۲۸ کیلوبایت است؛ برچسب‌ها را کوتاه‌تر کن.");
 if(normalized.some((r,i)=>r.number!==i+1))invalid("شماره سؤال‌ها باید یکتا و پیوسته، از ۱ تا تعداد کل باشند.");
 const correct=normalized.filter(r=>r.status==="درست").length,wrong=normalized.filter(r=>r.status==="غلط").length,blank=normalized.length-correct-wrong,total=normalized.length;
 const percent=netPercent({correct,wrong,blank,total})!;
 let expectedCounts:StructuredExamDraft["expectedCounts"];
 if(!absent(input.expectedCounts)){
   const c=input.expectedCounts;
   if(!object(c)||Object.keys(c).length!==3||Object.keys(c).some(k=>!["correct","wrong","blank"].includes(k)))invalid("شمارش مرجع باید هر سه مقدار درست، غلط و نزده را داشته باشد.");
   const e=c as Record<string,unknown>;
   const a=int(e.correct,0,total),b=int(e.wrong,0,total),d=int(e.blank,0,total);
   if(a!==correct||b!==wrong||d!==blank)invalid("شمارش درست، غلط و نزده ردیف‌ها با شمارش مرجع یکسان نیست.");
   expectedCounts={correct:a!,wrong:b!,blank:d!};
 }
 let expectedPercent:number|undefined;
 if(!absent(input.expectedPercent)){
   const p=decimal(input.expectedPercent,-33.34,100);
   if(p===null||Math.round(p*10)/10!==percent)invalid("درصد مرجع پس از گرد کردن یک رقم اعشار با نتیجه محاسبه‌شده سازگار نیست.");
   expectedPercent=p!;
 }
 const rank=absent(input.rank)?undefined:int(input.rank,1,9999999),scaled=absent(input.scaled)?undefined:int(input.scaled,0,99999);
 if(rank===null||scaled===null)invalid("رتبه یا تراز گزارش‌شده معتبر نیست.");
 return {origin:STRUCTURED_EXAM_ORIGIN,title:label(input.title,"عنوان آزمون",140),source:source!,examDate,scoringRule:EXTERNAL_SCORE_RULE,
   sourceRef:ref(input.sourceRef,"شناسه مرجع کارنامه"),stateBasis:basis!,expectedTotal:expectedTotal!,rows:normalized,score:{correct,wrong,blank,total,percent},
   ...(expectedCounts?{expectedCounts}:{}),...(expectedPercent!==undefined?{expectedPercent}:{}),...(rank!==undefined&&rank!==null?{rank}:{}),...(scaled!==undefined&&scaled!==null?{scaled}:{}),officialVerification:"unverified-coach-import"};
}
function flattenRows(rows:ImportedQuestionMetadata[]){
 return rows.map(r=>({number:r.number,subject:r.subject,topic:r.topic,state:r.status,
  classificationSource:r.classification?.source,classificationRef:r.classification?.reference,difficulty:r.difficulty,
  difficultySource:r.difficultyEvidence?.source,difficultyRef:r.difficultyEvidence?.reference,
  skill:r.skill?.label,skillSource:r.skill?.source,skillRef:r.skill?.reference,timeSeconds:r.timing?.seconds,timeSource:r.timing?.source,timeRef:r.timing?.reference,
  cause:r.cause?.code,causeSource:r.cause?.source,causeRef:r.cause?.reference}));
}
/** Rebuild the validated form from normalized data. No raw CSV/JSON source
 * is retained, and any tampering or unsupported state fails closed. */
export function revalidateStructuredExamDraft(value:unknown):StructuredExamDraft{
 if(!object(value)||value.origin!==STRUCTURED_EXAM_ORIGIN||value.officialVerification!=="unverified-coach-import"||!Array.isArray(value.rows)||value.rows.some(r=>!object(r)))invalid("پیش‌نویس معتبر نیست.");
 const v=value as unknown as StructuredExamDraft;
 const rows=flattenRows(v.rows);
 const restored=parseStructuredExamImport({title:v.title,source:v.source,examDate:v.examDate,scoringRule:v.scoringRule,sourceRef:v.sourceRef,stateBasis:v.stateBasis,expectedTotal:v.expectedTotal,expectedCounts:v.expectedCounts,expectedPercent:v.expectedPercent,rank:v.rank,scaled:v.scaled,format:"json",raw:JSON.stringify(rows)});
 if(!v.score||restored.score.correct!==v.score.correct||restored.score.wrong!==v.score.wrong||restored.score.blank!==v.score.blank||restored.score.total!==v.score.total||restored.score.percent!==v.score.percent)invalid("شمارش پیش‌نویس تغییر کرده است.");
 return restored;
}
/** Existing scored result row contract; no raw answers/keys/question text. */
export function structuredResultFields(draft:StructuredExamDraft,resultId:string){
 const d=revalidateStructuredExamDraft(draft);
 return {title:d.title,source:d.source,examDate:d.examDate,scoringRule:d.scoringRule,
  ...(d.rank!==undefined?{rank:d.rank}:{}),...(d.scaled!==undefined?{scaled:d.scaled}:{}),
  correct:d.score.correct,wrong:d.score.wrong,blank:d.score.blank,percent:d.score.percent,
  rows:d.rows.map(r=>({number:r.number,subject:r.subject,topic:r.topic,difficulty:r.difficulty,status:r.status})),
  metadataOrigin:STRUCTURED_EXAM_ORIGIN,stateBasis:d.stateBasis,officialVerification:d.officialVerification,metadataSourceRef:d.sourceRef,
  ...(d.expectedCounts?{metadataDeclaredCounts:d.expectedCounts}:{}),...(d.expectedPercent!==undefined?{metadataDeclaredPercent:d.expectedPercent}:{}),
  metadataAnnotations:d.rows.map((r):QuestionAnnotation=>({resultId,number:r.number,
   classification:r.classification,reportedDifficulty:r.difficultyEvidence||undefined,reportedSkill:r.skill||undefined,
   timing:r.timing||undefined,cause:r.cause||undefined}))
 };
}
/** Deterministic row fingerprint for stale UI detection only, not auth.
 * It contains no question text/key and never substitutes server scope checks. */
export function metadataRowSignature(input:unknown):string|null{
 if(!Array.isArray(input)||input.length<1||input.length>MAX_METADATA_QUESTIONS)return null;
 const rows:{number:number;subject:string;topic:string;difficulty:string;status:string}[]=[];
 for(const raw of input){
   if(!object(raw)||!Number.isInteger(raw.number)||typeof raw.subject!=="string"||!raw.subject.trim()||typeof raw.topic!=="string"||!raw.topic.trim()||
     !oneOf(EXAM_DIFFICULTIES,raw.difficulty)||!["درست","غلط","نزده"].includes(text(raw.status)))return null;
   rows.push({number:raw.number as number,subject:raw.subject.trim(),topic:raw.topic.trim(),difficulty:text(raw.difficulty),status:text(raw.status)});
 }
 rows.sort((a,b)=>a.number-b.number);if(rows.some((r,i)=>r.number!==i+1))return null;
 let hash=0xcbf29ce484222325n;
 for(const byte of new TextEncoder().encode(JSON.stringify(rows)))hash=BigInt.asUintN(64,(hash^BigInt(byte))*0x100000001b3n);
 return hash.toString(16).padStart(16,"0");
}
/** Sanitize coach-imported metadata from persisted result. It never grants
 * reviewed curriculum mapping or official recorded timing, even if a forged
 * client object includes those names. */
export function importedQuestionAnnotations(result:unknown):QuestionAnnotation[]{
 if(!object(result)||result.metadataOrigin!==STRUCTURED_EXAM_ORIGIN||result.officialVerification!=="unverified-coach-import"||!Array.isArray(result.metadataAnnotations)||!Array.isArray(result.rows)||typeof result._id!=="string"||result.metadataAnnotations.length>MAX_METADATA_QUESTIONS)return [];
 if(result.rowSignature!==undefined&&(typeof result.rowSignature!=="string"||result.rowSignature!==metadataRowSignature(result.rows)))return [];
 const mapped=new Map<number,Record<string,unknown>>(),duplicates=new Set<number>();
 for(const raw of result.metadataAnnotations){
   if(!object(raw)||raw.resultId!==result._id||!Number.isInteger(raw.number))continue;
   const n=raw.number as number;
   if(mapped.has(n)){mapped.delete(n);duplicates.add(n);continue}
   if(!duplicates.has(n))mapped.set(n,raw);
 }
 const clean:QuestionAnnotation[]=[];
 for(const raw of result.rows){
   if(!object(raw)||!Number.isInteger(raw.number))continue;
   const a=mapped.get(raw.number as number);if(!a)continue;
   try{
    const c=object(a.classification)?a.classification:{},d=object(a.reportedDifficulty)?a.reportedDifficulty:{},s=object(a.reportedSkill)?a.reportedSkill:{},t=object(a.timing)?a.timing:{},cause=object(a.cause)?a.cause:{};
    const r=normalizeRow({number:raw.number,subject:raw.subject,topic:raw.topic,state:raw.status,difficulty:raw.difficulty,
     classificationSource:c.source,classificationRef:c.reference,difficultySource:d.source,difficultyRef:d.reference,
     skill:s.label,skillSource:s.source,skillRef:s.reference,timeSeconds:t.seconds,timeSource:t.source,timeRef:t.reference,
     cause:cause.code,causeSource:cause.source,causeRef:cause.reference},raw.number as number);
    clean.push({resultId:result._id,number:r.number,classification:r.classification,reportedDifficulty:r.difficultyEvidence||undefined,
     reportedSkill:r.skill||undefined,timing:r.timing||undefined,cause:r.cause||undefined});
   }catch{/* malformed annotation is ignored, never used to upgrade evidence */}
 }
 return clean;
}

/** Bounded, coach-only selected-result projection. Caller must already have
 * scoped the actual result to assigned coach and feature entitlement. */
export function selectedImportedMetadata(result:unknown){
 if(!object(result)||typeof result._id!=="string"||result.metadataOrigin!==STRUCTURED_EXAM_ORIGIN||result.officialVerification!=="unverified-coach-import"||
   !oneOf(BASIS,result.stateBasis)||!Array.isArray(result.rows)||result.rows.length<1||result.rows.length>MAX_METADATA_QUESTIONS||
   !Array.isArray(result.metadataAnnotations)||result.metadataAnnotations.length!==result.rows.length)return null;
 try{
   const sourceRef=ref(result.metadataSourceRef,"شناسه مرجع کارنامه"),metadataAnnotations=importedQuestionAnnotations(result),rowSignature=metadataRowSignature(result.rows);
   const nums=metadataAnnotations.map(a=>a.number).sort((a,b)=>a-b);
   if(!rowSignature||metadataAnnotations.length!==result.rows.length||nums.some((n,i)=>n!==i+1))return null;
   return {resultId:result._id,rowSignature,metadataOrigin:STRUCTURED_EXAM_ORIGIN,stateBasis:oneOf(BASIS,result.stateBasis)!,officialVerification:"unverified-coach-import" as const,metadataSourceRef:sourceRef,metadataAnnotations};
 }catch{return null}
}
