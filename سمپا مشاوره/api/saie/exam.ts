import { analyzeExamEvidence, netPercent, SCORE_RULE, type EvidenceTopic } from "../../examEvidence";
import { EXAM_SOURCES } from "../../externalExamInput";
import { importedQuestionAnnotations, STRUCTURED_EXAM_ORIGIN } from "./examMetadata";

/**
 * Local, deterministic and intentionally non-psychometric. All evidence must
 * already be authorized and scoped by the caller. Optional review metadata
 * is accepted ONLY from an approved server-side catalogue/reviewer, not a
 * student-provided client payload. No question text, answers, or keys needed.
 */
export const SAIE_EXAM_VERSION="saie-exam-evidence-v1";
export type SaieExamRecord={
 _id:string; at:string|Date; title?:string; paper?:string; source?:string;
 examDate?:string; scoringRule?:string; rows?:unknown; correct?:unknown;
 wrong?:unknown; blank?:unknown; percent?:unknown; rank?:unknown; scaled?:unknown;
 metadataOrigin?:unknown;stateBasis?:unknown;officialVerification?:unknown;metadataSourceRef?:unknown;metadataAnnotations?:unknown;rowSignature?:unknown;
};
export type VerifiedExamMetadata={
 resultId:string; verification:"reviewed"; reference:string;
 providerId:string; providerVersion:string; formId:string; formVersion:string;
 scopeId:string; gradeField:string; scoringRule:string;
 /** Reference to independently reviewed key/version for this exact form. */
 keyVersion:string; keyVerificationReference:string;
 /** Exact cohort for this administration, not provider-wide nominal population. */
 cohort?:{reference:string;cohortId:string;participation:number;meanNetPercent:number};
};
export type CauseCode="concept"|"calculation"|"retrieval"|"time"|"reading"|"strategy";
export type QuestionAnnotation={
 resultId:string; number:number;
 /** Only approved curriculum mappings, never fuzzy name matches. */
 mapping?:{topicId:string;reference:string;verified:true;skill?:string;prerequisiteTopicIds?:string[]};
 /** A reported timing observation, not automatically a time management diagnosis. */
 timing?:{seconds:number;reference:string;source:"recorded"|"student-reported"|"coach-reported"|"timer-log-reported"};
 /** Reported classifications are distinct from verified curriculum mappings. */
 classification?:{source:"coach-classified"|"report-label";reference:string};
 reportedDifficulty?:{source:"coach-provided"|"report-label";reference:string};
 reportedSkill?:{label:string;source:"coach-provided"|"report-label";reference:string};
 /** Hypothesis explicitly recorded by student or reviewed by counselor. */
 cause?:{code:CauseCode;source:"student-reported"|"coach-reviewed";reference:string};
};
export type ExamGoal={metric:"net-percent";percent:number;reference:string;formId:string;formVersion:string;providerId:string;providerVersion:string;scopeId:string};
export type AnalyzeSaieExamInput={
 result:SaieExamRecord;history?:readonly SaieExamRecord[];
 metadata?:VerifiedExamMetadata;historicalMetadata?:Readonly<Record<string,VerifiedExamMetadata>>;
 annotations?:readonly QuestionAnnotation[];goal?:ExamGoal;
 timeBudget?:{resultId:string;seconds:number;reference:string;source:"reviewed-official"|"coach-set"};
};
type Count={correct:number;wrong:number;blank:number;total:number};
type Status="درست"|"غلط"|"نزده";
type ScoredRow={number:number;subject:string;topic:string;status:Status;difficulty?:unknown};
const round=(n:number)=>Math.round(n*10)/10;
const validId=(x:unknown):x is string=>typeof x==="string"&&x.trim().length>0&&x.length<=200;
const validNum=(x:unknown,lo:number,hi:number):x is number=>typeof x==="number"&&Number.isFinite(x)&&x>=lo&&x<=hi;
const finiteDate=(x:unknown)=>x instanceof Date?x.getTime():typeof x==="string"?Date.parse(x):NaN;
const percent=(n:number,d:number)=>d>0?round(100*n/d):null;
const int=(x:unknown,lo:number,hi:number):x is number=>validNum(x,lo,hi)&&Number.isInteger(x);
const sample=(n:number)=>n<5?"sparse" as const:n<20?"limited" as const:"larger" as const;
const sourceLabel=(result:SaieExamRecord)=>result.metadataOrigin===STRUCTURED_EXAM_ORIGIN&&result.officialVerification==="unverified-coach-import"&&result.stateBasis==="provided-key"?"coach-structured-provided-key":result.metadataOrigin===STRUCTURED_EXAM_ORIGIN&&result.officialVerification==="unverified-coach-import"&&result.stateBasis==="score-sheet"?"coach-structured-score-sheet":result.paper?"local-paper":result.scoringRule===SCORE_RULE?"submitted-key":"legacy-rule-unconfirmed";
/** Wilson 95% score interval under binomial approximation; not a mastery
 * confidence interval or a representative item sample. Only a descriptive
 * variability aid for observed correct counts. https://itl.nist.gov/div898/handbook/prc/section2/prc241.htm */
