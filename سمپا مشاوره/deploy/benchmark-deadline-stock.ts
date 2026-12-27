// QA-only supplementary deadline stock witnesses, not part of 600 cohorts.
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {execFileSync} from "node:child_process";
import {blank,cell} from "../plan";
import type {Plan} from "../plan";
import {studyDraft} from "../studyPolicy";
import type {StudyRequest,StudyLevel} from "../studyPolicy";
const expected=process.env.BENCHMARK_PRODUCT_SHA||"",actual=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();if(expected!==actual)throw Error("Exact source pin mismatch");
const out=resolve(process.argv[2]||"build/benchmark-deadline-stock"),asOf={year:1405,month:10,day:5};
const upper={weak:75,medium:120,strong:200};
const req=(subject:string,topic:string,maxTests:number,deadlineDay?:number,studyMinutes=0):StudyRequest=>({subject,topic,maxTests,studyMinutes,source:"موجودی و موعد مصنوعی تأییدشده توسط مشاور",...(deadlineDay===undefined?{}:{deadlineDay})});
const setup=(capacity=400)=>{const p=blank("پرونده مصنوعی","12 تجربی","مشاور مصنوعی");p.startDate=asOf;p.weeksCount=1;p.morningStart="06:00";p.eveningStart="14:00";p.parts=Array.from({length:8},(_,n)=>({id:"p"+n,duration:40}));p.days=Object.fromEntries(Array.from({length:7},(_,d)=>[d,{start:"06:00",limit:8,gap:10,capacity}]));p.cells={};p.busy=[];p.blocked=[];return p;};
type F={id:string;description:string;p:Plan;requests:StudyRequest[];level:StudyLevel;expect:"complete-due"|"incomplete-due";dueTests:number};
const fs:F[]=[
{id:"D01",description:"Weak due bio stock120 by day1 vs nonurgent physics250; 60+60 feasible",p:setup(400),requests:[req("زیست","موعد کوتاه زیست",120,1),req("فیزیک","موجودی عادی فیزیک",250)],level:"weak",expect:"complete-due",dueTests:120},
{id:"D02",description:"Medium due bio stock200 by day1; 100+100 feasible",p:setup(600),requests:[req("زیست","موعد کوتاه زیست",200,1),req("فیزیک","موجودی عادی فیزیک",250)],level:"medium",expect:"complete-due",dueTests:200},
{id:"D03",description:"Strong two due courses with 75+70 each day feasible within720",p:setup(720),requests:[req("زیست","موعد زیست",150,1),req("فیزیک","موعد فیزیک",140,1),req("شیمی","موجودی عادی",200)],level:"strong",expect:"complete-due",dueTests:290},
{id:"D04",description:"Week includes fixed mandatory60, weak due120 remains feasible",p:(()=>{const p=setup(400);for(const d of [0,1])p.cells[d+"_0"]=cell.parse({subject:"فارسی",topic:"پارت محفوظ",duration:60,categoryId:"textbook",locked:true});return p})(),requests:[req("زیست","موعد زیست",120,1),req("شیمی","موجودی عادی",250)],level:"weak",expect:"complete-due",dueTests:120},
{id:"D05",description:"Only day1 eligible, weak120 cannot fit soft cap75; must expose remaining",p:(()=>{const p=setup(400);p.blocked=[0];return p})(),requests:[req("زیست","موعد زیست",120,1),req("فیزیک","موجودی عادی",250)],level:"weak",expect:"incomplete-due",dueTests:120},
{id:"D06",description:"Exam day1 prevents tests, only day0 available for weak due120; explicit remainder",p:(()=>{const p=setup(450);p.cells["1_0"]=cell.parse({subject:"آزمون",topic:"آزمون واقعی مصنوعی",duration:180,categoryId:"exam_time",locked:true});return p})(),requests:[req("زیست","موعد زیست",120,1),req("فیزیک","موجودی عادی",250)],level:"weak",expect:"incomplete-due",dueTests:120},
{id:"D07",description:"Weak 70 due today within cap75",p:setup(400),requests:[req("زیست","موعد امروز",70,0),req("فیزیک","موجودی عادی",250)],level:"weak",expect:"complete-due",dueTests:70},
{id:"D08",description:"Weak two due dates: 45 biology today and60 physics tomorrow",p:setup(400),requests:[req("زیست","موعد امروز",45,0),req("فیزیک","موعد فردا",60,1),req("شیمی","موجودی عادی",250)],level:"weak",expect:"complete-due",dueTests:105},
{id:"D09",description:"Test-only due after third day, weak 180 by day2 exact 60/day possible",p:setup(400),requests:[req("زیست","موعد 3 روز",180,2),req("فیزیک","موجودی عادی",250)],level:"weak",expect:"complete-due",dueTests:180},
{id:"D10",description:"Weak first two days insufficient net due stock; no fake completion",p:setup(100),requests:[req("زیست","موعد 2 روز",120,1),req("فیزیک","موجودی عادی",250)],level:"weak",expect:"incomplete-due",dueTests:120},
];
await mkdir(out,{recursive:true});await writeFile(resolve(out,"deadline-inputs.json"),JSON.stringify(fs,null,2));const rows:any[]=[];
for(const f of fs){const before=structuredClone(f.p);let result:any=null,error:string|null=null;try{result=studyDraft(f.p,f.requests,{kind:"week",day:0},f.level,0,{asOf,mode:"konkur"})}catch(e){error=e instanceof Error?e.message:String(e)}
 const checks:{rule:string;ok:boolean;detail:string}[]=[];const ck=(rule:string,ok:boolean,detail:string)=>checks.push({rule,ok,detail});ck("input-preserved",JSON.stringify(f.p)===JSON.stringify(before),"Input unchanged");
 if(error||!result)ck("returned-draft",false,error||"missing draft");
 else{const p=result.plan as Plan,added=Object.keys(p.cells).filter(k=>!before.cells[k]);let allocatedDue=0;const due=f.requests.filter(q=>q.deadlineDay!==undefined);
  for(const key of added){const [day]=key.split("_").map(Number),c=p.cells[key],r=f.requests.find(x=>x.subject===c.subject&&x.topic===c.topic);if(r?.deadlineDay!==undefined){ck("no-after-deadline",day<=r.deadlineDay,key+" deadline="+r.deadlineDay);allocatedDue+=Number(c.testCount||0);}}
  const remainingDue=result.unplaced.filter((u:any)=>due.some(q=>q.topic===u.topic&&q.subject===u.subject)).reduce((n:number,u:any)=>n+u.tests,0);
  ck("due-stock-conserved",allocatedDue+remainingDue===f.dueTests,allocatedDue+"+"+remainingDue+"="+f.dueTests);
  ck("known-deadline-witness",f.expect==="complete-due"?remainingDue===0:remainingDue>0,f.expect+" remaining "+remainingDue);
  for(let day=0;day<7;day++){const entries=Object.entries(p.cells).filter(([k,c])=>Number(k.split("_")[0])===day&&c.categoryId!=="rest"),minutes=entries.reduce((n,[k,c])=>n+(c.duration??p.parts[Number(k.split("_")[1])].duration),0),tests=entries.filter(([k,c])=>!["exam_time","exam_analysis","review_test"].includes(c.categoryId)).reduce((n,[k,c])=>n+Number(c.testCount||0),0);ck("capacity",minutes<=(p.days?.[day]?.capacity??0),"day"+day+" "+minutes);ck("volume",tests<=upper[f.level],"day"+day+" "+tests);}
  ck("preserve-existing",Object.keys(before.cells).every(k=>JSON.stringify(before.cells[k])===JSON.stringify(p.cells[k])),"Existing unchanged");
 }
 rows.push({id:f.id,input:f,result,error,checks,pass:checks.every(x=>x.ok)});}
 const summary={productCommit:expected,synthetic:true,total:rows.length,passed:rows.filter(x=>x.pass).length,failed:rows.filter(x=>!x.pass).map(x=>({id:x.id,checks:x.checks.filter((c:any)=>!c.ok)})),note:"10 additional urgent test-stock deadline witnesses; not included in 600 cohorts."};
 await writeFile(resolve(out,"deadline-cases.json"),JSON.stringify({summary,cases:rows},null,2));await writeFile(resolve(out,"deadline-summary.json"),JSON.stringify(summary,null,2));console.log("DEADLINE STOCK SUMMARY",JSON.stringify(summary));if(summary.failed.length)process.exitCode=1;