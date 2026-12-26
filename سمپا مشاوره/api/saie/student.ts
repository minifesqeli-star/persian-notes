import { schema, serial, today, sessions, tasksFor, type Plan } from "../../plan";
import type { Student, Report, Version } from "../../src/types";
import { summarizeSaieExamRecord, type SaieExamRecord } from "./exam";

/**
 * This module summarizes data already scoped by access(uid,sid,'coach').
 * It never reads a database, uses a model, or infers clinical/psychological
 * conditions. A stored student report is still self-reported, not measured.
 */
export const SAIE_STUDENT_VERSION="saie-student-evidence-v1";
export type SaieProfileInput=Partial<Pick<Student,"grade"|"goal"|"level"|"dailyMinutes"|"weekly"|"subjects"|"school"|"courses"|"books"|"resources"|"exams"|"availability"|"preferred"|"average">>;
export type SaieVersion=Omit<Version,"at"> & { at:string|Date };
export type SaieReport=Omit<Report,"at"> & {at:string|Date};
export type SaieStudentInput={
 profile:SaieProfileInput;versions:readonly SaieVersion[];reports:readonly SaieReport[];
 exams?:readonly SaieExamRecord[];
 asOf?:Date;window?:{fromSerial:number;toSerial:number};
 /** Optional separately recorded structured intent. Never parse rank/numerical targets from free text. */
 goalSelection?:{kind:"konkur"|"finals"|"both";reference:string;source:"student-reported"|"coach-reviewed";rankTarget?:number;finalScoreTarget?:number};
};
const id=(x:unknown):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=200;
const educationalLabel=(x:unknown):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
const integer=(x:unknown,lo:number,hi:number):x is number=>typeof x==="number"&&Number.isInteger(x)&&x>=lo&&x<=hi;
const range=(x:unknown,lo:number,hi:number):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=lo&&x<=hi;
const ts=(x:unknown)=>x instanceof Date?x.getTime():typeof x==="string"?Date.parse(x):NaN;
const pct=(n:number,d:number)=>d?Math.round(1000*n/d)/10:null;
const present=(x:unknown)=>typeof x==="string"&&x.trim().length>0;

