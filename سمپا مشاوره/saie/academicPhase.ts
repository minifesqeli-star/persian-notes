import { validateAcademicPhases } from "../data/saie/evidence-schema.js";

export type PhaseActivity = "learn" | "review" | "catchup" | "test" | "written" | "diagnostic" | "timed";
const phaseIds = ["summer-preview","school-start","habit-stabilization","autumn-progress","first-term-prep","exam-period","winter-catchup","second-term-progress","nowruz","syllabus-completion","finals-prep","konkur-synthesis","comprehensive-tests","final-weeks","recovery-adjustment"] as const;
export type AcademicPhaseId = typeof phaseIds[number];
type StudentStatus = "school" | "graduate";
type Level = "weak" | "medium" | "strong";
type Grade = "10" | "11" | "12" | "graduate";
type Field = "science" | "math" | "humanities";
export type PhaseScope = { statuses: readonly StudentStatus[]; grades: readonly Grade[]; fields: readonly Field[] };
type CalendarWindow = {
 eventId: string; phaseId: AcademicPhaseId; start: string; end: string;
 deadline?: string; sourceRef: string; scope: PhaseScope;
};
export type ReviewedCalendar = {
 calendarId: string; year: string; version: string; status: "approved";
 approvedEvidenceRef: string; validFrom: string; validThrough: string;
 events: readonly CalendarWindow[];
};
export type ReviewedProgress = {
 reviewedByCoach: true; reviewRef: string; reviewedOn: string; validThrough: string;
 level?: Level;
 flags: readonly ("habitNeedsStabilization"|"backlogPriority"|"recoveryNeeded"|"syllabusCompletionTarget")[];
};
export type ApprovedPhasePolicy = {
 version: string; approvalRef: string; status:"approved";
 bundle: unknown; verifiedSourceIds: ReadonlySet<string>;
};
export type PhaseInput = {
 academicYear: string; planningDate: string; studentStatus: StudentStatus; grade: Grade; field: Field;
 calendars: readonly ReviewedCalendar[]; progress?: ReviewedProgress; policy?: ApprovedPhasePolicy;
};
export type ResolvedPhase = {
 status:"resolved"; phaseId: AcademicPhaseId; priorityActivityTypes: PhaseActivity[];
 rationaleFa: string[]; evidenceRefs:string[];
 plannerPhase: { id:AcademicPhaseId; source:string; version:string; priorityActivityTypes:PhaseActivity[] };
 coachReviewRequired:true;
};
export type PhaseOutcome = ResolvedPhase | {
 status:"unknown"|"conflict"; priorityActivityTypes: []; rationaleFa:string[]; evidenceRefs:string[]; coachReviewRequired:true;
};
type Candidate = {phaseId:AcademicPhaseId; ref:string; deadline?:string; source:string};
const precedence: Record<AcademicPhaseId,number> = {
 "exam-period": 0, "recovery-adjustment":1,
 "finals-prep":2, "final-weeks":2, "first-term-prep":2,
 "comprehensive-tests":3, "konkur-synthesis":4, "syllabus-completion":5,
 "winter-catchup":6, "nowruz":7, "summer-preview":7, "habit-stabilization":8,
 "school-start":9, "autumn-progress":10, "second-term-progress":10,
};
const flagPhase = {
 habitNeedsStabilization:"habit-stabilization", backlogPriority:"winter-catchup",
 recoveryNeeded:"recovery-adjustment", syllabusCompletionTarget:"syllabus-completion"
} as const;
const validFields = ["science","math","humanities"], validGrades = ["10","11","12","graduate"], validStatuses = ["school","graduate"];
function token(v:unknown):v is string {return typeof v==="string" && v.trim().length>0 && v.length<=512}
function date(v: unknown):v is string {
 if(typeof v!=="string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
 const n=Date.parse(v+"T00:00:00Z");
 return Number.isFinite(n) && new Date(n).toISOString().slice(0,10)===v;
}
function window(start:unknown,end:unknown):boolean{return date(start)&&date(end)&&start<=end}
function between(day:string,start:string,end:string):boolean{return start<=day&&day<=end}
function memberList(v:unknown, allowed:readonly string[]):boolean {return Array.isArray(v)&&v.length>0&&new Set(v).size===v.length&&v.every(x=>allowed.includes(x))}
function validScope(s:PhaseScope):boolean{return !!s&&memberList(s.statuses,validStatuses)&&memberList(s.grades,validGrades)&&memberList(s.fields,validFields)}
function matches(i:PhaseInput,s:PhaseScope):boolean{return s.statuses.includes(i.studentStatus)&&s.grades.includes(i.grade)&&s.fields.includes(i.field)}
function missing(status:"unknown"|"conflict", reason:string,refs:string[]=[]):PhaseOutcome{
 return {status,priorityActivityTypes:[],rationaleFa:[reason,"فاز یا اولویت ویژه اعمال نشد؛ برنامه عادی با ظرفیت واقعی و بازبینی مشاور ادامه پیدا کند."],evidenceRefs:[...new Set(refs)],coachReviewRequired:true};
}
function priorities(raw:PhaseActivity[], level:Level|undefined, phase:AcademicPhaseId):PhaseActivity[]{
 const preference:PhaseActivity[] = level==="weak" && !["exam-period","finals-prep","first-term-prep","final-weeks"].includes(phase)
  ? ["catchup","learn","diagnostic"] : level==="strong" && ["autumn-progress","second-term-progress","konkur-synthesis","comprehensive-tests"].includes(phase)
  ? ["test","timed","written"] : [];
 // Only stable reorder of exact available actions; no new activity injected or mandatory allocation.
 return [...raw].sort((a,b)=>{
  const rank=(x:PhaseActivity)=>preference.includes(x)?preference.indexOf(x):preference.length+raw.indexOf(x);
  return rank(a)-rank(b);
 });
}
/** Input approval is an attestation from a trusted registry adapter, not an authorization boundary.
 * Pure resolver: no current-date, timezone, database, external network or automatic publication.
 * Relative proximity is represented in explicitly reviewed event windows, not guessed from dates.
 */
export function resolveAcademicPhase(input:PhaseInput):PhaseOutcome {
 if(!input || !token(input.academicYear)||!date(input.planningDate)||!validStatuses.includes(input.studentStatus)||!validGrades.includes(input.grade)||!validFields.includes(input.field)||
 (input.studentStatus==="school"&&input.grade==="graduate"))
 return missing("unknown","تاریخ یا دامنه تحصیلی معتبر و صریح نیست.");
 const policy=input.policy;
 if(!policy||policy.status!=="approved"||!token(policy.approvalRef)||!token(policy.version)) return missing("unknown","سیاست فازها برای استفاده بررسی و تأیید نشده است.");
 let bundle: {version:string;phases:Array<{id:AcademicPhaseId;titleFa:string;priorityActivityTypes:PhaseActivity[];ratioPolicy:string;backlogPolicy:string;flexibility:string;levelAdjustments:string;studentStatusAdjustments:string}>};
 try {
  validateAcademicPhases(policy.bundle,new Set(policy.verifiedSourceIds));
  bundle=policy.bundle as typeof bundle;
  if(bundle.version!==policy.version) throw new Error("version mismatch");
 } catch {return missing("unknown","نسخه یا ارجاعات سیاست فازها معتبر نیست.");}
 if(!Array.isArray(input.calendars)) return missing("unknown","تقویم ارائه نشده است.");
 const refs:string[]=[policy.approvalRef], candidates:Candidate[]=[];
 const activeCalendarIds=new Map<string,string>();
 const calendarFingerprints=new Map<string,string>();
 const eventIds=new Map<string,string>();
 // Require exact target academic year. Other-year records never establish a phase.
 for(const c of input.calendars){
   if(!c || c.year!==input.academicYear) continue;
   if(c.status!=="approved") continue;
   if(!token(c.calendarId)||!token(c.version)||!token(c.approvedEvidenceRef)||!window(c.validFrom,c.validThrough)||!Array.isArray(c.events))
     return missing("unknown","نسخه تأییدشده تقویم داده نامعتبر دارد.",refs);
   if(!between(input.planningDate,c.validFrom,c.validThrough)) continue;
   if(activeCalendarIds.has(c.calendarId)&&activeCalendarIds.get(c.calendarId)!==c.version)
     return missing("conflict","دو نسخه متعارض از تقویم در تاریخ هدف معتبر گزارش شده است؛ نسخه جاری را مشاور مشخص کند.",[...refs,c.approvedEvidenceRef]);
   const calendarFingerprint=JSON.stringify(c);
   if(calendarFingerprints.has(c.calendarId)&&calendarFingerprints.get(c.calendarId)!==calendarFingerprint)
     return missing("conflict","محتوای متعارض برای یک نسخه تقویم وجود دارد.",[...refs,c.approvedEvidenceRef]);
   calendarFingerprints.set(c.calendarId,calendarFingerprint);
   activeCalendarIds.set(c.calendarId,c.version); refs.push(c.approvedEvidenceRef);
   for(const event of c.events){
     if(!event||!validScope(event.scope)) return missing("unknown","دامنه رویداد در تقویم تأییدشده ناقص است.",refs);
     if(!matches(input,event.scope)) continue;
     if(!token(event.eventId)||!token(event.sourceRef)||!phaseIds.includes(event.phaseId)||!window(event.start,event.end)||event.start<c.validFrom||event.end>c.validThrough||
        (event.deadline!==undefined&&(!date(event.deadline)||event.deadline<event.start||event.deadline>c.validThrough)))
       return missing("unknown","پنجره یا موعد رویداد مرتبط معتبر نیست؛ تاریخ جایگزین حدس زده نشد.",refs);
     const key=c.calendarId+":"+event.eventId, fingerprint=JSON.stringify(event);
     if(eventIds.has(key)&&eventIds.get(key)!==fingerprint) return missing("conflict","دو تعریف متعارض برای یک رویداد تقویم وجود دارد.",refs);
     eventIds.set(key,fingerprint);
     if(!between(input.planningDate,event.start,event.end)) continue;
     if(event.deadline!==undefined&&event.deadline<input.planningDate) continue;
     candidates.push({phaseId:event.phaseId,ref:event.sourceRef,deadline:event.deadline,source:c.calendarId+"@"+c.version+":"+event.eventId});
   }
 }
 if(!activeCalendarIds.size) return missing("unknown","تقویم تأییدشده و جاری برای سال و تاریخ هدف موجود نیست.",refs);
 // Progress can override normal cadence only if the coach explicitly reviewed it for this date.
 const p=input.progress;
 const progressValid=!!p&&p.reviewedByCoach===true&&token(p.reviewRef)&&window(p.reviewedOn,p.validThrough)&&between(input.planningDate,p.reviewedOn,p.validThrough)&&
 Array.isArray(p.flags)&&p.flags.every(f=>Object.hasOwn(flagPhase,f))&&(p.level===undefined||["weak","medium","strong"].includes(p.level));
 if(progressValid && p) {
   refs.push(p.reviewRef);
   for(const flag of new Set(p.flags)) {
     // Labels "winter catchup" and "syllabus completion" require a matching calendar window.
     // A backlog flag outside winter is actionable by planner, but does not invent a season.
     const phaseId=flagPhase[flag];
     if((flag==="backlogPriority"||flag==="syllabusCompletionTarget")&&!candidates.some(c=>c.phaseId===phaseId))continue;
     candidates.push({phaseId,ref:p.reviewRef,source:"coach-review"});
   }
 }
 if(!candidates.length) return missing("unknown","هیچ پنجره رویداد مرتبط یا تصمیم بازبینی‌شده برای تاریخ هدف وجود ندارد.",refs);
 // Contradictory seasonal labels have no safe inferred order. A specific exam window,
 // or a reviewed recovery decision, may legitimately coexist and take precedence.
 const candidateIds=new Set(candidates.map(c=>c.phaseId));
 if(!candidateIds.has("exam-period")&&!candidateIds.has("recovery-adjustment")&&candidateIds.has("summer-preview")&&
     ["school-start","autumn-progress","second-term-progress","nowruz"].some(id=>candidateIds.has(id as AcademicPhaseId)))
   return missing("conflict","دو دوره فصلی ناسازگار هم‌زمان گزارش شده‌اند؛ تقویم جاری نیازمند بررسی است.",[...refs,...candidates.map(c=>c.ref)]);
 // Conflicting simultaneously active seasonal labels at the same priority cannot be guessed.
 const minRank=Math.min(...candidates.map(c=>precedence[c.phaseId]));
 const top=candidates.filter(c=>precedence[c.phaseId]===minRank);
 let phaseId=top[0].phaseId;
 if(new Set(top.map(c=>c.phaseId)).size>1){
   const dates=top.map(c=>c.deadline);
   if(dates.some(d=>!d))return missing("conflict","چند فاز هم‌اولویت هم‌زمان فعال‌اند و موعد مقایسه معتبر نیست.",[...refs,...top.map(c=>c.ref)]);
   const earliest=[...dates as string[]].sort()[0];
   const first=top.filter(c=>c.deadline===earliest);
   if(new Set(first.map(c=>c.phaseId)).size!==1)return missing("conflict","فازهای هم‌اولویت موعد یکسان دارند؛ تصمیم مشاور لازم است.",[...refs,...first.map(c=>c.ref)]);
   phaseId=first[0].phaseId;
 }
 const selected=top.filter(c=>c.phaseId===phaseId);
 const spec=bundle.phases.find(x=>x.id===phaseId);
 if(!spec)return missing("unknown","فاز انتخاب‌شده در سیاست تأییدشده وجود ندارد.",refs);
 const activities=priorities(spec.priorityActivityTypes,progressValid?p?.level:undefined,phaseId);
 const reason=[`فاز «${spec.titleFa}» از پنجره تقویم معتبر/بازبینی مشاور برگزیده شد؛ نه تاریخ حدسی.`,
 spec.ratioPolicy,spec.backlogPolicy,spec.flexibility,`تطبیق وضعیت: ${input.studentStatus==="school"?"محصل":"فارغ‌التحصیل"}؛ ${spec.studentStatusAdjustments}`];
 if(progressValid&&p?.level)reason.push("سطح بازبینی‌شده لحاظ شد؛ "+spec.levelAdjustments);
 else reason.push("سطح معتبر در دسترس نیست؛ اولویت پایه بدون برچسب توانایی.");
 if(candidates.some(c=>c.phaseId!==phaseId))reason.push("هم‌پوشانی فازها ثبت شد؛ تقدم طبق موعد معتبر و ترتیب تصمیم. خواب، استراحت و ظرفیت واقعی همچنان قیود سخت‌اند.");
 if(p&&!progressValid)reason.push("گزارش پیشرفت نامعتبر/منقضی بود و اعمال نشد.");
 const source=selected.map(c=>c.source).filter((c,i,a)=>a.indexOf(c)===i).join(" | ");
 return {status:"resolved",phaseId,priorityActivityTypes:activities,rationaleFa:reason,evidenceRefs:[...new Set([...refs,...candidates.map(c=>c.ref)])],coachReviewRequired:true,
 plannerPhase:{id:phaseId,source,version:policy.version,priorityActivityTypes:activities}};
}
