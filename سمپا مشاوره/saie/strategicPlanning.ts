import {KONKUR_WEEK_LIMIT,type KonkurPolicy} from "./konkurPlan";
import {studyStart} from "./studyClock";
import {serial,times,tasksFor,sessions,type Plan} from "../plan";
import {courseKey,minimumTestMinutes,studyBlockMinimum} from "./volumePolicy";
import {scopeSlots,scopeDays,calendarScopeWeeks,validateScopedPlanBatch,SCOPED_LIMIT,type PlannerScope} from "../plannerScope";
import {loadDay} from "../scheduling";
import type {Suggestion} from "../suggestions";
import {historyWindow,type PersonalContext} from "../personalPlanSuggestion";
import type {Report,Version} from "../src/types";
import {reportFor} from "../revisions";
import {validPriorReport} from "../planningHistoryEvidence";
import {today} from "../plan";
import type {Result} from "../academic";
import {analyzeExamEvidence,SCORE_RULE} from "../examEvidence";
import {z} from "zod";

/**
 * Local strategic planner, versioned engineering policy. All inputs are supplied
 * by an authorized case adapter (verified knowledge, reviewed goals, or reports).
 * Never fetches, publishes, writes, calls a model, guesses chapters or effort.
 */
const Grade=z.union([z.literal(10),z.literal(11),z.literal(12)]);
const Field=z.enum(["experimental","math","humanities"]);
const Level=z.enum(["weak","average","strong","unknown"]);
const Goal=z.enum(["konkur","finals","balanced"]);
const Action=z.enum(["learn","review","catchup","test","written","diagnostic","timed"]);
const Id=z.string().trim().min(1).max(240);
const DayNumber=z.number().int().min(1).max(5_000_000);
const sourceSchema=z.object({kind:z.enum(["verified","coach","reported","estimate"]),ref:Id,version:Id.optional()}).strict().refine(x=>x.kind!=="verified"||!!x.version,"Verified source requires a version");
const topicSchema=z.object({
 // Local lesson sequences refer only to other suggestions in this draft.
 sequence:z.object({order:z.number().int().min(0).max(30),after:Id.optional(),gap:z.number().int().min(0).max(13),onDay:z.number().int().min(0).max(13).optional(),notBefore:z.number().int().min(0).max(1439).optional(),category:z.enum(["textbook","edu_test","timed_test","review_book","review_test","exam_time","exam_analysis"])}).strict().optional(),
 id:Id,topicId:Id.optional(),subject:z.string().trim().min(1).max(120),topic:z.string().trim().min(1).max(300),
 taskTopic:z.string().trim().min(1).max(300).optional(),grade:Grade.optional(),field:Field.optional(),source:sourceSchema,
 required:z.array(Id).max(30).optional(),recommended:z.array(Id).max(30).optional(),mastered:z.boolean().optional(),masteryRef:Id.optional(),
 effort:z.object({minutes:z.number().int().min(1).max(360),tests:z.number().int().min(0).max(500),source:z.enum(["coach","reported","verified","estimate"]),ref:Id.optional()}).strict().optional(),
 weakness:z.number().min(0).max(1).optional(),weaknessRef:Id.optional(),
 exam:z.union([z.object({wrong:z.number().int().nonnegative(),blank:z.number().int().nonnegative(),total:z.number().int().positive().max(500),source:Id,verified:z.boolean()}).strict(),z.object({errors:z.number().int().nonnegative(),total:z.number().int().positive().max(500),source:Id,verified:z.boolean()}).strict()]).optional(),
 lastReviewDay:DayNumber.optional(),reviewSource:Id.optional(),
 deadlineDay:DayNumber.optional(),deadlineSource:Id.optional(),
 action:Action,goalTags:z.array(z.enum(["konkur","finals"])).max(2).optional(),
 importance:z.number().min(0).max(1).optional(),importanceRef:Id.optional(),
}).strict().refine(x=>!x.exam||("errors" in x.exam?x.exam.errors:x.exam.wrong+x.exam.blank)<=x.exam.total,"Invalid exam denominator");
export type StrategicTopic=z.infer<typeof topicSchema>;
export type StrategicProfile={grade:10|11|12|"graduate";field:"experimental"|"math"|"humanities";level:"weak"|"average"|"strong"|"unknown";goal:"konkur"|"finals"|"balanced";competitiveTarget?:boolean};
const profileSchema=z.object({grade:z.union([Grade,z.literal("graduate")]).nullable(),field:Field.nullable(),level:Level,goal:Goal,competitiveTarget:z.boolean().optional()}).strict();
const weightsSchema=z.object({goal:z.number().int().min(0).max(20),deadline:z.number().int().min(0).max(20),exam:z.number().int().min(0).max(20),weakness:z.number().int().min(0).max(20),catchup:z.number().int().min(0).max(20),spacing:z.number().int().min(0).max(20),prerequisite:z.number().int().min(0).max(20),importance:z.number().int().min(0).max(20),phase:z.number().int().min(0).max(20),competition:z.number().int().min(0).max(20),level:z.number().int().min(0).max(20)}).strict();
const policySchema=z.object({version:Id,weights:weightsSchema,minimumReviewGapDays:z.number().int().min(1).max(30),examMinSample:z.number().int().min(5).max(500),adaptationMinReports:z.number().int().min(4).max(84),lowCompletion:z.number().min(0).max(.8),lowTimeRatio:z.number().min(0).max(.9),reserveRatio:z.number().min(0).max(.25)}).strict();
export type StrategicPlanningPolicy=z.infer<typeof policySchema>;
export const STRATEGIC_POLICY:StrategicPlanningPolicy=Object.freeze({
 version:"saie-strategy-v1",weights:Object.freeze({goal:11,deadline:16,exam:15,weakness:12,catchup:12,spacing:9,prerequisite:9,importance:7,phase:6,competition:4,level:4}),
 minimumReviewGapDays:2,examMinSample:5,adaptationMinReports:4,lowCompletion:.6,lowTimeRatio:.75,reserveRatio:.1
});
export type StrategicPlanningInput={
 plan:Plan;scope:PlannerScope;fromDay:number;dailyCapacityMinutes:number;weeklyCapacityHours:number;
 profile:Omit<StrategicProfile,"grade"|"field">&{grade:StrategicProfile["grade"]|null;field:StrategicProfile["field"]|null};topics:StrategicTopic[];
 /** Day is plan-relative; intervals are actual clock minutes [start,end]. An
  * explicit [] means unavailable. Omitted days use the existing plan. */
 /** The day of the selected exam is reserved for its post-exam task. */
 examAnalysisDay?: number;
 konkur?: KonkurPolicy;
 /** Exam-eve reservation for a schedule without the average practice target. */
 recapDay?: number;
 /** Adaptive drafts may search a free interval inside a slot. */
 flexibleStart?:boolean;
 /** Owner-approved volume/group constraints in the adaptive local planner. */
 enforceStudyPolicy?:boolean;
 automaticTestCeiling?:number;
 availability?:{day:number;windows:{start:number;end:number}[]}[];
 mastery?:{topicId:string;source:string;reviewed:true}[];
 /** A phase is optional and must be from a reviewed version, never inferred
  * from a guessed Iranian institutional calendar. */
 phase?:{id:string;source:string;version:string;priorityActivityTypes:StrategicTopic["action"][]};
 /** Matched reports ONLY: missing reports cannot count as incomplete. */
 adaptation?:{sample:number;plannedMinutes:number;actualMinutes:number;completed:number;source?:string};
 config?:StrategicPlanningPolicy;
};
type ScoreReason={code:string;points:number;detail:string};
export type StrategicPriority={id:string;index:number;subject:string;topic:string;action:StrategicTopic["action"];score:number;reasons:ScoreReason[];notes:string[];source:StrategicTopic["source"]};
export type StrategicUnplaced={index:number;id:string;subject:string;topic:string;reason:string;code:"invalid"|"duplicate"|"scope"|"mismatch"|"missing-effort"|"prerequisite"|"spacing"|"deadline"|"capacity"|"limit"};
export type StrategicPlanningResult={
 mode:"local";version:string;items:Suggestion[];indices:number[];evidence:StrategicTopic[];plan:Plan;
 priorities:StrategicPriority[];unplaced:StrategicUnplaced[];remaining:number;warnings:string[];
 adaptation:{status:"insufficient"|"maintain"|"reserve";sample:number;reserveRatio:number;reason:string};
 capacity:{day:number;before:number;after:number;cap:number|null;reserved:number}[];
 outcomes:{key:string;id:string;action:StrategicTopic["action"];minutes:number;tests:number;criterion:string}[];
 search:{attempts:number;limit:number};
};
const validInt=(n:unknown,min:number,max:number):n is number=>typeof n==="number"&&Number.isInteger(n)&&n>=min&&n<=max;
const normalize=(x:string)=>x.trim().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c]+/g," ");
const topicSignature=(subject:string,topic:string)=>normalize(subject)+"|"+normalize(topic.replace(/^مرور\s*[·:–-]\s*/,""));
const capFor=(p:Plan,d:number,cap:number)=>{
 const override=p.days?.[d]?.capacity;
 if(override===0)return null;
 const v=[override,cap].filter((x):x is number=>validInt(x,1,1440));
 return v.length?Math.min(...v):null;
};
/** Check only the course touched by this suggestion, leaving existing locked or historic violations untouched. */
function studyPolicyError(p:Plan,day:number,part:number){
 const row=sessions(p).find(x=>x.day===day&&x.part===part);if(!row)return "";
 if(row.categoryId==="exam_analysis")return row.duration<180?"تحلیل آزمون به حداقل ۱۸۰ دقیقه نیاز دارد.":"";
 if(row.tests>0&&row.duration<minimumTestMinutes(row.subject,row.tests))return "زمان حل و تحلیل تست کمتر از حداقل سیاست مطالعه است.";
 if(row.categoryId==="rest")return "";
 const entries=sessions(p).filter(x=>x.day===day&&x.categoryId!=="rest"&&x.categoryId!=="exam_analysis"&&courseKey(x.subject)===courseKey(row.subject));
 if(entries.length>2||entries.length===2&&Number(entries[0].tests>0)===Number(entries[1].tests>0))return "برای هر درس در روز، فقط یک پارت مطالعه و یک پارت تست مجاز است.";
 if(entries.length===2&&Array.from({length:entries[1].part-entries[0].part-1},(_,i)=>entries[0].part+i+1).some(i=>p.cells[day+"_"+i]?.categoryId!=="rest"))return "پارت‌های یک درس باید کنار هم باشند.";
 return "";
}
const reviewGap=(t:StrategicTopic,p:StrategicPlanningPolicy)=>t.lastReviewDay!==undefined&&!!t.reviewSource?t.lastReviewDay+p.minimumReviewGapDays:null;
const deadline=(t:StrategicTopic)=>t.deadlineDay!==undefined&&t.deadlineSource?t.deadlineDay:null;
function adaptationFor(a:StrategicPlanningInput["adaptation"],p:StrategicPlanningPolicy):StrategicPlanningResult["adaptation"]{
 if(!a||!a.source?.trim()||!validInt(a.sample,p.adaptationMinReports,84)||!validInt(a.completed,0,a.sample)||!validInt(a.plannedMinutes,1,84*1440)||!validInt(a.actualMinutes,0,84*1440))return {status:"insufficient",sample:0,reserveRatio:0,reason:"گزارش‌های هم‌خوان و کافی برای تغییر حجم وجود ندارد."};
 if(a.completed/a.sample<p.lowCompletion&&a.actualMinutes/a.plannedMinutes<p.lowTimeRatio)return {status:"reserve",sample:a.sample,reserveRatio:p.reserveRatio,reason:"در گزارش‌های معتبر، هم سهم تکمیل و هم نسبت زمان ثبت‌شده پایین است؛ ذخیرهٔ کوچک ظرفیت برای بازبینی علت، بدون کاهش اجباری تعهدات موجود."};
 return {status:"maintain",sample:a.sample,reserveRatio:0,reason:"گزارش‌های موجود افزایش خودکار حجم را توجیه نمی‌کنند؛ ظرفیت ثبت‌شده حفظ شد."};
}
function scoreTopic(t:StrategicTopic,index:number,input:StrategicPlanningInput,p:StrategicPlanningPolicy,baseDay:number,knownMastery:Set<string>,requiredBy:Map<string,number>):StrategicPriority{
 const reasons:ScoreReason[]=[],notes:string[]=[];
 const add=(code:string,weight:number,factor:number,detail:string)=>{const points=Math.round(weight*Math.max(0,Math.min(1,factor))*100)/100;if(points>0)reasons.push({code,points,detail})};
 const w=p.weights,profile=input.profile;
 if(t.goalTags?.length&&(profile.goal==="balanced"||t.goalTags.includes(profile.goal)))add("goal",w.goal,1,"هم‌راستا با هدف ثبت‌شده");
 if(profile.goal==="finals"&&t.action==="written")add("written",w.goal,.5,"تمرین تشریحی متناسب با هدف نهایی");
 if(profile.goal==="konkur"&&(t.action==="test"||t.action==="timed"))add("testing",w.goal,.5,"تمرین تستی متناسب با هدف کنکور");
 const due=deadline(t);
 if(due!==null){const days=due-baseDay;add("deadline",w.deadline,Math.max(0,1-Math.max(0,days)/21),"مهلت ثبت‌شده: "+days+" روز تا آغاز محدوده · "+t.deadlineSource);}
 else if(t.deadlineDay!==undefined)notes.push("مهلت بدون منشأ معتبر در امتیاز اعمال نشد.");
 const exam=t.exam;
 if(exam?.verified&&exam.total>=p.examMinSample){
   const errors="errors" in exam?exam.errors:exam.wrong+exam.blank;
   add("exam",w.exam,errors/exam.total,"غلط و نزده در نمونهٔ معتبر: "+errors+" از "+exam.total);
   if(profile.competitiveTarget&&profile.goal!=="finals"&&["test","timed","catchup","diagnostic","review"].includes(t.action))add("competition",w.competition,errors/exam.total,"هدف رقابتی ثبت‌شده؛ فرصت اصلاح خطا، بدون افزایش اجباری حجم");
 }else if(exam)notes.push("آزمون بدون نمونهٔ کافی/تأیید، مبنای تخمین تسلط نیست.");
 if(t.weakness!==undefined&&t.weaknessRef)add("weakness",w.weakness,t.weakness,"ضعف ثبت‌شده و قابل ارجاع · "+t.weaknessRef);
 if(t.importance!==undefined&&t.importanceRef)add("importance",w.importance,t.importance,"اهمیت ثبت‌شده · "+t.importanceRef);
 if(t.action==="catchup")add("catchup",w.catchup,1,"جبران فعالیت ناتمامِ ثبت‌شده");
 const dueReview=reviewGap(t,p);
 if(t.action==="review"&&dueReview!==null)add("spacing",w.spacing,Math.max(0,Math.min(1,(baseDay-dueReview+1)/7)),"مرور مستند با فاصلهٔ زمانی؛ فاصله پیش‌فرض قابل تنظیم است.");
 if(t.topicId&&requiredBy.has(t.topicId)&&!knownMastery.has(t.topicId))add("prerequisite",w.prerequisite,Math.min(1,requiredBy.get(t.topicId)!/3),"پیش‌نیاز ضروری برای فعالیت‌های دیگر");
 if(input.phase?.id&&input.phase.source?.trim()&&input.phase.version?.trim()&&input.phase.priorityActivityTypes.includes(t.action))add("phase",w.phase,1,"راهبرد فاز تأییدشده · "+input.phase.id);
 if(profile.level==="weak"&&["learn","diagnostic","catchup"].includes(t.action)||profile.level==="strong"&&["timed","test","review"].includes(t.action))add("level",w.level,.5,"ترجیح اولیهٔ نوع فعالیت متناسب با سطح ثبت‌شده");
 const missingRecommended=(t.recommended||[]).filter(id=>!knownMastery.has(id));
 if(missingRecommended.length)notes.push("پیش‌نیاز توصیه‌شده نیازمند بررسی: "+missingRecommended.join("، "));
 if(t.source.kind==="estimate")notes.push("این تمرین و زمان آن پیشنهادی است. منبع و حجم را پیش از ثبت مرور کن.");else if(!t.topicId)notes.push("شناسهٔ رسمی مبحث یا گراف پیش‌نیاز مشخص نیست؛ منشأ فعالیت گزارش/مشاور است.");
 if(!t.required)notes.push("اطلاعات پیش‌نیاز کامل نیست؛ نامعلوم به معنی تسلط نیست.");
 return {id:t.id,index,subject:t.subject,topic:t.topic,action:t.action,source:t.source,score:Math.round(reasons.reduce((s,r)=>s+r.points,0)*100)/100,reasons,notes};
}

