/* SAIE Phase 10: public educational metadata only. No student data or scraped raw textbooks. */
import {z} from "zod";
import jalali from "jalaali-js";
export const KNOWLEDGE_KINDS=["curriculum","calendar","phases","evidence","rules","coverage"] as const;
export type KnowledgeKind=typeof KNOWLEDGE_KINDS[number];
export const kindSchema=z.enum(KNOWLEDGE_KINDS);
export const academicYearSchema=z.string().regex(/^(?:13\d{2}|14\d{2})-(?:13\d{2}|14\d{2})$|^general$/).refine(v=>v==="general"||Number(v.slice(5))===Number(v.slice(0,4))+1,"academic year must span consecutive years");
export const fieldSchema=z.enum(["experimental","math","humanities"]);
export const gradeSchema=z.union([z.literal(10),z.literal(11),z.literal(12),z.literal("graduate")]);
export type SaieField=z.infer<typeof fieldSchema>;
export type SaieGrade=z.infer<typeof gradeSchema>;
const key=z.string().trim().min(1).max(160).regex(/^[a-zA-Z0-9._:-]+$/);
const name=z.string().trim().min(1).max(300);
const text=z.string().trim().max(2000);
const list=z.array(text).max(100);
const sourceRefs=z.array(key).max(50);
const status=z.enum(["verified","partial","unverified"]);
const confidence=z.enum(["low","medium","high"]);
const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(v=>{const n=Date.parse(v);return Number.isFinite(n)&&new Date(n).toISOString().slice(0,10)===v;});
const timestamp=z.union([date,z.string().datetime({offset:true})]);
const httpUrl=z.string().url().max(1200).refine(v=>{try{const u=new URL(v);return ["https:","http:"].includes(u.protocol)&&!u.username&&!u.password;}catch{return false;}},"source URL is a citation only");
const estimate=z.number().int().min(1).max(360).nullable().optional();
const page=z.number().int().min(1).max(10000).nullable();
const importance=z.object({school:z.enum(["low","medium","high"]).nullable(),final:z.enum(["low","medium","high"]).nullable(),konkur:z.enum(["low","medium","high"]).nullable()}).strict().optional();
const sourcesSchema=z.array(z.object({id:key,url:httpUrl,publisher:name,title:name.optional(),kind:z.enum(["official","provider","secondary","inference"]),checkedAt:timestamp,status:z.enum(["verified","partial","unavailable"]),note:text.optional()}).strict()).max(300);
const common={schemaVersion:z.literal(1),version:key,academicYear:academicYearSchema,retrievedAt:timestamp,sources:sourcesSchema,releaseStatus:z.literal("draft").optional(),unknowns:list.optional()};
const topicSchema=z.object({id:key,title:name,kind:z.enum(["chapter","lesson","scope"]),ordinal:z.number().int().min(0).max(10000).nullable().optional(),
 pageStart:page,pageEnd:page,sourceIds:sourceRefs,status,objectives:list.optional(),prerequisites:sourceRefs.optional(),skills:list.optional(),estimatedMinutes:estimate,importance}).strict()
 .refine(v=>(v.pageStart===null&&v.pageEnd===null)||(v.pageStart!==null&&v.pageEnd!==null&&v.pageEnd>=v.pageStart),"page range must be paired");
const bookSchema=z.object({id:key,title:name,bookCode:z.string().trim().min(1).max(80).nullable(),grade:z.union([z.literal(10),z.literal(11),z.literal(12)]),fields:z.array(fieldSchema).min(1).max(3),
 editionYear:z.number().int().min(1300).max(1550).nullable(),sourceIds:sourceRefs,status,recordKind:z.enum(["subject","textbook-description","elective-group"]).optional(),
 skills:list.optional(),importance,estimatedMinutes:estimate,topics:z.array(topicSchema).max(200)}).strict();
