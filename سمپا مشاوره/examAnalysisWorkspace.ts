import { analyzeExamEvidence, netPercent, SCORE_RULE, type EvidenceTopic } from "./examEvidence";
import type { Result } from "./academic";

export const REVIEW_ACTIONS = ["collect-evidence","review-solution","retry-unanswered","review-both"] as const;
export type ExamReviewAction = typeof REVIEW_ACTIONS[number];
export type ExamModelItem = { evidenceId: string; action: ExamReviewAction };
export type ExamModelDraft = { items: ExamModelItem[] };
type ExamRow = Result["rows"][number];

const timestamp=(value:unknown)=>value instanceof Date?value.getTime():typeof value==="string"?Date.parse(value):NaN;
const validPaper=(paper:unknown)=>typeof paper==="string"&&paper.length>0;
const explicitRule = (result:Result) => result.scoringRule===SCORE_RULE || (result.scoringRule===undefined&&validPaper(result.paper));
const rowsKey=(rows:ExamRow[])=>JSON.stringify([...rows].sort((a,b)=>a.number-b.number).map(r=>[r.number,r.subject.trim(),r.topic.trim()]));
const signature=(input:string)=>{
  // Stale read guard only, not a security or permission mechanism.
  let hash=2166136261;
  for(let i=0;i<input.length;i++){hash=Math.imul(hash^input.charCodeAt(i),16777619);}
  return (hash>>>0).toString(16);
};
export type ReviewTopic=EvidenceTopic & { evidenceId:string; wrongNumbers:number[]; blankNumbers:number[] };
export function buildExamReviewWorkspace(result:Result, history:Result[]=[]){
  const evidence=analyzeExamEvidence(result);
  if(evidence.status!=="ready")return {status:"unavailable" as const,reason:evidence.reason};
  const rows=[...result.rows].sort((a,b)=>a.number-b.number);
  const topics:ReviewTopic[]=evidence.topics.map((row,index)=>{
    const selected=rows.filter(q=>q.subject.trim()===row.subject&&q.topic.trim()===row.topic);
    return {...row,evidenceId:"T"+(index+1),wrongNumbers:selected.filter(q=>q.status==="غلط").map(q=>q.number),blankNumbers:selected.filter(q=>q.status==="نزده").map(q=>q.number)};
  });
  const comparable=explicitRule(result)&&validPaper(result.paper)?history
    .filter(r=>r._id!==result._id&&r.paper===result.paper&&explicitRule(r)&&timestamp(r.at)<timestamp(result.at))
    .filter(r=>analyzeExamEvidence(r).status==="ready"&&rowsKey(r.rows)===rowsKey(rows))
    .sort((a,b)=>timestamp(b.at)-timestamp(a.at))[0]:undefined;
  const attempts=evidence.totals.correct+evidence.totals.wrong;
  return {status:"ready" as const,totals:evidence.totals,topics,rows,subjects:evidence.subjects,
    sourceRule: explicitRule(result)?"verified" as const:"legacy-local" as const,
    signature:signature(JSON.stringify([String(result._id),result.scoringRule||"",result.paper||"",rows.map(r=>[r.number,r.subject,r.topic,r.status]),result.percent])),
    attemptPercent:Math.round(1000*attempts/evidence.totals.total)/10,
    attemptedAccuracy:attempts?Math.round(1000*evidence.totals.correct/attempts)/10:null,
    netPercent:netPercent(evidence.totals),
    comparison:comparable?{id:String(comparable._id),title:comparable.title,at:comparable.at,percent:comparable.percent,delta:Math.round((result.percent-comparable.percent)*10)/10}:null,
  };
}
export type ExamWorkspace=Extract<ReturnType<typeof buildExamReviewWorkspace>,{status:"ready"}>;

export function allowedReviewActions(topic:ReviewTopic):ExamReviewAction[]{
  if(topic.wrong+topic.blank===0)return [];
  // A small sample supports gathering evidence, not a stronger learning diagnosis.
  if(topic.sampleSmall)return ["collect-evidence"];
  return [
    ...(topic.wrong>0?["review-solution" as const]:[]),
    ...(topic.blank>0?["retry-unanswered" as const]:[]),
    ...(topic.wrong>0&&topic.blank>0?["review-both" as const]:[]),
  ];
}
export const reviewActionLabel:Record<ExamReviewAction,string>={
  "collect-evidence":"نمونه بیشتری از همین مبحث بررسی شود.",
  "review-solution":"راه‌حل سؤال‌های غلط بازبینی شود.",
  "retry-unanswered":"سؤال‌های نزده دوباره بررسی و حل شوند.",
  "review-both":"ابتدا راه‌حل غلط‌ها و سپس سؤال‌های نزده بررسی شوند.",
};
export function localExamDraft(workspace:ExamWorkspace):ExamModelDraft{
  return {items:workspace.topics.filter(row=>row.wrong+row.blank>0).slice(0,5).map(row=>{
    const actions=allowedReviewActions(row);
    return {evidenceId:row.evidenceId,action:actions[actions.length-1]};
  })};
}
// Only aggregate counts and opaque topic references go to the model. The real
// topic labels, source title, study profile, IDs and question text stay local.
export function examModelContext(workspace:ExamWorkspace){
  if(workspace.sourceRule!=="verified")throw Error("قاعدهٔ نمره‌دهی کارنامه تأیید نشده است.");
  return {scoreRule:SCORE_RULE,topics:workspace.topics.filter(t=>t.wrong+t.blank>0).slice(0,40).map(t=>({
    evidenceId:t.evidenceId,total:t.total,correct:t.correct,wrong:t.wrong,blank:t.blank,sampleSmall:t.sampleSmall,allowedActions:allowedReviewActions(t),
  }))};
}
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
export function validateExamModelDraft(raw:unknown,workspace:ExamWorkspace):ExamModelDraft{
  const topics=examModelContext(workspace).topics;
  const value=typeof raw==="string"?JSON.parse(raw.replace(/^\s*```(?:json)?\s*/i,"").replace(/\s*```\s*$/,"")):raw;
  if(!object(value)||Object.keys(value).length!==1||!Array.isArray(value.items)||value.items.length<1||value.items.length>Math.min(5,topics.length))throw Error("پیش‌نویس تحلیل معتبر نیست.");
  const seen=new Set<string>();
  const items=value.items.map((row:unknown)=>{
    if(!object(row)||Object.keys(row).length!==2||typeof row.evidenceId!=="string"||typeof row.action!=="string"||seen.has(row.evidenceId))throw Error("ارجاع تحلیل معتبر نیست.");
    const topic=topics.find(t=>t.evidenceId===row.evidenceId);
    if(!topic||!topic.allowedActions.includes(row.action as ExamReviewAction))throw Error("پیشنهاد با شواهد سازگار نیست.");
    seen.add(row.evidenceId);
    return {evidenceId:row.evidenceId,action:row.action as ExamReviewAction};
  });
  return {items};
}
