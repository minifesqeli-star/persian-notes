// Treat a recorded zero as evidence, and missing/invalid reports as unknown.
// The coach can compare planned minutes to prior observed minutes only when
// the previous week's plan coverage and reporting are complete.
export type PriorReportEvidence={done:unknown;minutes:unknown};
export function validPriorReport(r:PriorReportEvidence|undefined|null):r is {done:boolean;minutes:number} {
  return !!r&&typeof r.done==="boolean"&&typeof r.minutes==="number"&&Number.isFinite(r.minutes)&&r.minutes>=0;
}
export function summarizePlanningHistory(rows:readonly (PriorReportEvidence|undefined|null)[],coveredDays:number){
  let recordedMinutes=0,reported=0,done=0,unfinished=0;
  for(const row of rows){
    if(!validPriorReport(row))continue;
    reported++;recordedMinutes+=row.minutes;
    if(row.done)done++;else unfinished++;
  }
  return {total:rows.length,recordedMinutes,reported,done,unfinished,unreported:rows.length-reported,coveredDays,
    comparable:coveredDays===7&&rows.length>0&&reported===rows.length};
}
