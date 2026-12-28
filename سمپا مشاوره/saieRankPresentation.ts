import type {StrategicPlanningInput,StrategicPlanningResult,StrategicTopic} from "./saie/strategicPlanning";
import type {Suggestion} from "./suggestions";
export type SaiePresentationCandidate={id:string;action:StrategicTopic["action"];score:number;minutes?:number;tests?:number;examErrors?:number;examTotal?:number;tieGroup?:string};
type Batch={candidates:SaiePresentationCandidate[];eligible:boolean};
/** Only existing, source-bound local placements in contiguous independent equal
 * score/action groups may be reordered. Never reorder the actual plan/keys. */
export function presentationCandidates(input:StrategicPlanningInput,result:StrategicPlanningResult,items:Suggestion[]):Batch{
 const rows=items.slice(0,5).map((item,i)=>{
  const index=result.indices[i],t=input.topics[index],q=result.priorities.find(v=>v.index===index);
  if(!t||!q||item.op!=="add")return null;
  const exam=t.exam?.verified?t.exam:undefined;
  const independent=!(t.sequence?.after||t.sequence?.onDay!==undefined||input.topics.some(x=>x.sequence?.after===t.id)||t.required?.length||t.recommended?.length||t.deadlineDay!==undefined||t.lastReviewDay!==undefined||t.mastered);
  return {candidate:{id:"P"+(i+1),action:t.action,score:q.score,minutes:item.duration,tests:item.tests,...(exam?{examErrors:"errors" in exam?exam.errors:exam.wrong+exam.blank,examTotal:exam.total}:{})} as SaiePresentationCandidate,independent};
 });
 if(rows.some(x=>!x))return {candidates:[],eligible:false};
 let eligible=false,group=0;
 for(let i=1;i<rows.length;i++){
  const a=rows[i-1]!,b=rows[i]!;
  if(!a.independent||!b.independent||a.candidate.score!==b.candidate.score||a.candidate.action!==b.candidate.action)continue;
  const id=a.candidate.tieGroup||"T"+(++group);a.candidate.tieGroup=id;b.candidate.tieGroup=id;eligible=true;
 }
 return {candidates:rows.map(x=>x!.candidate),eligible};
}
export function validatePresentationRank(batch:Batch,order:unknown,total:number):number[]{
 const c=batch.candidates;
 if(!batch.eligible||!Array.isArray(order)||order.length!==c.length||new Set(order).size!==c.length)throw Error("ترتیب پیشنهادی معتبر نیست.");
 const indices=order.map((id,i)=>{
  const at=c.findIndex(x=>x.id===id);
  if(at<0||at!==i&&(!c[i].tieGroup||c[i].tieGroup!==c[at].tieGroup||c[i].score!==c[at].score||c[i].action!==c[at].action))throw Error("ترتیب از اولویت‌های معتبر فراتر رفت.");
  return at;
 });
 return [...indices,...Array.from({length:Math.max(0,total-c.length)},(_,i)=>i+c.length)];
}