/** This engine chooses only real free slots and validates every prefix through
 * the existing planner. Input data and plan are never mutated. */
export function buildStrategicPlan(input:StrategicPlanningInput):StrategicPlanningResult{
 const p=input.plan,scope=input.scope,warnings:string[]=[];
 const conf=input.config?policySchema.safeParse(input.config):null;
 const versionConflict=conf?.success&&conf.data.version===STRATEGIC_POLICY.version&&JSON.stringify(conf.data)!==JSON.stringify(STRATEGIC_POLICY);
 const policy=conf?.success&&!versionConflict?conf.data:STRATEGIC_POLICY;
 if(conf&&!conf.success||versionConflict)warnings.push("تنظیمات نامعتبر بود؛ سیاست نسخه‌بندی‌شدهٔ پیش‌فرض استفاده شد.");
 const profile=profileSchema.safeParse(input.profile);
 const days=scopeDays(p,scope),baseDay=serial(p.startDate)+Math.max(input.fromDay,...(days.length?[days[0]]:[0]));
 const adaptation=adaptationFor(input.adaptation,policy);
 const items:Suggestion[]=[],indices:number[]=[],evidence:StrategicTopic[]=[],priorities:StrategicPriority[]=[],unplaced:StrategicUnplaced[]=[];
 const eligible:{topic:StrategicTopic;index:number}[]=[],knownMastery=new Set<string>(),deniedMastery=new Set<string>(),requiredBy=new Map<string,number>(),seen=new Set<string>();
 const reject=(index:number,t:Partial<StrategicTopic>,code:StrategicUnplaced["code"],reason:string)=>unplaced.push({index,id:typeof t?.id==="string"?t.id:"invalid-"+index,subject:typeof t?.subject==="string"?t.subject:"",topic:typeof t?.topic==="string"?t.topic:"",code,reason});
 const scopeValid=!!profile.success&&validInt(input.fromDay,0,p.weeksCount*7)&&validInt(input.dailyCapacityMinutes,0,1440)&&Number.isFinite(input.weeklyCapacityHours)&&input.weeklyCapacityHours>=0&&input.weeklyCapacityHours<=168&&days.length>0&&["week","day","part"].includes(scope.kind)&&validInt(scope.part,0,13);
 const dayWindows=new Map<number,{start:number;end:number}[]>();
 let availabilityValid=true;
 for(const a of input.availability||[]){
   if(!validInt(a.day,0,p.weeksCount*7-1)||dayWindows.has(a.day)||!Array.isArray(a.windows)||a.windows.some(w=>!validInt(w.start,0,1439)||!validInt(w.end,1,1440)||w.start>=w.end)){availabilityValid=false;break;}
   dayWindows.set(a.day,a.windows.slice().sort((x,y)=>x.start-y.start));
 }
 if(!availabilityValid)warnings.push("پنجره‌های در دسترس نامعتبرند؛ هیچ پیشنهاد خودکاری جایگذاری نشد.");
 if(!scopeValid)warnings.push("پروفایل، محدوده یا ظرفیت ورودی نامعتبر است؛ ابتدا اطلاعات را بررسی کنید.");
 const topicList=Array.isArray(input.topics)?input.topics:[];
 if(topicList.length>240)warnings.push("ورودی بیش از ۲۴۰ فعالیت دارد؛ سقف پردازش برای جلوگیری از بار بیش‌ازحد اعمال شد.");
 for(const m of input.mastery||[])if(m?.reviewed===true&&typeof m.topicId==="string"&&m.topicId.trim()&&typeof m.source==="string"&&m.source.trim())knownMastery.add(m.topicId.trim());
 const practiceSet=(t:StrategicTopic)=>{
   const day=t.sequence?.onDay;
   if(day===undefined||!t.id.startsWith("konkur-"))return "";
   if(day!==input.recapDay&&!input.konkur?.days.some(d=>d.day===day))return "";
   return day+"."+t.sequence!.order;
 };
 const signatures=new Set<string>();
 for(const [index,raw] of topicList.slice(0,240).entries()){
   const parsed=topicSchema.safeParse(raw);if(!parsed.success){reject(index,raw,"invalid","فعالیت یا منشأ آن معتبر نیست.");continue;}
   const t=parsed.data;
   if(seen.has(t.id)){reject(index,t,"duplicate","شناسهٔ فعالیت تکراری است.");continue;}seen.add(t.id);
   if(!scopeValid||!availabilityValid){reject(index,t,"scope","محدوده یا پنجره‌های مطالعه معتبر نیستند.");continue;}
   if(t.field&&t.field!==input.profile.field||t.grade&&input.profile.grade!=="graduate"&&(!input.profile.grade||t.grade>input.profile.grade)){
     reject(index,t,"mismatch","مبحث با رشته یا پایهٔ ثبت‌شده سازگار نیست.");continue;
   }
   const key=(t.topicId||topicSignature(t.subject,t.topic))+"|"+t.action;
   // An explicitly numbered practice set is distinct even on the same day.
   const set=practiceSet(t);
   const sig=key+"|"+(t.lastReviewDay??"")+"|"+(t.deadlineDay??"")+"|"+(t.sequence?.after??"")+"|"+set;
   if(signatures.has(sig)){reject(index,t,"duplicate","فعالیت هم‌معنی تکراری است؛ یک نسخه کافی است.");continue;}signatures.add(sig);
   if(t.topicId&&t.masteryRef&&t.source.kind!=="reported"&&t.source.kind!=="estimate"){if(t.mastered===true)knownMastery.add(t.topicId);if(t.mastered===false)deniedMastery.add(t.topicId);}
   for(const id of t.required||[])requiredBy.set(id,(requiredBy.get(id)||0)+1);
   eligible.push({topic:t,index});
 }
 for(const id of deniedMastery)if(knownMastery.delete(id))warnings.push("شواهد متعارض تسلط؛ پیش‌نیاز "+id+" نیازمند بازبینی است.");
 for(const x of eligible)priorities.push(scoreTopic(x.topic,x.index,input,policy,baseDay,knownMastery,requiredBy));
 priorities.sort((a,b)=>b.score-a.score||a.index-b.index);
 const topicByIndex=new Map(eligible.map(x=>[x.index,x.topic]));
 const usedDays=new Set<number>(),assignedTopics=new Map<string,number[]>(),capacity:StrategicPlanningResult["capacity"]=[];
 let attempts=0;
 const ATTEMPT_LIMIT=1600;
 let draft=p;
 const calendarWeeks=calendarScopeWeeks(p);
 const weekFor=(d:number)=>calendarWeeks.find(w=>w.days.includes(d));
 const weeklyCap=input.weeklyCapacityHours>0?input.weeklyCapacityHours*60:null;
 if(weeklyCap===null)warnings.push("ظرفیت هفتگی ثبت نشده است؛ فقط سقف روزانهٔ معتبر اعمال می‌شود.");
 if(!input.phase)warnings.push("فاز آموزشی یا تقویم تأییدشده برای این پرونده وارد نشده است.");
 const room=(day:number,effort:number)=>{
   const cap=capFor(draft,day,input.dailyCapacityMinutes);
   if(cap===null)return false;
   const before=loadDay(p,day),reserved=Math.floor(cap*adaptation.reserveRatio);
   if(loadDay(draft,day)+effort>Math.max(before,cap-reserved))return false;
   const group=weekFor(day);if(!group)return false;
   if(weeklyCap!==null){
     const prior=group.days.reduce((n,d)=>n+loadDay(p,d),0),load=group.days.reduce((n,d)=>n+loadDay(draft,d),0);
     if(load+effort>Math.max(prior,Math.floor(weeklyCap*(1-adaptation.reserveRatio))))return false;
   }
   return true;
 };
 // Existing activities remain untouched. Their topic strings only establish
 // scheduled spacing, not mastery or actual completion.
 for(const t of tasksFor(p)){
   if(t.part<0||t.categoryId==="rest"||!t.subject.trim()||!t.topic.trim())continue;
   const key=topicSignature(t.subject,t.topic);
   assignedTopics.set(key,[...(assignedTopics.get(key)||[]),serial(p.startDate)+t.day]);
 }
 // Respect both priority scores and the order in which a topic is learnt,
 // practised and retrieved. A failed stage cannot spawn a phantom review.
 const placed=new Map<string,{day:number;part:number}>();
 const ordered=[...priorities].sort((a,b)=>(topicByIndex.get(a.index)?.sequence?.order??0)-(topicByIndex.get(b.index)?.sequence?.order??0));
 const tail=new Map<string,number>();
 for(const rank of [...ordered].reverse()){
   const t=topicByIndex.get(rank.index)!, seq=t.sequence;
   if(!seq?.after)continue;
   const gap=t.action==="review"?Math.max(seq.gap,policy.minimumReviewGapDays):seq.gap;
   tail.set(seq.after,Math.max(tail.get(seq.after)??0,gap+(tail.get(t.id)??0)));
 }
 for(const rank of ordered){
   const t=topicByIndex.get(rank.index)!;
   if(attempts>=ATTEMPT_LIMIT){reject(rank.index,t,"limit","سقف جست‌وجوی ایمن تکمیل شد؛ فعالیت در مرحلهٔ بعد بازبینی شود.");continue;}
   if(items.length>=(input.konkur?KONKUR_WEEK_LIMIT:SCOPED_LIMIT)||scope.kind==="part"&&items.length>=1){reject(rank.index,t,"limit","سقف فعالیت قابل پیشنهاد در محدوده تکمیل شده است.");continue;}
   if(!t.effort||t.effort.source!==t.source.kind&&!t.effort.ref||t.action==="written"&&t.effort.tests!==0||["test","timed"].includes(t.action)&&t.effort.tests===0){
     reject(rank.index,t,"missing-effort","مدت یا حجم فعالیت مستند نیست یا با نوع فعالیت سازگار نیست؛ مشاور باید تعیین کند.");continue;
   }
   if(input.enforceStudyPolicy&&t.effort.source!=="coach"&&!t.effort.tests&&t.effort.minutes<studyBlockMinimum(input.dailyCapacityMinutes)){
     reject(rank.index,t,"missing-effort","این بازه برای مطالعه یا مرور مستقل کافی نیست؛ به جای پارت صوری، آن را با فعالیت مناسب ترکیب کن.");continue;
   }
   const missing=(t.required||[]).filter(id=>!knownMastery.has(id));
   if(missing.length){reject(rank.index,t,"prerequisite","تسلط بر پیش‌نیاز ضروری تأیید نشده: "+missing.join("، ")+"؛ ابتدا بررسی مشاور لازم است.");continue;}
   const startDay=serial(p.startDate),reviewEarliest=t.action==="review"?reviewGap(t,policy):null,due=deadline(t);
   if(due!==null&&due<baseDay){reject(rank.index,t,"deadline","مهلت ثبت‌شده گذشته است؛ زمان یا هدف باید بازبینی شود.");continue;}
   const key=topicSignature(t.subject,t.topic);
   const scheduled=assignedTopics.get(key)||[];
   const seq=t.sequence;
   const previous=seq?.after?placed.get(seq.after):undefined;
   if(seq?.after&&!previous){reject(rank.index,t,"spacing","فعالیت قبلی این مبحث هنوز در برنامه جا نگرفته است.");continue;}
   const gap=seq?.after&&t.action==="review"?Math.max(seq.gap,policy.minimumReviewGapDays):seq?.gap??0;
   const slots=scopeSlots(draft,scope,input.fromDay).filter(s=>
     (seq?.onDay!==undefined||t.source.kind==="coach"||s.day!==input.recapDay&&!input.konkur?.days.some(d=>d.day===s.day&&d.kind!=="regular"))&&
     (seq?.onDay!==undefined?s.day===seq.onDay:s.day!==input.examAnalysisDay)&&
     (!previous||s.day>=previous.day+gap&&(s.day>previous.day||s.part>previous.part)));
   if(previous&&!slots.length){reject(rank.index,t,"spacing","برای تمرین بعدی این مبحث زمان آزاد با فاصلهٔ مناسب باقی نمانده است.");continue;}
   const beforeDeadline=slots.filter(s=>due===null||startDay+s.day<=due);
   const distinctSet=practiceSet(t);
   const afterReview=beforeDeadline.filter(s=>reviewEarliest===null||startDay+s.day>=reviewEarliest).filter(s=>distinctSet||previous&&gap===0&&previous.day===s.day||!scheduled.some(day=>Math.abs(day-(startDay+s.day))<(t.action==="review"?policy.minimumReviewGapDays:1)));
   if(slots.length>0&&!beforeDeadline.length){reject(rank.index,t,"deadline","پارت آزاد پیش از مهلت ثبت‌شده وجود ندارد.");continue;}
   if(beforeDeadline.length>0&&!afterReview.length){reject(rank.index,t,"spacing","فاصلهٔ مرور/تکرار با فعالیت‌های موجود یا تاریخ ثبت‌شده سازگار نیست.");continue;}
   const allowed=afterReview.filter(s=>room(s.day,t.effort!.minutes));
   // Balance coverage and subject alternation; urgency limits eligible days
   // first. No randomization, no fake time estimates.
   const dayLoads=new Map<number,{same:number;ratio:number}>();
   const currentTasks=tasksFor(draft),subject=normalize(t.subject);
   for(const day of new Set(allowed.map(x=>x.day)))dayLoads.set(day,{same:currentTasks.filter(x=>x.day===day&&normalize(x.subject)===subject).length,ratio:loadDay(draft,day)/(capFor(draft,day,input.dailyCapacityMinutes)||1)});
   // Reserve enough calendar days for the later stages before filling gaps.
   const last=Math.max(-1,...allowed.filter(x=>dayWindows.get(x.day)?.length!==0).map(x=>x.day));
   const latest=last-(tail.get(t.id)??0);
   allowed.sort((a,b)=>Math.max(0,a.day-latest)-Math.max(0,b.day-latest)||Number(usedDays.has(a.day))-Number(usedDays.has(b.day))||dayLoads.get(a.day)!.same-dayLoads.get(b.day)!.same||dayLoads.get(a.day)!.ratio-dayLoads.get(b.day)!.ratio||a.day-b.day||a.part-b.part);
   let selected=false;
   for(const slot of allowed){
     if(attempts>=ATTEMPT_LIMIT)break;attempts++;
     const item:Suggestion={op:"add",key:slot.key,subject:t.subject,topic:t.taskTopic||t.topic,tests:t.effort.tests,duration:t.effort.minutes};
     try{
       // Each prefix is already valid. Validate one incremental item against
       // that prefix (the shared guard preserves all existing cell times,
       // including earlier proposals), then check its exact clock window.
       const fixed=input.flexibleStart?studyStart(draft,slot.day,slot.part,t.effort.minutes,dayWindows.get(slot.day),seq?.notBefore):undefined;
       if(fixed===null)continue;
       const next=validateScopedPlanBatch(draft,scope,input.fromDay,[item],input.dailyCapacityMinutes,input.weeklyCapacityHours,fixed?new Map([[item.key,fixed]]):undefined);
       if(seq&&next.categories.some(c=>c.id===seq.category))next.cells[item.key].categoryId=seq.category;
       if(input.enforceStudyPolicy&&studyPolicyError(next,slot.day,slot.part))continue;
       if(t.effort!.tests>0&&input.automaticTestCeiling!==undefined){const total=(plan:Plan)=>sessions(plan).filter(x=>x.day===slot.day&&x.categoryId!=="exam_analysis"&&x.categoryId!=="rest").reduce((n,x)=>n+x.tests,0);if(total(next)>Math.max(total(p),input.automaticTestCeiling))continue;}
       const windows=dayWindows.get(slot.day),time=times(next,slot.day)[slot.part];
       if(windows&&(!time||!windows.some(w=>time.start>=w.start&&time.end<=w.end)))continue;
       placed.set(t.id,slot);draft=next;items.push(item);indices.push(rank.index);evidence.push(t);usedDays.add(slot.day);
       assignedTopics.set(key,[...scheduled,startDay+slot.day]);selected=true;break;
     }catch{/* try next feasible slot; never relax the validator */}
   }
   if(!selected)reject(rank.index,t,attempts>=ATTEMPT_LIMIT?"limit":"capacity",attempts>=ATTEMPT_LIMIT?"سقف جست‌وجوی ایمن تکمیل شد؛ بازبینی در مرحلهٔ بعد.":"ظرفیت واقعی، پارت آزاد، پنجرهٔ مطالعه یا زمان بدون تداخل برای این فعالیت کافی نیست.");
 }
 for(const day of days){const cap=capFor(p,day,input.dailyCapacityMinutes);capacity.push({day,before:loadDay(p,day),after:loadDay(draft,day),cap,reserved:cap===null?0:Math.floor(cap*adaptation.reserveRatio)})}
 const outcomes=items.flatMap((item,i)=>item.op==="add"?[{key:item.key,id:evidence[i].id,action:evidence[i].action,minutes:item.duration,tests:item.tests,criterion:"ثبت مدت واقعی و وضعیت انجام فعالیت"+(item.tests>0?" و تعداد تست انجام‌شده":"")}]:[]);
 return {mode:"local",version:policy.version,items,indices,evidence,plan:draft,priorities,unplaced,remaining:Math.max(0,topicList.length-240),warnings,adaptation,capacity,outcomes,search:{attempts,limit:ATTEMPT_LIMIT}};
}

