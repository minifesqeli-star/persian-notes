// QA-only independent confirmed-event fixtures, additional to 600 cohorts.
import { mkdir,writeFile } from "node:fs/promises";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import { blank,cell } from "../plan";
import type { Plan,Cell } from "../plan";
import { studyDraft,stripStalePolicyMetadata } from "../studyPolicy";
import type { StudyRequest,StudyScope } from "../studyPolicy";
import type { EventScope } from "../studyKnowledge";
import { knowledgeVersion } from "../studyKnowledge";
import { planningHistory } from "../studyHistory";
import jalali from "jalaali-js";
const expected=process.env.BENCHMARK_PRODUCT_SHA||"",actual=execFileSync("git",["rev-parse","HEAD"],{encoding:"utf8"}).trim();if(expected!==actual)throw Error("Exact source pin mismatch");
const qa=process.env.BENCHMARK_QA_SHA||"";
const out=resolve(process.argv[2]||"build/benchmark-exam-events");
const asOf={year:1405,month:10,day:5},dayN=(date:string)=>{const a=date.replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).split("/").map(Number);return jalali.j2d(a[0],a[1],a[2])-jalali.j2d(asOf.year,asOf.month,asOf.day);};
const literalSpecialURL="https://www.kanoon.ir/Article/489316";
const event=(date="1405/10/6",end?:string,source="آزمون مصنوعی ثبت‌شده مشاور"):EventScope=>({provider:"school",kind:"school",date,source,enrollmentConfirmed:true,topicScopeConfirmed:true,...(end?{end}:{}),version:knowledgeVersion});
const prep=(e:EventScope,deadlineDay?:number):StudyRequest=>({subject:"زیست",topic:"مبحث مصنوعی تأییدشده",maxTests:30,studyMinutes:60,eventScope:e,...(deadlineDay===undefined?{}:{deadlineDay})});
const analysis=(e:EventScope,topic="آزمون مصنوعی تأییدشده"):StudyRequest=>({subject:"تحلیل آزمون",topic,maxTests:0,studyMinutes:180,examAnalysis:true,eventScope:e});
const setup=(capacity=420)=>{const p=blank("پرونده مصنوعی","12 تجربی","مشاور مصنوعی");p.startDate=asOf;p.weeksCount=1;p.morningStart="07:00";p.eveningStart="14:00";p.parts=p.parts.slice(0,8);p.days=Object.fromEntries(Array.from({length:7},(_,d)=>[d,{start:"07:00",limit:8,gap:10,capacity}]));p.cells={};p.busy=[];p.blocked=[];return p;};
const scope=(kind:StudyScope["kind"],day:number,part?:number):StudyScope=>({kind,day,...(part===undefined?{}:{part})});
const linkedExam=(p:Plan,d:number,e?:EventScope)=>{p.cells[d+"_0"]=cell.parse({subject:"آزمون",topic:"امتحان مصنوعی",duration:180,categoryId:"exam_time",locked:true,...(e?{eventScope:e}:{})});return p};
const rawClock=(p:Plan,d:number,part:number)=>{let current=Number(p.days?.[d]?.start.slice(0,2)||7)*60+Number(p.days?.[d]?.start.slice(3)||0);for(let n=0;n<=part;n++){const c=p.cells[d+"_"+n],dur=c?.duration??p.parts[n].duration;let start=c?.fixed?Number(c.fixed.slice(0,2))*60+Number(c.fixed.slice(3)):current;if(n===part)return {start,end:start+dur};current=Math.max(current,start+dur+(p.days?.[d]?.gap??p.breakMinutes));}throw Error("invalid slot")};
type F={id:string;description:string;p:Plan;requests:StudyRequest[];scope:StudyScope;expect:"add"|"none"|"reject";day?:number;minClock?:number;maxDay?:number;noNewTests?:boolean;manualEdit?:boolean};
const e=event(),known=event("1405/10/6","12:00"),sp={...event("۱۴۰۵/۱۰/۱۱"),provider:"kanoon",kind:"special-school-mcq",source:literalSpecialURL} as EventScope;
const fixtures:F[]=[
{id:"E01",description:"Confirmed school event prep strictly before event day",p:setup(),requests:[prep(e)],scope:scope("week",0),expect:"add",maxDay:0},
{id:"E02",description:"Same-day prep is not allowed",p:setup(),requests:[prep(e)],scope:scope("day",1),expect:"none"},
{id:"E03",description:"Earlier explicit deadline wins over confirmed event day",p:setup(),requests:[prep(event("1405/10/8"),0)],scope:scope("week",0),expect:"add",maxDay:0},
{id:"E04",description:"Past event prep has no feasible day",p:setup(),requests:[prep(event("1405/10/4"))],scope:scope("week",0),expect:"none"},
{id:"E05",description:"Analysis before event prohibited",p:setup(),requests:[analysis(e)],scope:scope("day",0),expect:"none"},
{id:"E06",description:"Unknown own end means next day analysis",p:setup(),requests:[analysis(e)],scope:scope("week",0),expect:"add",day:2},
{id:"E07",description:"Known own end allows same-day analysis only after 12:00",p:setup(),requests:[analysis(known)],scope:scope("week",0),expect:"add",day:1,minClock:720},
{id:"E08",description:"Late known end cannot fit full analysis on event day",p:setup(),requests:[analysis(event("1405/10/6","23:00"))],scope:scope("week",0),expect:"add",day:2},
{id:"E09",description:"Matching linked exam supplies own end, preserves exam",p:linkedExam(setup(),1,e),requests:[analysis(e)],scope:scope("day",1),expect:"add",day:1,minClock:600},
{id:"E10",description:"Unknown own end cannot borrow unrelated exam",p:linkedExam(setup(),1),requests:[analysis(e)],scope:scope("day",1),expect:"none"},
{id:"E11",description:"Two confirmed same-day events, one end unknown, no same-day analysis",p:setup(),requests:[analysis(known),analysis(event("1405/10/6",undefined,"آزمون دیگر"),"آزمون دوم")],scope:scope("day",1),expect:"none"},
{id:"E12",description:"Exact special Kanoon confirmed source/date accepted",p:setup(),requests:[prep(sp)],scope:scope("week",0),expect:"add",maxDay:5},
{id:"E13",description:"Wrong special Kanoon date rejected",p:setup(),requests:[prep({...sp,date:"1405/10/12"})],scope:scope("week",0),expect:"reject"},
{id:"E14",description:"Unconfirmed attendance rejected",p:setup(),requests:[prep({...e,enrollmentConfirmed:false} as unknown as EventScope)],scope:scope("week",0),expect:"reject"},
{id:"E15",description:"Unconfirmed topic scope rejected",p:setup(),requests:[prep({...e,topicScopeConfirmed:false} as unknown as EventScope)],scope:scope("week",0),expect:"reject"},
{id:"E16",description:"Special competition wrong source rejected",p:setup(),requests:[prep({...sp,source:"منبع نامعتبر مصنوعی"})],scope:scope("week",0),expect:"reject"},
{id:"E17",description:"Wrong provider-kind rejected",p:setup(),requests:[prep({...e,provider:"maz",kind:"school"})],scope:scope("week",0),expect:"reject"},
{id:"E18",description:"Confirmed event day no newly scheduled test, metadata retained then invalidated by edit",p:setup(),requests:[analysis(event("1405/10/6","10:00")),{subject:"فیزیک",topic:"مبحث مصنوعی دیگر",studyMinutes:0,maxTests:30}],scope:scope("day",1),expect:"add",day:1,minClock:600,noNewTests:true,manualEdit:true},
{id:"E19",description:"Invalid Jalali month rejected before using deadline",p:setup(),requests:[prep(event("1405/13/1"))],scope:scope("week",0),expect:"reject"},
{id:"E20",description:"No topics supplied must not create inferred subject activities",p:setup(),requests:[],scope:scope("week",0),expect:"reject"},
{id:"E22",description:"Persisted confirmed prep event must suppress tests on event date even in subsequent no-event request",p:(()=>{const p=setup();p.cells["0_0"]=cell.parse({subject:"زیست",topic:"پیش‌آمادگی مصنوعی",duration:60,categoryId:"textbook",eventScope:known,locked:true});return p})(),requests:[{subject:"فیزیک",topic:"فعالیت بعدی بدون متادیتا",maxTests:30,studyMinutes:0}],scope:scope("day",1),expect:"none"},
{id:"E23",description:"Persisted explicit exam_time control suppresses tests on event date",p:linkedExam(setup(),1,known),requests:[{subject:"فیزیک",topic:"فعالیت بعدی بدون متادیتا",maxTests:30,studyMinutes:0}],scope:scope("day",1),expect:"none"},
{id:"E24",description:"Two distinct known same-day events must retain identity; analysis after later end",p:setup(720),requests:[analysis(event("1405/10/6","09:00","آزمون الف"),"تحلیل الف"),analysis(event("1405/10/6","12:00","آزمون ب"),"تحلیل ب")],scope:scope("day",1),expect:"add",day:1,minClock:720},
{id:"E25",description:"Persisted prep registration with unknown end blocks same-day new tasks without explicit performed exam",p:(()=>{const p=setup();p.cells["0_0"]=cell.parse({subject:"زیست",topic:"پیش‌آمادگی مصنوعی",duration:60,categoryId:"textbook",eventScope:e,locked:true});return p})(),requests:[{subject:"فیزیک",topic:"فعالیت بعدی بدون متادیتا",maxTests:30,studyMinutes:0}],scope:scope("day",1),expect:"none"}
];
const same=(a:any,b:any)=>JSON.stringify(a)===JSON.stringify(b);const sha=(v:any)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
await mkdir(out,{recursive:true});await writeFile(resolve(out,"event-fixture-manifest.json"),JSON.stringify({product:expected,qa,fixtures:fixtures.map(f=>({id:f.id,sha:sha(f),description:f.description,expect:f.expect}))},null,2));
const rows:any[]=[];
for(const f of fixtures){const before=structuredClone(f.p);let result:any=null,error:string|null=null;try{result=studyDraft(f.p,f.requests,f.scope,"strong",0,{asOf,mode:"hybrid"})}catch(e){error=e instanceof Error?e.message:String(e)}
 const checks:{rule:string;ok:boolean;detail:string}[]=[];const ck=(rule:string,ok:boolean,detail:string)=>checks.push({rule,ok,detail});
 ck("input-preserved",same(f.p,before),"Original untouched");
 if(f.expect==="reject"){ck("reject-invalid",!!error,error||"unexpected acceptance");}
 else if(error||!result){ck("engine-result",false,error||"missing draft");}
 else{
  const p=result.plan as Plan,added=Object.keys(p.cells).filter(k=>!before.cells[k]);
  ck("preserve-existing",Object.keys(before.cells).every(k=>same(before.cells[k],p.cells[k])),"Existing unchanged");
  ck("expected-placement",f.expect==="add"?added.length>0:added.length===0&&result.unplaced.length>0,added.length+" new cells");
  for(const key of added){const [day,part]=key.split("_").map(Number),c=p.cells[key],t=rawClock(p,day,part);const r=f.requests.find(r=>r.subject===c.subject&&r.topic===c.topic);ck("explicit-origin",!!r,key);
    if(f.day!==undefined)ck("exact-day",day===f.day,key+" expected day "+f.day);
    if(f.maxDay!==undefined)ck("latest-day",day<=f.maxDay,key);
    if(f.minClock!==undefined)ck("clock-limit",t.start>=f.minClock,key+" "+t.start);
    if(r?.eventScope){ck("event-ref-preserved",same(c.eventScope,r.eventScope),key);const target=dayN(r.eventScope.date);ck("relative-date",r.examAnalysis?day>=target:day<target,key+" event day "+target);}
    if(c.categoryId==="exam_analysis")ck("full-analysis",c.duration!>=180&&Number(c.testCount||0)===0,key);
    if(f.noNewTests)ck("no-test-on-event-day",Number(c.testCount||0)===0,key);
  }
  if(f.manualEdit&&added.length){const edit=structuredClone(p);edit.cells[added[0]].topic+=" · edited";stripStalePolicyMetadata(p,edit);ck("stale-event-stripped",edit.cells[added[0]].eventScope===undefined,"Manual semantic edit invalidates confirmation");}
 }
 rows.push({id:f.id,input:f,expected:f.expect,result,error,checks,pass:checks.every(x=>x.ok)});}
 // Evidence must retain exact event identity. Synthetic comparison of same topic
 // and source but different registered event; mismatch isn't historical weakness.
 const hp=setup();hp.startDate={year:1405,month:9,day:28};hp.cells["6_0"]=cell.parse({subject:"زیست",topic:"مبحث مصنوعی تأییدشده",source:"منبع مصنوعی مشخص",duration:60,categoryId:"textbook",eventScope:e});
 const histReq={...prep(e),source:"منبع مصنوعی مشخص"},other={...histReq,eventScope:event("1405/10/7")};
 const g=jalali.toGregorian(1405,10,4),d=new Date(Date.UTC(g.gy,g.gm-1,g.gd,17)).toISOString(),g2=jalali.toGregorian(1405,9,27),v=new Date(Date.UTC(g2.gy,g2.gm-1,g2.gd,12)).toISOString(),g3=jalali.toGregorian(1405,10,5),now=Date.UTC(g3.gy,g3.gm-1,g3.gd,12);
 const hints=planningHistory([histReq,other],[{_id:"fixture-event-history",at:v,plan:hp}],[{version:"fixture-event-history",key:"6_0",at:d,subject:histReq.subject,topic:histReq.topic,done:false,minutes:20,tests:0}],asOf,now);
 rows.push({id:"E21",description:"History match exact event identity only",input:{requests:[histReq,other]},result:hints,checks:[{rule:"same-event-unfinished",ok:hints[0].status==="unfinished",detail:hints[0].status},{rule:"different-event-no-match",ok:hints[1].status==="no-match",detail:hints[1].status}],pass:hints[0].status==="unfinished"&&hints[1].status==="no-match"});
const summary={productCommit:expected,qaCommit:qa,synthetic:true,total:rows.length,passed:rows.filter(r=>r.pass).length,failed:rows.filter(r=>!r.pass).map(r=>({id:r.id,checks:r.checks.filter((c:any)=>!c.ok)})),note:"Additional event-specific engine cases; not counted in either 600 cohort; no HTTP/browser claims. Route verified separately."};
await writeFile(resolve(out,"event-cases.json"),JSON.stringify({summary,cases:rows},null,2));await writeFile(resolve(out,"event-summary.json"),JSON.stringify(summary,null,2));console.log("EVENT BENCHMARK SUMMARY",JSON.stringify(summary));if(summary.failed.length)process.exitCode=1;