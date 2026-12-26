// QA-only synthetic benchmark; do not write product or real data.
import { writeFile, mkdir } from "node:fs/promises";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { resolve } from "node:path";
import { performance } from "node:perf_hooks";
import jalali from "jalaali-js";
import { studyDraft } from "../studyPolicy";
import { planningHistory } from "../studyHistory";
import { knowledgeVersion, policyVersion } from "../studyKnowledge";
import { blank, cell } from "../plan";
import type { Plan, Cell } from "../plan";
import type { StudyRequest, StudyScope, StudyLevel } from "../studyPolicy";

const out=resolve(process.argv[2]||"build/benchmark600");
const expectedProduct=process.env.BENCHMARK_PRODUCT_SHA||"";
const actualProduct=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();
const actualHead=process.env.BENCHMARK_QA_SHA||"";
if(!/^[a-f0-9]{40}$/.test(expectedProduct)||actualProduct!==expectedProduct||!/^[a-f0-9]{40}$/.test(actualHead))throw Error("Exact product checkout and QA commit must be pinned");
const sourceHash=createHash("sha256").update(readFileSync("studyPolicy.ts")).digest("hex");
const levels=["weak","medium","strong"] as const;
const goals=["konkur","finals","hybrid"] as const;
const grades=["10","11","12","graduate"] as const;
const fields=["experimental","math","humanities"] as const;
const caps=[90,120,180,240,300,360,420,480,600,720];
const target={weak:[40,75],medium:[75,120],strong:[120,200]};
const literalTitles:Record<string,string>={"110216":"زیست‌شناسی۱","110214":"فیزیک۱","110209":"فیزیک۱","110210":"شیمی۱","110211":"ریاضی۱","110213":"هندسه۱","110212":"ریاضی و آمار۱","110219":"تاریخ۱ ایران و جهان باستان","110220":"جامعه‌شناسی۱","110221":"اقتصاد","111216":"زیست‌شناسی۲","111244":"فیزیک۲","111209":"فیزیک۲","111210":"شیمی۲","111211":"ریاضی۲","111214":"حسابان۱","111213":"هندسه۲","111219":"تاریخ۲","111222":"جامعه‌شناسی۲","111226":"فلسفه۱","111224":"روان‌شناسی","112216":"زیست‌شناسی۳","112244":"فیزیک۳","112209":"فیزیک۳","112210":"شیمی۳","112211":"ریاضی۳","112214":"حسابان۲","112215":"ریاضیات گسسته","112219":"تاریخ۳","112222":"جامعه‌شناسی۳","112226":"فلسفه۲","112212":"ریاضی و آمار۳"};
const rateMap:Record<string,{n:number,min:number,max:number,solve?:number}>={biology:{n:45,min:120,max:150,solve:45},physics:{n:30,min:90,max:120,solve:40},chemistry:{n:35,min:120,max:150},math:{n:30,min:120,max:150}};
const canonical=(s:string)=>{const a=s.replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c_-]/g,"").toLowerCase();if(/^(زیست|biology)/.test(a))return "biology";if(/^(فیزیک|physics)/.test(a))return "physics";if(/^(شیمی|chemistry)/.test(a))return "chemistry";if(/^ریاضیوآمار/.test(a))return "math-statistics";if(/^حسابان/.test(a))return "calculus";if(/^هندسه/.test(a))return "geometry";if(/^(گسسته|ریاضیاتگسسته)/.test(a))return "discrete";if(/^آمار/.test(a))return "statistics";if(/^(ریاضی|math)/.test(a))return "math";return a;};
const norm=(s:string)=>s.trim().replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/\s+/g," ");
const ident=(c:{subject:string;topic:string;source?:string})=>[canonical(c.subject),norm(c.topic),norm(c.source||"")].join("|");
const stable=(v:any):string=>v===undefined?"null":v===null||typeof v!=="object"?JSON.stringify(v):Array.isArray(v)?"["+v.map(stable).join(",")+"]":"{"+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+":"+stable(v[k])).join(",")+"}";
const eq=(a:any,b:any)=>stable(a)===stable(b);
const jdn=(d:any)=>jalali.j2d(d.year,d.month,d.day);
const addDay=(d:any,n:number)=>{const j=jalali.d2j(jdn(d)+n);return {year:j.jy,month:j.jm,day:j.jd}};
const dayOfWeek=(d:any)=>{const g=jalali.toGregorian(d.year,d.month,d.day);return new Date(Date.UTC(g.gy,g.gm-1,g.gd)).getUTCDay();};
const weekday=(d:any,n:number)=>dayOfWeek(addDay(d,n));
const scopeDays=(p:Plan,s:StudyScope)=>{if(s.kind!=="week")return [s.day];const shift=(weekday(p.startDate,s.day)+1)%7;const first=s.day-shift;return Array.from({length:7},(_,i)=>first+i).filter(d=>d>=0&&d<p.weeksCount*7)};
const slotLimit=(p:Plan,d:number)=>Math.min(p.parts.length,p.days?.[d]?.limit??14);
const clock=(s:string)=>Number(s.slice(0,2))*60+Number(s.slice(3));
const clockMap=(p:Plan,d:number)=>{const conf=p.days?.[d];let running=clock(conf?.start??p.morningStart);return p.parts.map((part,i)=>{const c=p.cells[d+"_"+i];const duration=c?.duration??part.duration;if(c?.floating)return {start:-1,end:-1};if(!conf&&i===5)running=Math.max(running,clock(p.eveningStart));const start=c?.fixed?clock(c.fixed):running;const end=start+duration;running=Math.max(running,end+(conf?.gap??p.breakMinutes));return {start,end}})};
function rawEntries(p:Plan,d:number){if(p.blocked.includes(d))return [];return Object.entries(p.cells).filter(([k,c])=>Number(k.split("_")[0])===d&&Number(k.split("_")[1])<slotLimit(p,d)&&(c.subject||c.topic||c.categoryId)).map(([key,c])=>({key,part:Number(key.split("_")[1]),c,duration:c.duration??p.parts[Number(key.split("_")[1])].duration,tests:Number(String(c.testCount||"").replace(/[۰-۹]/g,x=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(x))).match(/\d+/)?.[0]||0)})).sort((a,b)=>a.part-b.part)}
const isStudy=(c:Cell)=>!!c.subject.trim()&&!["rest","exam_time","exam_analysis"].includes(c.categoryId);
const isTest=(c:Cell,n:number)=>n>0||["edu_test","mastery_test","timed_test","review_test"].includes(c.categoryId);
const total=(p:Plan,d:number)=>rawEntries(p,d).reduce((n,x)=>n+(x.c.categoryId!=="rest"?x.duration:0),0);
const newCount=(p:Plan,d:number)=>rawEntries(p,d).filter(x=>isStudy(x.c)&&x.c.categoryId!=="review_test").reduce((n,x)=>n+x.tests,0);
const capOf=(p:Plan,d:number,cap:number)=>{const n=p.days?.[d]?.capacity??cap;return Number.isInteger(n)&&n>0&&n<=1440?n:0};
const examDay=(p:Plan,d:number)=>rawEntries(p,d).some(x=>x.c.categoryId==="exam_time")||p.busy.some(b=>b.day===d&&/آزمون|امتحان/.test(b.kind||""));
const overlap=(a:{start:number;end:number},b:{start:number;end:number})=>a.start>=0&&b.start>=0&&a.start<b.end&&a.end>b.start;
const minFive=(n:number)=>Math.ceil(n/5)*5;
function rng(seed:number){let x=seed>>>0;return ()=>{x^=x<<13;x^=x>>>17;x^=x<<5;return (x>>>0)/4294967296}}
const fixtures:Record<string,Record<string,[string,string,number][]>>={
 experimental:{
 "10":[["زیست‌شناسی","110216",1403],["فیزیک","110214",1403],["شیمی","110210",1403],["ریاضی","110211",1403]],
 "11":[["زیست‌شناسی","111216",1404],["فیزیک","111244",1404],["شیمی","111210",1404],["ریاضی","111211",1404]],
 "12":[["زیست‌شناسی","112216",1405],["فیزیک","112244",1405],["شیمی","112210",1405],["ریاضی","112211",1405]]},
 math:{
 "10":[["فیزیک","110209",1403],["شیمی","110210",1403],["ریاضی","110211",1403],["هندسه","110213",1403]],
 "11":[["فیزیک","111209",1404],["شیمی","111210",1404],["حسابان","111214",1404],["هندسه","111213",1404]],
 "12":[["فیزیک","112209",1405],["شیمی","112210",1405],["حسابان","112214",1405],["گسسته","112215",1405]]},
 humanities:{
 "10":[["تاریخ","110219",1403],["جامعه‌شناسی","110220",1403],["اقتصاد","110221",1403],["ریاضی و آمار","110212",1403]],
 "11":[["تاریخ","111219",1404],["جامعه‌شناسی","111222",1404],["فلسفه","111226",1404],["روان‌شناسی","111224",1404]],
 "12":[["تاریخ","112219",1405],["جامعه‌شناسی","112222",1405],["فلسفه","112226",1405],["ریاضی و آمار","112212",1405]]}
};
type Case={id:string;seed:number;profile:any;scenario:string;plan:Plan;scope:StudyScope;requests:StudyRequest[];capacity:number;options:any;expected:{kind:"feasible"|"infeasible"|"partial-allowed"|"invalid";why:string;mandatory?:{subject:string;topic:string;minutes:number;deadlineDay?:number}};history?:any};
function make(kind:StudyScope["kind"],i:number,scopeIndex:number):Case{
 const seed=20261227+scopeIndex*100003+i*104729,rand=rng(seed);
 const combo=(i+scopeIndex*17)%108,level=levels[combo%3],goal=goals[Math.floor(combo/3)%3],grade=grades[Math.floor(combo/9)%4],field=fields[Math.floor(combo/36)%3];
 const id=kind+"-"+String(i+1).padStart(3,"0"),rawScenario=i%40,scenarioIndex=rawScenario<24?rawScenario%6:rawScenario<36?rawScenario-18:rawScenario===36?20:rawScenario%6;
 const profile={synthetic:true,id,grade,field,level,goal,schoolDays:grade==="graduate"?0:5,schoolNetCapacityMeaning:"Daily cap supplied as net minutes after school/personal obligations; school load not subtracted again; weekly aggregate limit not in engine contract.",schoolGrossBusyMinutes:grade==="graduate"?0:300,pace:["slow","typical","fast"][Math.floor(rand()*3)],reportPattern:["consistent","intermittent","none"][Math.floor(rand()*3)],attentionConstraint:["25-min focused blocks requested","long blocks acceptable","not specified"][Math.floor(rand()*3)],notes:"Self-reported synthetic constraints; not diagnoses or inferred personality.",examYear:1406};
 const actualGrade=grade==="graduate"?String(10+Math.floor(rand()*3)):grade;
 const available=fixtures[field][actualGrade],base=blank("سنجش مصنوعی "+id,grade+" "+field,"مشاور مصنوعی");
 base.weeksCount=i%5===0?2:1;base.startDate=addDay({year:1405,month:10,day:5},i%7===0?2:0);base.morningStart="07:00";base.eveningStart="14:00";base.breakMinutes=10;base.parts=Array.from({length:kind==="part"?5:i%3===0?6:8},(_,n)=>({id:"p"+(n+1),duration:45}));base.blocked=[];base.cells={};base.goals={};base.busy=[];
 const day=kind==="week"?(base.weeksCount===2&&i%2===0?8:Math.min(3,base.weeksCount*7-1)):Math.min(i%4,base.weeksCount*7-1);
 const scope:StudyScope={kind,day,...(kind==="part"?{part:1}: {})};
 let capacity=caps[Math.floor(rand()*caps.length)];
 base.days=Object.fromEntries(Array.from({length:base.weeksCount*7},(_,d)=>[d,{start:"07:00",gap:10,limit:base.parts.length,capacity:capacity}]));
 const days=scopeDays(base,scope),first=days[0],last=days.at(-1)!;
 let asOf=base.startDate,expected:Case["expected"]={kind:"partial-allowed",why:"Actual scope and explicit inventory; partial completion may be legitimate"};
 const req=(b:[string,string,number],n:number,mins:number,suffix:string,activity:"learning"|"review"|"written"="learning",deadlineDay?:number):StudyRequest=>({subject:b[0],topic:"مبحث مصنوعی "+id+" · "+suffix,maxTests:goal==="finals"||activity==="written"?0:n,studyMinutes:mins,activity,source:literalTitles[b[1]]+" | چاپ "+b[2]+" | "+b[1],scopeSource:{targetYear:1406,field,grade:Number(actualGrade) as 10|11|12,bookCode:Number(b[1]),edition:b[2],confirmed:true,version:knowledgeVersion,status:"owner-approved-provisional"},...(n>0&&!rateMap[canonical(b[0])]?{coachRate:{minutesPer5:25,source:"نرخ مصنوعی جداگانه مورد تأیید مشاور آزمایشی",confirmed:true,version:policyVersion}}:{}),...(deadlineDay===undefined?{}:{deadlineDay})});
 const sourceFor=(n:number)=>available[n%available.length];
 const supported=available.filter(b=>rateMap[canonical(b[0])]);
 let requests:StudyRequest[]=[];
 function setCap(n:number){capacity=n;for(const d of days)if(base.days?.[d])base.days[d].capacity=n}
 const put=(d:number,part:number,subject:string,topic:string,duration:number,categoryId="textbook",testCount="0",fixed?:string)=>{base.cells[d+"_"+part]=cell.parse({subject,topic,duration,categoryId,testCount,locked:true,...(fixed?{fixed}:{})})};
 let scenario="ordinary";
 if(scenarioIndex<=5){
   // A definite one-task feasible witness, plus proportionate richer requests.
   setCap(Math.max(120,capacity));
   const b=sourceFor(i);const n=goal!=="finals"&&scenarioIndex%2===0?15:0;
   requests=[req(n&&supported.length?supported[i%supported.length]:b,n,n?0:45,"A",goal==="finals"?"written":"learning")];
   if(kind!=="part"&&scenarioIndex>=2){
     const n2=goal!=="finals"?10:0;
     requests.push(req(n2&&supported.length?supported[(i+1)%supported.length]:sourceFor(i+1),n2,n2?0:30,"B",goal==="finals"?"written":"review"));
   }
   if(kind==="week"&&scenarioIndex>=4)requests.push(req(sourceFor(i+2),0,60,"C",goal==="finals"?"written":"learning",last));
   expected={kind:"feasible",why:"At least one explicit request fits independently in an empty allowed slot"};
 }else if(scenarioIndex===6){
   scenario="unknown-capacity";delete base.days;capacity=0;requests=[req(sourceFor(i),0,30,"A")];expected={kind:"infeasible",why:"No known capacity in scope"};
 }else if(scenarioIndex===7){
   scenario="blocked";base.blocked=[...days];requests=[req(sourceFor(i),0,30,"A")];expected={kind:"infeasible",why:"Every scoped day is explicitly blocked"};
 }else if(scenarioIndex===8){
   scenario="past";asOf=addDay(base.startDate,last+1);requests=[req(sourceFor(i),0,30,"A")];expected={kind:"infeasible",why:"All scoped dates are past relative to explicit asOf"};
 }else if(scenarioIndex===9){
   scenario="insufficient-minutes";setCap(30);requests=[req(sourceFor(i),0,60,"A")];expected={kind:"infeasible",why:"Atomic 60-minute study request cannot fit 30-minute cap"};
 }else if(scenarioIndex===10){
   scenario="locked-capacity";setCap(60);for(const d of days)put(d,0,"فارسی","پارت محفوظ مصنوعی "+id,60);requests=[req(sourceFor(i),0,45,"A")];expected={kind:"infeasible",why:"60-minute locked activity consumes every scoped cap"};
 }else if(scenarioIndex===11){
   scenario="busy-school";setCap(240);for(const d of days)base.busy.push({day:d,start:"06:00",end:"23:00",kind:"مدرسه و تعهد ثبت‌شده مصنوعی"});requests=[req(sourceFor(i),0,45,"A")];expected={kind:"infeasible",why:"No clock window outside confirmed busy period"};
 }else if(scenarioIndex===12){
   scenario="unquantified-goal";setCap(240);for(const d of days)base.goals![d]=[{id:"00000000-0000-4000-8000-"+String(i*14+d+1).padStart(12,"0"),text:"هدف متنی مصنوعی بدون مدت"}];requests=[req(sourceFor(i),0,45,"A")];expected={kind:"infeasible",why:"Unquantified daily goal blocks safe new study"};
 }else if(scenarioIndex===13||scenarioIndex===14){
   scenario=scenarioIndex===13?"exam-analysis-feasible":"exam-analysis-deficit";const d=kind==="week"?first:day;setCap(scenarioIndex===13?420:300);put(d,0,"آزمون","آزمون مصنوعی ثبت‌شده "+id,180,"exam_time");requests=[{subject:"تحلیل آزمون",topic:"آزمون مصنوعی ثبت‌شده "+id,studyMinutes:180,maxTests:0,examAnalysis:true,deadlineDay:d,source:"ثبت آزمون مصنوعی توسط مشاور"}];expected=scenarioIndex===13?{kind:"feasible",why:"Exam 180 plus post-exam analysis 180 fits capacity420",mandatory:{subject:requests[0].subject,topic:requests[0].topic,minutes:180,deadlineDay:d}}:{kind:"infeasible",why:"Exam 180 plus analysis 180 exceeds cap300; deadline prevents later assignment"};
 }else if(scenarioIndex===15){
   scenario="urgent-deadline";setCap(120);const d=kind==="week"?first:day;
   requests=[req(sourceFor(i),0,60,"urgent",goal==="konkur"?"learning":"written",d),req(sourceFor(i+1),0,120,"optional","learning")];
   expected={kind:"feasible",why:"Known urgent 60-minute request fits 120-minute cap and precedes optional120",mandatory:{subject:requests[0].subject,topic:requests[0].topic,minutes:60,deadlineDay:d}};
 }else if(scenarioIndex===16){
   scenario="paired-study";setCap(240);const b=supported[0]??sourceFor(i);
   requests=[req(b,goal!=="finals"?20:0,60,"paired",goal==="finals"?"written":"learning")];
   expected={kind:"feasible",why:"One 60-minute study activity fits; non-part scopes can also pair valid test request"};
 }else if(scenarioIndex===17){
   scenario="legacy-calendar-and-lock";setCap(240);base.startDate=addDay({year:1405,month:10,day:5},2);asOf=base.startDate;const revised=scopeDays(base,scope);for(const d of revised)put(d,0,"فارسی","پارت محفوظ مصنوعی "+id,45);requests=[req(sourceFor(i),0,35,"A")];expected={kind:"feasible",why:"Existing first locked activity precedes available free slot; legacy non-Saturday start retained"};
 }else{
   scenario="history-priority";setCap(60);const d=kind==="week"?first:day;
   base.blocked=kind==="week"?days.filter(x=>x!==d):[];
   requests=[req(sourceFor(i),0,60,"equal-A"),req(sourceFor(i+1),0,60,"unfinished-B")];
   expected={kind:"feasible",why:"Two equal 60-minute candidates, history-qualified unfinished B wins single free budget",mandatory:{subject:requests[1].subject,topic:requests[1].topic,minutes:60}};
 }
 const asIso=(date:any,hour=12)=>{const g=jalali.toGregorian(date.year,date.month,date.day);return new Date(Date.UTC(g.gy,g.gm-1,g.gd,hour)).toISOString()};
 const histPlan=structuredClone(base);histPlan.weeksCount=1;histPlan.startDate=addDay(asOf,-7);histPlan.blocked=[];histPlan.cells={};histPlan.busy=[];histPlan.goals={};histPlan.days=undefined;
 const historyIndex=scenario==="history-priority"?1:0,hr=requests[historyIndex],historyKind=scenario==="history-priority"?"unfinished":(["unfinished","completed","missing","conflict"] as const)[i%4];
 let versions:any[]=[],reports:any[]=[],expectedHints=requests.map(()=> "no-match");
 if(hr&&!hr.examAnalysis){
  const count=hr.maxTests?Math.min(15,hr.maxTests):0;
  histPlan.cells["6_0"]=cell.parse({subject:hr.subject,topic:hr.topic,source:hr.source,scopeSource:hr.scopeSource,coachRate:hr.coachRate,categoryId:count?"edu_test":"textbook",duration:90,testCount:String(count)});
  const versionId="fixture-"+id;
  versions=[{_id:versionId,at:asIso(addDay(asOf,-8)),plan:histPlan}];
  const report={version:versionId,key:"6_0",at:asIso(addDay(asOf,-1),17),subject:hr.subject,topic:hr.topic,done:historyKind==="completed",minutes:historyKind==="completed"?60:20,tests:count?5:0,correct:count?3:null,wrong:count?2:null};
  if(historyKind!=="missing")reports=[report];
  if(historyKind==="conflict")reports.push({...report,minutes:25});
  expectedHints[historyIndex]=historyKind==="missing"||historyKind==="conflict"?"unknown":historyKind;
 }
 const history={synthetic:true,caseId:id,grade,field,asOf,now:Date.parse(asIso(asOf)),versions,reports,expectedHints,appliedToEngine:true,note:"Actual planningHistory called; same route mapping unfinished→priority2, other→0. No automatic changes to volume."};
 const options={asOf,mode:goal,finalsOnly:goal==="finals",...(rawScenario===39&&goal!=="finals"?{testCap:5}: {})};
 return {id,seed,profile,scenario,plan:base,scope,requests,capacity,options,expected,history};
}
function audit(c:Case,before:Plan,result:any,err:string|null,hints:any[]=[]){
 const checks:Record<string,{ok:boolean;detail:string}[]>={};
 const ck=(rule:string,ok:boolean,detail:string)=>{(checks[rule]??=[]).push({ok,detail})};
 ck("input-preserved",eq(c.plan,before),"Original input deep equality");
 ck("history-evidence",eq(hints.map(h=>h.status),c.history?.expectedHints),"Actual history states="+JSON.stringify(hints.map(h=>h.status))+" expected="+JSON.stringify(c.history?.expectedHints));
 if(err){ck("expected-rejection",c.expected.kind==="invalid",err);return {checks,status:c.expected.kind==="invalid"?"EXPECTED_REJECTION":"ERROR",violations:Object.values(checks).flat().filter(x=>!x.ok).length,added:0,minutes:0,tests:0,unplaced:0};}
 ck("expected-rejection",c.expected.kind!=="invalid","Invalid inputs must not silently return plans");
 if(!result?.plan||!Array.isArray(result.days)||!Array.isArray(result.unplaced)){ck("shape",false,"Missing result plan, days or unplaced entries");return {checks,status:"FAIL",violations:1,added:0,minutes:0,tests:0,unplaced:0};}
 const after:Plan=result.plan,scope=scopeDays(before,c.scope),scopeSet=new Set(scope);
 const original=Object.keys(before.cells),added=Object.keys(after.cells).filter(k=>!Object.prototype.hasOwnProperty.call(before.cells,k));
 ck("plan-metadata-preserved",eq({...before,cells:{}},{...after,cells:{}}),"Plan metadata, timetable, events, goals, settings preserved");
 ck("all-original-cells-preserved",original.every(k=>eq(before.cells[k],after.cells[k])),"No existing cells removed or changed");
 ck("added-count",result.added===added.length,"Added count must match raw cell diff");
 ck("scope-day-report",eq(result.days.map((x:any)=>x.day),scope),"Only exact Saturday-Friday/selected-day reports");
 let minutes=0,tests=0;const actual=new Map<string,{tests:number;minutes:number}>(),touch=new Set<number>();
 for(const key of added){
   const [d,p]=key.split("_").map(Number),x=after.cells[key],duration=x.duration??after.parts[p]?.duration,n=Number(x.testCount||0);
   touch.add(d);minutes+=duration;tests+=n;
   ck("scope",scopeSet.has(d)&&(c.scope.kind!=="part"||p===c.scope.part)&&p>=0&&p<slotLimit(after,d),key);
   ck("blocked-past",!before.blocked.includes(d)&&jdn(before.startDate)+d>=jdn(c.options.asOf),key);
   ck("duration-rounded",Number.isInteger(duration)&&duration>0&&duration<=360&&duration%5===0,key+" "+duration);
   ck("count-rounded",Number.isInteger(n)&&n>=0&&n%5===0,key+" "+n);
   ck("category-volume",n===0||isStudy(x)&&isTest(x,n)&&!["textbook","video","handout","review_book"].includes(x.categoryId),key);
   if(x.categoryId==="exam_analysis")ck("full-analysis",duration>=180&&n===0,key+" "+duration);
   if(n>0){
     const r=rateMap[canonical(x.subject)];const custom=x.coachRate;ck("approved-rate",!!r||!!custom?.confirmed&&custom.version===policyVersion&&custom.minutesPer5===25,key+" "+x.subject);
     if(!r&&custom)ck("custom-rate-duration",duration>=n/5*25,key+" expected "+n/5*25);
     if(r){ck("solve-analysis-total",duration>=minFive(n*r.min/r.n),key+" actual "+duration+" minimum "+minFive(n*r.min/r.n));ck("conservative-rate",duration>=minFive(n*r.max/r.n),key+" actual "+duration+" upper-template "+minFive(n*r.max/r.n));}
     ck("no-test-on-finals-exam-day",!c.options.finalsOnly&&!examDay(after,d),key);
   }
   const k=ident(x),prior=actual.get(k)||{tests:0,minutes:0};actual.set(k,{tests:prior.tests+n,minutes:prior.minutes+(n===0?duration:0)});
   const r=c.requests.find(q=>ident(q)===k);ck("inventory-origin",!!r,key+" "+k);
   if(r){
      ck("source-provenance",eq(x.scopeSource,r.scopeSource)&&x.source===r.source,key+" source "+x.source);
      if(r.scopeSource){const sc=r.scopeSource;const list=fixtures[c.profile.field][String(sc.grade)]||[];ck("literal-book-context",sc.targetYear===1406&&sc.field===c.profile.field&&sc.edition===1400+sc.grade-7&&sc.confirmed===true&&sc.status==="owner-approved-provisional"&&list.some(b=>Number(b[1])===sc.bookCode&&b[2]===sc.edition&&canonical(b[0])===canonical(x.subject))&&x.source===literalTitles[String(sc.bookCode)]+" | چاپ "+sc.edition+" | "+sc.bookCode,key+" exact profile scope");}
      ck("deadline",r.deadlineDay===undefined||d<=r.deadlineDay,key+" deadline="+r.deadlineDay);
      if(r.activity==="written")ck("written-no-test",n===0&&(x.exercise==="تمرین تشریحی نهایی"||x.categoryId==="written"),key);
   }
 }
 for(const d of scope){
  const n=total(after,d),prev=total(before,d),cap=capOf(before,d,c.capacity),report=result.days.find((x:any)=>x.day===d);
  ck("day-summary",!!report&&report.minutes===n&&report.tests===newCount(after,d)&&report.capacity===cap,"day "+d+" expected "+n+"/"+cap+" tests "+newCount(after,d));
  if(touch.has(d)){
   ck("capacity",cap>0&&n<=cap,"day "+d+"="+n+"/"+cap);
   ck("soft-target-cap",newCount(after,d)<=Math.max(newCount(before,d),(c.options.testCap??target[c.profile.level as StudyLevel][1])),"day "+d+" "+newCount(after,d));
   if(!c.options.finalsOnly&&!examDay(after,d)&&newCount(after,d)<Math.min(target[c.profile.level as StudyLevel][0],c.options.testCap??200))ck("soft-target-reason",typeof report?.reason==="string"&&report.reason.length>0,"day "+d+" below target must be described");
   const entries=rawEntries(after,d),times=clockMap(after,d),origTimes=clockMap(before,d),gap=before.days?.[d]?.gap??before.breakMinutes;
   ck("clock-within-day",times.slice(0,slotLimit(after,d)).every(t=>t.start===-1||t.start>=0&&t.end<=1440&&t.end>t.start),"day "+d);
   for(const e of entries){
    if(before.cells[e.key]&&!e.c.floating)ck("preserve-clock",eq(origTimes[e.part],times[e.part]),e.key);
    if(!added.includes(e.key))continue;
    const t=times[e.part];
    for(const o of entries.filter(z=>z.key!==e.key)){
     const q=times[o.part];ck("clock-collision",!overlap(t,q),e.key+" vs "+o.key);
     if(t.start>=0&&q.start>=0&&!overlap(t,q))ck("rest-gap",Math.max(t.start-q.end,q.start-t.end)>=gap,e.key+" vs "+o.key);
    }
    for(const b of after.busy.filter(x=>x.day===d))ck("busy-collision",!overlap(t,{start:clock(b.start),end:clock(b.end)}),e.key+" vs "+b.kind);
    if(e.c.categoryId==="exam_analysis"){const end=Math.max(0,...entries.filter(z=>z.c.categoryId==="exam_time").map(z=>times[z.part].end),...after.busy.filter(b=>b.day===d&&/آزمون|امتحان/.test(b.kind||"")).map(b=>clock(b.end)));ck("analysis-after-exam",t.start>=end,e.key+" exam ends "+end);}
   }
   const touchedSubject=new Set(entries.filter(x=>added.includes(x.key)&&isStudy(x.c)).map(x=>canonical(x.c.subject)));
   for(const sub of touchedSubject){const group=entries.filter(x=>isStudy(x.c)&&canonical(x.c.subject)===sub);const countTests=group.filter(x=>isTest(x.c,x.tests)).length;ck("subject-two-parts",group.length<=2&&countTests<=1&&group.length-countTests<=1,"day "+d+" "+sub+" parts "+group.length);
     if(group.length===2){ck("subject-sequence",!isTest(group[0].c,group[0].tests)&&isTest(group[1].c,group[1].tests)&&Array.from({length:group[1].part-group[0].part-1},(_,i)=>group[0].part+i+1).every(p=>after.cells[d+"_"+p]?.categoryId==="rest"),"day "+d+" "+sub);}
   }
  }else if(!cap||before.blocked.includes(d)||jdn(before.startDate)+d<jdn(c.options.asOf)||before.goals?.[d]?.length||prev>cap)ck("ineligible-no-new",n===prev,"day "+d);
 }
 for(const r of c.requests){
   const k=ident(r),a=actual.get(k)||{tests:0,minutes:0};
   const u=result.unplaced.find((x:any)=>x.subject===r.subject&&x.topic===r.topic);
   ck("inventory-conservation",a.tests<=r.maxTests&&a.minutes<=r.studyMinutes&&a.tests+(u?.tests||0)===r.maxTests&&a.minutes+(u?.minutes||0)===r.studyMinutes,k+" allocated "+JSON.stringify(a)+" unplaced "+JSON.stringify(u||null));
   if(u)ck("unplaced-reason",typeof u.reason==="string"&&u.reason.trim().length>0,k);
 }
 if(c.expected.kind==="infeasible")ck("expected-infeasible",added.length===0&&result.unplaced.length>0,"No assignment; explicit remaining inventory");
 if(c.expected.kind==="feasible")ck("known-feasible-witness",added.length>0,"At least one individually feasible activity must be placed");
 if(c.expected.mandatory){
   const m=c.expected.mandatory,found=added.filter(k=>after.cells[k].subject===m.subject&&after.cells[k].topic===m.topic&&(!m.deadlineDay&&m.deadlineDay!==0||Number(k.split("_")[0])<=m.deadlineDay!)).reduce((n,k)=>n+(after.cells[k].duration??0),0);
   ck("mandatory-reservation",found>=m.minutes,"Expected "+m.minutes+" minutes, found "+found);
 }
 const violations=Object.values(checks).flat().filter(x=>!x.ok).length;
 const status=violations?"FAIL":c.expected.kind==="infeasible"?"EXPECTED_INFEASIBLE":result.unplaced.length?"PARTIAL_VALID":"COMPLETE_VALID";
 return {checks,status,violations,added:added.length,minutes,tests,unplaced:result.unplaced.length};
}
const rows:any[]=[]; await mkdir(out,{recursive:true});
const hash=(v:unknown)=>createHash("sha256").update(stable(v)).digest("hex");
const all=(["week","day","part"] as const).flatMap((kind,si)=>Array.from({length:200},(_,i)=>make(kind,i,si)));
const manifest={schemaVersion:1,productCommit:expectedProduct,qaCommit:actualHead,knowledgeVersion,policyVersion,seedRule:"20261227+scopeIndex*100003+i*104729",fixtureCount:all.length,fixtures:all.map(c=>({id:c.id,seed:c.seed,inputHash:hash(c),expected:c.expected})),note:"Generated and written before the first actual engine call."};
await writeFile(resolve(out,"fixture-manifest.json"),JSON.stringify(manifest,null,2));
for(const [i,c] of all.entries()){
  const before=structuredClone(c.plan),start=performance.now();let result:any=null,error:string|null=null,hints:any[]=[];
  try{hints=planningHistory(c.requests,c.history.versions,c.history.reports,c.history.asOf,c.history.now);result=studyDraft(c.plan,c.requests.map((r,j)=>({...r,historyPriority:hints[j]?.status==="unfinished"?2:0})),c.scope,c.profile.level,c.capacity,c.options)}catch(e){error=e instanceof Error?e.message:String(e)}
  const elapsedMs=Math.round((performance.now()-start)*100)/100;
  const evaluation=audit(c,before,result,error,hints);
  rows.push({id:c.id,seed:c.seed,inputHash:hash(c),outputHash:hash({result,error,hints}),profile:c.profile,scenario:c.scenario,scope:c.scope,input:{plan:before,requests:c.requests,capacity:c.capacity,options:c.options,history:c.history},expected:c.expected,hints,result,error,evaluation,elapsedMs});
  if((i+1)%25===0)console.log("BENCHMARK",c.scope.kind,i+1,"cases",rows.length,"elapsedMs",elapsedMs,"status",evaluation.status);
}
const guardrails:any[]=[];
for(const kind of ["week","day","part"] as const){
 for(const type of ["duplicate","unsupported-rate","bad-edition","invalid-test-count"]){
  const c=make(kind,1,0);const r=c.requests[0];if(type==="duplicate")c.requests=[r,{...r}];else if(type==="unsupported-rate")c.requests=[{subject:"درس تخصصی بدون نرخ تأیید",topic:"موضوع مصنوعی",maxTests:15,studyMinutes:0,source:"فقط نام، بدون نرخ"}];else if(type==="bad-edition")c.requests=[{...r,scopeSource:{...r.scopeSource!,edition:1398}}];else c.requests=[{...r,maxTests:13}];
  let error="";try{studyDraft(c.plan,c.requests,c.scope,c.profile.level,c.capacity,c.options)}catch(e){error=e instanceof Error?e.message:String(e)}
  guardrails.push({kind,type,rejected:!!error,error});
 }
}
await writeFile(resolve(out,"guardrails.json"),JSON.stringify(guardrails,null,2));
const statuses=["COMPLETE_VALID","PARTIAL_VALID","EXPECTED_INFEASIBLE","EXPECTED_REJECTION","FAIL","ERROR"];
const group=(key:string,fn:(x:any)=>string)=>Object.fromEntries([...new Set(rows.map(fn))].map(k=>[k,Object.fromEntries(statuses.map(s=>[s,rows.filter(x=>fn(x)===k&&x.evaluation.status===s).length]))]));
const sum=(n:string)=>rows.reduce((s,x)=>s+Number(x.evaluation[n]||0),0);
const latency=rows.map(x=>x.elapsedMs).sort((a,b)=>a-b);
const summary={schemaVersion:1,synthetic:true,productCommit:expectedProduct,qaCommit:actualHead,engineSha256:sourceHash,scopeCounts:Object.fromEntries(["week","day","part"].map(k=>[k,rows.filter(x=>x.scope.kind===k).length])),total:rows.length,fixtureManifestHash:hash(manifest),guardrails:{count:guardrails.length,rejected:guardrails.filter(x=>x.rejected).length},status:Object.fromEntries(statuses.map(s=>[s,rows.filter(x=>x.evaluation.status===s).length])),crossTabs:{scope:group("scope",x=>x.scope.kind),level:group("level",x=>x.profile.level),goal:group("goal",x=>x.profile.goal),grade:group("grade",x=>x.profile.grade),field:group("field",x=>x.profile.field),scenario:group("scenario",x=>x.scenario)},totals:{added:sum("added"),minutes:sum("minutes"),tests:sum("tests"),unplaced:sum("unplaced"),violations:sum("violations")},runtime:{totalMs:latency.reduce((a,b)=>a+b,0),minMs:latency[0],medianMs:latency[Math.floor(latency.length/2)],p95Ms:latency[Math.floor(latency.length*.95)],maxMs:latency.at(-1)},limitations:["Synthetic fixture coverage, not educational outcome or actual student performance.","Clock, capacity, rates and counts checked from raw cells with independent computations; no use of candidate policy validator as oracle.","Actual planningHistory and per-request priority mapping tested; not standalone HTTP endpoint or customer-data authorization. Grade/field/edition exact synthetic scope tested; profile/pace descriptors do not imply engine adaptation, mastery or personality inference. No structured exam enrollment feature tested. Weekly total is sum of independently checked day caps; no separate weeklyHours limit in this contract.","Fixed finite fixture inventory; partial valid is not success at filling all obligations.","Expected rejection/infeasible are kept separate from valid complete/partial." ]};
await writeFile(resolve(out,"cases.json"),JSON.stringify({summary,cases:rows},null,2));await writeFile(resolve(out,"summary.json"),JSON.stringify(summary,null,2));
const esc=(x:any)=>'"'+String(x??"").replace(/"/g,'""')+'"';
const columns=["id","scope","level","goal","grade","field","scenario","expected","status","added","minutes","tests","unplaced","violations","elapsedMs","error","failedRules"];
await writeFile(resolve(out,"cases.csv"),"\ufeff"+columns.join(",")+"\r\n"+rows.map(x=>[x.id,x.scope.kind,x.profile.level,x.profile.goal,x.profile.grade,x.profile.field,x.scenario,x.expected.kind,x.evaluation.status,x.evaluation.added,x.evaluation.minutes,x.evaluation.tests,x.evaluation.unplaced,x.evaluation.violations,x.elapsedMs,x.error,Object.entries(x.evaluation.checks).filter(([k,v]:any)=>v.some((a:any)=>!a.ok)).map(([k])=>k).join("|")].map(esc).join(",")).join("\r\n"));
const data=JSON.stringify(rows).replace(/</g,"\\u003c");
const sm=JSON.stringify(summary).replace(/</g,"\\u003c");
const html=`<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ممیزی ۶۰۰ نمونه مصنوعی سمپا</title><style>body{font-family:Tahoma,Arial,sans-serif;background:#fff8ff;color:#281137;margin:0;padding:24px}main{max-width:1400px;margin:auto}h1{font-size:26px}header{background:#281137;color:white;padding:20px;border-radius:12px}summary{cursor:pointer}select,input{font:inherit;padding:8px;margin:4px;max-width:100%}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border-bottom:1px solid #e6dbe8;padding:8px;text-align:right}th{position:sticky;top:0;background:#f7ecf8}tr[data-bad=true]{background:#ffe5e5}pre{white-space:pre-wrap;overflow-wrap:anywhere;direction:ltr;text-align:left;background:#f4eff6;padding:12px;max-height:70vh;overflow:auto}#items{overflow:auto}article{border:1px solid #e1d3e6;padding:12px;border-radius:10px;margin:8px 0}.notice{background:#ddfa77;color:#281137;padding:10px;border-radius:8px}button{font:inherit;padding:6px;cursor:pointer}</style><main><header><h1>ممیزی واقعی موتور برنامه‌ریزی · ۶۰۰ پرونده مصنوعی</h1><p id="rev"></p></header><p class="notice">هیچ اطلاعات دانش‌آموز واقعی استفاده نشده؛ خروجی اعتبار فنی برنامه است نه اثبات اثر آموزشی.</p><div id="summary"></div><label>جستجو<input id="search" placeholder="شناسه، رشته، وضعیت، علت"></label><label>محدوده<select id="scope"><option value="">همه</option><option>week</option><option>day</option><option>part</option></select></label><label>وضعیت<select id="state"><option value="">همه</option></select></label><p id="count"></p><div id="items"><table><thead><tr><th>شناسه</th><th>پایه/رشته</th><th>سطح/هدف</th><th>سناریو</th><th>نتیجه</th><th>پارت/دقیقه/تست</th><th>جا‌نگرفته</th><th>جزئیات</th></tr></thead><tbody id="body"></tbody></table></div><div id="detail"></div></main><script>const rows=${data},summary=${sm};const q=id=>document.getElementById(id);const add=(el,tag,text)=>{const t=document.createElement(tag);t.textContent=text;el.append(t);return t;};q('rev').textContent='نسخه محصول: '+summary.productCommit;for(const [s,n] of Object.entries(summary.status)){add(q('summary'),'p',s+': '+n);const o=add(q('state'),'option',s);o.value=s;}function detail(x){q('detail').textContent='';const a=add(q('detail'),'article','');add(a,'h2',x.id);add(a,'p',x.expected.why);add(a,'p',x.error||x.evaluation.status);const bad=Object.entries(x.evaluation.checks).flatMap(([k,v])=>v.filter(y=>!y.ok).map(y=>k+': '+y.detail));add(a,'p',bad.join(' · ')||'بدون نقض ثبت‌شده');add(a,'pre',JSON.stringify({profile:x.profile,input:x.input,result:x.result,error:x.error,evaluation:x.evaluation},null,2));a.scrollIntoView({block:'start'});}function render(){const term=q('search').value.toLowerCase(),scope=q('scope').value,state=q('state').value;const filtered=rows.filter(x=>(!scope||x.scope.kind===scope)&&(!state||x.evaluation.status===state)&&JSON.stringify([x.id,x.profile,x.scenario,x.error,x.expected,x.evaluation]).toLowerCase().includes(term));q('count').textContent=filtered.length+' پرونده';q('body').textContent='';for(const x of filtered){const tr=add(q('body'),'tr','');tr.dataset.bad=String(['FAIL','ERROR'].includes(x.evaluation.status));for(const v of [x.id,x.profile.grade+' / '+x.profile.field,x.profile.level+' / '+x.profile.goal,x.scenario,x.evaluation.status,x.evaluation.added+' / '+x.evaluation.minutes+' / '+x.evaluation.tests,x.evaluation.unplaced])add(tr,'td',v);const td=add(tr,'td','');const b=add(td,'button','مشاهده');b.onclick=()=>detail(x);}}for(const id of ['search','scope','state'])q(id).oninput=render;render();</script></html>`;
await writeFile(resolve(out,"index.html"),html);
console.log("BENCHMARK SUMMARY",JSON.stringify(summary));
// Artifact remains available even when rule audit fails; workflow red is honest.
if(rows.length!==600||summary.status.FAIL||summary.status.ERROR||guardrails.some(x=>!x.rejected))process.exitCode=1;
