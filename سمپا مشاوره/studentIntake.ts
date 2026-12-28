import type {StudyField} from "./orderServiceV2";
export const intakeGrades=["دهم","یازدهم","دوازدهم","فارغ‌التحصیل"] as const;
export type IntakeGrade=typeof intakeGrades[number];
export const intakeSubjects:Record<StudyField,readonly string[]>={
 experimental:["زیست‌شناسی","شیمی","فیزیک","ریاضی","زمین‌شناسی"],
 math:["ریاضی","فیزیک","شیمی"],
 humanities:["ریاضی و آمار","اقتصاد","علوم و فنون ادبی","عربی تخصصی","تاریخ و جغرافیا","علوم اجتماعی","فلسفه و منطق","روان‌شناسی"],
};
export const intakeDays=["شنبه","یکشنبه","دوشنبه","سه‌شنبه","چهارشنبه","پنجشنبه","جمعه"] as const;
export const intakeLevels=["ضعیف","متوسط","قوی","نامشخص"] as const;
export const intakeGoals=["کنکور","امتحانات نهایی","کنکور و نهایی"] as const;
export const intakeChallenges=["تمرکز","استمرار","مرور","تست‌زنی","تحلیل آزمون","مدیریت زمان","شروع مطالعه","موردی ندارم"] as const;
export const intakeExams=["ماز","قلم‌چی","سایر","شرکت نمی‌کنم"] as const;
export const intakeCallTimes=["صبح","ظهر","عصر","شب"] as const;
export const fieldGradeNames:Record<StudyField,string>={experimental:"تجربی",math:"ریاضی",humanities:"انسانی"};
export type StudyBlock={title:string;days:number[];start:string;end:string};
export type StudentIntake={
 firstName:string;lastName:string;goal:typeof intakeGoals[number]|"";
 levels:Record<string,typeof intakeLevels[number]>;
 actualMinutes:number|null;actualTests:number|null;
 challenges:(typeof intakeChallenges[number])[];
 capacity:(number|null)[];
 fixed:"yes"|"no"|"";blocks:StudyBlock[];
 exam:typeof intakeExams[number]|"";callTime:typeof intakeCallTimes[number]|"";notes:string;
};
export const emptyIntake=():StudentIntake=>({firstName:"",lastName:"",goal:"",levels:{},actualMinutes:null,actualTests:null,challenges:[],capacity:Array(7).fill(null),fixed:"",blocks:[],exam:"",callTime:"",notes:""});
export const intakeGradeText=(grade:IntakeGrade,field:StudyField)=>grade+" "+fieldGradeNames[field];
export function chooseChallenge(values:StudentIntake["challenges"],v:StudentIntake["challenges"][number]){
 if(values.includes(v))return values.filter(x=>x!==v);
 if(v==="موردی ندارم")return [v];
 return [...values.filter(x=>x!=="موردی ندارم"),v];
}
export const intakeStepNames=["نام و هدف","سطح دروس","عادت‌های مطالعه","زمان آزاد","محدودیت‌های ثابت","آزمون و ارتباط"] as const;
export const intakeMinutes=(v:number)=>v===0?"۰ دقیقه":[v>=60?Math.floor(v/60).toLocaleString("fa-IR")+" ساعت":"",v%60?(v%60).toLocaleString("fa-IR")+" دقیقه":""].filter(Boolean).join(" و ");
const validMinute=(v:unknown,max=1440)=>typeof v==="number"&&Number.isInteger(v)&&v>=0&&v<=max;
const timeValue=(x:string)=>/^([01]\d|2[0-3]):[0-5]\d$/.test(x)?60*Number(x.slice(0,2))+Number(x.slice(3)):NaN;
export function intakeError(d:StudentIntake,field:StudyField,step:number):string|undefined{
 if(step===0){if(!d.firstName.trim()||!d.lastName.trim()||(d.firstName.trim()+" "+d.lastName.trim()).length>80)return "نام و نام خانوادگی را کامل وارد کن.";if(!intakeGoals.includes(d.goal as any))return "هدف مشاوره را انتخاب کن.";}
 if(step===1){if(intakeSubjects[field].some(s=>!intakeLevels.includes(d.levels[s])))return "سطح همهٔ درس‌ها را مشخص کن؛ نامشخص هم قابل انتخاب است.";if(Object.keys(d.levels).some(s=>!intakeSubjects[field].includes(s)))return "دروس باید با رشتهٔ تحصیلی مطابقت داشته باشند.";}
 if(step===2){if(d.actualMinutes!==null&&!validMinute(d.actualMinutes)||d.actualTests!==null&&!validMinute(d.actualTests,500))return "مقدار مطالعه یا تست صحیح نیست.";if(d.challenges.includes("موردی ندارم")&&d.challenges.length>1)return "«موردی ندارم» با سایر چالش‌ها هم‌زمان انتخاب نمی‌شود.";}
 if(step===3&& (d.capacity.length!==7||d.capacity.some(n=>!validMinute(n)||Number(n)%5!==0)))return "زمان آزاد هر هفت روز را مشخص کن؛ صفر برای روز بدون مطالعه.";
 if(step===4){
  if(!["yes","no"].includes(d.fixed))return "مشخص کن مدرسه، کلاس یا محدودیت ثابت داری یا نه.";
  if(d.fixed==="yes"&&(!d.blocks.length||d.blocks.some(b=>!b.title.trim()||!b.days.length||!Number.isFinite(timeValue(b.start))||!Number.isFinite(timeValue(b.end))||timeValue(b.start)>=timeValue(b.end))))return "نام، روزها و بازهٔ زمانی همهٔ محدودیت‌ها را کامل کن.";
  if(d.fixed==="no"&&d.blocks.length)return "محدودیت‌های ثابت را حذف کن یا گزینهٔ «دارم» را انتخاب کن.";
  if(d.fixed==="yes"&&d.blocks.some((b,i)=>d.blocks.slice(i+1).some(x=>b.days.some(day=>x.days.includes(day))&&timeValue(b.start)<timeValue(x.end)&&timeValue(x.start)<timeValue(b.end))))return "بازه‌های ثابت در یک روز با هم هم‌پوشانی دارند.";
  if(d.fixed==="yes"&&d.capacity.some((n,day)=>Number(n)+d.blocks.filter(b=>b.days.includes(day)).reduce((sum,b)=>sum+timeValue(b.end)-timeValue(b.start),0)>1440))return "زمان آزاد و محدودیت‌های ثابت نباید از ۲۴ ساعت روز بیشتر شوند.";
 }
 if(step===5&&!intakeExams.includes(d.exam as any))return "آزمون آزمایشی را مشخص کن.";
}
export function intakeProjection(d:StudentIntake,field:StudyField,grade:IntakeGrade){
 const total=d.capacity.reduce<number>((n,v)=>n+(v??0),0),rating={"ضعیف":"نیاز به تمرین","متوسط":"متوسط","قوی":"مسلط","نامشخص":""} as const;
 const levels=Object.fromEntries(intakeSubjects[field].map(s=>[s,d.levels[s]]));
 // Preserve explicit self-rating by subject. Do not invent an overall learner level.
 const studyCapacity=Object.fromEntries(intakeDays.map((day,i)=>[day,d.capacity[i]]));
 const availability=intakeDays.map((day,i)=>day+": "+intakeMinutes(d.capacity[i]??0)).join("، ")+(d.fixed==="yes"?"؛ محدودیت‌ها: "+d.blocks.map(b=>b.title+" ("+b.days.map(i=>intakeDays[i]).join("، ")+"، "+b.start+" تا "+b.end+")").join("، "):"؛ محدودیت ثابت ندارد");
 const normalized={...d,actualTests:d.goal==="امتحانات نهایی"?null:d.actualTests,levels,firstName:d.firstName.trim(),lastName:d.lastName.trim()};
 return {name:normalized.firstName+" "+normalized.lastName,grade:intakeGradeText(grade,field),goal:d.goal,weekly:total/60,dailyMinutes:Math.round(total/7),subjects:intakeSubjects[field].map(subject=>({subject,rating:rating[levels[subject]],strong:"",weak:""})),availability,exams:d.exam,studyCapacity,intake:normalized,consent:true};
}