export function wilsonObservedCorrect(correct:number,total:number){
 if(!int(total,1,1000)||!int(correct,0,total))return null;
 const z=1.959963984540054,p=correct/total,z2=z*z;
 const mid=(p+z2/(2*total))/(1+z2/total);
 const radius=z*Math.sqrt((p*(1-p)+z2/(4*total))/total)/(1+z2/total);
 return {low:round(100*Math.max(0,mid-radius)),high:round(100*Math.min(1,mid+radius)),level:0.95 as const,method:"wilson-binomial-descriptive" as const};
}
function summarize(c:Count){
 const attempts=c.correct+c.wrong;
 return {...c,attempts,attemptRatePct:percent(attempts,c.total),attemptedAccuracyPct:percent(c.correct,attempts),correctPct:percent(c.correct,c.total),netPercent:netPercent(c),
  penaltyPct:round(c.total?100*c.wrong/(3*c.total):0),sample:sample(c.total),observedCorrectInterval:wilsonObservedCorrect(c.correct,c.total)};
}
function metadataFor(r:SaieExamRecord,meta:VerifiedExamMetadata|undefined){
 if(!meta||meta.verification!=="reviewed"||meta.resultId!==r._id||
   meta.scoringRule!==SCORE_RULE||r.scoringRule!==SCORE_RULE||
   ![meta.reference,meta.providerId,meta.providerVersion,meta.formId,meta.formVersion,meta.scopeId,meta.gradeField,meta.keyVersion,meta.keyVerificationReference].every(validId))return null;
 return meta;
}
const comparisonKey=(m:VerifiedExamMetadata)=>JSON.stringify([m.providerId,m.providerVersion,m.formId,m.formVersion,m.scopeId,m.gradeField,m.scoringRule,m.keyVersion]);
const rowShape=(rows:ScoredRow[])=>JSON.stringify([...rows].sort((a,b)=>a.number-b.number).map(r=>[r.number,r.subject.trim(),r.topic.trim(),r.difficulty??null]));
/** Exam date is distinct from record-entry timestamp. ISO date only, not inferred. */
function examDay(r:SaieExamRecord){
 const s=r.examDate;
 if(typeof s!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(s))return null;
 const stamp=Date.parse(s+"T00:00:00Z");
 const recorded=finiteDate(r.at);
 return Number.isFinite(stamp)&&new Date(stamp).toISOString().slice(0,10)===s&&(!Number.isFinite(recorded)||stamp<=recorded+86400000)?stamp:null;
}
function validate(r:SaieExamRecord){
 if(!validId(r._id))return {status:"unavailable" as const,reason:"missing-result-id" as const};
 const evidence=analyzeExamEvidence(r);
 if(evidence.status!=="ready")return evidence;
 const rows=r.rows as ScoredRow[];
 // Existing score() generates contiguous numbers; gaps imply omitted rows.
 if([...rows].sort((a,b)=>a.number-b.number).some((q,i)=>q.number!==i+1))return {status:"unavailable" as const,reason:"incomplete-question-sequence" as const};
 return evidence;
}
const CAUSES:readonly CauseCode[]=["concept","calculation","retrieval","time","reading","strategy"];
function questionAnnotations(resultId:string,rows:ScoredRow[],input:readonly QuestionAnnotation[]){
 const valid=new Map<number,QuestionAnnotation>();
 const duplicate=new Set<number>();
 const numbers=new Set(rows.map(r=>r.number));
 for(const a of input){
   if(!a||a.resultId!==resultId||!numbers.has(a.number))continue;
   if(valid.has(a.number)){valid.delete(a.number);duplicate.add(a.number);continue}
   if(!duplicate.has(a.number))valid.set(a.number,a);
 }
 return {valid,duplicate};
}
function questionDetails(row:ScoredRow,annotation:QuestionAnnotation|undefined){
 const m=annotation?.mapping;
 const mapping=m?.verified===true&&validId(m.topicId)&&validId(m.reference)?{
   topicId:m.topicId,reference:m.reference,skill:validId(m.skill)?m.skill:null,
   prerequisiteTopicIds:Array.isArray(m.prerequisiteTopicIds)?[...new Set(m.prerequisiteTopicIds.filter(validId))].slice(0,20):[]
 }:null;
 const t=annotation?.timing;
 const timing=t&&validNum(t.seconds,0,14400)&&validId(t.reference)&&["recorded","student-reported","coach-reported","timer-log-reported"].includes(t.source)?{seconds:t.seconds,reference:t.reference,source:t.source}:null;
 const c=annotation?.cause;
 const cause=row.status!=="درست"&&c&&CAUSES.includes(c.code)&&validId(c.reference)&&["student-reported","coach-reviewed"].includes(c.source)?{code:c.code,reference:c.reference,source:c.source,certainty:"hypothesis" as const}:null;
 const difficulty=row.difficulty==="آسان"||row.difficulty==="متوسط"||row.difficulty==="سخت"?{label:row.difficulty,source:"stored-label" as const}:null;
 const c1=annotation?.classification,rd=annotation?.reportedDifficulty,rs=annotation?.reportedSkill;
 const classification=c1&&["coach-classified","report-label"].includes(c1.source)&&validId(c1.reference)?{source:c1.source,reference:c1.reference}:null;
 const difficultyEvidence=difficulty&&rd&&["coach-provided","report-label"].includes(rd.source)&&validId(rd.reference)?{source:rd.source,reference:rd.reference}:null;
 const reportedSkill=rs&&["coach-provided","report-label"].includes(rs.source)&&validId(rs.label)&&validId(rs.reference)?{label:rs.label,source:rs.source,reference:rs.reference}:null;
 return {number:row.number,subject:row.subject.trim(),topic:row.topic.trim(),status:row.status,difficulty,classification,difficultyEvidence,reportedSkill,mapping,timing,cause};
}
type QuestionDetail=ReturnType<typeof questionDetails>;
function topicDetail(t:EvidenceTopic,rows:QuestionDetail[]){
 // Every question must have the same verified mapping; ambiguous grouping
 // stays local text and is never inserted into a curriculum dependency graph.
 const mapped=rows.map(q=>q.mapping?.topicId);
 const topicId=mapped.length&&mapped[0]&&mapped.every(v=>v===mapped[0])?mapped[0]:undefined;
 const refs=topicId?[...new Set(rows.flatMap(q=>q.mapping?[q.mapping.reference]:[]))]:[];
 return {subject:t.subject,topic:t.topic,topicId,mappingReferences:refs,...summarize(t),questionNumbers:[...t.questionNumbers],wrongNumbers:rows.filter(q=>q.status==="غلط").map(q=>q.number),blankNumbers:rows.filter(q=>q.status==="نزده").map(q=>q.number)};
}
type SaieTopic=ReturnType<typeof topicDetail>;
export type SaieExamAction={
 id:string;subject:string;topic:string;topicId?:string;
 kind:"diagnose"|"review-errors"|"retry-blanks"|"maintain"|"relearn"|"targeted-practice"|"retrieval-review"|"timed-practice"|"reading-check"|"strategy-review";
 causeEvidence?:{code:CauseCode;source:"student-reported"|"coach-reviewed";references:string[]};
 prerequisiteTopicIds?:string[];
 priority:"first"|"next"|"maintain";
 questionNumbers:number[];volume:{unit:"questions";count:number};
 reason:string;criterion:string;needsCoachReview:true;
};
const topicKey=(subject:string,topic:string)=>JSON.stringify([subject,topic]);
function buildActions(topics:SaieTopic[],groups:ReadonlyMap<string,QuestionDetail[]>):SaieExamAction[]{
 const ordered=[...topics].sort((a,b)=>{
   // Review count, then observed non-correct share. No hidden scientific weight.
   return (Number(a.sample==="sparse")-Number(b.sample==="sparse"))||
     ((b.wrong+b.blank)-(a.wrong+a.blank))||
     ((b.wrong+b.blank)/b.total-(a.wrong+a.blank)/a.total)||
     a.questionNumbers[0]-b.questionNumbers[0];
 });
 const actions:SaieExamAction[]=[];
 for(const t of ordered){
   const make=(kind:SaieExamAction["kind"],priority:SaieExamAction["priority"],questionNumbers:number[],reason:string,criterion:string):SaieExamAction=>({
     id:"A"+(actions.length+1),subject:t.subject,topic:t.topic,topicId:t.topicId,kind,priority,questionNumbers,
     volume:{unit:"questions",count:questionNumbers.length},reason,criterion,needsCoachReview:true
   });
   const unresolved=t.wrong+t.blank;
   if(t.sample==="sparse"){
     if(unresolved)actions.push(make("diagnose","next",[...t.wrongNumbers,...t.blankNumbers].sort((a,b)=>a-b),"نمونه محدود است؛ از این تعداد سؤال نمی‌توان ضعف پایدار استنباط کرد.","علت هر پاسخ را از دانش‌آموز بپرس؛ نمونه تازه با تأیید مشاور ثبت شود."));
     continue;
   }
   const reasons:Record<CauseCode,{kind:SaieExamAction["kind"];criterion:string}>={
     concept:{kind:"relearn",criterion:"مفهوم بازآموزی و با سؤال جدیدِ هم‌مبحث بدون راهنما بررسی شود."},
     calculation:{kind:"targeted-practice",criterion:"محاسبه مرحله‌به‌مرحله ثبت و نمونه تازه با همان مهارت بررسی شود."},
     retrieval:{kind:"retrieval-review",criterion:"یادآوری بدون نگاه به پاسخ و مرور فاصله‌دار با نمونه جدید انجام شود."},
     time:{kind:"timed-practice",criterion:"ابتدا زمان واقعی چند سؤال مشابه ثبت و سپس راهبرد زمان‌دار با نظر مشاور تنظیم شود."},
     reading:{kind:"reading-check",criterion:"صورت سؤال بازگویی و قیدها پیش از حل مشخص شوند؛ با سؤال جدید بازبینی شود."},
     strategy:{kind:"strategy-review",criterion:"دلیل انتخاب مسیر حل یا صرف‌نظر بازبینی و در نمونه دیگر ارزیابی شود."},
   };
   const covered=new Set<number>();
   const grouped=new Map<string,QuestionDetail[]>();
   for(const q of (groups.get(topicKey(t.subject,t.topic))||[]).filter(q=>q.status!=="درست"&&q.cause)){
     const key=q.cause!.code+"/"+q.cause!.source;
     if(!grouped.has(key))grouped.set(key,[]);
     grouped.get(key)!.push(q);covered.add(q.number);
   }
   for(const group of grouped.values()){
     const c=group[0].cause!,r=reasons[c.code];
     const diagnose=c.source==="student-reported"||(c.code==="time"&&group.some(q=>q.timing?.source!=="recorded"));
     const action=make(diagnose?"diagnose":r.kind,group.some(q=>q.status==="غلط")?"first":"next",
       group.map(q=>q.number),c.source==="student-reported"?"علت احتمالی به گزارش دانش‌آموز ثبت شده و باید بررسی شود.":"فرضیه علت توسط مشاور بازبینی شده؛ نتیجه قطعی نیست.",
       diagnose?"علت پیشنهادی را با شرح راه‌حل، مشاهده یا ثبت زمان واقعی بررسی کن؛ پیش از تغییر برنامه نتیجه بازبینی ثبت شود.":r.criterion);
     action.causeEvidence={code:c.code,source:c.source,references:[...new Set(group.map(q=>q.cause!.reference))]};
     if(c.code==="concept"){
       const prereqs=[...new Set(group.flatMap(q=>q.mapping?.prerequisiteTopicIds||[]))];
       if(prereqs.length)action.prerequisiteTopicIds=prereqs; // assess, never declare weakness
     }
     actions.push(action);
   }
   const wrong=t.wrongNumbers.filter(n=>!covered.has(n)),blank=t.blankNumbers.filter(n=>!covered.has(n));
   if(wrong.length)actions.push(make("review-errors","first",wrong,"در همین کارنامه پاسخ غلط ثبت شده است.","راه‌حل را مستقل بازسازی کند و علت احتمالی را با توضیح یا بازبینی مشاور ثبت کند."));
   if(blank.length)actions.push(make("retry-blanks","next",blank,"در همین کارنامه سؤال نزده ثبت شده است؛ علت نامعلوم است.","سؤال‌ها بدون محدودیت جدید بازبینی شوند و وضعیت پاسخ دوباره ثبت شود."));
   if(!unresolved)actions.push(make("maintain","maintain",[...t.questionNumbers],"تمام سؤال‌های این نمونه درست بوده‌اند؛ تسلط کلی نتیجه‌گیری نمی‌شود.","در مرور بعدی با نمونه جدید و بدون راهنما بازسنجی شود."));
 }
 const order={first:0,next:1,maintain:2};
 return actions.sort((a,b)=>order[a.priority]-order[b.priority]).map((a,i)=>({...a,id:"A"+(i+1)}));
}
function compareHistory(input:AnalyzeSaieExamInput,rows:ScoredRow[],meta:ReturnType<typeof metadataFor>,currentPercent:number){
 const result=input.result,currentDay=examDay(result),currentTime=finiteDate(result.at),key=rowShape(rows);
 const matches:{resultId:string;examDate:string|null;percent:number;delta:number;basis:"verified-same-form"|"same-local-paper";subjectDeltas:{subject:string;before:number;after:number;delta:number}[]}[]=[];
 const seen=new Set<string>();
 const rejected={duplicate:0,unavailable:0,unknownDate:0,differentFormOrScope:0};
 for(const previous of (input.history||[]).slice(0,100)){
   if(!previous||previous._id===result._id||seen.has(previous._id)){rejected.duplicate++;continue}
   seen.add(previous._id);
   const v=validate(previous);
   if(v.status!=="ready"){rejected.unavailable++;continue}
   const sameRows=rowShape(previous.rows as ScoredRow[])===key;
   const pm=metadataFor(previous,input.historicalMetadata?.[previous._id]);
   const reportedConflict=(result.source==="ماز"&&previous.source==="قلم‌چی")||(result.source==="قلم‌چی"&&previous.source==="ماز");
   const sameVerified=!!meta&&!!pm&&comparisonKey(meta)===comparisonKey(pm)&&sameRows&&!reportedConflict;
   const samePaper=!meta&&!pm&&!reportedConflict&&!!result.paper&&result.paper===previous.paper&&sameRows&&[result.scoringRule,previous.scoringRule].every(r=>r===undefined||r===SCORE_RULE);
   if(!sameVerified&&!samePaper){rejected.differentFormOrScope++;continue}
   const previousDay=examDay(previous),previousTime=finiteDate(previous.at);
   const chronological=sameVerified?currentDay!==null&&previousDay!==null&&previousDay<currentDay:
     Number.isFinite(currentTime)&&Number.isFinite(previousTime)&&previousTime<currentTime;
   if(!chronological){rejected.unknownDate++;continue}
   const score=netPercent(v.totals)!;
   const now=currentPercent;
   // Same question coverage and form. Repeating a form may itself improve performance.
   matches.push({resultId:previous._id,examDate:previousDay===null?null:previous.examDate!,percent:score,delta:round(now-score),basis:sameVerified?"verified-same-form":"same-local-paper",
     subjectDeltas: v.subjects.map(s=>{
       const r=rows.filter(q=>q.subject.trim()===s.subject);
       const after=netPercent({correct:r.filter(q=>q.status==="درست").length,wrong:r.filter(q=>q.status==="غلط").length,blank:r.filter(q=>q.status==="نزده").length,total:r.length})!;
       const before=netPercent(s)!;return {subject:s.subject,before,after,delta:round(after-before)};
     })});
 }
 const values=matches.map(r=>r.percent);
 const rawMean=values.length?values.reduce((a,b)=>a+b,0)/values.length:null;
 const mean=rawMean===null?null:round(rawMean);
 const sampleSD=rawMean===null||values.length<2?null:round(Math.sqrt(values.reduce((n,v)=>n+(v-rawMean)**2,0)/(values.length-1)));
 return {comparisons:matches,rejected,previousMean:mean,previousSampleSd:sampleSD,currentMinusPreviousMean:rawMean===null?null:round(currentPercent-rawMean),previousRange:values.length>1?{min:Math.min(...values),max:Math.max(...values)}:null,interpretation:"same-form-descriptive-only" as const};
}
function cohortComparison(meta:ReturnType<typeof metadataFor>,score:number){
 const c=meta?.cohort;
 if(!c||!validId(c.reference)||!validId(c.cohortId)||!int(c.participation,2,10000000)||!validNum(c.meanNetPercent,-33.4,100))return null;
 return {reference:c.reference,cohortId:c.cohortId,participation:c.participation,meanNetPercent:c.meanNetPercent,netPercentDelta:round(score-c.meanNetPercent),basis:"reviewed-exact-administration" as const};
}