const profileSchema=z.object({id:key,grade:gradeSchema,field:fieldSchema,bookIds:z.array(key).max(200),status,sourceIds:sourceRefs.optional(),note:text.optional()}).strict();
const dependencySchema=z.object({fromTopicId:key,toTopicId:key,kind:z.enum(["required","recommended"]),confidence,sourceIds:sourceRefs,inferred:z.boolean(),status,rationale:text.optional()}).strict();
const curriculumSchema=z.object({...common,profiles:z.array(profileSchema).max(12),books:z.array(bookSchema).max(300),dependencies:z.array(dependencySchema).max(5000),coverageStatus:status.optional()}).strict();
const scopeSchema=z.object({topicIds:z.array(key).max(200),scopeStatus:status,kind:z.enum(["new","review","mixed","unknown"]),description:text.optional()}).strict();
const examSchema=z.object({id:key,provider:z.enum(["kanoon","maz","national"]),date:date.nullable(),jalaliDate:z.string().max(40).nullable(),profiles:z.array(key).max(12),scope:z.array(scopeSchema).max(100),sourceIds:sourceRefs,status,
 type:z.string().max(120).optional(),timezone:z.literal("Asia/Tehran").optional(),countTowardsAverage:z.boolean().nullable().optional(),note:text.optional(),dateCertainty:z.enum(["scheduled","tentative"]).optional(),documentEvidence:z.array(z.object({documentId:key,pdfPageNumbers:z.array(z.number().int().min(1).max(2000)).min(1).max(100)}).strict()).max(20).optional()}).strict();
const documentSchema=z.object({id:key,provider:z.enum(["kanoon","maz","national"]),profileId:key,url:httpUrl,sourceIds:sourceRefs,
 indexStatus:status,contentStatus:z.enum(["verified","partial","unavailable","unverified"]),versionLabel:text.optional(),listedUpdateJalali:z.string().max(80).nullable().optional(),contentSha256:z.string().regex(/^[0-9a-f]{64}$/).optional(),pdfPages:z.number().int().min(1).max(2000).optional(),documentRole:z.enum(["main","general"]).optional(),profiles:z.array(key).max(12).optional(),evidenceMethod:z.enum(["pdf-text","pdf-visual","pdf-text-and-visual"]).optional()}).strict();
const calendarSchema=z.object({...common,rightsStatus:z.enum(["pending-review","reviewed","unverified"]).optional(),exams:z.array(examSchema).max(500),scheduleDocuments:z.array(documentSchema).max(100).optional(),
 providers:z.array(z.object({id:z.enum(["kanoon","maz","national"]),scheduleStatus:status.or(z.literal("unavailable"))}).strict()).max(3).optional(),
 nationalRules:z.array(z.object({id:key,status,validYear:academicYearSchema.nullable(),sourceIds:sourceRefs,summary:text}).strict()).max(100).optional()}).strict();
const researchSource=z.object({id:key,authors:z.union([name,z.array(name).max(30)]),year:z.number().int().min(1900).max(2100),title:name,
 doi:z.string().max(300).nullable().optional(),url:httpUrl,design:text,verification:text,findingFa:text}).strict();
const teachingAction=z.enum(["learn","review","catchup","test","written","diagnostic","timed"]);
const pedagogical=z.union([text,list,z.record(key,z.union([text,list]))]);
const generalCommon={version:key,status:z.literal("research-review-required"),checkedOn:date.optional(),scope:text.optional(),releasePolicy:text.optional(),privacyPolicy:text.optional()};
const evidenceSchema=z.object({...generalCommon,confidenceScale:z.object({high:text,moderate:text,limited:text}).strict().optional(),overlapPolicy:text.optional(),sources:z.array(researchSource).max(200),
 rules:z.array(z.object({id:key,principle:name,titleFa:name,confidence:text,overlapGroup:name,sourceIds:sourceRefs,
 evidenceSummary:text,conditions:pedagogical,limitations:pedagogical,contentTypes:pedagogical,learnerLevels:pedagogical,
 rule:z.object({when:pedagogical,actions:z.union([z.array(teachingAction).max(7),pedagogical]),inputMetrics:pedagogical,evaluation:pedagogical,guardrails:pedagogical}).strict(),
 engineeringHeuristic:z.literal(true),coachReview:z.literal("required"),missingDataPolicy:pedagogical}).strict()).max(100)}).strict();
const phaseSchema=z.object({id:key,titleFa:name,objective:pedagogical,activationSignals:pedagogical,exitSignals:pedagogical,priorityActivityTypes:z.array(teachingAction).max(7),
 ratioPolicy:pedagogical,backlogPolicy:pedagogical,flexibility:pedagogical,levelAdjustments:pedagogical,studentStatusAdjustments:pedagogical,sourceIds:sourceRefs,engineeringHeuristic:z.literal(true),coachReview:z.literal("required"),
 // Explicit approved dated overrides may be imported separately; original research phases have no dates.
 startDate:date.optional(),endDate:date.optional(),profiles:z.array(key).max(12).optional(),dateSourceIds:sourceRefs.optional()}).strict().refine(v=>!v.startDate&&!v.endDate||!!v.startDate&&!!v.endDate&&v.startDate<=v.endDate&&!!v.dateSourceIds?.length);
