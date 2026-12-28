/** Draft factual references from provider schedules; not a curriculum mapping or plan input. */
import type {CalendarSeed,CurriculumSeed,ValidationIssue} from "./curriculum";
export interface ObservedScopeReference {
 provider:"maz"|"kanoon"; profileId:string; jalaliDate:string;
 documentId:string; pdfPageNumber:number; subjectLabel:string; schoolGrade:10|11|12;
 candidateBookId:string; pageRanges:{start:number;end:number}[]; chapterOrdinals?:number[];
 mappingStatus:"unverified-edition"; evidenceStatus:"observed"; scopeKind:"unknown"|"review";
}
export interface ObservedScopesSeed {
 schemaVersion:1; version:string; academicYear:string; retrievedAt:string;
 releaseStatus:"draft"; rightsStatus:"pending-review"; calVersion:string; curriculumVersion:string;
 observations:ObservedScopeReference[];
}
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const positive=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0;
export function validateObservedScopes(value:unknown,curriculum:CurriculumSeed,calendar:CalendarSeed):{ok:boolean;issues:ValidationIssue[]} {
 const issues:ValidationIssue[]=[];
 const fail=(path:string,reason:string)=>issues.push({path,reason});
 if(!obj(value)||value.schemaVersion!==1||typeof value.version!=="string"||!/^\d+\.\d+\.\d+$/.test(value.version)||value.academicYear!==curriculum.academicYear||value.academicYear!==calendar.academicYear||value.calVersion!==calendar.version||value.curriculumVersion!==curriculum.version||value.releaseStatus!=="draft"||value.rightsStatus!=="pending-review"||typeof value.retrievedAt!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(value.retrievedAt)||!Array.isArray(value.observations))return{ok:false,issues:[{path:"root",reason:"Expected draft and pending rights, matching versioned metadata"}]};
 const seen=new Set<string>();
 for(const [i,r] of value.observations.entries()){
  const p="observations["+i+"]";
  if(!obj(r)){fail(p,"Invalid record");continue;}
  const b=curriculum.books.find(b=>b.id===r.candidateBookId),profile=curriculum.profiles.find(p=>p.id===r.profileId),d=calendar.scheduleDocuments.find(d=>d.id===r.documentId);
  if(!b||!profile||typeof profile.grade!=="number"||b.grade!==r.schoolGrade||b.grade>profile.grade||!b.fields.includes(profile.field)||b.title!==r.subjectLabel)fail(p,"Candidate grade/field or subject label conflict");
  if(!d||d.provider!==r.provider||(d.profiles||[d.profileId]).indexOf(String(r.profileId))<0||!d.contentSha256||!positive(r.pdfPageNumber)||!d.pdfPages||r.pdfPageNumber>d.pdfPages||d.documentRole!=="main")fail(p,"Document evidence conflict");
  if(!calendar.exams.some(e=>e.provider===r.provider&&e.profiles.includes(String(r.profileId))&&e.jalaliDate===r.jalaliDate&&e.status==="verified"))fail(p,"No matching observed date");
  if(r.mappingStatus!=="unverified-edition"||r.evidenceStatus!=="observed"||!(r.scopeKind==="unknown"||r.scopeKind==="review")||"topicIds" in r)fail(p,"Unapproved evidence must not contain curriculum topic mappings");
  if(!Array.isArray(r.pageRanges)||r.pageRanges.some(x=>!obj(x)||!positive(x.start)||!positive(x.end)||x.end<x.start)||r.chapterOrdinals!==undefined&&(!Array.isArray(r.chapterOrdinals)||!r.chapterOrdinals.every(positive)||new Set(r.chapterOrdinals).size!==r.chapterOrdinals.length)||Array.isArray(r.pageRanges)&&!r.pageRanges.length&&(!Array.isArray(r.chapterOrdinals)||!r.chapterOrdinals.length))fail(p,"Missing or invalid factual page/chapter evidence");
  const key=[r.provider,r.profileId,r.jalaliDate,r.documentId,r.pdfPageNumber,r.candidateBookId].join("|");
  if(seen.has(key))fail(p,"Duplicate record");seen.add(key);
 }
 return{ok:issues.length===0,issues};
}
