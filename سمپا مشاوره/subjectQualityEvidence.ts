import {analyzeExamEvidence,netPercent} from "./examEvidence";
import type {Result} from "./academic";
import {validPriorReport,type PriorReportEvidence} from "./planningHistoryEvidence";
export function subjectReportCoverage(reports:readonly (PriorReportEvidence|null|undefined)[]){
 let reported=0,minutes=0;
 for(const r of reports){if(validPriorReport(r)){reported++;minutes+=r.minutes;}}
 return {total:reports.length,reported,minutes,complete:reports.length>0&&reported===reports.length};
}
/** Report each exam separately; no pooling across mixed difficulty, period,
 * source, scoring rules or incomplete question data. */
export function subjectQualityEvidence(results:readonly Result[],subject:string){
 return results.slice(0,8).map(result=>{
  const evidence=analyzeExamEvidence(result);
  if(evidence.status!=="ready")return {id:result._id,title:result.title,kind:"unavailable" as const};
  const row=evidence.subjects.find(x=>x.subject===subject.trim());
  if(!row)return {id:result._id,title:result.title,kind:"not-in-exam" as const};
  const topics=evidence.topics.filter(x=>x.subject===row.subject&&x.wrong+x.blank>0).map(x=>x.topic).slice(0,5);
  return {id:result._id,title:result.title,kind:"observed" as const,percent:netPercent(row),total:row.total,wrong:row.wrong,blank:row.blank,topics};
 });
}
