import type { Result } from "./academic";
import { allowedReviewActions, buildExamReviewWorkspace, reviewActionLabel, type ExamModelItem, type ExamWorkspace } from "./examAnalysisWorkspace";
import { localPlanSuggestion, validateLocalPlanSuggestion } from "./localPlanSuggestion";
import { serial,today,type Plan } from "./plan";
import type { Suggestion } from "./suggestions";

export type ExamPlanAction=ExamModelItem&{subject:string;topic:string;wrong:number;blank:number;total:number;sampleSmall:boolean;wrongNumbers:number[];blankNumbers:number[];note:string};
export type ExamPlanHandoff={student:string;resultId:string;signature:string;title:string;date:string;source:string;actions:ExamPlanAction[]};
export type ExamPlanEffort={minutes:string;tests:string;selected:boolean};
export function createExamPlanHandoff(student:string,result:Result,workspace:ExamWorkspace,items:(ExamModelItem&{note:string})[]):ExamPlanHandoff{
 if(!student||!items.length||items.length>5)throw Error("پیشنهاد انتخاب‌شده معتبر نیست.");
 const current=buildExamReviewWorkspace(result);
 if(current.status!=="ready"||current.signature!==workspace.signature)throw Error("کارنامه تغییر کرده است؛ بازبینی تازه لازم است.");
 const seen=new Set<string>();
 const actions=items.map(item=>{
   const t=current.topics.find(x=>x.evidenceId===item.evidenceId);
   if(!t||seen.has(item.evidenceId)||!allowedReviewActions(t).includes(item.action))throw Error("پیشنهاد با شواهد کارنامه سازگار نیست.");
   seen.add(item.evidenceId);
   return {evidenceId:item.evidenceId,action:item.action,subject:t.subject,topic:t.topic,wrong:t.wrong,blank:t.blank,total:t.total,sampleSmall:t.sampleSmall,wrongNumbers:t.wrongNumbers,blankNumbers:t.blankNumbers,note:item.note.trim().slice(0,300)};
 });
 const date=result.examDate&&/^\d{4}-\d{2}-\d{2}$/.test(result.examDate)?result.examDate:typeof result.at==="string"&&Number.isFinite(Date.parse(result.at))?new Date(result.at).toISOString().slice(0,10):"";
 return {student,resultId:result._id,signature:workspace.signature,title:result.title,date,source:result.source||"منبع نامشخص",actions};
}
export function verifyExamPlanHandoff(handoff:ExamPlanHandoff,student:string,results:Result[]){
 if(handoff.student!==student)return false;
 const result=results.find(r=>r._id===handoff.resultId);
 if(!result)return false;
 const workspace=buildExamReviewWorkspace(result);
 if(workspace.status!=="ready"||workspace.signature!==handoff.signature)return false;
 try{return JSON.stringify(createExamPlanHandoff(student,result,workspace,handoff.actions))===JSON.stringify(handoff);}catch{return false;}
}
const integer=(s:string,min:number,max:number)=>/^\d+$/.test(s.trim())&&Number(s)>=min&&Number(s)<=max;
export function previewExamPlan(p:Plan,handoff:ExamPlanHandoff,student:string,efforts:Record<string,ExamPlanEffort>,capacity:number,now=today()){
 if(student!==handoff.student)throw Error("این پیشنهاد به پرونده دیگری تعلق دارد.");
 let plan=p;
 let fromDay=Math.max(0,serial(now)-serial(p.startDate));
 const items:{action:ExamPlanAction;suggestion:Suggestion}[]=[],unplaced:{action:ExamPlanAction;reason:string}[]=[];
 for(const a of handoff.actions){
   const effort=efforts[a.evidenceId];
   if(!effort?.selected)continue;
   if(!integer(effort.minutes,1,360)||!integer(effort.tests,0,500)){
      unplaced.push({action:a,reason:"مدت و تعداد تست را صریحاً تعیین کن؛ صفر تست مجاز است."});continue;
   }
   const topic=(a.topic+" · "+reviewActionLabel[a.action]).slice(0,300);
   let suggestion:Suggestion|null=null;
   try{suggestion=localPlanSuggestion(plan,{subject:a.subject,topic,minutes:Number(effort.minutes),tests:Number(effort.tests)},capacity,fromDay);}catch{}
   if(!suggestion){unplaced.push({action:a,reason:"پارت آزاد با ظرفیت و زمان کافی پیدا نشد."});continue;}
   plan=validateLocalPlanSuggestion(plan,suggestion,capacity);
   if(suggestion.op==="add"){
     const evidence="کارنامه: "+handoff.title+" · "+handoff.source+(handoff.date?" · "+handoff.date:"")+" · شناسه "+handoff.resultId+" · "+a.wrong+" غلط، "+a.blank+" نزده از "+a.total+" سؤال"+(a.sampleSmall?" · نمونه کم":"")+".";
     plan.cells[suggestion.key].instruction=(evidence+" "+reviewActionLabel[a.action]+(a.note?" یادداشت مشاور: "+a.note:"")).slice(0,500);
   }
   items.push({action:a,suggestion});
 }
 return {plan,items,unplaced};
}