/** Preserve existing real report-derived quantities; no curriculum IDs are
 * invented. Review suggestions keep their previous visible text. */
export function strategicTopicsFromPersonalContext(context:PersonalContext,exams:Result[]=[]):StrategicTopic[]{
 // Re-open exact latest scoped evidence instead of trusting an aggregate
 // count alone. Explicit supported scoring rule and identifier are required.
 const latest=[...exams].sort((a,b)=>String(b.at).localeCompare(String(a.at)))[0];
 const assessed=latest?.scoringRule===SCORE_RULE&&latest._id?analyzeExamEvidence(latest):undefined;
 const rows=assessed?.status==="ready"?assessed.topics.filter(x=>!x.sampleSmall):[];
 const known:StrategicTopic[]=context.candidates.map(c=>{
   const match=rows.find(x=>topicSignature(x.subject,x.topic)===topicSignature(c.subject,c.topic)&&x.total===c.examTotal&&x.wrong+x.blank===c.examErrors);
   return {id:c.id,subject:c.subject,topic:c.topic,taskTopic:c.task.topic,action:c.kind==="unfinished"?"catchup":c.kind==="review"?"review":"learn",source:{kind:c.kind==="coach"?"coach":"reported",ref:c.source||c.id},effort:{minutes:c.task.minutes,tests:c.task.tests,source:c.kind==="coach"?"coach":"reported"},...(match?{exam:{wrong:match.wrong,blank:match.blank,total:match.total,verified:true,source:"آزمون "+latest._id+" · "+SCORE_RULE}}:c.examTotal&&c.examErrors!==undefined?{exam:{errors:c.examErrors,total:c.examTotal,verified:false,source:"شمارش تجمیعی؛ منبع آزمون باید بازبینی شود."}}:{})};
 });
 const partial:StrategicTopic[]=context.missing.filter(x=>x.actionable).map((x,i)=>({id:"missing:"+i,subject:x.subject,topic:x.topic,action:"diagnostic",source:{kind:"coach",ref:x.source||"نیازمند تعیین حجم توسط مشاور"}}));
 return [...known,...partial];
}

