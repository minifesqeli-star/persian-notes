import { Plan, Cell, count, limit, sessions, serial, today, times, conflicts, scheduleError, parseDate } from "./plan";
import { loadDay } from "./scheduling";
import { validCoachRate, validScope, validEventScope, scopeLabel, bookMemberships, type CoachRate, type SourceScope, type EventScope } from "./studyKnowledge";

const eventIdentity=(e:EventScope)=>{try{return JSON.stringify([e.provider,e.kind,serial(parseDate(e.date)),e.source,e.version]);}catch{return "";}};
const eventEndClock=(end?:string)=>end?Number(end.slice(0,2))*60+Number(end.slice(-2)):0;
function ownEventEnd(p:Plan,d:number,e:EventScope){const slots=times(p,d);return Math.max(eventEndClock(e.end),0,...sessions(p).filter(t=>t.day===d&&t.categoryId==="exam_time"&&t.eventScope&&eventIdentity(t.eventScope)===eventIdentity(e)).map(t=>slots[t.part].end));}
// Current-version confirmed events persist across future local requests.
function activeEvents(p:Plan,extra:EventScope[]=[]){
 const stored=Object.values(p.cells).some(c=>c.eventScope)?sessions(p).flatMap(t=>t.eventScope?[t.eventScope]:[]):[];
 const groups=new Map<string,EventScope[]>();
 for(const e of [...stored,...extra]){
   try{if(!validEventScope(e))continue;}catch{continue;}
   const key=eventIdentity(e);if(!key)continue;
   groups.set(key,[...(groups.get(key)??[]),e]);
 }
 return [...groups.values()].map(group=>{
   const ends=[...new Set(group.map(e=>e.end).filter((v):v is string=>!!v))];
   const scope={...group[0],end:ends.length===1?ends[0]:undefined};
   return {day:serial(parseDate(scope.date))-serial(p.startDate),scope};
 });
}
export type StudyLevel = "weak" | "medium" | "strong";
export const targets = { weak: [40,75], medium: [75,120], strong: [120,200] } as const;
export const rates = {
  biology: { batch:45, solving:45, min:120,max:150 },
  physics: { batch:30, solving:40, min:90,max:120 },
  chemistry: { batch:35, solving:undefined, min:120,max:150 },
  math: { batch:30, solving:undefined, min:120,max:150 },
} as const;
export const roundFive = (n: number) => 5*Math.ceil(n/5);
const normalize = (s: string) => s.replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c_-]/g,"").toLowerCase();
export function subjectKey(s: string) {
  const n=normalize(s);
  if (/^(زیست|biology)/.test(n)) return "biology";
  if (/^(فیزیک|physics)/.test(n)) return "physics";
  if (/^(شیمی|chemistry)/.test(n)) return "chemistry";
  if (/^ریاضیوآمار/.test(n)) return "math-statistics";
  if (/^حسابان/.test(n)) return "calculus";
  if (/^هندسه/.test(n)) return "geometry";
  if (/^(گسسته|ریاضیاتگسسته)/.test(n)) return "discrete";
  if (/^آمار/.test(n)) return "statistics";
  if (/^(ریاضی|math)/.test(n)) return "math";
  return n;
}
export function rateFor(subject:string) {
  const key=subjectKey(subject);
  return Object.prototype.hasOwnProperty.call(rates,key) ? rates[key as keyof typeof rates] : undefined;
}
export function testMinutes(subject:string, n:number, conservative=true,custom?:CoachRate) {
  const rate=rateFor(subject);
  return rate ? roundFive(n*(conservative ? rate.max : rate.min)/rate.batch) : custom&&validCoachRate(custom)?roundFive(n*custom.minutesPer5/5):undefined;
}
export function testPart(c:Cell) {
  return count(c)>0 || ["edu_test","mastery_test","timed_test"].includes(c.categoryId);
}
export function capacityFor(p:Plan,d:number,capacity:number) {
  const n=p.days?.[d]?.capacity ?? capacity;
  return Number.isFinite(n) && n>0 && n<=1440 ? n : 0;
}
export function isPast(p:Plan,d:number,asOf=today()) {
  return serial(p.startDate)+d<serial(asOf);
}
const hasGoals=(p:Plan,d:number)=>!!p.goals?.[d]?.some(g=>g.text.trim());
export function examDay(p:Plan,d:number) {
  return sessions(p).some(c=>c.day===d&&c.categoryId==="exam_time") ||
    p.busy.some(b=>b.day===d&&/آزمون|امتحان/.test(b.kind||""))||activeEvents(p).some(e=>e.day===d);
}
const adjacent=(p:Plan,d:number,a:number,b:number)=>b>a&&Array.from({length:b-a-1},(_,i)=>a+i+1).every(i=>p.cells[d+"_"+i]?.categoryId==="rest");
const isStudy=(c:Cell)=> !["rest","exam_time","exam_analysis"].includes(c.categoryId) && !!c.subject.trim();
export function dayTests(p:Plan,d:number) {
  return sessions(p).filter(t=>t.day===d && isStudy(t)&&t.categoryId!=="review_test").reduce((n,t)=>n+t.tests,0);
}
export function policyError(before:Plan,after:Plan,capacity:number,options:{asOf?:ReturnType<typeof today>; finalsOnly?:boolean; preserveExisting?:boolean}={}) {
  const touched=new Set<number>(), subjects=new Map<number,Set<string>>();
  const keys=new Set([...Object.keys(before.cells),...Object.keys(after.cells)]);
  for(const key of keys){
    const a=before.cells[key],b=after.cells[key];
    if(JSON.stringify(a)===JSON.stringify(b)) continue;
    const [day,part]=key.split("_").map(Number);
    if(day<0||day>=after.weeksCount*7||part>=limit(after,day)||after.blocked.includes(day)||isPast(after,day,options.asOf??today()))
      return "روز یا پارت برای پیشنهاد قابل استفاده نیست.";
    if(a&&(a.locked||a.chain||a.reviewOf||a.priority==="ضروری"||["rest","exam_time","exam_analysis"].includes(a.categoryId)||options.preserveExisting)) return "پارت محفوظ است.";
    touched.add(day);
    const set=subjects.get(day)??new Set<string>();
    for(const c of [a,b]) if(c&&isStudy(c)) set.add(subjectKey(c.subject));
    subjects.set(day,set);
    if(!b)continue;
    if(b.eventScope){
      if(!validEventScope(b.eventScope))return "تاریخ، شرکت دانش‌آموز و دامنه آزمون باید صریحاً تایید شوند.";
      try{const event=serial(parseDate(b.eventScope.date))-serial(after.startDate);if(b.categoryId==="exam_analysis"?day<event:day>=event)return "زمان فعالیت با تاریخ آزمون هدف سازگار نیست.";}catch{return "تاریخ آزمون معتبر نیست.";}
    }
    if(b.scopeSource&&(!validScope(b.scopeSource)||b.source!==scopeLabel(b.scopeSource)||!bookMemberships.some(x=>x.bookCode===b.scopeSource!.bookCode&&subjectKey(x.subject)===subjectKey(b.subject))))return "منبع و چاپ منتخب در فهرست موقت تأییدشده نیست.";
    if(b.coachRate&&(!validCoachRate(b.coachRate)||!!rateFor(b.subject)))return "نرخ اختصاصی فقط برای درس فاقد نرخ مرجع و با تایید مشاور مجاز است.";
    const duration=b.duration??after.parts[part].duration;
    const n=count(b);
    if(duration%5!==0 || n%5!==0 || (!Number.isInteger(n))) return "زمان و تعداد تست باید مضرب ۵ باشند.";
    if(n>0 && ["textbook","video","handout","review_book","exam_analysis","rest","exam_time"].includes(b.categoryId)) return "فعالیت غیرتستی نباید تعداد تست داشته باشد.";
    if(b.categoryId==="exam_analysis" && duration<180) return "تحلیل کامل آزمون حداقل ۱۸۰ دقیقه است.";
    if(isStudy(b)&&testPart(b)){
      if(n<=0) return "تعداد تست معتبر لازم است.";
      if(options.finalsOnly||examDay(after,day)) return "در روز آزمون یا نهایی فقط مرور، آموزش یا تحلیل برنامه‌ریزی شود.";
      const min=testMinutes(b.subject,n,false,b.coachRate);
      if(min===undefined) return "برای این درس نرخ تست تأییدشده نداریم.";
      if(duration<min) return "زمان حل و تحلیل تست کافی نیست.";
    }
  }
  for(const d of touched){
    const cap=capacityFor(after,d,capacity);
    if(!cap) return "ابتدا ظرفیت مطالعه روز را مشخص کن.";
    if(hasGoals(after,d))return "ابتدا اهداف متنی روز را به پارت تبدیل کن؛ زمان آنها نامشخص است.";
    if(loadDay(after,d)>cap) return "ظرفیت مطالعه روز کافی نیست.";
    for(const subject of subjects.get(d)??[]){
      const all=sessions(after).filter(c=>c.day===d&&isStudy(c)&&subjectKey(c.subject)===subject);
      if(all.length>2||all.filter(testPart).length>1||all.filter(c=>!testPart(c)).length>1)
        return "در هر روز حداکثر دو پارت هر درس؛ یک آموزشی/مرور و یک تست.";
      if(all.length===2 && (!adjacent(after,d,all[0].part,all[1].part)||testPart(all[0])))
        return "پارت‌های یک درس باید پشت‌سرهم و ابتدا آموزش یا مرور باشند.";
    }
    const aTimes=times(before,d), bTimes=times(after,d);
    for(const t of sessions(before).filter(t=>t.day===d)){
      const retained=after.cells[t.key];
      if(!retained||t.floating)continue;
      if(options.preserveExisting||t.locked||t.chain||t.reviewOf||t.priority==="ضروری"||["rest","exam_time","exam_analysis"].includes(t.categoryId)){
        if(aTimes[t.part].start!==bTimes[t.part].start||aTimes[t.part].end!==bTimes[t.part].end)
          return "زمان پارت محفوظ نباید جابه‌جا شود.";
      }
    }
  }
  // Do not block unrelated historical days. Only newly touched days must be feasible.
  for(const d of touched){
    const slots=times(after,d);
    const entries=sessions(after).filter(t=>t.day===d);
    const confirmed=activeEvents(after).filter(e=>e.day===d);
    const confirmedEnds=confirmed.map(e=>ownEventEnd(after,d,e.scope));
    for(const t of entries)
      if(slots[t.part].end>1440||conflicts(after,d,t.part))return "پارت با زمان‌بندی یا کلاس تداخل دارد.";
    const gap=after.days?.[d]?.gap??after.breakMinutes;
    for(const t of entries){
      if(JSON.stringify(before.cells[t.key])===JSON.stringify(after.cells[t.key]))continue;
      if(confirmed.length&&(confirmedEnds.some(e=>!e)||slots[t.part].start<Math.max(0,...confirmedEnds)))return "فعالیت جدید باید بعد از پایان همه آزمون‌های تاییدشده باشد.";
      if(slots[t.part].start<0)continue;
      if(t.categoryId==="exam_analysis"){
        const examEnd=Math.max(0,...entries.filter(c=>c.categoryId==="exam_time").map(c=>slots[c.part].end),...after.busy.filter(b=>b.day===d&&/آزمون|امتحان/.test(b.kind||"")).map(b=>Number(b.end.slice(0,2))*60+Number(b.end.slice(-2))));
        let confirmedEnd=examEnd;
        if(t.eventScope&&serial(parseDate(t.eventScope.date))===serial(after.startDate)+d){
          const ownEnd=ownEventEnd(after,d,t.eventScope);
          if(!ownEnd)return "زمان پایان همین آزمون مشخص نیست؛ تحلیل را به روز بعد موکول کن.";
          confirmedEnd=Math.max(confirmedEnd,ownEnd);
        }
        if(slots[t.part].start<confirmedEnd)return "تحلیل آزمون باید پس از پایان آزمون باشد.";
      }
      for(const other of entries){
        if(t.key===other.key||slots[other.part].start<0)continue;
        const a=slots[t.part],b=slots[other.part];
        if((a.end<=b.start&&b.start-a.end<gap)||(b.end<=a.start&&a.start-b.end<gap))return "فاصله استراحت پارت‌ها کافی نیست.";
      }
    }
    if(slots.slice(0,limit(after,d)).some(t=>t.end>1440))return "پارت‌های روز از نیمه‌شب می‌گذرند.";
  }
  if(touched.size&&times(after).some(t=>t.end>1440))return "زمان‌بندی عمومی تا بعد از نیمه‌شب ادامه دارد؛ ابتدا تنظیم برنامه را اصلاح کن.";
  return "";
}

