// Additional predeclared school-clock fixtures; not part of either 600 cohort.
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {blank,cell} from "../plan";
import type {Plan} from "../plan";
import {studyDraft} from "../studyPolicy";
import type {StudyRequest,StudyScope} from "../studyPolicy";
const expected=process.env.BENCHMARK_PRODUCT_SHA||"",actual=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();if(expected!==actual)throw Error("Exact source pin mismatch");
const out=resolve(process.argv[2]||"build/benchmark-school-clock"),asOf={year:1405,month:10,day:5};
const levels=["weak","medium","strong"] as const;
const goals=["konkur","hybrid","finals"] as const;
const school={start:"07:00",end:"12:00",kind:"مدرسه مصنوعی تأییدشده"};
const clock=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
const slots=(p:Plan,d:number)=>{let cursor=clock(p.days?.[d]?.start??p.morningStart);return p.parts.map((part,i)=>{const c=p.cells[d+"_"+i];const start=c?.fixed?clock(c.fixed):cursor,end=start+(c?.duration??part.duration);cursor=Math.max(cursor,end+(p.days?.[d]?.gap??p.breakMinutes));return {start,end}})};
function make(kind:StudyScope["kind"],i:number){
 const id="school-"+kind+"-"+String(i+1).padStart(2,"0"),level=levels[i%3],goal=goals[(i+2)%3],p=blank("پرونده مصنوعی","12 تجربی","مشاور مصنوعی");
 p.startDate=asOf;p.weeksCount=1;p.morningStart="06:00";p.eveningStart="14:00";p.breakMinutes=10;p.parts=Array.from({length:10},(_,j)=>({id:"p"+j,duration:50}));
 p.days=Object.fromEntries(Array.from({length:7},(_,d)=>[d,{start:"06:00",capacity:300,gap:10,limit:10}]));
 p.busy=Array.from({length:5},(_,d)=>({day:d,...school}));p.cells={};p.blocked=[];
 const d=kind==="week"?0:i%5,invalidMorning=kind==="part"&&i%4===0;
 if(i%2===0)p.cells[d+"_0"]=cell.parse({subject:"فارسی",topic:"پارت محفوظ قبل مدرسه",duration:50,locked:true,fixed:"06:00"});
 const scope:StudyScope={kind,day:d,...(kind==="part"?{part:invalidMorning?2:6}:{})};
 const courses=["زیست","فیزیک","شیمی","ریاضی"];
 const req=(j:number):StudyRequest=>({subject:courses[j%4],topic:"مبحث مصنوعی مستقل "+id+" · "+j,studyMinutes:goal==="finals"?90:j%2===0?45:0,maxTests:goal==="finals"?0:j%2===0?0:30,activity:goal==="finals"?"written":"learning",source:"فعالیت مشخص مشاور مصنوعی"});
 const requests=kind==="week"?Array.from({length:8},(_,j)=>req(j)):kind==="day"?Array.from({length:3},(_,j)=>req(j)):[req(0)];
 return {id,kind,goal,level,p,scope,requests,expected:invalidMorning?"infeasible":"feasible",schoolNet:300};
}
const cases=(["week","day","part"] as const).flatMap(k=>Array.from({length:10},(_,i)=>make(k,i)));
await mkdir(out,{recursive:true});await writeFile(resolve(out,"school-inputs.json"),JSON.stringify(cases,null,2));
const rows:any[]=[];
for(const c of cases){const before=structuredClone(c.p);let result:any=null,error:string|null=null;try{result=studyDraft(c.p,c.requests,c.scope,c.level,0,{asOf,mode:c.goal,finalsOnly:c.goal==="finals"})}catch(e){error=e instanceof Error?e.message:String(e)}
 const checks:any[]=[];const ck=(rule:string,ok:boolean,detail:string)=>checks.push({rule,ok,detail});
 ck("no-input-mutation",JSON.stringify(c.p)===JSON.stringify(before),"Input unchanged");
 if(error||!result)ck("returned-draft",false,error||"missing draft");
 else{
  const p=result.plan as Plan,added=Object.keys(p.cells).filter(k=>!before.cells[k]);
  ck("known-clock-witness",c.expected==="feasible"?added.length>0:added.length===0,c.expected+" "+added.length);
  for(const key of added){const [d,part]=key.split("_").map(Number),t=slots(p,d)[part];for(const busy of p.busy.filter(x=>x.day===d))ck("no-school-overlap",t.end<=clock(busy.start)||t.start>=clock(busy.end),key+" "+t.start+"–"+t.end);
   const load=Object.entries(p.cells).filter(([k,x])=>Number(k.split("_")[0])===d&&x.categoryId!=="rest").reduce((n,[k,x])=>n+(x.duration??p.parts[Number(k.split("_")[1])].duration),0);ck("net-capacity-300",load<=300,key+" "+load);ck("clock-before-midnight",t.end<=1440,key);}
  for(const key of Object.keys(before.cells)){const [d,part]=key.split("_").map(Number);ck("preserve-existing",JSON.stringify(p.cells[key])===JSON.stringify(before.cells[key])&&JSON.stringify(slots(p,d)[part])===JSON.stringify(slots(before,d)[part]),key);}
 }
 rows.push({id:c.id,input:c,result,error,checks,pass:checks.every(x=>x.ok)});}
 const summary={productCommit:expected,synthetic:true,total:rows.length,passed:rows.filter(x=>x.pass).length,failed:rows.filter(x=>!x.pass).map(x=>({id:x.id,checks:x.checks.filter((c:any)=>!c.ok)})),note:"30 additional actual busy-window fixtures. Capacity300 is net study budget; independent clock checks prevent class overlap rather than subtracting school twice."};await writeFile(resolve(out,"school-cases.json"),JSON.stringify({summary,cases:rows},null,2));await writeFile(resolve(out,"school-summary.json"),JSON.stringify(summary,null,2));console.log("SCHOOL BENCHMARK SUMMARY",JSON.stringify(summary));if(summary.failed.length)process.exitCode=1;