/** Exact matched report pairs; do not use aggregate planned time that includes
 * unreported work, and do not infer nonadherence from missing entries. */
export function strategicAdaptationFromHistory(plan:Plan,history:Version[],reports:Report[],now=today()):StrategicPlanningInput["adaptation"]{
 const {first}=historyWindow(plan,now);
 let sample=0,plannedMinutes=0,actualMinutes=0,completed=0;
 for(let i=0;i<7;i++){
   const version=history.find(v=>{const d=first+i-serial(v.plan.startDate);return d>=0&&d<7*v.plan.weeksCount});
   if(!version)continue;
   const day=first+i-serial(version.plan.startDate);
   for(const task of tasksFor(version.plan).filter(t=>t.part>=0&&t.day===day&&t.categoryId!=="rest")){
     const report=reportFor(reports,version,task.key);
     if(!validPriorReport(report)||!validInt(task.duration,1,360)||!validInt(report.minutes,0,1440))continue;
     sample++;plannedMinutes+=task.duration;actualMinutes+=report.minutes;if(report.done)completed++;
   }
 }
 return {sample,plannedMinutes,actualMinutes,completed,source:"فعالیت‌های دارای گزارش معتبر و زمان برنامهٔ همان پارت؛ پوشش بدون گزارش حذف شد."};
}