function sourceInfo(result:SaieExamRecord,meta:ReturnType<typeof metadataFor>){return {rule:SCORE_RULE,origin:sourceLabel(result),reportedMetadataReference:result.metadataOrigin===STRUCTURED_EXAM_ORIGIN&&result.officialVerification==="unverified-coach-import"&&validId(result.metadataSourceRef)?result.metadataSourceRef:null,keyStatus:meta?"reviewed-key-reference" as const:result.metadataOrigin===STRUCTURED_EXAM_ORIGIN?"coach-answer-state-unverified" as const:result.paper?"local-paper-scoring" as const:"submitted-or-legacy-key-unverified" as const,reportedProvider:EXAM_SOURCES.find(s=>s===result.source)||null,reviewedMetadata:meta?{providerId:meta.providerId,providerVersion:meta.providerVersion,reference:meta.reference,scopeId:meta.scopeId,keyVersion:meta.keyVersion,keyVerificationReference:meta.keyVerificationReference}:null,
   examDate:examDay(result)===null?null:result.examDate!,recordedAt:Number.isFinite(finiteDate(result.at))?new Date(finiteDate(result.at)).toISOString():null};}
/** Lightweight history summary. Avoid building question actions/time/causes
 * for every older result if only study planning evidence counts are needed. */