export type StudyRequest = {subject:string;topic:string;maxTests:number;studyMinutes:number;examAnalysis?:boolean;activity?:"learning"|"review"|"written";source?:string;deadlineDay?:number;scopeSource?:SourceScope;eventScope?:EventScope;coachRate?:CoachRate;historyPriority?:number};
export type StudyScope={kind:"part"|"day"|"week";day:number;part?:number};
export function weekRange(p:Plan,day:number){
  const start=day-((serial(p.startDate)+day+2)%7);
  return {first:Math.max(0,start),end:Math.min(start+7,p.weeksCount*7)};
}
export type StudyDraft = {plan:Plan; blocking?:string; days:{day:number;tests:number;target:[number,number];capacity:number;minutes:number;reason:string}[];unplaced:{subject:string;topic:string;tests:number;minutes:number;reason:string}[];added:number};
// Conservative, coach-supplied inventory. No guessed chapters, question counts or capacity.
export function studyDraft(p:Plan,requests:StudyRequest[],scope:StudyScope,level:StudyLevel,capacity:number,options:{asOf?:ReturnType<typeof today>;finalsOnly?:boolean;mode?:"konkur"|"hybrid"|"finals";testCap?:number}={}):StudyDraft {
  if(options.testCap!==undefined&&(!Number.isInteger(options.testCap)||options.testCap<0||options.testCap>200||options.testCap%5))throw Error("سقف تست اختصاصی بین صفر تا ۲۰۰ و مضرب ۵ است.");
  if(!requests.length||requests.length>12||!targets[level])throw Error("۱ تا ۱۲ مبحث معتبر انتخاب کن.");
  const identities=new Set<string>();
  const inventory:StudyRequest[]=requests.map(r=>{
    const id=[subjectKey(r.subject),normalize(r.topic),normalize(r.source??""),r.scopeSource?JSON.stringify(r.scopeSource):""].join("|");
    if(identities.has(id))throw Error("مبحث و منبع تکراری است؛ موجودی تست را فقط یک بار وارد کن.");
    identities.add(id);
    if(!r.subject.trim()||!r.topic.trim()||!Number.isInteger(r.studyMinutes)||r.studyMinutes<0||r.studyMinutes>360||r.studyMinutes%5||
      !Number.isInteger(r.maxTests)||r.maxTests<0||r.maxTests>500||r.maxTests%5||(!r.examAnalysis&&!r.studyMinutes&&!r.maxTests)||
      (r.examAnalysis&&(r.studyMinutes<180||r.maxTests))||(r.activity==="written"&&(r.maxTests>0||options.mode==="konkur"))||(!r.examAnalysis&&r.maxTests&&!rateFor(r.subject)&&!(r.coachRate&&validCoachRate(r.coachRate))))throw Error("مبحث، دقیقه یا تعداد تست با قواعد مطالعه سازگار نیست.");
    if(r.scopeSource&&(!validScope(r.scopeSource)||!bookMemberships.some(x=>x.bookCode===r.scopeSource!.bookCode&&subjectKey(x.subject)===subjectKey(r.subject))))throw Error("چاپ یا شناسه کتاب با فهرست موقت ۱۴۰۶ همخوان نیست.");
    if(r.coachRate&&(!validCoachRate(r.coachRate)||rateFor(r.subject)))throw Error("نرخ اختصاصی معتبر نیست یا درس نرخ مرجع دارد.");
    if(r.deadlineDay!==undefined&&(!Number.isInteger(r.deadlineDay)||r.deadlineDay<0||r.deadlineDay>=p.weeksCount*7))throw Error("مهلت معتبر در بازه برنامه تعیین کن.");
    let deadlineDay=r.deadlineDay;
    if(r.eventScope){if(!validEventScope(r.eventScope))throw Error("شرکت در آزمون و دامنه منبع تایید نشده است.");const event=serial(parseDate(r.eventScope.date))-serial(p.startDate);if(!r.examAnalysis&&event-1<p.weeksCount*7)deadlineDay=Math.min(deadlineDay??99,event-1);}
    return {...r,deadlineDay,source:r.scopeSource?scopeLabel(r.scopeSource):r.source};
  }).sort((a,b)=>Number(!!b.examAnalysis)-Number(!!a.examAnalysis)||(a.deadlineDay??99)-(b.deadlineDay??99)||Number(!!b.studyMinutes)-Number(!!a.studyMinutes)||(b.historyPriority??0)-(a.historyPriority??0));
  const result={plan:structuredClone(p),days:[],unplaced:[],added:0} as StudyDraft;
  const {first,end}=scope.kind==="week"?weekRange(p,scope.day):{first:scope.day,end:scope.day+1};
  if(scope.kind==="part"&&(!Number.isInteger(scope.part)||scope.part!<0||scope.part!>=limit(p,scope.day)||p.cells[scope.day+"_"+scope.part]))throw Error("پارت آزاد و معتبر انتخاب کن.");
  if(first<0||scope.day<0||scope.day>=p.weeksCount*7||end>p.weeksCount*7||!Number.isInteger(scope.day))throw Error("روز معتبر انتخاب کن.");
  const confirmedEvents=activeEvents(p,requests.flatMap(r=>r.eventScope?[r.eventScope]:[]));
  const weekly=scope.kind==="week";
  const capGoal=options.testCap??targets[level][1];
  const lower=Math.min(targets[level][0],capGoal);
  const balanceWeek=weekly&&lower>0&&!options.finalsOnly&&options.mode!=="finals"&&inventory.reduce((n,r)=>n+r.maxTests,0)>=2*lower;
  // Only genuinely eligible dates enter the reservation horizon. A confirmed
  // deadline window is considered first; later dates retain their own stock.
  const dueWindow=balanceWeek?Math.max(-1,...inventory.filter(r=>(r.studyMinutes>0||r.maxTests>0)&&r.deadlineDay!==undefined&&r.deadlineDay>=first&&r.deadlineDay<end).map(r=>r.deadlineDay!)):-1;
  const rank=new Map(inventory.map((r,i)=>[subjectKey(r.subject),i] as const).reverse());
  const packetSize=(r:StudyRequest)=>rateFor(r.subject)?.batch??Math.max(5,Math.min(30,5*Math.floor(150/(r.coachRate?.minutesPer5??25))));
  function isEligibleTarget(date:number){
    const cap=capacityFor(p,date,capacity);
    return cap>loadDay(p,date)&&!p.blocked.includes(date)&&!isPast(p,date,options.asOf??today())&&!hasGoals(p,date)&&
      !options.finalsOnly&&options.mode!=="finals"&&!examDay(p,date)&&!confirmedEvents.some(e=>e.day===date)&&
      Array.from({length:limit(p,date)},(_,i)=>i).some(i=>!p.cells[date+"_"+i]);
  }
  for(let d=first;d<end;d++){
    const events=confirmedEvents.filter(e=>e.day===d);
    const registeredSlots=times(result.plan,d);
    const ownEnds=events.map(e=>ownEventEnd(result.plan,d,e.scope));
    const eventEnd=Math.max(0,...ownEnds,...sessions(result.plan).filter(c=>c.day===d&&c.categoryId==="exam_time").map(c=>registeredSlots[c.part].end),...result.plan.busy.filter(b=>b.day===d&&/آزمون|امتحان/.test(b.kind||"")).map(b=>Number(b.end.slice(0,2))*60+Number(b.end.slice(-2))));
    const cap=capacityFor(result.plan,d,capacity);
    const inherited=loadDay(p,d)>cap&&cap>0?"ظرفیت از قبل پر یا بیش از حد است؛ پارت‌های موجود حفظ شدند":"";
    const reason=p.blocked.includes(d)?"روز بسته است":isPast(p,d,options.asOf??today())?"روز گذشته است":!cap?"ظرفیت روز تعیین نشده":!limit(p,d)?"پارت‌بندی تعیین نشده":events.length&&ownEnds.some(e=>!e)?"ساعت پایان یکی از آزمون‌های تاییدشده مشخص نیست؛ برای این روز کار جدید حدس زده نشد":hasGoals(p,d)?"اهداف متنی روز زمان مشخص ندارند؛ ابتدا آنها را به پارت تبدیل کن": inherited;
    const target=[lower,capGoal] as [number,number];
    if(reason){result.days.push({day:d,tests:dayTests(result.plan,d),target,capacity:cap,minutes:loadDay(result.plan,d),reason});continue;}
    const noTests=options.finalsOnly||options.mode==="finals"||examDay(result.plan,d)||events.length>0;
    const existingTests=dayTests(result.plan,d);
    // Keep distinct topic banks of the same course adjacent. When an older bank
    // has only a tiny remainder, retain the viable full-packet bank first;
    // earlier explicit deadlines and required teaching still precede it.
    if(balanceWeek)inventory.sort((a,b)=>
      Number(!!b.examAnalysis)-Number(!!a.examAnalysis)||(a.deadlineDay??99)-(b.deadlineDay??99)||
      Number(!!b.studyMinutes)-Number(!!a.studyMinutes)||(rank.get(subjectKey(a.subject))??99)-(rank.get(subjectKey(b.subject))??99)||
      Number(b.maxTests>=packetSize(b))-Number(a.maxTests>=packetSize(a))||(b.historyPriority??0)-(a.historyPriority??0)||b.maxTests-a.maxTests);
    const courseKeys=inventory.map(r=>subjectKey(r.subject));
    const paceToday=inventory.map(r=>{
      if(!weekly||noTests||!r.maxTests||r.deadlineDay===undefined||r.deadlineDay<d)return 0;
      const days=Array.from({length:r.deadlineDay-d+1},(_,i)=>d+i).filter(isEligibleTarget);
      return days.includes(d)?roundFive(r.maxTests/Math.max(1,days.length)):0;
    });
    const stockByCourse=new Map<string,number>();
    inventory.forEach((r,i)=>{if(r.maxTests>0&&(r.deadlineDay===undefined||r.deadlineDay>=d))stockByCourse.set(courseKeys[i],(stockByCourse.get(courseKeys[i])??0)+r.maxTests);});
    const horizonEnd=dueWindow>=d?dueWindow:end-1;
    const goalDates:number[]=[];
    let budget=[...stockByCourse.values()].reduce((a,b)=>a+b,0);
    if(balanceWeek&&!noTests)for(let date=d;date<=horizonEnd;date++){
      if(!isEligibleTarget(date))continue;
      const need=Math.max(0,lower-dayTests(p,date));
      if(!need||budget<need)continue;
      goalDates.push(date);budget-=need;
    }
    const balance=balanceWeek&&goalDates.includes(d)&&goalDates.length>0;
    const fairCaps=new Map<string,number>(),preferred=new Map<string,number>(),pacedCourses=new Map<string,number>();
    // A soft packet preference; current-day deadlines may take a larger packet.
    for(const [course,stock] of stockByCourse){
      const pacing=inventory.reduce((n,r,i)=>n+(courseKeys[i]===course?paceToday[i]:0),0);
      pacedCourses.set(course,pacing);
      if(balance)fairCaps.set(course,Math.max(pacing,roundFive(stock/goalDates.length)));
      const viable=inventory.filter((r,i)=>courseKeys[i]===course&&r.maxTests>0&&(r.deadlineDay===undefined||r.deadlineDay>=d));
      const packet=Math.min(...viable.map(packetSize));
      preferred.set(course,Math.min(stock,packet,fairCaps.get(course)??Infinity));
    }
    // Bounded per-day search. Preserve mandatory work and target attainment
    // before consuming more of a course that is needed by later dates.
    type State={plan:Plan; left:StudyRequest[]; studyPlaced:number; studyComplete:number; analysisPlaced:number; urgentComplete:number; urgentPlaced:number; duePace:number; historyPlaced:number; added:number; newTests:number; courseTests:Map<string,number>; packetExcess:number; minutes:number};
    const initial:State={plan:result.plan,left:inventory.map(r=>({...r})),studyPlaced:0,studyComplete:0,analysisPlaced:0,urgentComplete:0,urgentPlaced:0,duePace:0,historyPlaced:0,added:0,newTests:0,courseTests:new Map(),packetExcess:0,minutes:loadDay(result.plan,d)};
    const mandatory=(a:State)=>[a.analysisPlaced,a.urgentComplete,a.urgentPlaced,a.studyComplete,...(weekly?[a.duePace]:[])];
    const progress=(a:State)=>Math.min(existingTests+a.newTests,lower);
    const score=(a:State)=>balanceWeek?[...mandatory(a),progress(a),-a.packetExcess,a.historyPlaced,a.studyPlaced,existingTests+a.newTests,a.added,-a.minutes]:[...mandatory(a),a.historyPlaced,a.studyPlaced,Math.min(existingTests+a.newTests,target[1]),a.added,-loadDay(a.plan,d)];
    const cmp=(x:number[],y:number[])=>{for(let n=0;n<x.length;n++)if(x[n]!==y[n])return y[n]-x[n];return 0;};
    function searchDay(reserveStock:boolean,packetOnly=false){
    let beam=[initial];
    for(let i=0;i<inventory.length;i++){
      const candidates:State[]=[];
      for(const state of beam){
        const r=state.left[i];
        candidates.push(state);
        if((!r.studyMinutes&&!r.maxTests)||(r.deadlineDay!==undefined&&d>r.deadlineDay)||(r.examAnalysis&&r.eventScope&&serial(p.startDate)+d<serial(parseDate(r.eventScope.date))))continue;
        const course=courseKeys[i],already=state.courseTests.get(course)??0;
        const limitForCourse=packetOnly?Math.min(fairCaps.get(course)??Infinity,Math.max(preferred.get(course)??Infinity,pacedCourses.get(course)??0)):reserveStock?fairCaps.get(course)??Infinity:Infinity;
        const allowed=Math.max(0,limitForCourse-already);
        const maxTests=noTests?0:Math.min(r.maxTests,Math.max(0,target[1]-existingTests-state.newTests),allowed);
        const slots=scope.kind==="part"?[scope.part??-1]:Array.from({length:limit(p,d)},(_,n)=>n);
        for(const part of slots){
          if(part<0||part>=limit(p,d)||state.plan.cells[d+"_"+part])continue;
          // Keep the study-only alternative, plus feasible test count alternatives.
          const studyOptions=r.studyMinutes?[r.studyMinutes]:[0];
          for(const study of studyOptions){
            if(r.examAnalysis&&!study)continue;
            let nextPart=part+1;
            while(state.plan.cells[d+"_"+nextPart]?.categoryId==="rest")nextPart++;
            const canPair=scope.kind!=="part"&&nextPart<limit(p,d)&&!state.plan.cells[d+"_"+nextPart];
            const testSlot=study?nextPart:part;
            const room=cap-state.minutes-study;
            if(room<0)continue;
            const nMax=study&&!canPair?0:Math.floor(maxTests/5)*5;
            const numOptions=[0];
            if(!r.examAnalysis&&nMax>0){
              for(let n=nMax;n>=5;n-=5){
                const time=testMinutes(r.subject,n,true,r.coachRate);
                if(time!==undefined&&time<=room&&time<=360){numOptions.push(n);}
              }
            }
            for(const n of numOptions){
              if(!study&&!n)continue;
              const next={...state.plan,cells:{...state.plan.cells}};
              if(study)next.cells[d+"_"+part]={subject:r.subject,topic:r.topic,categoryId:r.examAnalysis?"exam_analysis":r.activity==="review"?"review_book":"textbook",testCount:"0",duration:study,source:r.source,scopeSource:r.scopeSource,eventScope:r.eventScope,exercise:r.activity==="written"?"تمرین تشریحی نهایی":undefined};
              if(n)next.cells[d+"_"+testSlot]={subject:r.subject,topic:r.topic,categoryId:"edu_test",testCount:String(n),duration:testMinutes(r.subject,n,true,r.coachRate)!,source:r.source,scopeSource:r.scopeSource,eventScope:r.eventScope,coachRate:r.coachRate};
              if(r.examAnalysis){
                const slots=times(next,d);const start=slots[part].start;
                const examEnd=Math.max(0,...sessions(next).filter(c=>c.day===d&&c.categoryId==="exam_time").map(c=>slots[c.part].end),...next.busy.filter(b=>b.day===d&&/آزمون|امتحان/.test(b.kind||"")).map(b=>Number(b.end.slice(0,2))*60+Number(b.end.slice(-2))));
                if(start<examEnd)continue;
              }
              if(events.length&&eventEnd){const slot=times(next,d);if(study&&slot[part].start<eventEnd||n&&slot[testSlot].start<eventEnd)continue;}
              if(policyError(result.plan,next,capacity,{...options,preserveExisting:true}))continue;
              const left=state.left.map((l,j)=>j===i?({...l,studyMinutes:l.studyMinutes-study,maxTests:l.maxTests-n}):l);
              candidates.push({plan:next,left,studyPlaced:state.studyPlaced+study,studyComplete:state.studyComplete+Number(!!study),analysisPlaced:state.analysisPlaced+(r.examAnalysis?study:0),urgentComplete:state.urgentComplete+Number(r.deadlineDay===d&&study===r.studyMinutes&&n===r.maxTests),urgentPlaced:state.urgentPlaced+(r.deadlineDay===d?study+(testMinutes(r.subject,n,true,r.coachRate)??0):0),duePace:state.duePace+Math.min(n,paceToday[i])*(r.deadlineDay===undefined?0:Math.max(1,14-(r.deadlineDay-d))),historyPlaced:state.historyPlaced+(r.historyPriority??0)*(study+(testMinutes(r.subject,n,true,r.coachRate)??0)),added:state.added+Number(!!study)+Number(!!n),newTests:state.newTests+n,courseTests:n?new Map<string,number>([...state.courseTests,[course,already+n]]):state.courseTests,packetExcess:state.packetExcess+Math.max(0,already+n-(preferred.get(course)??Infinity))-Math.max(0,already-(preferred.get(course)??Infinity)),minutes:state.minutes+study+(testMinutes(r.subject,n,true,r.coachRate)??0)});
            }
          }
        }
      }
      candidates.sort((a,b)=>cmp(score(a),score(b)));
      // Remove duplicate placements and retain a bounded set of distinct layouts.
      // Keep high-scoring states AND low-load alternatives so optional tests cannot
      // prune the feasible path for later mandatory teaching / written work.
      const seen=new Set<string>();
      const unique=candidates.filter(c=>{const key=JSON.stringify(c.plan.cells);if(seen.has(key))return false;seen.add(key);return true;});
      const primary=unique.slice(0,balanceWeek?5:6);
      const reserve=unique.filter(c=>!primary.includes(c)).sort((a,b)=>
        b.analysisPlaced-a.analysisPlaced||b.urgentComplete-a.urgentComplete||b.urgentPlaced-a.urgentPlaced||b.studyComplete-a.studyComplete||b.duePace-a.duePace||b.historyPlaced-a.historyPlaced||b.studyPlaced-a.studyPlaced||a.minutes-b.minutes).slice(0,balanceWeek?3:4);
      const considered=new Set(courseKeys.slice(0,i+1));
      const distance=new Map<State,number>();
      const packetDistance=(a:State)=>{let n=distance.get(a);if(n===undefined){n=[...considered].reduce((q,k)=>q+Math.abs((a.courseTests.get(k)??0)-(preferred.get(k)??0)),0);distance.set(a,n);}return n;};
      const packet=balanceWeek?unique.filter(c=>!primary.includes(c)&&!reserve.includes(c)).sort((a,b)=>cmp(mandatory(a),mandatory(b))||packetDistance(a)-packetDistance(b)||cmp(score(a),score(b))).slice(0,3):[];
      beam=[...primary,...reserve,...packet];
    }
    return beam[0];
    }
    let best=searchDay(balance);
    // Relax reservations only for a demonstrated local attainment opportunity,
    // a mandatory improvement, or when there are no reserved future goal dates.
    const fastest=Math.min(...inventory.filter(r=>r.maxTests>0&&(r.deadlineDay===undefined||r.deadlineDay>=d)).map(r=>{const rate=rateFor(r.subject);return rate?rate.max/rate.batch:r.coachRate?.minutesPer5?r.coachRate.minutesPer5/5:Infinity;}));
    const optimistic=existingTests+Math.floor(Math.max(0,cap-loadDay(result.plan,d)-best.studyPlaced)/fastest);
    if(balance&&progress(best)<lower&&optimistic>=lower&&stockByCourse.size>=3){
      // Construct a small nominal-packet alternative rather than letting high
      // early-course prefixes exhaust the beam before later courses arrive.
      const packetSeed=searchDay(true,true);
      if(cmp(mandatory(packetSeed),mandatory(best))<0||cmp(mandatory(packetSeed),mandatory(best))===0&&progress(packetSeed)>progress(best))best=packetSeed;
    }
    if(balance&&progress(best)<lower&&(optimistic>=lower||goalDates.length===1)){
      const alternate=searchDay(false);
      if(cmp(mandatory(alternate),mandatory(best))<0||
        (cmp(mandatory(alternate),mandatory(best))===0&&(progress(alternate)>=lower||goalDates.length===1&&cmp(score(alternate),score(best))<0)))best=alternate;
    }
    result.plan=best.plan;result.added+=best.added;
    inventory.splice(0,inventory.length,...best.left);
    const tests=dayTests(result.plan,d);
    const existing=sessions(p).filter(t=>t.day===d&&isStudy(t));
    const fragmented=[...new Set(existing.map(t=>subjectKey(t.subject)))].some(k=>{const parts=existing.filter(t=>subjectKey(t.subject)===k);return parts.length>2||(parts.length===2&&(!adjacent(p,d,parts[0].part,parts[1].part)||testPart(parts[0])||!testPart(parts[1])));});
    result.days.push({day:d,tests,target,capacity:cap,minutes:loadDay(result.plan,d),
      reason:sessions(result.plan).some(t=>t.day===d&&t.categoryId==="exam_analysis"&&!p.cells[t.key])&&!examDay(p,d)?"تحلیل آزمون بر مبنای انتخاب مشاور؛ زمان آزمون در برنامه ثبت نشده است.":tests>target[1]?"حجم قبلی از محدوده پیشنهادی بیشتر است؛ بدون تغییر حفظ شد.":fragmented?"پارت‌های قبلی پراکنده یا تکراری‌اند؛ بدون اصلاح دستی حفظ شدند.":noTests?"روز آزمون/نهایی؛ هدف تست اجباری نیست":tests<target[0]?"هدف حجمی فقط پیشنهاد است؛ ظرفیت، فعالیت غیرتستی، خانه‌های آزاد یا موجودی مبحث محدود است":""});
  }
  result.unplaced=inventory.filter(r=>r.maxTests||r.studyMinutes).map(r=>({subject:r.subject,topic:r.topic,tests:r.maxTests,minutes:r.studyMinutes,reason:r.examAnalysis?"برای تحلیل کامل ۱۸۰ دقیقه یا بیشتر در پارت پیوسته آزاد پس از آزمون لازم است؛ کمبود نسبت به بهترین ظرفیت آزاد: "+Math.max(0,r.studyMinutes-Math.max(0,...result.days.filter(d=>!p.blocked.includes(d.day)&&!isPast(p,d.day,options.asOf??today())).map(d=>d.capacity-d.minutes)))+" دقیقه.":r.deadlineDay!==undefined?"تا مهلت تعیین‌شده ظرفیت یا پارت آزاد کافی نبود.":"ظرفیت، توالی پارت‌ها یا موجودیِ قابل جاگذاری کافی نبود."}));
  const clockError=scheduleError(result.plan);
  if(clockError)result.blocking=clockError;
  return result;
}

/** Manual edits do not create or carry a new approval for a different task.
 * Unedited persisted metadata (including previous policy versions) stays readable. */
export function stripStalePolicyMetadata(before:Plan,after:Plan){
 const identity=(c:Cell)=>JSON.stringify([c.subject,c.topic,c.source,c.categoryId,c.duration,c.testCount,c.testsRange,c.pages,c.grade,c.chapter,c.exercise,c.instruction,c.scopeSource,c.coachRate,c.eventScope]);
 for(const [key,c] of Object.entries(after.cells)){
  const old=before.cells[key];
  const part=Number(key.split("_")[1]);
  const durationChanged=!!old&&(old.duration??before.parts[part]?.duration)!==(c.duration??after.parts[part]?.duration);
  if((c.scopeSource||c.coachRate||c.eventScope)&&(!old||identity(old)!==identity(c)||durationChanged)){delete c.scopeSource;delete c.coachRate;delete c.eventScope;}
 }
 return after;
}
