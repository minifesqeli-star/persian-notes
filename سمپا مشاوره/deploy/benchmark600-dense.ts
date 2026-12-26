// QA-only synthetic benchmark; do not write product or real data.
import { writeFile, mkdir, readFile, readdir } from "node:fs/promises";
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

const out=resolve(process.argv[2]||"build/benchmark600-dense");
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
const literalTitles:Record<string,string>={"111237":"زمین‌شناسی","111215":"آمار و احتمال","112213":"هندسه۳","110203":"علوم و فنون ادبی۱","111203":"علوم و فنون ادبی۲","112203":"علوم و فنون ادبی۳","110207":"عربی زبان قرآن۱ (تخصصی)","111207":"عربی زبان قرآن۲ (تخصصی)","112207":"عربی زبان قرآن۳ (تخصصی)","110216":"زیست‌شناسی۱","110214":"فیزیک۱","110209":"فیزیک۱","110210":"شیمی۱","110211":"ریاضی۱","110213":"هندسه۱","110212":"ریاضی و آمار۱","110219":"تاریخ۱ ایران و جهان باستان","110220":"جامعه‌شناسی۱","110221":"اقتصاد","111216":"زیست‌شناسی۲","111244":"فیزیک۲","111209":"فیزیک۲","111210":"شیمی۲","111211":"ریاضی۲","111214":"حسابان۱","111213":"هندسه۲","111219":"تاریخ۲","111222":"جامعه‌شناسی۲","111226":"فلسفه۱","111224":"روان‌شناسی","112216":"زیست‌شناسی۳","112244":"فیزیک۳","112209":"فیزیک۳","112210":"شیمی۳","112211":"ریاضی۳","112214":"حسابان۲","112215":"ریاضیات گسسته","112219":"تاریخ۳","112222":"جامعه‌شناسی۳","112226":"فلسفه۲","112212":"ریاضی و آمار۳"};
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
 "11":[["زیست‌شناسی","111216",1404],["فیزیک","111244",1404],["شیمی","111210",1404],["ریاضی","111211",1404],["زمین‌شناسی","111237",1404]],
 "12":[["زیست‌شناسی","112216",1405],["فیزیک","112244",1405],["شیمی","112210",1405],["ریاضی","112211",1405]]},
 math:{
 "10":[["فیزیک","110209",1403],["شیمی","110210",1403],["ریاضی","110211",1403],["هندسه","110213",1403]],
 "11":[["فیزیک","111209",1404],["شیمی","111210",1404],["حسابان","111214",1404],["هندسه","111213",1404],["آمار","111215",1404]],
 "12":[["فیزیک","112209",1405],["شیمی","112210",1405],["حسابان","112214",1405],["گسسته","112215",1405],["هندسه","112213",1405]]},
 humanities:{
 "10":[["تاریخ","110219",1403],["جامعه‌شناسی","110220",1403],["اقتصاد","110221",1403],["ریاضی و آمار","110212",1403],["علوم و فنون ادبی","110203",1403],["عربی","110207",1403]],
 "11":[["تاریخ","111219",1404],["جامعه‌شناسی","111222",1404],["فلسفه","111226",1404],["روان‌شناسی","111224",1404],["علوم و فنون ادبی","111203",1404],["عربی","111207",1404]],
 "12":[["تاریخ","112219",1405],["جامعه‌شناسی","112222",1405],["فلسفه","112226",1405],["ریاضی و آمار","112212",1405],["علوم و فنون ادبی","112203",1405],["عربی","112207",1405]]}
};
type Case={quality?:any;id:string;seed:number;profile:any;scenario:string;plan:Plan;scope:StudyScope;requests:StudyRequest[];capacity:number;options:any;expected:{kind:"feasible"|"infeasible"|"partial-allowed"|"invalid";why:string;mandatory?:{subject:string;topic:string;minutes:number;deadlineDay?:number}};history?:any};
function make(kind:StudyScope["kind"],i:number,scopeIndex:number):Case{
 const seed=20269800+scopeIndex*100003+i*104729,rand=rng(seed);
 const combo=(i+scopeIndex*17)%108,level=levels[combo%3],goal=goals[Math.floor(combo/3)%3],grade=grades[Math.floor(combo/9)%4],field=fields[Math.floor(combo/36)%3];
 const id="dense-"+kind+"-"+String(i+1).padStart(3,"0"),scenarioIndex=i%20;
 const profile:any={synthetic:true,id,grade,field,level,goal,schoolDays:grade==="graduate"?0:5,schoolGrossBusyMinutes:grade==="graduate"?0:300,schoolNetCapacityMeaning:"Daily cap already excludes school/personal obligations; never subtract twice.",pace:["slow","typical","fast"][Math.floor(rand()*3)],reportPattern:["consistent","intermittent","none"][Math.floor(rand()*3)],attentionConstraint:["coach-requested short study","long blocks acceptable","not specified"][Math.floor(rand()*3)],notes:"Synthetic coach constraints and observations, not diagnosis. No automatic adaptation claim.",examYear:1406};
 const actualGrade=grade==="graduate"?String(10+Math.floor(rand()*3)):grade;
 const available=fixtures[field][actualGrade],base=blank("سنجش متراکم مصنوعی "+id,grade+" "+field,"مشاور مصنوعی");
 base.weeksCount=i%5===0?2:1;base.startDate={year:1405,month:10,day:5};base.morningStart="06:30";base.eveningStart="14:00";base.breakMinutes=10;base.parts=Array.from({length:kind==="part"?5:10},(_,n)=>({id:"p"+(n+1),duration:40}));base.blocked=[];base.cells={};base.goals={};base.busy=[];
 const day=kind==="week"?(base.weeksCount===2&&i%2===0?9:2):Math.min(i%4,base.weeksCount*7-1);
 const scope:StudyScope={kind,day,...(kind==="part"?{part:1}: {})};
 const dayCaps=level==="weak"?[240,300,330,360]:level==="medium"?[360,420,480,540]:[480,570,630,720];
 let capacity=dayCaps[Math.floor(rand()*dayCaps.length)];
 base.days=Object.fromEntries(Array.from({length:base.weeksCount*7},(_,d)=>[d,{start:"06:30",gap:10,limit:base.parts.length,capacity:capacity}]));
 const days=scopeDays(base,scope),first=days[0],last=days.at(-1)!;
 let asOf=base.startDate,expected:Case["expected"]={kind:"partial-allowed",why:"Dense explicit stock/real calendar; partial completion may be legitimate"};
 const req=(b:[string,string,number],n:number,mins:number,suffix:string,activity:"learning"|"review"|"written"="learning",deadlineDay?:number):StudyRequest=>({subject:b[0],topic:"مبحث مصنوعی "+id+" · "+suffix,maxTests:goal==="finals"||activity==="written"?0:n,studyMinutes:mins,activity,source:literalTitles[b[1]]+" | چاپ "+b[2]+" | "+b[1],scopeSource:{targetYear:1406,field,grade:Number(actualGrade) as 10|11|12,bookCode:Number(b[1]),edition:b[2],confirmed:true,version:knowledgeVersion,status:"owner-approved-provisional"},...(n>0&&!rateMap[canonical(b[0])]?{coachRate:{minutesPer5:25,source:"نرخ مصنوعی جداگانه مورد تأیید مشاور آزمایشی",confirmed:true,version:policyVersion}}:{}),...(deadlineDay===undefined?{}:{deadlineDay})});
 const prep=(n:number,deadlineDay?:number):StudyRequest=>({subject:"فارسی",topic:"آمادگی ضروری مصنوعی "+id+" · "+n,studyMinutes:60,maxTests:0,activity:goal==="konkur"?"learning":"written",source:"فعالیت مشخص و تأییدشده توسط مشاور مصنوعی",...(deadlineDay===undefined?{}:{deadlineDay})});
 const sourceFor=(n:number)=>available[n%available.length];
 const supported=available.filter(b=>rateMap[canonical(b[0])]);
 let requests:StudyRequest[]=[];
 function setCap(n:number){capacity=n;for(const d of days)if(base.days?.[d])base.days[d].capacity=n}
 const put=(d:number,part:number,subject:string,topic:string,duration:number,categoryId="textbook",testCount="0",fixed?:string)=>{base.cells[d+"_"+part]=cell.parse({subject,topic,duration,categoryId,testCount,locked:true,...(fixed?{fixed}:{})})};
 let scenario="ordinary-dense",quality:any={};
 if(scenarioIndex<=3&&kind!=="part"&&goal!=="finals"){
  scenario="target-volume-witness";
  // Literal witness: one prep 60m; each named course has a full independent packet.
  // For weekly, repeat the same per-course packet for five different days from
  // explicit bank stock, all within 500 per row and owner-confirmed rates.
  let picks=field==="experimental"?available:available.slice(0,4);
  let volumes=field==="experimental"?(level==="weak"?[45,30]:level==="medium"?[45,30,35]:[45,30,35,30]):
     (level==="weak"?[30,25]:level==="medium"?[30,30,30]:[30,30,30,30]);
  picks=picks.slice(0,volumes.length);
  const witnessDays=kind==="week"?days.slice(0,5):[day];
  const requiredPerDay=volumes.reduce((n,q,j)=>n+(rateMap[canonical(picks[j][0])]?minFive(q*rateMap[canonical(picks[j][0])].max/rateMap[canonical(picks[j][0])].n):q/5*25),60);
  setCap(Math.max(requiredPerDay,240));
  // Clean witness exact stock; add distinct, explicitly supplied bank stock for
  // later dates without claiming that all stock should be consumed.
  picks.forEach((b,j)=>requests.push(req(b,volumes[j]*witnessDays.length,0,"witness-bank-"+j)));
  for(const [j,d] of witnessDays.entries())requests.push(prep(j,d));
  if(kind==="week"){
   for(let j=requests.length;j<Math.min(12,Math.max(8,requests.length+2));j++){
    const b=sourceFor(j);requests.push(req(b,150,0,"supplement-bank-"+j));
   }
  }
  quality={targetWitness:{days:witnessDays,minimumPerDay:target[level][0],knownConservativeWitness:{minutes:requiredPerDay,tests:volumes.reduce((n,q)=>n+q,0),packets:picks.map((b,j)=>({subject:b[0],tests:volumes[j],minutes:rateMap[canonical(b[0])]?minFive(volumes[j]*rateMap[canonical(b[0])].max/rateMap[canonical(b[0])].n):volumes[j]/5*25})),prepMinutes:60},mandatoryPrep:witnessDays.map((d,j)=>({subject:"فارسی",topic:"آمادگی ضروری مصنوعی "+id+" · "+j,minutes:60,deadlineDay:d}))}};
  expected={kind:"feasible",why:"Independent conservative known witness fits stock, explicit time, course count and timetable"};
 }else if(scenarioIndex<=12){
   // A majority of dense, not merely smoke, cases.
   setCap(Math.max(kind==="part"?180:kind==="week"?240:180,capacity));
   const b=sourceFor(i);const standard=rateMap[canonical(b[0])]?.n??30;
   if(kind==="part"){
     requests=[req(b,goal==="finals"?0:standard,goal==="finals"?90:0,"canonical-full",goal==="finals"?"written":"learning")];
     expected={kind:"feasible",why:"Full explicit test packet with approved duration or 90-minute written task fits selected slot"};
   }else if(kind==="week"){
     const count=8+Math.floor(rand()*5);
     for(let j=0;j<count;j++){
       const b=sourceFor(i+j),stock=level==="weak"?150+5*Math.floor(rand()*11):level==="medium"?175+5*Math.floor(rand()*16):200+5*Math.floor(rand()*21);
       const mins=goal==="finals"?60+15*Math.floor(rand()*5):j%3===0?(profile.attentionConstraint.startsWith("coach-requested")?30:60):0;
       requests.push(req(b,goal==="finals"?0:stock,mins,"weekly-bank-"+j,goal==="finals"?"written":j%3===0?"learning":"review",j===0?first+2:j===count-1?last:undefined));
     }
     if(i%4===0)base.blocked.push(last);if(i%6===0&&days.length>=7)base.blocked.push(first+1);
     if(i%5===0)for(const d of days.filter(x=>!base.blocked.includes(x)))put(d,0,"فارسی","مطالعه محفوظ مصنوعی "+id,45);
     expected={kind:"feasible",why:"Multiple explicit stock-backed rows and at least five available dates; one known short activity fits"};
     quality={denseWeek:true,availableDays:days.filter(d=>!base.blocked.includes(d)).length};
   }else{
     const count=Math.min(available.length,3+Math.floor(rand()*4));
     for(let j=0;j<count;j++){
       const b=sourceFor(i+j),r=rateMap[canonical(b[0])],stock=(r?.n??30)+5*Math.floor(rand()*5);
       const mins=goal==="finals"?60+15*Math.floor(rand()*4):j===0?45:j%3===0?30:0;
       requests.push(req(b,goal==="finals"?0:stock,mins,"daily-bank-"+j,goal==="finals"?"written":j%3===0?"learning":"review",j===0&&i%3===0?day:undefined));
     }
     expected={kind:"feasible",why:"Three or more explicit course rows, real capacity and at least one individually fitting activity"};
   }
 }else if(scenarioIndex===13){
   scenario="exam-analysis-feasible";const d=kind==="week"?first:day;setCap(420);put(d,0,"آزمون","آزمون مصنوعی ثبت‌شده "+id,180,"exam_time");requests=[{subject:"تحلیل آزمون",topic:"آزمون مصنوعی ثبت‌شده "+id,studyMinutes:180,maxTests:0,examAnalysis:true,deadlineDay:d,source:"ثبت آزمون مصنوعی توسط مشاور"}];
   expected={kind:"feasible",why:"Exam180 + post-exam analysis180 fits cap420",mandatory:{subject:requests[0].subject,topic:requests[0].topic,minutes:180,deadlineDay:d}};
 }else if(scenarioIndex===14){
   scenario="urgent-deadline";setCap(120);const d=kind==="week"?first:day;
   requests=[prep(0,d),req(sourceFor(i),0,120,"optional","learning")];
   expected={kind:"feasible",why:"Urgent 60-minute request fits before optional120",mandatory:{subject:requests[0].subject,topic:requests[0].topic,minutes:60,deadlineDay:d}};
 }else if(scenarioIndex===15){
   scenario="locked-and-busy";setCap(360);for(const d of days){put(d,0,"فارسی","پارت محفوظ مصنوعی "+id,60);base.busy.push({day:d,start:"21:30",end:"23:00",kind:"تعهد ثبت‌شده"});}
   const b=sourceFor(i);requests=[req(b,goal==="finals"?0:rateMap[canonical(b[0])]?.n??30,goal==="finals"?90:0,"known-packet",goal==="finals"?"written":"learning")];
   expected={kind:"feasible",why:"Locked60 before free slots, explicit post-study busy window and at least300 net minutes"};
 }else if(scenarioIndex===16){
   scenario="unknown-capacity";delete base.days;capacity=0;requests=[req(sourceFor(i),0,90,"A")];expected={kind:"infeasible",why:"Unknown capacity"};
 }else if(scenarioIndex===17){
   scenario="blocked";base.blocked=days;requests=[req(sourceFor(i),0,90,"A")];expected={kind:"infeasible",why:"Every scoped day explicitly blocked"};
 }else if(scenarioIndex===18){
   scenario="insufficient-minutes";setCap(30);requests=[req(sourceFor(i),0,90,"A")];expected={kind:"infeasible",why:"Atomic 90-minute task exceeds cap30"};
 }else{
   scenario="exam-analysis-deficit";const d=kind==="week"?first:day;setCap(300);put(d,0,"آزمون","آزمون مصنوعی ثبت‌شده "+id,180,"exam_time");requests=[{subject:"تحلیل آزمون",topic:"آزمون مصنوعی ثبت‌شده "+id,studyMinutes:180,maxTests:0,examAnalysis:true,deadlineDay:d,source:"ثبت آزمون مصنوعی توسط مشاور"}];expected={kind:"infeasible",why:"Exam180 + analysis180 exceeds cap300; same-day deadline"};
 }
 const asIso=(date:any,hour=12)=>{const g=jalali.toGregorian(date.year,date.month,date.day);return new Date(Date.UTC(g.gy,g.gm-1,g.gd,hour)).toISOString()};
 const histPlan=structuredClone(base);histPlan.weeksCount=1;histPlan.startDate=addDay(asOf,-7);histPlan.blocked=[];histPlan.cells={};histPlan.busy=[];histPlan.goals={};histPlan.days=undefined;
 const historyIndex=0,hr=requests[historyIndex],historyKind=(["unfinished","completed","missing","conflict"] as const)[i%4];
 let versions:any[]=[],reports:any[]=[],expectedHints=requests.map(()=> "no-match");
 if(hr&&!hr.examAnalysis){
  const count=hr.maxTests?Math.min(30,hr.maxTests):0;
  histPlan.cells["6_0"]=cell.parse({subject:hr.subject,topic:hr.topic,source:hr.source,scopeSource:hr.scopeSource,coachRate:hr.coachRate,categoryId:count?"edu_test":"textbook",duration:120,testCount:String(count)});
  const versionId="fixture-"+id;
  versions=[{_id:versionId,at:asIso(addDay(asOf,-8)),plan:histPlan}];
  const report={version:versionId,key:"6_0",at:asIso(addDay(asOf,-1),17),subject:hr.subject,topic:hr.topic,done:historyKind==="completed",minutes:historyKind==="completed"?(profile.pace==="fast"?85:profile.pace==="slow"?150:120):(profile.pace==="fast"?45:profile.pace==="slow"?100:65),tests:count?Math.min(count,15):0,correct:count?10:null,wrong:count?5:null};
  if(count&&report.tests<15){report.correct=Math.max(0,report.tests-1);report.wrong=1;}
  if(historyKind!=="missing")reports=[report];
  if(historyKind==="conflict")reports.push({...report,minutes:report.minutes+5});
  expectedHints[historyIndex]=historyKind==="missing"||historyKind==="conflict"?"unknown":historyKind;
 }
 profile.reportPattern=historyKind;
 const history={synthetic:true,caseId:id,grade,field,asOf,now:Date.parse(asIso(asOf)),versions,reports,expectedHints,appliedToEngine:true,note:"Actual planningHistory called; same route mapping unfinished→priority2, other→0. No automatic change to volume."};
 const options={asOf,mode:goal,finalsOnly:goal==="finals"};
 return {id,seed,profile,scenario,plan:base,scope,requests,capacity,options,expected,history,quality} as Case;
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
 const qualityFlags:string[]=[];
 const daysAdded=[...touch].sort((a,b)=>a-b);
 const daily=scope.map(d=>({day:d,minutes:total(after,d),newMinutes:total(after,d)-total(before,d),tests:newCount(after,d),newTests:newCount(after,d)-newCount(before,d),capacity:capOf(before,d,c.capacity),targetEligible:!c.options.finalsOnly&&!examDay(after,d)&&!before.blocked.includes(d)&&jdn(before.startDate)+d>=jdn(c.options.asOf)&&capOf(before,d,c.capacity)>0}));
 const w=c.quality?.targetWitness;
 if(w){
   const witnessTotal=w.days.length*w.minimumPerDay,actualTotal=daily.reduce((n,x)=>n+x.newTests,0);
   const targetDays=daily.filter(x=>x.targetEligible&&x.newTests>=w.minimumPerDay).length;
   if(actualTotal<witnessTotal)qualityFlags.push("known-feasible-target-witness-shortfall: "+actualTotal+"/"+witnessTotal);
   if(targetDays<w.days.length)qualityFlags.push("known-feasible-target-days-shortfall: "+targetDays+"/"+w.days.length);
   for(const prep of w.mandatoryPrep){const got=added.filter(k=>after.cells[k].subject===prep.subject&&after.cells[k].topic===prep.topic&&Number(k.split("_")[0])<=prep.deadlineDay).reduce((n,k)=>n+(after.cells[k].duration??0),0);ck("witness-mandatory-prep",got>=prep.minutes,prep.topic+" "+got+"/"+prep.minutes);}
 }
 if(c.scope.kind==="week"&&c.quality?.denseWeek&&c.quality.availableDays>=5&&daysAdded.length<4&&result.unplaced.length)qualityFlags.push("dense-week-undercoverage-with-stock: "+daysAdded.length+"/"+c.quality.availableDays);
 const violations=Object.values(checks).flat().filter(x=>!x.ok).length;
 const status=violations?"FAIL":c.expected.kind==="infeasible"?"EXPECTED_INFEASIBLE":result.unplaced.length?"PARTIAL_VALID":"COMPLETE_VALID";
 return {checks,status,violations,added:added.length,minutes,tests,unplaced:result.unplaced.length,daysAdded,daily,qualityFlags};
}
const rows:any[]=[]; await mkdir(out,{recursive:true});
const hash=(v:unknown)=>createHash("sha256").update(stable(v)).digest("hex");
const all=(["week","day","part"] as const).flatMap((kind,si)=>Array.from({length:200},(_,i)=>make(kind,i,si)));
const manifest={schemaVersion:1,productCommit:expectedProduct,qaCommit:actualHead,knowledgeVersion,policyVersion,seedRule:"20269800+scopeIndex*100003+i*104729",fixtureCount:all.length,fixtures:all.map(c=>({id:c.id,seed:c.seed,inputHash:hash(c),expected:c.expected,quality:c.quality})),note:"Generated and written before the first actual engine call."};
await writeFile(resolve(out,"fixture-manifest.json"),JSON.stringify(manifest,null,2));
const shardCount=Number(process.env.BENCHMARK_SHARDS||1),shardIndex=Number(process.env.BENCHMARK_SHARD_INDEX||0),mergeDir=process.env.BENCHMARK_MERGE_DIR;
if(!Number.isInteger(shardCount)||shardCount<1||shardCount>20||!Number.isInteger(shardIndex)||shardIndex<0||shardIndex>=shardCount)throw Error("Invalid benchmark sharding");
if(mergeDir){
 const dirs=await readdir(mergeDir,{withFileTypes:true}),seen=new Set<string>(),expectedHashes=new Map(manifest.fixtures.map(f=>[f.id,f.inputHash]));
 for(const entry of dirs){
  if(!entry.isDirectory())continue;
  const j=JSON.parse(await readFile(resolve(mergeDir,entry.name,"cases.json"),"utf8"));
  if(j.summary.productCommit!==expectedProduct||j.summary.qaCommit!==actualHead||j.summary.fixtureManifestHash!==hash(manifest))throw Error("Shard source or manifest mismatch: "+entry.name);
  for(const row of j.cases){if(seen.has(row.id)||expectedHashes.get(row.id)!==row.inputHash||row.outputHash!==hash({result:row.result,error:row.error,hints:row.hints}))throw Error("Shard ID/hash mismatch: "+row.id);seen.add(row.id);rows.push(row);}
 }
 if(rows.length!==600||seen.size!==600)throw Error("Expected exactly 600 merged cases, found "+rows.length);
 const order=new Map(all.map((c,i)=>[c.id,i]));rows.sort((a,b)=>order.get(a.id)!-order.get(b.id)!);
}else{
 for(const [i,c] of all.entries()){
  if(i%shardCount!==shardIndex)continue;
  const before=structuredClone(c.plan),start=performance.now();let result:any=null,error:string|null=null,hints:any[]=[];
  try{hints=planningHistory(c.requests,c.history.versions,c.history.reports,c.history.asOf,c.history.now);result=studyDraft(c.plan,c.requests.map((r,j)=>({...r,historyPriority:hints[j]?.status==="unfinished"?2:0})),c.scope,c.profile.level,c.capacity,c.options)}catch(e){error=e instanceof Error?e.message:String(e)}
  const elapsedMs=Math.round((performance.now()-start)*100)/100;
  const evaluation=audit(c,before,result,error,hints);
  rows.push({id:c.id,seed:c.seed,inputHash:hash(c),outputHash:hash({result,error,hints}),profile:c.profile,scenario:c.scenario,scope:c.scope,input:{plan:before,requests:c.requests,capacity:c.capacity,options:c.options,history:c.history},expected:c.expected,quality:c.quality,hints,result,error,evaluation,elapsedMs});
  if(rows.length%10===0)console.log("BENCHMARK shard",shardIndex,c.scope.kind,rows.length,"elapsedMs",elapsedMs,"status",evaluation.status);
 }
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
const summary={schemaVersion:1,synthetic:true,productCommit:expectedProduct,qaCommit:actualHead,engineSha256:sourceHash,scopeCounts:Object.fromEntries(["week","day","part"].map(k=>[k,rows.filter(x=>x.scope.kind===k).length])),total:rows.length,sharding:{count:shardCount,index:shardIndex,merged:!!mergeDir},fixtureManifestHash:hash(manifest),guardrails:{count:guardrails.length,rejected:guardrails.filter(x=>x.rejected).length},status:Object.fromEntries(statuses.map(s=>[s,rows.filter(x=>x.evaluation.status===s).length])),crossTabs:{scope:group("scope",x=>x.scope.kind),level:group("level",x=>x.profile.level),goal:group("goal",x=>x.profile.goal),grade:group("grade",x=>x.profile.grade),field:group("field",x=>x.profile.field),scenario:group("scenario",x=>x.scenario)},quality:{casesWithFlags:rows.filter(x=>x.evaluation.qualityFlags?.length).length,flagTypes:Object.fromEntries([...new Set(rows.flatMap(x=>(x.evaluation.qualityFlags||[]).map((f:string)=>f.split(":")[0])))].map(k=>[k,rows.filter(x=>(x.evaluation.qualityFlags||[]).some((f:string)=>f.startsWith(k))).length])),weeklyDaysAdded:Object.fromEntries(Array.from({length:8},(_,n)=>[n,rows.filter(x=>x.scope.kind==="week"&&x.evaluation.daysAdded?.length===n).length])),targetWitnessCases:rows.filter(x=>x.quality?.targetWitness).length,targetWitnessNoFlags:rows.filter(x=>x.quality?.targetWitness&&!x.evaluation.qualityFlags?.length).length,targetDailyByLevel:Object.fromEntries(levels.map(l=>{const ds=rows.filter(x=>x.profile.level===l).flatMap(x=>x.evaluation.daily||[]).filter(d=>d.targetEligible);return [l,{eligible:ds.length,reached:ds.filter(d=>d.newTests>=target[l][0]).length,averageTests:ds.length?ds.reduce((n,d)=>n+d.newTests,0)/ds.length:0,maxTests:Math.max(0,...ds.map(d=>d.newTests))}]}))},totals:{added:sum("added"),minutes:sum("minutes"),tests:sum("tests"),unplaced:sum("unplaced"),violations:sum("violations")},runtime:{totalMs:latency.reduce((a,b)=>a+b,0),minMs:latency[0],medianMs:latency[Math.floor(latency.length/2)],p95Ms:latency[Math.floor(latency.length*.95)],maxMs:latency.at(-1)},limitations:["Synthetic fixture coverage, not educational outcome or actual student performance.","Clock, capacity, rates and counts checked from raw cells with independent computations; no use of candidate policy validator as oracle.","Actual planningHistory and per-request priority mapping tested; not standalone HTTP endpoint or customer-data authorization. Grade/field/edition exact synthetic scope tested; profile/pace descriptors do not imply engine adaptation, mastery or personality inference. No structured exam enrollment feature tested. Weekly total is sum of independently checked day caps; no separate weeklyHours limit in this contract.","Fixed finite fixture inventory; partial valid is not success at filling all obligations.","Expected rejection/infeasible are kept separate from valid complete/partial." ]};
await writeFile(resolve(out,"cases.json"),JSON.stringify({summary,cases:rows},null,2));await writeFile(resolve(out,"summary.json"),JSON.stringify(summary,null,2));
const esc=(x:any)=>'"'+String(x??"").replace(/"/g,'""')+'"';
const columns=["id","scope","level","goal","grade","field","scenario","expected","status","added","minutes","tests","unplaced","violations","elapsedMs","error","failedRules","qualityFlags"];
await writeFile(resolve(out,"cases.csv"),"\ufeff"+columns.join(",")+"\r\n"+rows.map(x=>[x.id,x.scope.kind,x.profile.level,x.profile.goal,x.profile.grade,x.profile.field,x.scenario,x.expected.kind,x.evaluation.status,x.evaluation.added,x.evaluation.minutes,x.evaluation.tests,x.evaluation.unplaced,x.evaluation.violations,x.elapsedMs,x.error,Object.entries(x.evaluation.checks).filter(([k,v]:any)=>v.some((a:any)=>!a.ok)).map(([k])=>k).join("|"),(x.evaluation.qualityFlags||[]).join("|")].map(esc).join(",")).join("\r\n"));
const data=JSON.stringify(rows).replace(/</g,"\\u003c");
const sm=JSON.stringify(summary).replace(/</g,"\\u003c");
const html=`<!doctype html><html dir="rtl" lang="fa"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>ممیزی ۶۰۰ برنامه متراکم مصنوعی سمپا</title><style>body{font-family:Tahoma,Arial,sans-serif;background:#fff8ff;color:#281137;margin:0;padding:24px}main{max-width:1400px;margin:auto}h1{font-size:26px}header{background:#281137;color:white;padding:20px;border-radius:12px}summary{cursor:pointer}select,input{font:inherit;padding:8px;margin:4px;max-width:100%}table{border-collapse:collapse;width:100%;font-size:13px}th,td{border-bottom:1px solid #e6dbe8;padding:8px;text-align:right}th{position:sticky;top:0;background:#f7ecf8}tr[data-bad=true]{background:#ffe5e5}pre{white-space:pre-wrap;overflow-wrap:anywhere;direction:ltr;text-align:left;background:#f4eff6;padding:12px;max-height:70vh;overflow:auto}#items{overflow:auto}article{border:1px solid #e1d3e6;padding:12px;border-radius:10px;margin:8px 0}.notice{background:#ddfa77;color:#281137;padding:10px;border-radius:8px}button{font:inherit;padding:6px;cursor:pointer}</style><main><header><h1>ممیزی واقعی موتور برنامه‌ریزی · ۶۰۰ پرونده مصنوعی</h1><p id="rev"></p></header><p class="notice">هیچ اطلاعات دانش‌آموز واقعی استفاده نشده؛ خروجی اعتبار فنی برنامه است نه اثبات اثر آموزشی.</p><div id="summary"></div><label>جستجو<input id="search" placeholder="شناسه، رشته، وضعیت، علت"></label><label>محدوده<select id="scope"><option value="">همه</option><option>week</option><option>day</option><option>part</option></select></label><label>وضعیت<select id="state"><option value="">همه</option></select></label><p id="count"></p><div id="items"><table><thead><tr><th>شناسه</th><th>پایه/رشته</th><th>سطح/هدف</th><th>سناریو</th><th>نتیجه</th><th>پارت/دقیقه/تست</th><th>جا‌نگرفته</th><th>جزئیات</th></tr></thead><tbody id="body"></tbody></table></div><div id="detail"></div></main><script>const rows=${data},summary=${sm};const q=id=>document.getElementById(id);const add=(el,tag,text)=>{const t=document.createElement(tag);t.textContent=text;el.append(t);return t;};q('rev').textContent='نسخه محصول: '+summary.productCommit;for(const [s,n] of Object.entries(summary.status)){add(q('summary'),'p',s+': '+n);const o=add(q('state'),'option',s);o.value=s;}function detail(x){q('detail').textContent='';const a=add(q('detail'),'article','');add(a,'h2',x.id);add(a,'p',x.expected.why);add(a,'p',x.error||x.evaluation.status);const bad=Object.entries(x.evaluation.checks).flatMap(([k,v])=>v.filter(y=>!y.ok).map(y=>k+': '+y.detail));add(a,'p',bad.join(' · ')||'بدون نقض ثبت‌شده');add(a,'pre',JSON.stringify({profile:x.profile,input:x.input,result:x.result,error:x.error,evaluation:x.evaluation},null,2));a.scrollIntoView({block:'start'});}function render(){const term=q('search').value.toLowerCase(),scope=q('scope').value,state=q('state').value;const filtered=rows.filter(x=>(!scope||x.scope.kind===scope)&&(!state||x.evaluation.status===state)&&JSON.stringify([x.id,x.profile,x.scenario,x.error,x.expected,x.evaluation]).toLowerCase().includes(term));q('count').textContent=filtered.length+' پرونده';q('body').textContent='';for(const x of filtered){const tr=add(q('body'),'tr','');tr.dataset.bad=String(['FAIL','ERROR'].includes(x.evaluation.status));for(const v of [x.id,x.profile.grade+' / '+x.profile.field,x.profile.level+' / '+x.profile.goal,x.scenario,x.evaluation.status,x.evaluation.added+' / '+x.evaluation.minutes+' / '+x.evaluation.tests,x.evaluation.unplaced])add(tr,'td',v);const td=add(tr,'td','');const b=add(td,'button','مشاهده');b.onclick=()=>detail(x);}}for(const id of ['search','scope','state'])q(id).oninput=render;render();</script></html>`;
await writeFile(resolve(out,"index.html"),html);
console.log("BENCHMARK SUMMARY",JSON.stringify(summary));
// Artifact remains available even when rule audit fails; workflow red is honest.
if(rows.length!==(mergeDir?600:all.filter((_,i)=>i%shardCount===shardIndex).length)||summary.status.FAIL||summary.status.ERROR||guardrails.some(x=>!x.rejected))process.exitCode=1;
