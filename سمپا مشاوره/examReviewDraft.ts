import {analyzeExamEvidence,type EvidenceTopic} from "./examEvidence";
export type ReviewAction={subject:string;topic:string;kind:EvidenceTopic["suggestion"];questionNumbers:number[];wrong:number;blank:number;total:number};
export function examReviewDraft(result:Parameters<typeof analyzeExamEvidence>[0]){
 const evidence=analyzeExamEvidence(result);
 if(evidence.status!=="ready")return {status:"unavailable" as const,reason:evidence.reason};
 const actions:ReviewAction[]=evidence.topics.filter(row=>row.wrong+row.blank>0).map(row=>({
  subject:row.subject,topic:row.topic,kind:row.suggestion,
  questionNumbers:[...row.questionNumbers],wrong:row.wrong,blank:row.blank,total:row.total,
 }));
 return {status:"ready" as const,actions};
}
