import { useState } from "react";
import { Suggestion, proposals, propose } from "../suggestions";
import { Plan, when, sessions, limit, schema } from "../plan";
import { StudyDraft, StudyLevel, StudyRequest, StudyScope, rateFor, weekRange, subjectKey } from "../studyPolicy";
import { subjects } from "../quick";
import { bookMemberships, knowledgeVersion, policyVersion, profileContext, sources, type SourceScope, type EventScope } from "../studyKnowledge";
import type { HistoryHint } from "../studyHistory";
import { Form, api, fa } from "./ui";
import { Changes } from "./Revisions";
export function Assistant({
  p,
  student,
  capacity,
  grade,
  day,
  setup,
  apply,
}: {
  p: Plan;
  student: string;
  capacity: number;
  grade:string;
  day: number;
  setup: () => void;
  apply: (v: Plan) => void;
}) {
  const [items, set] = useState<Suggestion[]>([]),
    [chosen, pick] = useState<number[]>([]);
  const label = (k: string) => {
    const [d, i] = k.split("_").map(Number);
    return when(p.startDate, d).caption + " · پارت " + fa(i + 1);
  };
  const total = (x: Plan) =>
    sessions(x)
      .filter((t) => t.categoryId !== "rest")
      .reduce((n, t) => n + t.duration, 0);
  let candidate: Plan | undefined,
    error = "";
  if (chosen.length)
    try {
      candidate = propose(
        p,
        items.filter((_, i) => chosen.includes(i)),
        capacity,
      );
    } catch (e) {
      error = (e as Error).message;
    }
  return (
    <details open>
      <summary>دستیار برنامه‌ساز · پیشنهاد و بازبینی</summary>
      <p>
        با رضایت دانش‌آموز، درس، مبحث، زمان‌ها و عملکرد درسی برای بازبینی خارجی ارسال
        می‌شود. در متن نام و اطلاعات شخصی ننویس.
      </p>
      <LocalAssistant p={p} student={student} capacity={capacity} grade={grade} day={day} setup={setup} apply={apply}/>
      <details>
      <summary>بازبینی با ارائه‌دهنده خارجی</summary>
      <Form
        label="دریافت پیشنهاد"
        save={async (v) => {
          set([]);
          pick([]);
          const r = await api("advisor/" + student, {
            operation: "revise",
            plan: p,
            prompt: v.prompt,
          });
          const list = proposals.parse(r.items);
          set(list);
          pick(list.map((_, i) => i));
        }}
      >
        <label>
          درخواست
          <textarea
            required
            name="prompt"
            placeholder="چهارشنبه را سبک‌تر کن و برای فیزیک وقت بیشتری بگذار"
          />
        </label>
      </Form>
      {items.map((t, i) => (
        <label key={i}>
          <input
            type="checkbox"
            checked={chosen.includes(i)}
            onChange={() =>
              pick(
                chosen.includes(i)
                  ? chosen.filter((j) => j !== i)
                  : [...chosen, i],
              )
            }
          />
          {label(t.key)} ·{" "}
          {t.op === "add"
            ? "افزودن " +
              t.subject +
              " " +
              t.topic +
              " · " +
              fa(t.tests) +
              " تست"
            : p.cells[t.key]?.subject}{" "}
          ·{" "}
          {t.op === "move"
            ? "انتقال به " + label(t.to)
            : fa(t.duration) + " دقیقه"}
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
      {candidate && (
        <>
          <Changes before={p} after={candidate} />
          <p>
            مطالعه از {fa(total(p))} به {fa(total(candidate))} دقیقه می‌رسد
          </p>
          <button onClick={() => candidate && apply(candidate)}>
            اعمال {fa(chosen.length)} پیشنهاد
          </button>
        </>
      )}
      {!!items.length && (
        <button
          onClick={() => {
            set([]);
            pick([]);
          }}
        >
          رد همه
        </button>
      )}
      </details>
    </details>
  );
}

type LocalRow=StudyRequest & {bookChoice?:string;bookConfirmed?:boolean;rateMinutes?:number;rateNote?:string;rateConfirmed?:boolean;eventProvider?:string;eventDate?:string;eventEnd?:string;eventSource?:string;eventEnrollment?:boolean;eventTopics?:boolean};
type LocalPreview=StudyDraft & {context?:{hints:HistoryHint[];profile:ReturnType<typeof profileContext>;legacyExamCount:number;knowledgeVersion:string;policyVersion:string;historyLimit:string}};
const bookValue=(b:(typeof bookMemberships)[number])=>b.field+":"+b.grade+":"+b.bookCode;
const emptyRequest=():LocalRow=>({subject:"زیست‌شناسی",topic:"",studyMinutes:0,maxTests:0,activity:"learning"});
function LocalAssistant({p,student,capacity,grade,day,setup,apply}:{p:Plan;student:string;capacity:number;grade:string;day:number;setup:()=>void;apply:(v:Plan)=>void}){
  const [kind,scope]=useState<StudyScope["kind"]>("day"),[part,setPart]=useState(0),[level,setLevel]=useState<StudyLevel|"">(""),
    [rows,setRows]=useState<LocalRow[]>([emptyRequest()]),[mode,setMode]=useState<"hybrid"|"konkur"|"finals">("hybrid"),[preview,setPreview]=useState<LocalPreview>(),[snapshot,setSnapshot]=useState(""),[pending,setPending]=useState(false),[err,setErr]=useState(""),[testCap,setTestCap]=useState("");
  const finals=mode==="finals";
  const profile=profileContext({grade});
  const stamp=JSON.stringify({p,day,capacity});
  const stale=!!preview&&stamp!==snapshot;
  const booksFor=(r:LocalRow)=>bookMemberships.filter(b=>(!profile.field||b.field===profile.field)&&subjectKey(b.subject)===subjectKey(r.subject));
  const rateReady=(r:LocalRow)=>!!rateFor(r.subject)||!!(r.rateConfirmed&&r.rateMinutes&&r.rateMinutes>=5&&r.rateMinutes<=180&&r.rateMinutes%5===0&&r.rateNote?.trim());
  function edit(i:number,changes:Partial<LocalRow>){
    setRows(v=>v.map((r,j)=>{
      if(i!==j)return r;
      const changedIdentity=["subject","topic","source","activity","bookChoice"].some(k=>k in changes&&changes[k as keyof LocalRow]!==r[k as keyof LocalRow]);
      const next={...r,...changes};
      if(changedIdentity){next.bookConfirmed=false;next.rateConfirmed=false;next.eventTopics=false;if(!rateFor(next.subject))next.maxTests=0;}
      return next;
    }));setPreview(undefined);
  }
  const slots=Array.from({length:limit(p,day)},(_,n)=>n).filter(n=>!p.cells[day+"_"+n]);
  const selected=slots.includes(part)?part:slots[0];
  const range=weekRange(p,day);
  const hasCapacity=kind==="week"?Array.from({length:range.end-range.first},(_,i)=>range.first+i).some(d=>(p.days?.[d]?.capacity??capacity)>0):(p.days?.[day]?.capacity??capacity)>0;
  return <section className="panel" aria-label="دستیار داخلی برنامه">
    <strong>پیشنهاد برنامه با موتور داخلی</strong><small>سوابق همین پرونده فقط با تطبیق نسخه و گزارش معتبر در اولویت اثر می‌گذارند.</small>
    {!p.parts.length ? <button type="button" onClick={setup}>ابتدا پارت‌بندی را تعیین کن</button>:<>
      <form className="form" onSubmit={async e=>{
        e.preventDefault();setErr("");setPreview(undefined);setPending(true);
        const before=stamp;
        try{
          const requests=rows.map(({bookChoice,bookConfirmed,rateMinutes,rateNote,rateConfirmed,eventProvider,eventDate,eventEnd,eventSource,eventEnrollment,eventTopics,...row})=>{
            const book=bookChoice?booksFor(row).find(b=>bookValue(b)===bookChoice):undefined;
            if(bookChoice&&(!book||!bookConfirmed))throw Error("منبع و چاپ موقت انتخاب‌شده را تایید کن.");
            const scopeSource=book?{targetYear:book.targetYear,field:book.field,grade:book.grade,bookCode:book.bookCode,edition:book.edition,confirmed:true,version:knowledgeVersion,status:"owner-approved-provisional"} as SourceScope:undefined;
            const coachRate=(!rateFor(row.subject)&&rateConfirmed&&rateMinutes&&rateNote?.trim())?{minutesPer5:rateMinutes,source:rateNote,confirmed:true as const,version:policyVersion}:undefined;
            let eventScope:EventScope|undefined;
            if(eventProvider){
              if(!eventDate||!eventSource?.trim()||!eventEnrollment||!eventTopics)throw Error("تاریخ، منشأ، شرکت و دامنه آزمون هدف را تایید کن.");
              const provider=eventProvider==="kanoon-special"?"kanoon":eventProvider as EventScope["provider"];
              eventScope={provider,kind:eventProvider==="kanoon-special"?"special-school-mcq":provider==="school"||provider==="manual"?provider:"regular",date:eventDate,source:eventProvider==="kanoon-special"?sources.kanoonSpecial.url:eventSource.trim(),end:eventEnd||undefined,enrollmentConfirmed:true,topicScopeConfirmed:true,version:knowledgeVersion};
            }
            return {...row,scopeSource,coachRate,eventScope,source:book?book.title+" | چاپ "+book.edition+" | "+book.bookCode:row.source?.trim()||undefined,maxTests:finals?0:row.maxTests};
          });
          const endpoint=requests.some(r=>r.eventScope)?"study/"+student+"/local-event-plan":"advisor/"+student+"/local-plan";
          const r=await api(endpoint,{plan:p,scope:{kind,day,part:kind==="part"?selected:undefined},level,requests,finalsOnly:finals,mode,testCap:testCap===""?undefined:+testCap});
          setPreview({...r,plan:schema.parse(r.plan)} as LocalPreview);setSnapshot(before);
        }catch(e){setErr((e as Error).message);}finally{setPending(false);}
      }}>
        <fieldset disabled={pending}>
        <label>محدوده<select aria-label="محدوده پیشنهاد" value={kind} onChange={e=>{scope(e.target.value as StudyScope["kind"]);setPreview(undefined);}}><option value="part">یک پارت</option><option value="day">روز انتخاب‌شده</option><option value="week">هفته انتخاب‌شده</option></select></label>
        <span>{when(p.startDate,day).caption}</span>
        {kind==="part"&&<label>پارت آزاد<select aria-label="پارت آزاد" value={selected??""} onChange={e=>{setPart(+e.target.value);setPreview(undefined);}}>{!slots.length&&<option value="">پارت آزاد نیست</option>}{slots.map(n=><option key={n} value={n}>پارت {fa(n+1)}</option>)}</select></label>}
        <label>سطح دانش‌آموز<select aria-label="سطح دانش‌آموز" value={level} onChange={e=>{setLevel(e.target.value as StudyLevel|"");setPreview(undefined);}}><option value="" disabled>انتخاب سطح</option><option value="weak">ضعیف · ۴۰–۷۵ تست</option><option value="medium">متوسط · ۷۵–۱۲۰ تست</option><option value="strong">قوی · ۱۲۰–۲۰۰ تست</option></select></label>
        <label>هدف برنامه<select value={mode} onChange={e=>{setMode(e.target.value as typeof mode);if(e.target.value==="konkur")setRows(v=>v.map(r=>r.activity==="written"?{...r,activity:"learning",maxTests:0}:r));setPreview(undefined);}}><option value="hybrid">کنکور و نهایی</option><option value="konkur">کنکور</option><option value="finals">نهایی و تشریحی (بدون تست جدید)</option></select></label>
        {rows.map((r,i)=><fieldset key={i}>
          <legend>مبحث {fa(i+1)}</legend>
          <label>نوع فعالیت<select value={r.examAnalysis?"exam":r.activity??"learning"} onChange={e=>edit(i,e.target.value==="exam"?{examAnalysis:true,subject:"تحلیل آزمون",studyMinutes:180,maxTests:0,bookChoice:"",bookConfirmed:false,rateConfirmed:false,rateMinutes:undefined,rateNote:undefined}:{examAnalysis:false,subject:r.examAnalysis?"زیست‌شناسی":r.subject,activity:e.target.value as StudyRequest["activity"],maxTests:0,studyMinutes:r.examAnalysis?0:r.studyMinutes})}><option value="learning">آموزش و تست</option><option value="review">مرور و تست</option>{mode!=="konkur"&&<option value="written">آمادگی تشریحی نهایی</option>}<option value="exam">تحلیل آزمون</option></select></label>
          {!r.examAnalysis&&<label>درس<select value={r.subject} onChange={e=>edit(i,{subject:e.target.value,maxTests:0,bookChoice:"",bookConfirmed:false,rateConfirmed:false,rateMinutes:undefined,rateNote:undefined})}>{[...subjects,"علوم و فنون ادبی","ریاضی و آمار"].map(subject=><option key={subject}>{subject}</option>)}</select></label>}
          <label>مبحث یا عنوان آزمون<input required maxLength={160} value={r.topic} onChange={e=>edit(i,{topic:e.target.value})}/></label>
          <label>{r.examAnalysis?"دقیقه تحلیل کامل":"دقیقه آموزش/مرور"}<input type="number" step={5} min={r.examAnalysis?180:0} max={360} required value={r.studyMinutes} onChange={e=>edit(i,{studyMinutes:+e.target.value})}/></label>
          {!r.examAnalysis&&<label>تعداد تست موجود در مبحث (تأیید مشاور)<input type="number" step={5} min={0} max={500} required disabled={!rateReady(r)||finals||r.activity==="written"} value={finals||!rateReady(r)||r.activity==="written"?0:r.maxTests} onChange={e=>edit(i,{maxTests:+e.target.value})}/></label>}
          {!r.examAnalysis&&!rateFor(r.subject)&&!finals&&r.activity!=="written"&&<details><summary>نرخ اختصاصی حل و تحلیل (اختیاری)</summary><small>نرخ مرجع این درس تعریف نشده است. فقط با تایید مشاور تست پیشنهاد می‌شود.</small><label>دقیقه حل و تحلیل هر ۵ تست<input type="number" step={5} min={5} max={180} value={r.rateMinutes??""} onChange={e=>edit(i,{rateMinutes:e.target.value?+e.target.value:undefined,rateConfirmed:false,maxTests:0})}/></label><label>مبنای نرخ<input value={r.rateNote??""} maxLength={160} placeholder="مثلاً زمان مشاهده‌شده در تمرین" onChange={e=>edit(i,{rateNote:e.target.value,rateConfirmed:false,maxTests:0})}/></label><label><input type="checkbox" checked={!!r.rateConfirmed} onChange={e=>edit(i,{rateConfirmed:e.target.checked,maxTests:0})}/>این نرخ را برای مبحث تأیید می‌کنم</label></details>}
          <details><summary>منبع و مهلت (اختیاری)</summary><small>تقویم‌های <a href={sources.maz.url} target="_blank" rel="noopener noreferrer">ماز</a> و <a href={sources.kanoon.url} target="_blank" rel="noopener noreferrer">قلم‌چی</a> فقط مرجع؛ <a href={sources.kanoonSpecial.url} target="_blank" rel="noopener noreferrer">۴ و ۱۱ دی ۱۴۰۵ آزمون ویژه</a>، موعد را فقط پس از تایید دامنه و ثبت‌نام دستی وارد کن.</small>{!r.examAnalysis&&booksFor(r).length>0&&<><label>شناسه کتاب کنکور ۱۴۰۶ (موقت)<select value={r.bookChoice??""} onChange={e=>edit(i,{bookChoice:e.target.value,bookConfirmed:false})}><option value="">منبع انتخاب نشده</option>{booksFor(r).map(b=><option key={bookValue(b)} value={bookValue(b)}>{b.title} · {b.bookCode} · چاپ {b.edition} · {b.field==="math"?"ریاضی":b.field==="experimental"?"تجربی":"انسانی"} / پایه {b.grade}</option>)}</select></label>{r.bookChoice&&<label><input type="checkbox" checked={!!r.bookConfirmed} onChange={e=>edit(i,{bookConfirmed:e.target.checked})}/>تطابق این مبحث و چاپ را تایید می‌کنم؛ فهرست موقت است، اصل رسمی بررسی نشده.</label>}</>}{!r.bookChoice&&<label>منبع یا ویرایش مورد تأیید مشاور<input maxLength={160} value={r.source??""} onChange={e=>edit(i,{source:e.target.value})}/></label>}<label>مهلت مطالعه<select value={r.deadlineDay??""} onChange={e=>edit(i,{deadlineDay:e.target.value===""?undefined:+e.target.value})}><option value="">بدون مهلت مشخص</option>{Array.from({length:p.weeksCount*7},(_,d)=><option key={d} value={d}>{when(p.startDate,d).caption}</option>)}</select></label></details>
          <details><summary>آزمون هدف و تاریخ (اختیاری)</summary><small>فقط رویداد تاییدشده برای همین دانش‌آموز؛ دامنه رسمی خودکار فعال نیست.</small><label>نوع آزمون هدف<select value={r.eventProvider??""} onChange={e=>edit(i,{eventProvider:e.target.value,eventDate:"",eventEnd:"",eventSource:e.target.value==="kanoon-special"?sources.kanoonSpecial.url:"",eventEnrollment:false,eventTopics:false})}><option value="">بدون آزمون هدف</option><option value="maz">ماز · تایید دستی</option><option value="kanoon">قلم‌چی · تایید دستی</option><option value="kanoon-special">قلم‌چی · آزمون ویژه ۴ و ۱۱ دی ۱۴۰۵</option><option value="school">آزمون مدرسه / نهایی</option><option value="manual">آزمون دیگر</option></select></label>
          {r.eventProvider&&<>{r.eventProvider==="kanoon-special"?<label>تاریخ آزمون ویژه<select value={r.eventDate??""} onChange={e=>edit(i,{eventDate:e.target.value,eventEnrollment:false,eventTopics:false})}><option value="">انتخاب تاریخ</option>{sources.kanoonSpecial.days.map(d=><option key={d}>{d}</option>)}</select></label>:<label>تاریخ شمسی آزمون<input maxLength={16} placeholder="۱۴۰۵/۱۰/۱۱" value={r.eventDate??""} onChange={e=>edit(i,{eventDate:e.target.value,eventEnrollment:false,eventTopics:false})}/></label>}
          <label>منبع تایید رویداد<input maxLength={500} placeholder="اطلاعیه، برنامه مدرسه یا تایید مشاور" disabled={r.eventProvider==="kanoon-special"} value={r.eventSource??""} onChange={e=>edit(i,{eventSource:e.target.value,eventEnrollment:false,eventTopics:false})}/></label>
          <label>ساعت واقعی پایان آزمون (در صورت اطلاع)<input type="time" value={r.eventEnd??""} onChange={e=>edit(i,{eventEnd:e.target.value,eventEnrollment:false,eventTopics:false})}/></label>
          <label><input type="checkbox" checked={!!r.eventEnrollment} onChange={e=>edit(i,{eventEnrollment:e.target.checked})}/>شرکت این دانش‌آموز در آزمون را تایید می‌کنم</label><label><input type="checkbox" checked={!!r.eventTopics} onChange={e=>edit(i,{eventTopics:e.target.checked})}/>دامنه همین مبحث/آزمون را تایید می‌کنم</label></>}
          </details>
          {rows.length>1&&<button type="button" onClick={()=>{setRows(v=>v.filter((_,j)=>i!==j));setPreview(undefined);}}>حذف مبحث</button>}
        </fieldset>)}
        <button type="button" disabled={rows.length>=12} onClick={()=>{setRows(v=>[...v,emptyRequest()]);setPreview(undefined);}}>افزودن مبحث</button>
        <details><summary>سقف اختصاصی تست روزانه (اختیاری)</summary><label>سقف تعداد تست جدید (۰ تا ۲۰۰)<input type="number" step={5} min={0} max={200} value={testCap} onChange={e=>{setTestCap(e.target.value);setPreview(undefined);}} placeholder="پیش‌فرض سطح"/></label></details>
        {!hasCapacity&&<p role="status">ظرفیت مطالعه مشخص نیست. در تنظیم روز یا پرونده دانش‌آموز تعیین کن.</p>}
        <button type="submit" disabled={pending||!level||!hasCapacity||(kind==="part"&&selected===undefined)}>{pending?"در حال بررسی ظرفیت…":"ساخت پیش‌نویس پیشنهادی"}</button>
        </fieldset>
      </form>
      {err&&<p role="alert">{err}</p>}
      {preview&&<>
        {stale?<p role="alert">برنامه تغییر کرده؛ دوباره پیشنهاد بگیر.</p>:<>
          <h4>پیش‌نمایش · {fa(preview.added)} پارت پیشنهادی</h4>
          {preview.context&&<details><summary>شواهد پرونده و منبع برنامه</summary><small>هفت روز کامل گذشته · داده کتاب‌ها موقت و تایید مالک، نه تایید رسمی موضوع. کارنامه قدیمی بدون منشأ/قاعده نمره‌دهی در امتیازدهی استفاده نشده.</small>{preview.context.hints.map((h,i)=><p key={i}>{h.subject} · {h.topic} · {h.reason}{h.priorMinutes!==undefined&&" · "+fa(h.priorMinutes)+" دقیقه گزارش‌شده"}</p>)}</details>}
          {preview.days.map(d=><div key={d.day}><strong>{when(p.startDate,d.day).caption}</strong> · {fa(d.minutes)} / {fa(d.capacity)} دقیقه · {fa(d.tests)} تست جدید
            {d.reason&&<small> · {d.reason}</small>}</div>)}
          {!!preview.unplaced.length&&<div role="status"><strong>کارهای جا‌نگرفته</strong>{preview.unplaced.map((u,i)=><p key={i}>{u.subject} · {u.topic} · {fa(u.tests)} تست / {fa(u.minutes)} دقیقه · {u.reason}</p>)}</div>}
          {preview.blocking&&<p role="alert">{preview.blocking} ابتدا زمان‌بندی را اصلاح کن.</p>}
          {!!preview.added&&!preview.blocking&&<><Changes before={p} after={preview.plan}/><button type="button" onClick={()=>{apply(preview.plan);setPreview(undefined);}}>اعمال به پیش‌نویس برنامه</button></>}
        </>}
        <button type="button" onClick={()=>setPreview(undefined)}>رد پیشنهاد</button>
      </>}
    </>}
  </section>;
}