export function parseSaieGrade(value:unknown){
 const normalized=typeof value==="string"?value.replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/\u200c/g," ").replace(/\s+/g," ").trim():"";
 const match=/^(دهم|یازدهم|دوازدهم|فارغ التحصیل) (تجربی|ریاضی|انسانی)$/.exec(normalized);
 const grades={دهم:10,یازدهم:11,دوازدهم:12,"فارغ التحصیل":"graduate"} as const;
 const fields={تجربی:"experimental",ریاضی:"math",انسانی:"humanities"} as const;
 return {grade:match?grades[match[1] as keyof typeof grades]:null,field:match?fields[match[2] as keyof typeof fields]:null,source:"profile-reported" as const};
}
function summarizeCapacity(p:SaieProfileInput){
 const dailyMinutes=integer(p.dailyMinutes,1,1440)?p.dailyMinutes:null;
 const weeklyHours=range(p.weekly,0.01,168)?p.weekly:null;
 const weeklyMinutes=weeklyHours===null?null:Math.floor(weeklyHours*60);
 const upperBound=dailyMinutes===null?weeklyMinutes:weeklyMinutes===null?dailyMinutes*7:Math.min(dailyMinutes*7,weeklyMinutes);
 return {dailyMinutes,weeklyHours,weeklyMinutes,weeklyUpperBoundMinutes:upperBound,
  dailySource:dailyMinutes===null?"unavailable" as const:"profile-reported" as const,
  weeklySource:weeklyMinutes===null?"unavailable" as const:"profile-reported" as const,
  weeklyUpperBoundSource:upperBound===null?"unavailable" as const:"estimated-from-reported-capacity" as const,
  conflicting:dailyMinutes!==null&&weeklyMinutes!==null&&weeklyMinutes>dailyMinutes*7,
  actualCalendarVerified:false,
 };
}
type ParsedVersion={id:string;publishedAt:number;publishedDay:number;plan:Plan;start:number;inherit:Readonly<Record<string,string>>;tasksByDay:Map<number,ReturnType<typeof tasksFor>>;tasksByKey:Map<string,ReturnType<typeof tasksFor>[number]>};
function parseVersions(rows:readonly SaieVersion[],asOf:number,from:number,to:number){
 const unique=new Map<string,ParsedVersion>(),duplicates=new Set<string>(),seenIds=new Set<string>();let invalid=0,outside=0,outsideWindow=0;
 for(const v of rows.slice(0,100)){
  if(!v||!id(v._id)){invalid++;continue}
  if(seenIds.has(v._id)){unique.delete(v._id);duplicates.add(v._id);continue}
  seenIds.add(v._id);
  const publishedAt=ts(v.at),parsed=schema.safeParse(v.plan);
  if(!Number.isFinite(publishedAt)||!parsed.success){invalid++;continue}
  if(publishedAt>asOf){outside++;continue}
  const start=serial(parsed.data.startDate),publishedDay=serial(today(new Date(publishedAt)));
  if(start>to||start+parsed.data.weeksCount*7-1<from||publishedDay>to){outsideWindow++;continue}
  const all=tasksFor(parsed.data),tasksByDay=new Map<number,ReturnType<typeof tasksFor>>();
  for(const task of all){if(!tasksByDay.has(task.day))tasksByDay.set(task.day,[]);tasksByDay.get(task.day)!.push(task)}
  unique.set(v._id,{id:v._id,publishedAt,publishedDay,plan:parsed.data,start,inherit:v.inherited&&typeof v.inherited==="object"?v.inherited:{},tasksByDay,tasksByKey:new Map(all.map(t=>[t.key,t]))});
 }
 return {rows:[...unique.values()].sort((a,b)=>b.publishedAt-a.publishedAt),invalid,duplicates:duplicates.size,outside,outsideWindow};
}
function reportData(row:SaieReport){
 const validMinutes=integer(row.minutes,0,1440)&&typeof row.done==="boolean";
 const tests=integer(row.tests,0,9999)?row.tests:null;
 const correct=integer(row.correct,0,9999)&&tests!==null?row.correct:null;
 const wrong=integer(row.wrong,0,9999)&&tests!==null?row.wrong:null;
 const validAnswers=correct!==null&&wrong!==null&&correct+wrong<=tests!;
 return validMinutes?{done:row.done,minutes:row.minutes,tests,correct:validAnswers?correct:null,wrong:validAnswers?wrong:null,
  // Zero is the schema default; not evidence of mastery/focus. Self ratings
  // are not equivalent to demonstrated knowledge or health diagnoses.
  mastery:integer(row.mastery,1,5)?row.mastery:null
 }:null;
}
type ObservedReport=NonNullable<ReturnType<typeof reportData>>;
function indexReports(rows:readonly SaieReport[],asOf:number){
 const reports=new Map<string,SaieReport>(),duplicates=new Set<string>();let invalid=0,outside=0;
 for(const row of rows.slice(0,1000)){
   if(!row||!id(row.version)||!id(row.key)||!Number.isFinite(ts(row.at))){invalid++;continue}
   if(ts(row.at)>asOf){outside++;continue}
   const key=JSON.stringify([row.version,row.key]);
   if(duplicates.has(key))continue;
   if(reports.has(key)){reports.delete(key);duplicates.add(key);continue}
   reports.set(key,row);
 }
 return {reports,duplicates:duplicates.size,invalid,outside,duplicateKeys:duplicates};
}
type PlannedTask=ReturnType<typeof sessions>[number];
type HistoryTask={ref:string;daySerial:number;subject:string;topic:string;categoryId:string;plannedMinutes:number;plannedTests:number|null;subjectKnown:boolean;topicKnown:boolean;report:ObservedReport|null;reportAt:string|null;reportState:"recorded"|"inherited"|"missing"|"invalid"|"conflict";inherited:boolean};
type ResolvedTaskReport={state:"recorded"|"inherited";data:ObservedReport;at:string;inherited:boolean}|{state:"missing"|"invalid"|"conflict";data:null;at:null;inherited:false};
const absent=(state:"missing"|"invalid"|"conflict"):ResolvedTaskReport=>({state,data:null,at:null,inherited:false});
function resolveTaskReport(task:PlannedTask,version:ParsedVersion,day:number,index:ReturnType<typeof indexReports>,versions:ParsedVersion[]):ResolvedTaskReport{
 const directKey=JSON.stringify([version.id,task.key]);
 if(index.duplicateKeys.has(directKey))return absent("conflict");
 let row=index.reports.get(directKey),inherited=false,sourcePublishedAt=version.publishedAt;
 if(!row&&id(version.inherit[task.key])){
   const source=versions.find(v=>v.id===version.inherit[task.key]);
   const inheritedKey=JSON.stringify([version.inherit[task.key],task.key]);
   if(index.duplicateKeys.has(inheritedKey))return absent("conflict");
   if(!source||source.publishedAt>version.publishedAt)return absent("invalid");
   const prior=source.tasksByKey.get(task.key);
   if(!prior||source.start+prior.day!==day||prior.subject.trim()!==task.subject.trim()||
     prior.topic.trim()!==task.topic.trim()||prior.duration!==task.duration||prior.tests!==task.tests||prior.categoryId!==task.categoryId)return absent("invalid");
   row=index.reports.get(inheritedKey);inherited=!!row;sourcePublishedAt=source.publishedAt;
 }
 if(!row)return absent("missing");
 if(typeof row.subject!=="string"||typeof row.topic!=="string"||row.subject.trim()!==task.subject.trim()||row.topic.trim()!==task.topic.trim()||ts(row.at)<sourcePublishedAt||(inherited&&ts(row.at)>version.publishedAt))return absent("invalid");
 const data=reportData(row);
 return data?{state:inherited?"inherited":"recorded",data,at:new Date(ts(row.at)).toISOString(),inherited}:absent("invalid");
}
function buildHistory(input:SaieStudentInput,asOf:Date){
 const currentDay=serial(today(asOf)),candidate=input.window;
 // Last seven fully elapsed Tehran dates, unless explicit bounded past interval.
 const usable=!!candidate&&integer(candidate.fromSerial,1,currentDay-1)&&integer(candidate.toSerial,candidate.fromSerial,currentDay-1)&&candidate.toSerial-candidate.fromSerial<31;
 const from=usable?candidate!.fromSerial:currentDay-7,to=usable?candidate!.toSerial:currentDay-1;
 const versionData=parseVersions(input.versions,asOf.getTime(),from,to),versionRows=versionData.rows;
 const reportIndex=indexReports(input.reports,asOf.getTime());
 const days:{daySerial:number;coverage:"known"|"unknown"|"ambiguous";plannedMinutes:number|null;tasks:HistoryTask[];goals:{state:ResolvedTaskReport["state"];done:boolean|null}[]}[]=[];
 for(let day=from;day<=to;day++){
   const eligible=versionRows.filter(v=>v.publishedDay<=day&&day>=v.start&&day<v.start+v.plan.weeksCount*7);
   const v=eligible[0];
   if(!v||eligible[1]?.publishedAt===v.publishedAt){days.push({daySerial:day,coverage:v?"ambiguous":"unknown",plannedMinutes:null,tasks:[],goals:[]});continue}
   const dayTasks=v.tasksByDay.get(day-v.start)||[];
   const raw=dayTasks.filter(t=>t.part>=0&&t.categoryId!=="rest");
   const tasks=raw.filter(t=>integer(t.duration,0,1440));
   // Missing educational labels do not erase scheduled time; malformed duration
   // cannot silently convert a whole day into a zero-minute plan.
   const coverage=raw.length===tasks.length?"known" as const:"ambiguous" as const;
   const mapped=tasks.map((t):HistoryTask=>{
      const r=resolveTaskReport(t,v,day,reportIndex,versionRows);
      return {ref:v.id+"/"+t.key,daySerial:day,subject:t.subject.trim(),topic:t.topic.trim(),categoryId:t.categoryId,plannedMinutes:t.duration,plannedTests:integer(t.tests,0,9999)?t.tests:null,subjectKnown:educationalLabel(t.subject),topicKnown:educationalLabel(t.topic),report:r.data,reportAt:r.at,reportState:r.state,inherited:r.inherited};
   });
   const goals=dayTasks.filter(t=>t.part<0).map(t=>{const r=resolveTaskReport(t,v,day,reportIndex,versionRows);return {state:r.state,done:r.data?.done??null}});
   days.push({daySerial:day,coverage,plannedMinutes:coverage==="known"?mapped.reduce((n,t)=>n+t.plannedMinutes,0):null,tasks:mapped,goals});
 }
 const tasks=days.flatMap(d=>d.tasks),reported=tasks.filter(t=>t.report!==null),done=reported.filter(t=>t.report!.done);
 const recordedMinutes=reported.length?reported.reduce((n,t)=>n+t.report!.minutes,0):null;
 const testRows=reported.filter(t=>t.report!.tests!==null),answerRows=reported.filter(t=>t.report!.correct!==null&&t.report!.wrong!==null);
 const correct=answerRows.reduce((n,t)=>n+t.report!.correct!,0),wrong=answerRows.reduce((n,t)=>n+t.report!.wrong!,0);
 const knownDays=days.filter(d=>d.coverage==="known").length;
 const knownPlannedMinutes=days.filter(d=>d.plannedMinutes!==null).reduce((n,d)=>n+d.plannedMinutes!,0);
 // No report is not non-adherence. Only explicit done:false is backlog.
 const completeCoverage=knownDays===days.length;
 const fullReportCoverage=completeCoverage&&tasks.length>0&&reported.length===tasks.length;
 const goals=days.flatMap(d=>d.goals),reportedGoals=goals.filter(g=>g.done!==null),doneGoals=reportedGoals.filter(g=>g.done===true);
 const periods=Array.from({length:Math.ceil(days.length/7)},(_,i)=>days.slice(i*7,i*7+7)).map(period=>{
  const coveredDays=period.filter(d=>d.coverage==="known").length,rows=period.flatMap(d=>d.tasks),actual=rows.filter(t=>t.report!==null),minutes=actual.length?actual.reduce((n,t)=>n+t.report!.minutes,0):null;
  const complete=coveredDays===period.length,planned=complete?period.reduce((n,d)=>n+(d.plannedMinutes||0),0):null;
  return {fromSerial:period[0].daySerial,toSerial:period[period.length-1].daySerial,days:period.length,coveredDays,plannedMinutes:planned,reportedMinutes:minutes,plannedTasks:rows.length,reportedTasks:actual.length,completeReportCoverage:complete&&rows.length>0&&actual.length===rows.length};
 });
 return {window:{fromSerial:from,toSerial:to,source:usable?"explicit-window" as const:"last-seven-complete-days" as const,invalidRequest:!!candidate&&!usable},days:days.map(d=>({daySerial:d.daySerial,coverage:d.coverage,plannedMinutes:d.plannedMinutes,plannedTasks:d.tasks.length,reportedTasks:d.tasks.filter(t=>t.report!==null).length,reportedMinutes:d.tasks.some(t=>t.report!==null)?d.tasks.reduce((n,t)=>n+(t.report?.minutes||0),0):null,dailyGoals:d.goals.length,reportedGoals:d.goals.filter(g=>g.done!==null).length})),tasks,periods,
  dailyGoals:{plannedCount:goals.length,reportedCount:reportedGoals.length,done:doneGoals.length,explicitUnfinished:reportedGoals.length-doneGoals.length,unreported:goals.length-reportedGoals.length,allGoalsCompletionPct:completeCoverage&&goals.length>0&&goals.length===reportedGoals.length?pct(doneGoals.length,goals.length):null,source:"published-plan-goals-and-self-reported-completion" as const},
  totals:{coveredDays:knownDays,windowDays:days.length,plannedTasks:tasks.length,reportedTasks:reported.length,done:done.length,explicitUnfinished:reported.length-done.length,unreported:tasks.length-reported.length,missingReports:tasks.filter(t=>t.reportState==="missing").length,invalidReports:tasks.filter(t=>t.reportState==="invalid").length,conflictingReports:tasks.filter(t=>t.reportState==="conflict").length,unknownLabelTasks:tasks.filter(t=>!t.subjectKnown||!t.topicKnown).length,
   plannedMinutes:completeCoverage?knownPlannedMinutes:null,knownPlannedMinutes,reportedMinutes:recordedMinutes,
   reportCoveragePct:completeCoverage?pct(reported.length,tasks.length):null,completionAmongReportedPct:pct(done.length,reported.length),allPlannedCompletionPct:fullReportCoverage?pct(done.length,tasks.length):null,
   selfReportedTests:testRows.length?testRows.reduce((n,t)=>n+t.report!.tests!,0):null,testReportCount:testRows.length,
   practiceAttempts:answerRows.length?correct+wrong:null,practiceCorrect:answerRows.length?correct:null,practiceWrong:answerRows.length?wrong:null,practiceAccuracyPct:pct(correct,correct+wrong),practiceAnswerReportCount:answerRows.length,
   minutesComparable:fullReportCoverage,reportedMinusPlannedMinutes:fullReportCoverage&&recordedMinutes!==null?recordedMinutes-knownPlannedMinutes:null,
   source:"published-plan-and-self-reported-results" as const},
  integrity:{versionInvalid:versionData.invalid,versionDuplicate:versionData.duplicates,futureVersionsIgnored:versionData.outside,versionsOutsideWindow:versionData.outsideWindow,reportInvalid:reportIndex.invalid,reportDuplicate:reportIndex.duplicates,futureReportsIgnored:reportIndex.outside,versionInputTruncated:input.versions.length>100,reportInputTruncated:input.reports.length>1000}
 };
}
const RATINGS=["شروع نکرده‌ام","نیاز به تمرین","متوسط","خوب","مسلط"] as const;
function summarizeTopics(tasks:HistoryTask[]){
 const map=new Map<string,HistoryTask[]>();
 for(const t of tasks){if(!t.subjectKnown||!t.topicKnown)continue;const key=JSON.stringify([t.subject,t.topic]);if(!map.has(key))map.set(key,[]);map.get(key)!.push(t)}
 return [...map.values()].map(rows=>{
   const recorded=rows.filter(t=>t.report);
   const rating=recorded.filter(t=>t.report!.mastery!==null&&t.reportAt).sort((a,b)=>Date.parse(b.reportAt!)-Date.parse(a.reportAt!))[0];
   const reviewed=recorded.filter(t=>t.categoryId.startsWith("review")&&t.report!.done);
   return {subject:rows[0].subject,topic:rows[0].topic,plannedCount:rows.length,reportedCount:recorded.length,
    explicitlyUnfinished:recorded.filter(t=>!t.report!.done).length,unreported:rows.length-recorded.length,
    reportedMinutes:recorded.length?recorded.reduce((n,t)=>n+t.report!.minutes,0):null,
    latestSelfRatedMastery:rating?{rating:rating.report!.mastery!,at:rating.reportAt!,source:"student-reported" as const,reference:rating.ref}:null,
    lastReviewDay:reviewed.length?Math.max(...reviewed.map(t=>t.daySerial)):null,lastReviewSource:reviewed.length?"estimated-from-scheduled-day-of-completed-self-report" as const:null,
    references:rows.map(t=>t.ref)
   }
 });
}
function examSummary(exams:readonly SaieExamRecord[]|undefined,asOf:Date){
 if(exams===undefined)return {status:"not-supplied" as const,records:[],unavailable:0};
 const unique=new Set<string>(),records:ReturnType<typeof summarizeSaieExamRecord>[]=[];
 for(const exam of exams.slice(0,30)){
   if(!exam||unique.has(exam._id)||!Number.isFinite(ts(exam.at))||ts(exam.at)>asOf.getTime())continue;
   unique.add(exam._id);
   records.push(summarizeSaieExamRecord(exam));
 }
 return {status:"available" as const,records,unavailable:records.filter(r=>r.status==="unavailable").length};
}
export function buildSaieStudentProfile(input:SaieStudentInput){
 const asOf=input.asOf instanceof Date&&Number.isFinite(input.asOf.getTime())?input.asOf:new Date();
 const academic=parseSaieGrade(input.profile.grade);
 const capacity=summarizeCapacity(input.profile);
 const history=buildHistory(input,asOf);
 const topics=summarizeTopics(history.tasks);
 const selection=input.goalSelection;
 const goal=selection&&["konkur","finals","both"].includes(selection.kind)&&["student-reported","coach-reviewed"].includes(selection.source)&&id(selection.reference)?selection:null;
 const subjects=Array.isArray(input.profile.subjects)?input.profile.subjects.filter(s=>s&&educationalLabel(s.subject)).slice(0,100).map(s=>({
   subject:s.subject.trim(),rating:RATINGS.find(r=>r===s.rating)||null,strongNotePresent:present(s.strong),weakNotePresent:present(s.weak),source:"profile-reported" as const
 })): [];
 const exams=examSummary(input.exams,asOf);
 return {version:SAIE_STUDENT_VERSION,asOf:asOf.toISOString(),academic:{...academic,goalRecorded:present(input.profile.goal),goal:goal?{kind:goal.kind,source:goal.source,reference:goal.reference,rankTarget:goal.kind!=="finals"&&integer(goal.rankTarget,1,10000000)?goal.rankTarget:null,finalScoreTarget:goal.kind!=="konkur"&&range(goal.finalScoreTarget,0,20)?goal.finalScoreTarget:null}:null,levelDescriptionRecorded:present(input.profile.level),schoolGradeRecorded:present(input.profile.average)},capacity,
   profileCoverage:{school:present(input.profile.school),classes:present(input.profile.courses),books:present(input.profile.books)||present(input.profile.resources),examParticipation:present(input.profile.exams),availability:present(input.profile.availability),studyPreferences:present(input.profile.preferred),source:"profile-reported" as const},
   history,subjects,topics,examSummary:exams,limitations:[
    "self-reported-not-measured","no-automatic-mastery-or-diagnosis","no-fuzzy-curriculum-mapping","unreported-is-not-unfinished","no-unverified-rank-prediction","no-sleep-or-class-schedule-inference","review-day-is-scheduled-day-not-verified-activity-timestamp",
    ...(!academic.grade||!academic.field?["grade-or-field-unconfirmed"]:[]),
    ...(!goal?["structured-goal-not-confirmed"]:[]),
    ...(capacity.weeklyUpperBoundMinutes===null?["capacity-not-recorded"]:[]),
    ...(!history.totals.minutesComparable?["prior-time-comparison-incomplete"]:[]),
    ...(exams.status==="not-supplied"?["exam-data-not-supplied"]:[])
   ]
 };
}
export type SaieStudentProfile=ReturnType<typeof buildSaieStudentProfile>;
