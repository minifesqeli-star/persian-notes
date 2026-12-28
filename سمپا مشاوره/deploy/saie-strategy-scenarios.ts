/** Export ONLY synthetic scenario reports. Invoked explicitly by QA. */
import assert from "node:assert/strict";
import {mkdir,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
import {newWeek,cell,serial,when,type Plan} from "../plan";
import {buildStrategicPlan,type StrategicProfile,type StrategicTopic,type StrategicPlanningInput} from "../saie/strategicPlanning";
const out=resolve(process.argv[2]||"build/saie-strategy-scenarios");
await mkdir(out,{recursive:true});
const source={kind:"verified" as const,ref:"synthetic QA only",version:"synthetic-v1"};
function sample(profile:StrategicProfile,options:{capacity?:number;weekly?:number;lowAdherence?:boolean;examProvider?:string;missingEffort?:boolean}={}){
 const p:Plan=newWeek("نمونه مصنوعی","پایه مصنوعی","مشاور نمونه");
 p.startDate={year:1405,month:10,day:5}; // fixed synthetic QA calendar
 p.parts=[{id:"synthetic-a",duration:30},{id:"synthetic-b",duration:30},{id:"synthetic-c",duration:30}];
 p.morningStart="08:00";p.breakMinutes=10;p.blocked=[2];
 p.cells["0_0"]=cell.parse({subject:"درس نمونه",topic:"فعالیت قفل",locked:true,duration:30,categoryId:"textbook"});
 const now=serial(p.startDate);
 const grade=profile.grade==="graduate"?12:profile.grade;
 const topic=(id:string,part:Partial<StrategicTopic>):StrategicTopic=>({id,topicId:"synthetic:"+id,subject:"درس مصنوعی",topic:"مبحث مصنوعی "+id,grade,field:profile.field,source,action:"review",effort:{minutes:30,tests:0,source:"verified"},required:[],...part});
 const topics=[
  topic("konkur",{action:"test",effort:{minutes:30,tests:10,source:"verified"},goalTags:["konkur"],deadlineDay:now+5,deadlineSource:"synthetic last study day"}),
  topic("finals",{action:"written",goalTags:["finals"],deadlineDay:now+5,deadlineSource:"synthetic last study day"}),
  topic("review",{lastReviewDay:now-5,reviewSource:"synthetic reviewed date"}),
  topic("catchup",{action:"catchup",required:["synthetic-reviewed"]}),
  topic("unknown-effort",{effort:undefined}),
  topic("prerequisite-missing",{required:["synthetic-unreviewed"]}),
 ];
 if(options.examProvider)topics[0].exam={errors:5,total:8,verified:true,source:"synthetic "+options.examProvider+" observed item fixture"};
 if(options.missingEffort)for(const t of topics)t.effort=undefined;
 const input:StrategicPlanningInput={plan:p,scope:{kind:"week",day:0,part:0},fromDay:0,dailyCapacityMinutes:options.capacity??100,weeklyCapacityHours:options.weekly??8,profile,topics,mastery:[{topicId:"synthetic-reviewed",source:"synthetic coach review",reviewed:true}],...(options.lowAdherence?{adaptation:{sample:6,plannedMinutes:180,actualMinutes:60,completed:2,source:"synthetic report pairs"}}:{})};
 const r=buildStrategicPlan(input);
 assert.equal(r.mode,"local");
 return {profile,mode:r.mode,policy:r.version,capacity:{daily:input.dailyCapacityMinutes,weeklyHours:input.weeklyCapacityHours},minutesAdded:r.outcomes.reduce((s,x)=>s+x.minutes,0),testsAdded:r.outcomes.reduce((s,x)=>s+x.tests,0),scheduled:r.items.map((item,k)=>({key:item.key,day:when(p.startDate,Number(item.key.split("_")[0])).caption,subject:r.evidence[k].subject,activity:r.evidence[k].action,topic:r.evidence[k].topic,minutes:r.outcomes[k].minutes,tests:r.outcomes[k].tests,criterion:r.outcomes[k].criterion})),deferred:r.unplaced.map(x=>({id:x.id,code:x.code,reason:x.reason})),ranked:r.priorities.map(x=>({id:x.id,score:x.score,reasons:x.reasons.map(y=>({code:y.code,points:y.points}))})),daily:r.capacity,adaptation:r.adaptation,search:r.search,warnings:r.warnings};
}
const matrix=[];
for(const grade of [10,11,12] as const)for(const field of ["experimental","math","humanities"] as const)for(const level of ["weak","average","strong"] as const)for(const goal of ["konkur","finals"] as const){
 const data=sample({grade,field,level,goal});assert.equal(data.scheduled.length,4);assert.equal(data.deferred.length,2);matrix.push(data);
}
assert.equal(matrix.length,54);
const examples=[
 {label:"ضعیف؛ جبران و گزارش‌های محدود",...sample({grade:10,field:"experimental",level:"weak",goal:"konkur"},{lowAdherence:true,weekly:3})},
 {label:"قوی؛ هدف رقابتی و نمونه آزمون",...sample({grade:12,field:"math",level:"strong",goal:"konkur",competitiveTarget:true},{examProvider:"provider-example"})},
 {label:"هدف امتحان نهایی؛ تمرین تشریحی",...sample({grade:11,field:"humanities",level:"average",goal:"finals"})},
 {label:"فارغ‌التحصیل؛ ظرفیت محدود",...sample({grade:"graduate",field:"experimental",level:"average",goal:"balanced"},{capacity:30,weekly:1})},
 {label:"زمان مطالعه نامشخص؛ بدون پیشنهاد جعلی",...sample({grade:12,field:"experimental",level:"unknown",goal:"balanced"},{capacity:0,weekly:0,missingEffort:true})},
];
await writeFile(resolve(out,"synthetic-cases.json"),JSON.stringify({label:"SYNTHETIC ONLY; not curriculum or educational validation",matrix,examples},null,2));
const rows=examples.map(x=>"| "+x.label+" | "+x.minutesAdded+" | "+x.testsAdded+" | "+x.scheduled.length+" | "+x.deferred.length+" | "+x.capacity.daily+" / "+x.capacity.weeklyHours+" |");
const md=["# خروجی واقعی موتور محلی روی دادهٔ مصنوعی", "", "این جدول از اجرای کد تولید شده است. اعتبار آموزشی یا تطبیق کتاب واقعی را ثابت نمی‌کند.", "", "۵۴ حالت پایه: "+matrix.length+" مورد اجرا شد؛ همه چهار فعالیت معتبر و دو فعالیت با دلیل تأییدنشده داشتند.", "", "| سناریو | دقیقه افزوده | تست افزوده | پارت | تعویق | سقف روز دقیقه / هفته ساعت |","|---|---:|---:|---:|---:|---|",...rows,"",...examples.flatMap(x=>["## "+x.label,"",...x.scheduled.map(a=>"- "+a.day+"، "+a.key+"، "+a.activity+": "+a.minutes+" دقیقه، "+a.tests+" تست؛ "+a.criterion),...x.deferred.map(d=>"- جای‌نگرفته: "+d.id+"؛ "+d.reason),""])].join("\n");
await writeFile(resolve(out,"examples.fa.md"),md);
console.log("SAIE synthetic scenario export",matrix.length,"matrix cases",examples.map(x=>({label:x.label,added:x.minutesAdded,tests:x.testsAdded,placed:x.scheduled.length,deferred:x.deferred.length})));
