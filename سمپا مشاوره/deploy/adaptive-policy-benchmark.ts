import {writeFileSync,mkdirSync} from "node:fs";
import {createHash} from "node:crypto";
import {performance} from "node:perf_hooks";
import {newWeek,cell,serial} from "../plan";
import {adaptivePlan} from "../saie/adaptive";
import {library} from "../saie/library";
import {availableExams} from "../saie/studyPack";
import {validateStrategicBatch,type StrategicPlanningInput} from "../saie/strategicPlanning";
const sha=(x:unknown)=>createHash("sha256").update(JSON.stringify(x)).digest("hex");
const norm=(s:string)=>s.replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c_-]/g,"").replace(/[۰-۹٠-٩0-9]+$/,"");
const band={weak:[40,75],average:[75,120],strong:[120,200]} as const;
const rates=(s:string)=>{const a=norm(s);return a.startsWith("زیست")?[45,120,150]:a.startsWith("فیزیک")?[30,90,120]:a.startsWith("شیمی")?[35,120,150]:a.startsWith("ریاضی")&&!a.startsWith("ریاضیوآمار")?[30,120,150]:null};
const clock=(s:string)=>{const [h,m]=s.split(":").map(Number);return h*60+m};
const num=(n:unknown)=>Number(String(n??"").replace(/[۰-۹]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".indexOf(c))).match(/\d+/)?.[0]??0);
const rows=(p:any)=>{const r:any[]=[];for(let day=0;day<p.weeksCount*7;day++){if(p.blocked.includes(day))continue;const d=p.days?.[day];let cursor=clock(d?.start??p.morningStart);for(let part=0;part<Math.min(p.parts.length,d?.limit??14);part++){
 const key=day+"_"+part,c=p.cells[key],duration=c?.duration??p.parts[part].duration;
 if(c?.floating)continue;if(!d&&part===5)cursor=Math.max(cursor,clock(p.eveningStart));const start=c?.fixed?clock(c.fixed):cursor,end=start+duration;cursor=Math.max(cursor,end+(d?.gap??p.breakMinutes));
 if(c&&(c.subject||c.topic||c.categoryId))r.push({key,day,part,start,end,duration,tests:num(c.testCount),subject:c.subject,category:c.categoryId});
 }}return r};
const fixture=(kind:"week"|"day"|"part",i:number)=>{
 const grades=[10,11,12] as const,fields=["experimental","math","humanities"] as const,levels=["weak","average","strong"] as const,goals=["konkur","finals","balanced"] as const;
 let grade=grades[i%3],field=fields[Math.floor(i/3)%3],level=levels[Math.floor(i/9)%3],goal=goals[Math.floor(i/27)%3];
 let capacity=kind==="part"?[15,16,30,60,90,120,150,180,240][i%9]:[330,420,480,540,600,720][i%6];
 let scenario="ordinary",text="",day=kind==="week"?0:i%7,part=0;
 let requestCount:number|undefined,volumeWitness=false;
 const canonical=kind==="part"&&i<40;
 if(canonical){grade=grades[Math.floor(i/4)%3];field="experimental";goal="konkur";const n=i%4;requestCount=[45,30,35,30][n];capacity=[150,120,150,150][n];text=requestCount+" تست";scenario="canonical-part";}
 if(kind!=="part"&&i<24){grade=12;field="experimental";goal="konkur";level=levels[i%3];capacity=level==="weak"?330:level==="average"?540:720;volumeWitness=true;scenario="volume-witness";}
 if(i>=160&&i<180){capacity=[15,30,60,90,120][i%5];scenario="low-capacity";}
 if(i>=180){scenario="unavailable";}
 const plan=newWeek();plan.startDate={year:1405,month:10,day:5};
 if(scenario==="unavailable")plan.blocked=kind==="week"?[0,1,2,3,4,5,6]:[day];
 const blocks=kind!=="part"&&scenario==="ordinary"&&i%7===0;
 if(blocks){plan.parts=Array.from({length:8},(_,j)=>({id:"p"+j,duration:30}));plan.cells[day+"_0"]=cell.parse({locked:true,subject:"فعالیت ثبت‌شده",topic:"مرور مستقل",categoryId:"textbook",duration:30});}
 const busy=kind!=="part"&&scenario==="ordinary"&&i%5===0;
 if(busy)plan.busy=[{day,start:"09:00",end:"11:00"}];
 let picks:any[]=[];
 const books=library.filter(b=>b.grade===grade&&b.fields.includes(field));
 if(canonical){const prefix=["زیست","فیزیک","شیمی","ریاضی"][i%4];const b=books.find(b=>b.subject.startsWith(prefix));if(!b)throw Error("fixture missing canonical course");picks=[{bookId:b.id,subject:b.subject,unit:b.units[0],origin:"انتخاب مشاور آزمایشی"}];}
 else if(volumeWitness){for(const prefix of ["زیست","فیزیک","شیمی","ریاضی"]){const b=books.find(b=>b.subject.startsWith(prefix));if(!b)throw Error("fixture missing witness course");for(const unit of b.units.slice(0,2))picks.push({bookId:b.id,subject:b.subject,unit,origin:"انتخاب مشاور آزمایشی"});}}
 else if(i%3===0){for(const b of books.filter(b=>!["زبان خارجی","دین و زندگی","فارسی","عربی"].some(x=>b.subject.startsWith(x))).slice(0,kind==="week"?6:kind==="day"?4:1))for(const unit of b.units.slice(0,kind==="week"?2:1))picks.push({bookId:b.id,subject:b.subject,unit,origin:"انتخاب مشاور آزمایشی"});}
 const availability=kind!=="part"&&i%8===0&&scenario==="ordinary"?[{day,windows:[{start:720,end:1260}]}]:undefined;
 const opts:any={text,weak:[],picks,restricted:!!picks.length,recovery:scenario==="ordinary"&&i%17===0};
 if(kind==="week"&&scenario==="ordinary"&&i%11===0&&goal!=="finals")opts.text="دوشنبه فقط مطالعه";
 if(kind==="week"&&scenario==="ordinary"&&i%13===0){const e=availableExams(grade,field,"maz",serial(plan.startDate))[0];if(e){opts.target=e;opts.examAnalysis=true;opts.examAnalysisStart=840;}}
 const input:StrategicPlanningInput={plan,scope:{kind,day,part},fromDay:0,profile:{grade,field,level,goal},dailyCapacityMinutes:capacity,weeklyCapacityHours:scenario==="ordinary"&&kind==="week"&&i%9===0?18:0,topics:[],availability};
 return {id:kind+"-"+String(i).padStart(3,"0"),scenario,requestCount,volumeWitness,input,opts};
};
const fixtures=(["week","day","part"] as const).flatMap(k=>Array.from({length:200},(_,i)=>fixture(k,i)));
const out=process.env.BENCHMARK_OUT||"build/saie-policy-benchmark";mkdirSync(out,{recursive:true});
writeFileSync(out+"/fixtures.json",JSON.stringify({product:process.env.PRODUCT_SHA,manifest:fixtures.map(f=>({id:f.id,inputHash:sha(f)})),fixtures}));
const cases:any[]=[];
for(const f of fixtures){const fixtureHash=sha(f),before=structuredClone(f.input),checks:string[]=[],bad:string[]=[],quality:string[]=[];const check=(condition:boolean,label:string)=>{checks.push(label);if(!condition)bad.push(label)};let result:any=null,error:string|undefined,elapsed=0;
 try{const t=performance.now();const run=adaptivePlan(f.input,f.opts);elapsed=performance.now()-t;result=run.result;const p=result.plan,all=rows(p),old=rows(before.plan),oldKeys=new Set(Object.keys(before.plan.cells)),added=all.filter(r=>!oldKeys.has(r.key));const evidence=new Map(result.items.map((item:any,j:number)=>[item.key,result.evidence[j]]));
 check(sha(before)===sha(f.input)&&fixtureHash===sha(f),"input-immutable");check(Object.entries(before.plan.cells).every(([k,c])=>JSON.stringify(p.cells[k])===JSON.stringify(c)),"existing-unchanged");check(old.every(r=>all.some(a=>a.key===r.key&&a.start===r.start&&a.end===r.end)),"existing-clock-unchanged");
 check(added.length===result.items.length&&new Set(result.items.map((x:any)=>x.key)).size===result.items.length,"unique-additions");
 const dscope=before.scope;
 for(const r of added){const e:any=evidence.get(r.key),label=r.key;check(dscope.kind==="week"||r.day===dscope.day&& (dscope.kind!=="part"||r.part===dscope.part),label+" scope");
 if(f.opts.restricted&&r.category!=="exam_analysis")check(f.opts.picks.some((pick:any)=>pick.subject===e?.subject&&pick.unit===e?.topic),label+" selected-source");
 check(!before.plan.blocked.includes(r.day)&&r.start>=0&&r.end<=1440&&r.duration>0,label+" clock/block");
 check(!before.plan.busy.some(b=>b.day===r.day&&r.start<clock(b.end)&&r.end>clock(b.start)),label+" class");
 const win=before.availability?.find(a=>a.day===r.day);check(!win||win.windows.some(w=>r.start>=w.start&&r.end<=w.end),label+" window");
 check(e?.effort?.source!=="estimate"||r.duration%5===0,label+" time-rounded");
 check(f.requestCount!==undefined||e?.effort?.source!=="estimate"||r.tests%5===0,label+" test-rounded");
 const rate=rates(r.subject);check(!rate||!r.tests||r.duration>=5*Math.ceil(r.tests*rate[1]/rate[0]/5),label+" minimum-total");
 check(!rate||!r.tests||e?.effort?.source!=="estimate"||r.duration>=5*Math.ceil(r.tests*rate[2]/rate[0]/5),label+" conservative-total");
 check(r.category!=="exam_analysis"||r.duration>=180,label+" analysis180");
 if(f.opts.target){const examDay=f.opts.target.day-serial(before.plan.startDate);check(r.category==="exam_analysis"?r.day>=examDay&&r.start>=840:r.day<examDay,label+" event-boundary");}
 const same=all.filter(a=>a.day===r.day&&norm(a.subject)===norm(r.subject)&&a.category!=="rest"&&a.category!=="exam_analysis");
 if(r.category!=="exam_analysis"){check(same.length<=2,label+" max-two");if(same.length===2){check((same[0].tests>0)!==(same[1].tests>0),label+" one-test-one-study");check(Array.from({length:same[1].part-same[0].part-1},(_,j)=>p.cells[same[0].day+"_"+(same[0].part+j+1)]?.categoryId==="rest").every(Boolean),label+" adjacent");}}
 }
 const daily=Array.from({length:7},(_,day)=>{const rs=all.filter(r=>r.day===day&&r.category!=="rest"),pre=old.filter(r=>r.day===day&&r.category!=="rest");const mins=rs.reduce((n,r)=>n+r.duration,0),tests=rs.reduce((n,r)=>n+r.tests,0),prior=pre.reduce((n,r)=>n+r.duration,0);check(mins<=Math.max(prior,Math.min(before.dailyCapacityMinutes,before.plan.days?.[day]?.capacity??before.dailyCapacityMinutes)),"day "+day+" cap");if(f.requestCount===undefined)check(tests<=Math.max(pre.reduce((n,r)=>n+r.tests,0),band[before.profile.level as keyof typeof band][1]),"day "+day+" ceiling");const sorted=rs.filter(r=>r.start>=0).sort((a,b)=>a.start-b.start);check(sorted.every((r,j)=>!j||r.start>=sorted[j-1].end),"day "+day+" no-overlap");return {day,minutes:mins,tests,added:added.filter(a=>a.day===day).length,newTests:added.filter(a=>a.day===day).reduce((n,r)=>n+r.tests,0)};});
 if(before.weeklyCapacityHours>0)check(daily.reduce((n,d)=>n+d.minutes,0)<=before.weeklyCapacityHours*60,"week cap");
 if(result.items.length){const replay=validateStrategicBatch(run.input,result.items);check(JSON.stringify(replay)===JSON.stringify(result.plan),"exact replay");}
 if(f.scenario==="unavailable")check(!added.length,"unavailable empty");else if(!added.length)quality.push("no-useful-draft");
 if(f.requestCount!==undefined&&added.reduce((n,r)=>n+r.tests,0)!==f.requestCount)quality.push("canonical-witness-missed");
 if(f.volumeWitness){const reached=daily.filter(d=>d.tests>=band[before.profile.level as keyof typeof band][0]).length;if(reached<(before.scope.kind==="week"?5:1))quality.push("volume-witness-missed");}
 cases.push({id:f.id,scenario:f.scenario,inputHash:sha(f),outputHash:sha(result.plan),profile:before.profile,scope:before.scope,capacity:before.dailyCapacityMinutes,result,checks,bad,quality,daily,elapsed});
 }catch(e){error=String(e);cases.push({id:f.id,scenario:f.scenario,inputHash:sha(f),error,checks,bad,quality,elapsed});}
}
const sums=cases.reduce((a,x)=>{a.checks+=x.checks.length;a.violations+=x.bad.length;a.errors+=Number(!!x.error);a.quality+=x.quality.length;return a},{checks:0,violations:0,errors:0,quality:0});
const byScope=Object.fromEntries(["week","day","part"].map(k=>{const rr=cases.filter(x=>x.id.startsWith(k));return [k,{count:rr.length,generated:rr.filter(x=>x.result?.items.length).length,quality:rr.flatMap(x=>x.quality).length,checks:rr.reduce((n,x)=>n+x.checks.length,0),tests:rr.flatMap(x=>x.daily??[]).reduce((n,d)=>n+d.newTests,0),minutes:rr.flatMap(x=>x.daily??[]).reduce((n,d)=>n+d.minutes,0),runtimeMs:rr.reduce((n,x)=>n+x.elapsed,0)}]}));
const failures=cases.filter(x=>x.bad.length||x.error||x.quality.length).map(x=>({id:x.id,error:x.error,bad:x.bad,quality:x.quality,daily:x.daily}));
const summary={product:process.env.PRODUCT_SHA,total:cases.length,manifestHash:sha(fixtures),...sums,byScope,failures};
writeFileSync(out+"/cases.json",JSON.stringify({summary,cases}));writeFileSync(out+"/summary.json",JSON.stringify(summary,null,2));
console.log("SUMMARY",JSON.stringify({...summary,failures:failures.slice(0,30)}));if(sums.violations||sums.errors||cases.length!==600)process.exitCode=1;