/** Validate a coach's selected subset and explicit volume edits against the
 * same strategic input. No new item/key or altered subject/topic can enter
 * through review; regenerate if the context/target changes. */
export function validateStrategicBatch(input:StrategicPlanningInput,items:Suggestion[]):Plan{
 if(!items.length)throw Error("حداقل یک پیشنهاد را انتخاب کنید.");
 const initial=buildStrategicPlan(input),original=new Map(initial.items.map((item,i)=>[item.key,{item,topic:initial.evidence[i]}]));
 const seen=new Set<string>();
 for(const edit of items){
   const old=original.get(edit.key);
   if(edit.op!=="add"||!old||old.item.op!=="add"||seen.has(edit.key)||edit.subject!==old.item.subject||edit.topic!==old.item.topic)throw Error("پیشنهاد از محدودهٔ پیش‌نویس راهبردی معتبر نیست؛ دوباره تولید کنید.");
   seen.add(edit.key);
   if(input.enforceStudyPolicy&&old.topic.effort?.source!=="coach"&&!edit.tests&&edit.duration<studyBlockMinimum(input.dailyCapacityMinutes))throw Error("برای مطالعه یا مرور مستقل پارت کوتاه صوری ثبت نکن.");
   if(old.topic.action==="written"&&edit.tests!==0||["test","timed"].includes(old.topic.action)&&edit.tests===0)throw Error("تعداد تست با نوع فعالیت سازگار نیست.");
 }
 const selectedIds=new Set(items.map(x=>original.get(x.key)!.topic.id));
 const fixedStarts=new Map<string,string>();
 for(const edit of items){
   const seq=original.get(edit.key)!.topic.sequence;
   if(seq?.after&&!selectedIds.has(seq.after))throw Error("برای این تمرین، مرحلهٔ قبلی مبحث را هم انتخاب کن.");
   const fixed=initial.plan.cells[edit.key]?.fixed;
   if(fixed)fixedStarts.set(edit.key,fixed);
 }
 // Replay only this engine's own verified rows, in bounded batches. Ordinary
 // scoped drafts and external proposals keep their original 30-row boundary.
 let next=input.plan;
 if(items.length>(input.konkur?KONKUR_WEEK_LIMIT:SCOPED_LIMIT))throw Error("تعداد فعالیت از ظرفیت بازبینی بیشتر است.");
 for(let i=0;i<items.length;i+=SCOPED_LIMIT)
   next=validateScopedPlanBatch(next,input.scope,input.fromDay,items.slice(i,i+SCOPED_LIMIT),input.dailyCapacityMinutes,input.weeklyCapacityHours,fixedStarts);
 for(const x of items){
   if(x.op!=="add")throw Error("نوع پیشنهاد نامعتبر است.");
   const seq=original.get(x.key)!.topic.sequence;
   if(seq&&next.categories.some(c=>c.id===seq.category))next.cells[x.key].categoryId=seq.category;
   const [day,part]=x.key.split("_").map(Number),windows=input.availability?.find(a=>a.day===day)?.windows,time=times(next,day)[part];
   if(input.enforceStudyPolicy){const error=studyPolicyError(next,day,part);if(error)throw Error(error);}
   if(seq?.notBefore&&time.start<seq.notBefore)throw Error("ساعت تحلیل باید پس از آزمون باشد.");
   if(windows&&(!time||!windows.some(w=>time.start>=w.start&&time.end<=w.end)))throw Error("فعالیت با پنجرهٔ مطالعهٔ ثبت‌شده سازگار نیست.");
 }
 for(const cap of initial.capacity){
   if(cap.cap===null&&loadDay(next,cap.day)>cap.before||cap.cap!==null&&loadDay(next,cap.day)>Math.max(cap.before,cap.cap-cap.reserved))throw Error("زمان یا ذخیرهٔ ظرفیت روز رعایت نشده است.");
 }
 if(input.weeklyCapacityHours>0){
   const limit=Math.floor(input.weeklyCapacityHours*60*(1-initial.adaptation.reserveRatio));
   for(const week of calendarScopeWeeks(input.plan)){
     const before=week.days.reduce((n,d)=>n+loadDay(input.plan,d),0),after=week.days.reduce((n,d)=>n+loadDay(next,d),0);
     if(after>Math.max(before,limit))throw Error("ظرفیت راهبردی هفتگی رعایت نشده است.");
   }
 }
 return next;
}
