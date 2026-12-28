import type {SaieGrade,SaieField,SaieLevel,SaieGoal} from "./saieIntegrationProfile";
import type {buildSaieStudentProfile} from "./api/saie/student";
import type {analyzeSaieExam} from "./api/saie/exam";
import type {SaieKnowledgeSnapshot} from "./api/saie/knowledgeStore";
type Profile=ReturnType<typeof buildSaieStudentProfile>;
type Exam=ReturnType<typeof analyzeSaieExam>;
type ExamReady=Extract<Exam,{status:"ready"}>;
export type SaieContextView={version:"saie-context-v1";mode:"local";calendar:{academicYear:string;asOf:string};selection:{grade:SaieGrade|null;field:SaieField|null;level:SaieLevel;goal:SaieGoal|null};serviceLevel:number;
 profile:Pick<Profile,"version"|"academic"|"capacity"|"subjects"|"limitations">&{history:Pick<Profile["history"],"window"|"totals">;examSummary:{status:Profile["examSummary"]["status"];unavailable:number;records:number}};
 latestExam:Pick<ExamReady,"status"|"score"|"actions"|"limitations">|Exclude<Exam,ExamReady>|null;knowledge:SaieKnowledgeSnapshot|null;limitations:string[]};
/** Network response is optional; malformed shapes must not disable local planning. */
export function isSaieContextView(v:any):v is SaieContextView{
 const optionalNumber=(x:unknown)=>x===null||typeof x==="number"&&Number.isFinite(x);
 const strings=(x:unknown)=>Array.isArray(x)&&x.every(y=>typeof y==="string");
 const phase=(x:any)=>x&&typeof x.id==="string"&&typeof x.titleFa==="string"&&strings(x.sourceIds)&&strings(x.priorityActivityTypes);
 const knowledge=v?.knowledge;
 return v?.version==="saie-context-v1"&&v?.mode==="local"&&typeof v.calendar?.academicYear==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v.calendar?.asOf)&&
  Number.isInteger(v.serviceLevel)&&v.serviceLevel>=0&&v.serviceLevel<=3&&!!v.selection&&strings(v.limitations)&&
  typeof v.profile?.version==="string"&&!!v.profile.academic&&!!v.profile.examSummary&&strings(v.profile.limitations)&&
  optionalNumber(v.profile.capacity?.weeklyUpperBoundMinutes)&&optionalNumber(v.profile.history?.totals?.reportCoveragePct)&&optionalNumber(v.profile.history?.totals?.completionAmongReportedPct)&&
  Array.isArray(v.profile.subjects)&&v.profile.subjects.every((x:any)=>typeof x?.subject==="string")&&
  (v.latestExam===null||v.latestExam?.status==="unavailable"||v.latestExam?.status==="ready"&&Array.isArray(v.latestExam.actions)&&typeof v.latestExam.score?.wrong==="number"&&typeof v.latestExam.score?.blank==="number")&&
  (knowledge===null||knowledge&&Array.isArray(knowledge.topics)&&knowledge.topics.every((x:any)=>typeof x?.id==="string"&&typeof x.subject==="string"&&typeof x.title==="string"&&strings(x.sourceIds))&&
    Array.isArray(knowledge.dependencies)&&knowledge.dependencies.every((x:any)=>!!x&&typeof x.fromTopicId==="string"&&typeof x.toTopicId==="string")&&
    Array.isArray(knowledge.exams)&&knowledge.exams.every((x:any)=>typeof x?.date==="string"&&strings(x.sourceIds)&&Array.isArray(x.scope)&&x.scope.every((y:any)=>!!y&&strings(y.topicIds)))&&
    Array.isArray(knowledge.phaseOptions)&&knowledge.phaseOptions.every(phase)&&(knowledge.phase===null||phase(knowledge.phase))&&strings(knowledge.gaps)&&!!knowledge.versions);
}