const phasesSchema=z.object({...generalCommon,phaseSelectionPolicy:text.optional(),phases:z.array(phaseSchema).max(50)}).strict();
const weight=z.number().int().min(0).max(20);
export const strategicPolicySchema=z.object({version:key,weights:z.object({
 goal:weight,deadline:weight,exam:weight,weakness:weight,catchup:weight,spacing:weight,prerequisite:weight,importance:weight,phase:weight,competition:weight,level:weight,
}).strict(),minimumReviewGapDays:z.number().int().min(1).max(30),examMinSample:z.number().int().min(5).max(500),
 adaptationMinReports:z.number().int().min(4).max(84),lowCompletion:z.number().min(0).max(.8),lowTimeRatio:z.number().min(0).max(.9),reserveRatio:z.number().min(0).max(.25)}).strict();
const weightKeys=["goal","deadline","exam","weakness","catchup","spacing","prerequisite","importance","phase","competition","level"] as const;
const defaultSettings={weights:{goal:11,deadline:16,exam:15,weakness:12,catchup:12,spacing:9,prerequisite:9,importance:7,phase:6,competition:4,level:4},minimumReviewGapDays:2,examMinSample:5,adaptationMinReports:4,lowCompletion:.6,lowTimeRatio:.75,reserveRatio:.1};
const rulesSchema=z.object({schemaVersion:z.literal(1),version:key,academicYear:academicYearSchema,retrievedAt:timestamp,sources:sourcesSchema,
 policy:strategicPolicySchema,enabledRules:z.array(z.enum(weightKeys)).max(11),disabledRules:z.array(z.enum(weightKeys)).max(11),notes:text.optional()}).strict()
 .refine(v=>v.policy.version===v.version&&new Set([...v.enabledRules,...v.disabledRules]).size===11&&v.enabledRules.length+v.disabledRules.length===11&&
  v.enabledRules.every(k=>v.policy.weights[k]>0)&&v.disabledRules.every(k=>v.policy.weights[k]===0)&&v.sources.length>0&&
  (v.policy.version!=="saie-strategy-v1"||Object.entries(defaultSettings).every(([k,x])=>JSON.stringify(v.policy[k as keyof typeof defaultSettings])===JSON.stringify(x))));
const coverageSchema=z.object({...common,profiles:z.array(z.object({profileId:key,state:status,subjectCandidates:z.number().int().min(0).max(10000),
 currentEditionVerified:z.number().int().min(0).max(10000),metadataOnly:z.number().int().min(0).max(10000),partialTopics:z.number().int().min(0).max(10000),
 verifiedPageRanges:z.number().int().min(0).max(10000),kanoonIndexPresent:z.boolean(),kanoonContentStatus:z.enum(["verified","partial","unavailable"]),mazContentStatus:status,missing:list,kanoonDatedEvents:z.number().int().min(0).max(1000).optional(),mazDatedEvents:z.number().int().min(0).max(1000).optional()}).strict()).max(12),coverageNotes:list}).strict();
export type CurriculumPayload=z.infer<typeof curriculumSchema>;
export type CalendarPayload=z.infer<typeof calendarSchema>;
export type EvidencePayload=z.infer<typeof evidenceSchema>;
export type PhasesPayload=z.infer<typeof phasesSchema>;
export type RulesPayload=z.infer<typeof rulesSchema>;
export type CoveragePayload=z.infer<typeof coverageSchema>;
export type KnowledgePayload=
 |{kind:"curriculum";data:CurriculumPayload}|{kind:"calendar";data:CalendarPayload}|{kind:"phases";data:PhasesPayload}
 |{kind:"evidence";data:EvidencePayload}|{kind:"rules";data:RulesPayload}|{kind:"coverage";data:CoveragePayload};