export function summarizeSaieExamRecord(result:SaieExamRecord){
 const evidence=validate(result);
 if(evidence.status!=="ready")return {status:"unavailable" as const,resultId:result._id,reason:evidence.reason};
 return {status:"ready" as const,resultId:result._id,score:summarize(evidence.totals),source:{...sourceInfo(result,null),reportedMetadataReference:null},topicCount:evidence.topics.length,topicSummaryTruncated:evidence.topics.length>50,topics:evidence.topics.slice(0,50).map(t=>({subject:t.subject,topic:t.topic,correct:t.correct,wrong:t.wrong,blank:t.blank,total:t.total,sample:sample(t.total)}))};
}

export function analyzeSaieExam(input:AnalyzeSaieExamInput){
 const result=input.result;
 const evidence=validate(result);
 if(evidence.status!=="ready")return {version:SAIE_EXAM_VERSION,status:"unavailable" as const,resultId:result._id,reason:evidence.reason};
 const rows=[...(result.rows as ScoredRow[])].sort((a,b)=>a.number-b.number);
 const meta=metadataFor(result,input.metadata);
 const suppliedAnnotations=input.annotations||[];
 const annotations=questionAnnotations(result._id,rows,suppliedAnnotations.length<=1000?suppliedAnnotations:[]);
 const importedRows=importedQuestionAnnotations(result);
 const importedMetadataStatus=result.metadataOrigin!==STRUCTURED_EXAM_ORIGIN?"not-applicable" as const:result.metadataAnnotations===undefined?"not-loaded" as const:importedRows.length===rows.length?"ready" as const:"invalid" as const;
 const imported=new Map((importedMetadataStatus==="ready"?importedRows:[]).map(q=>[q.number,q]));
 const questions=rows.map(q=>questionDetails(q,annotations.duplicate.has(q.number)?undefined:{...imported.get(q.number),...annotations.valid.get(q.number),number:q.number,resultId:result._id}));
 const groupedQuestions=new Map<string,QuestionDetail[]>();
 for(const q of questions){const key=topicKey(q.subject,q.topic);if(!groupedQuestions.has(key))groupedQuestions.set(key,[]);groupedQuestions.get(key)!.push(q)}
 const topics=evidence.topics.map(t=>topicDetail(t,groupedQuestions.get(topicKey(t.subject,t.topic))||[]));
 const mappedGroups=new Map<string,QuestionDetail[]>();
 for(const q of questions)if(q.mapping){const id=q.mapping.topicId;if(!mappedGroups.has(id))mappedGroups.set(id,[]);mappedGroups.get(id)!.push(q)}
 const verifiedTopicGroups=[...mappedGroups.entries()].map(([topicId,group])=>({topicId,mappingReferences:[...new Set(group.map(q=>q.mapping!.reference))],recordedLabels:[...new Set(group.map(q=>q.subject+" · "+q.topic))],questionNumbers:group.map(q=>q.number),...summarize({total:group.length,correct:group.filter(q=>q.status==="درست").length,wrong:group.filter(q=>q.status==="غلط").length,blank:group.filter(q=>q.status==="نزده").length})}));
 const score=summarize(evidence.totals);
 const recordedTimes=questions.filter(q=>q.timing?.source==="recorded");
 const recordedSeconds=recordedTimes.length?recordedTimes.reduce((n,q)=>n+q.timing!.seconds,0):null;
 const attemptedTimed=recordedTimes.filter(q=>q.status!=="نزده");
 const timeBudget=input.timeBudget;
 const validBudget=timeBudget?.resultId===result._id&&validNum(timeBudget.seconds,1,86400)&&validId(timeBudget.reference)&&["reviewed-official","coach-set"].includes(timeBudget.source)?timeBudget:null;
 const timeSummary={recordedCount:recordedTimes.length,reportedCount:questions.filter(q=>q.timing&&q.timing.source!=="recorded").length,totalQuestions:rows.length,
   recordedSeconds,recordedCoveragePct:percent(recordedTimes.length,rows.length),recordedAttemptCount:attemptedTimed.length,
   meanRecordedAttemptSeconds:attemptedTimed.length?round(attemptedTimed.reduce((n,q)=>n+q.timing!.seconds,0)/attemptedTimed.length):null,
   budget:validBudget?{seconds:validBudget.seconds,reference:validBudget.reference,source:validBudget.source,observedMinusBudgetSeconds:recordedTimes.length===rows.length&&recordedSeconds!==null?round(recordedSeconds-validBudget.seconds):null}:null};
 const difficulty=["آسان","متوسط","سخت","نامشخص"].map(label=>{
   const selected=questions.filter(q=>(q.difficulty?.label||"نامشخص")===label);
   return {label,source:"stored-label" as const,...summarize({total:selected.length,correct:selected.filter(q=>q.status==="درست").length,wrong:selected.filter(q=>q.status==="غلط").length,blank:selected.filter(q=>q.status==="نزده").length})};
 }).filter(x=>x.total>0);
 const cohort=examDay(result)===null?null:cohortComparison(meta,score.netPercent!);
 const goal=input.goal;
 const goalGap=meta&&goal&&goal.metric==="net-percent"&&validNum(goal.percent,-33.4,100)&&validId(goal.reference)&&
  goal.formId===meta.formId&&goal.formVersion===meta.formVersion&&goal.providerId===meta.providerId&&goal.providerVersion===meta.providerVersion&&goal.scopeId===meta.scopeId?
   {targetPercent:goal.percent,netPercentDelta:round(goal.percent-score.netPercent!),reference:goal.reference}:null;
 return {version:SAIE_EXAM_VERSION,status:"ready" as const,resultId:result._id,score,
  source:{...sourceInfo(result,meta),importedMetadataStatus,reportedMetadataReference:importedMetadataStatus==="ready"?sourceInfo(result,meta).reportedMetadataReference:null},
  sourceMetrics:{rank:int(result.rank,1,9999999)?result.rank:null,scaled:int(result.scaled,0,99999)?result.scaled:null,interpretation:"reported-not-equated" as const},
  subjects:evidence.subjects.map(s=>({subject:s.subject,...summarize(s)})),topics,verifiedTopicGroups,mappedQuestionCount:questions.filter(q=>!!q.mapping).length,questions,difficulty,timeSummary,actions:buildActions(topics,groupedQuestions),
  history:compareHistory(input,rows,meta,score.netPercent!),cohort,goalGap,
  limitations:[
   "descriptive-only","no-mastery-inference","no-cross-provider-scale-comparison","sample-thresholds-are-engineering-rules",
   ...(!meta?["provider-form-not-independently-verified"]:[]),
   ...(result.metadataOrigin===STRUCTURED_EXAM_ORIGIN?["coach-imported-answer-states-not-independently-key-verified"]:[]),
   ...(importedMetadataStatus==="not-loaded"?["coach-imported-metadata-not-loaded"]:[]),
   ...(importedMetadataStatus==="invalid"?["coach-imported-metadata-invalid-or-stale"]:[]),
   ...(!cohort?["no-verified-cohort"]:[]),
   ...(!timeSummary.recordedCount?["no-recorded-timing"]:[]),
   ...(!questions.some(q=>q.cause)&&(importedMetadataStatus==="not-applicable"||importedMetadataStatus==="ready")?["no-supported-error-cause"]:[]),
   ...(timeSummary.recordedCount>0&&timeSummary.recordedCount<timeSummary.totalQuestions?["partial-recorded-timing"]:[]),
   ...(suppliedAnnotations.length>1000?["annotation-limit-exceeded"]:[]),
   ...((input.history?.length||0)>100?["history-input-truncated"]:[]),
   ...(annotations.duplicate.size?["conflicting-question-annotations-ignored"]:[]),
   ...(result.scoringRule===undefined&&!result.paper?["legacy-score-rule-unconfirmed"]:[])
  ]
 };
}
export type SaieExamAnalysis=ReturnType<typeof analyzeSaieExam>;