function unique<T>(rows:readonly T[],id:(v:T)=>string){
 const ids=new Set<string>();for(const v of rows){const k=id(v);if(ids.has(k))throw Error("duplicate knowledge reference");ids.add(k);}return ids;
}
function references(ids:readonly string[],allowed:Set<string>){if(new Set(ids).size!==ids.length||ids.some(id=>!allowed.has(id)))throw Error("unknown or duplicate source reference");}
function verifiedSources(refs:readonly string[],sources:CurriculumPayload["sources"],kinds:readonly string[]){
 return refs.some(id=>sources.some(s=>s.id===id&&s.status==="verified"&&kinds.includes(s.kind)));
}
function validateCurriculum(d:CurriculumPayload){
 const sources=unique(d.sources,s=>s.id),books=unique(d.books,b=>b.id);
 unique(d.profiles,p=>p.id);unique(d.profiles,p=>p.grade+"-"+p.field);
 const topics=unique(d.books.flatMap(b=>b.topics),t=>t.id);unique(d.dependencies,x=>x.fromTopicId+"::"+x.toTopicId+"::"+x.kind);
 for(const p of d.profiles){references(p.bookIds,books);references(p.sourceIds||[],sources);if(p.id!==p.grade+"-"+p.field)throw Error("profile ID mismatch");
  if(p.status==="verified"&&(!p.bookIds.length||!verifiedSources(p.sourceIds||[],d.sources,["official"])))throw Error("verified profile lacks official evidence");
  for(const id of p.bookIds){const b=d.books.find(x=>x.id===id)!;if(!b.fields.includes(p.field)||p.grade!=="graduate"&&b.grade!==p.grade)throw Error("book/profile mismatch");}
 }
 for(const b of d.books){
  references(b.sourceIds,sources);if(new Set(b.fields).size!==b.fields.length)throw Error("duplicate field");
  if(b.status==="verified"&&(!b.bookCode||!b.editionYear||!verifiedSources(b.sourceIds,d.sources,["official"])))throw Error("verified textbook lacks edition/source");
  for(const t of b.topics){references(t.sourceIds,sources);references(t.prerequisites||[],topics);
   if(t.status==="verified"&&(b.status!=="verified"||!verifiedSources(t.sourceIds,d.sources,["official"])))throw Error("verified topic lacks verified textbook/source");
  }
 }
 const required=new Map<string,string[]>();
 for(const d0 of d.dependencies){
  references(d0.sourceIds,sources);references([d0.fromTopicId,d0.toTopicId],topics);
  if(d0.inferred&&(d0.kind==="required"||d0.status==="verified"))throw Error("inferred dependency may only be partial/recommended");
  if(d0.status==="verified"&&!verifiedSources(d0.sourceIds,d.sources,["official"]))throw Error("verified dependency lacks official evidence");
  if(d0.kind==="required"&&d0.status==="verified"){const a=required.get(d0.fromTopicId)||[];a.push(d0.toTopicId);required.set(d0.fromTopicId,a);}
 }
 const degree=new Map([...topics].map(id=>[id,0]));
 for(const arr of required.values())for(const to of arr)degree.set(to,(degree.get(to)||0)+1);
 const queue=[...degree].filter(([,n])=>n===0).map(([id])=>id);let visited=0;
 while(queue.length){const id=queue.pop()!;visited++;for(const to of required.get(id)||[]){const n=(degree.get(to)||0)-1;degree.set(to,n);if(n===0)queue.push(to);}}
 if(visited!==topics.size)throw Error("required dependency cycle");
}
function validateCalendar(d:CalendarPayload){
 const sources=unique(d.sources,s=>s.id);unique(d.exams,e=>e.id);const documentIds=unique(d.scheduleDocuments||[],e=>e.id);unique(d.nationalRules||[],e=>e.id);unique(d.providers||[],e=>e.id);
 for(const e of d.exams){references(e.sourceIds,sources);unique(e.profiles,x=>x);
  if(e.status==="verified"&&(!e.date||!e.profiles.length||!verifiedSources(e.sourceIds,d.sources,e.provider==="national"?["official"]:["provider","official"])))throw Error("verified exam lacks date or original source");
  if(e.status==="verified"&&e.date&&e.jalaliDate!==null){const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(e.jalaliDate);if(!m||!jalali.isValidJalaaliDate(+m[1],+m[2],+m[3]))throw Error("invalid Jalali exam date");const g=jalali.toGregorian(+m[1],+m[2],+m[3]);const iso=[String(g.gy),String(g.gm).padStart(2,"0"),String(g.gd).padStart(2,"0")].join("-");if(iso!==e.date)throw Error("Jalali/Gregorian exam date mismatch");}
  for(const proof of e.documentEvidence||[]){references([proof.documentId],documentIds);unique(proof.pdfPageNumbers,x=>String(x));const doc=d.scheduleDocuments!.find(x=>x.id===proof.documentId)!,pages=doc.pdfPages;if(!pages||!doc.contentSha256||proof.pdfPageNumbers.some(p=>p>pages)||doc.contentStatus==="unavailable"||doc.contentStatus==="unverified")throw Error("calendar document proof incomplete");}
  for(const s of e.scope){unique(s.topicIds,x=>x);if(s.scopeStatus==="verified"&&(e.status!=="verified"||!s.topicIds.length||s.kind==="unknown"))throw Error("verified scope is incomplete");}
 }
 for(const s of d.scheduleDocuments||[]){references(s.sourceIds,sources);if(s.profiles){unique(s.profiles,x=>x);if(!s.profiles.includes(s.profileId))throw Error("shared document profile mismatch");}if(s.contentStatus==="verified"&&(!s.contentSha256||!s.pdfPages||!s.evidenceMethod))throw Error("verified PDF requires hash/page evidence");}
 for(const n of d.nationalRules||[]){references(n.sourceIds,sources);if(n.status==="verified"&&(!n.validYear||n.validYear!==d.academicYear||!verifiedSources(n.sourceIds,d.sources,["official"])))throw Error("national rule lacks current valid year and original source");}
}
const prohibited=/^(?:student(?:Id|Name|Email|Phone)?|caseId|coachId|email|phone|password|apiKey|token|attachment|rawText|textbookText|questionText|answerKey)$/i;
function metadataOnly(value:unknown,depth=0){
 if(depth>20)throw Error("knowledge nesting limit");
 if(Array.isArray(value)){for(const x of value)metadataOnly(x,depth+1);return;}
 if(value&&typeof value==="object")for(const [k,v] of Object.entries(value)){
  if(prohibited.test(k))throw Error("personal or raw content fields are not accepted");
  metadataOnly(v,depth+1);
 }
}
export const MAX_KNOWLEDGE_BYTES=600000;
export function parseKnowledgeInput(kind:KnowledgeKind,academicYear:string,raw:unknown):KnowledgePayload{
 kindSchema.parse(kind);academicYearSchema.parse(academicYear);
 const bytes=Buffer.byteLength(JSON.stringify(raw)??"","utf8");if(bytes===0||bytes>MAX_KNOWLEDGE_BYTES)throw Error("knowledge import size limit");
 metadataOnly(raw);
 if(kind==="curriculum"){const data=curriculumSchema.parse(raw);if(data.academicYear!==academicYear||academicYear==="general")throw Error("curriculum academic year mismatch");validateCurriculum(data);return {kind,data};}
 if(kind==="calendar"){const data=calendarSchema.parse(raw);if(data.academicYear!==academicYear||academicYear==="general")throw Error("calendar academic year mismatch");validateCalendar(data);return {kind,data};}
 if(kind==="evidence"){const data=evidenceSchema.parse(raw);if(academicYear!=="general")throw Error("research evidence uses general scope");const refs=unique(data.sources,s=>s.id);unique(data.rules,r=>r.id);for(const r of data.rules){references(r.sourceIds,refs);if(!r.sourceIds.length)throw Error("evidence rule has no sources");}return {kind,data};}
 if(kind==="phases"){const data=phasesSchema.parse(raw);unique(data.phases,p=>p.id);for(const p of data.phases)if(p.startDate&&academicYear==="general")throw Error("dated phase requires academic-year scope");return {kind,data};}
 if(kind==="rules"){const data=rulesSchema.parse(raw);if(data.academicYear!==academicYear)throw Error("rules academic year mismatch");unique(data.sources,s=>s.id);return {kind,data};}
 const data=coverageSchema.parse(raw);if(data.academicYear!==academicYear)throw Error("coverage academic year mismatch");unique(data.sources,s=>s.id);unique(data.profiles,p=>p.profileId);for(const p of data.profiles)if(p.currentEditionVerified>p.subjectCandidates||p.metadataOnly>p.subjectCandidates)throw Error("coverage counts inconsistent");return {kind,data};
}
