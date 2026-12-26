import { useState } from "react";
import { Suggestion, proposals, propose } from "../suggestions";
import { Plan, when, sessions, limit, schema } from "../plan";
import { StudyDraft, StudyLevel, StudyRequest, StudyScope, rateFor, weekRange } from "../studyPolicy";
import { subjects } from "../quick";
import { Form, api, fa } from "./ui";
import { Changes } from "./Revisions";
export function Assistant({
  p,
  student,
  capacity,
  day,
  setup,
  apply,
}: {
  p: Plan;
  student: string;
  capacity: number;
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
      <LocalAssistant p={p} student={student} capacity={capacity} day={day} setup={setup} apply={apply}/>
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

const emptyRequest=():StudyRequest=>({subject:"زیست‌شناسی",topic:"",studyMinutes:0,maxTests:0,activity:"learning"});
function LocalAssistant({p,student,capacity,day,setup,apply}:{p:Plan;student:string;capacity:number;day:number;setup:()=>void;apply:(v:Plan)=>void}){
  const [kind,scope]=useState<StudyScope["kind"]>("day"),[part,setPart]=useState(0),[level,setLevel]=useState<StudyLevel|"">(""),
    [rows,setRows]=useState<StudyRequest[]>([emptyRequest()]),[mode,setMode]=useState<"hybrid"|"konkur"|"finals">("hybrid"),[preview,setPreview]=useState<StudyDraft>(),[snapshot,setSnapshot]=useState(""),[pending,setPending]=useState(false),[err,setErr]=useState("");
  const finals=mode==="finals";
  const stale=!!preview&&JSON.stringify(p)!==snapshot;
  function edit(i:number,changes:Partial<StudyRequest>){
    setRows(v=>v.map((r,j)=>i===j?{...r,...changes}:r));setPreview(undefined);
  }
  const slots=Array.from({length:limit(p,day)},(_,n)=>n).filter(n=>!p.cells[day+"_"+n]);
  const selected=slots.includes(part)?part:slots[0];
  const range=weekRange(p,day);
  const hasCapacity=kind==="week"?Array.from({length:range.end-range.first},(_,i)=>range.first+i).some(d=>(p.days?.[d]?.capacity??capacity)>0):(p.days?.[day]?.capacity??capacity)>0;
  return <section className="panel" aria-label="دستیار داخلی برنامه">
    <strong>پیشنهاد برنامه با موتور داخلی</strong><small>مبحث و موجودی را با توجه به پرونده تأیید کن؛ تحلیل خودکار سوابق هنوز فعال نیست.</small>
    {!p.parts.length ? <button type="button" onClick={setup}>ابتدا پارت‌بندی را تعیین کن</button>:<>
      <form className="form" onSubmit={async e=>{
        e.preventDefault();setErr("");setPreview(undefined);setPending(true);
        const before=JSON.stringify(p);
        try{
          const r=await api("advisor/"+student+"/local-plan",{plan:p,scope:{kind,day,part:kind==="part"?selected:undefined},level,requests:rows.map(r=>({...r,source:r.source?.trim()||undefined,maxTests:finals?0:r.maxTests})),finalsOnly:finals,mode});
          setPreview({...r,plan:schema.parse(r.plan)} as StudyDraft);setSnapshot(before);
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
          <label>نوع فعالیت<select value={r.examAnalysis?"exam":r.activity??"learning"} onChange={e=>edit(i,e.target.value==="exam"?{examAnalysis:true,subject:"تحلیل آزمون",studyMinutes:180,maxTests:0}:{examAnalysis:false,subject:r.examAnalysis?"زیست‌شناسی":r.subject,activity:e.target.value as StudyRequest["activity"],maxTests:0,studyMinutes:r.examAnalysis?0:r.studyMinutes})}><option value="learning">آموزش و تست</option><option value="review">مرور و تست</option>{mode!=="konkur"&&<option value="written">آمادگی تشریحی نهایی</option>}<option value="exam">تحلیل آزمون</option></select></label>
          {!r.examAnalysis&&<label>درس<select value={r.subject} onChange={e=>edit(i,{subject:e.target.value,maxTests:0})}>{[...subjects,"علوم و فنون ادبی","ریاضی و آمار"].map(subject=><option key={subject}>{subject}</option>)}</select></label>}
          <label>مبحث یا عنوان آزمون<input required maxLength={160} value={r.topic} onChange={e=>edit(i,{topic:e.target.value})}/></label>
          <label>{r.examAnalysis?"دقیقه تحلیل کامل":"دقیقه آموزش/مرور"}<input type="number" step={5} min={r.examAnalysis?180:0} max={360} required value={r.studyMinutes} onChange={e=>edit(i,{studyMinutes:+e.target.value})}/></label>
          {!r.examAnalysis&&<label>تعداد تست موجود در مبحث (تأیید مشاور)<input type="number" step={5} min={0} max={500} required disabled={!rateFor(r.subject)||finals||r.activity==="written"} value={finals||!rateFor(r.subject)||r.activity==="written"?0:r.maxTests} onChange={e=>edit(i,{maxTests:+e.target.value})}/></label>}
          <details><summary>منبع و مهلت (اختیاری)</summary><label>منبع یا ویرایش مورد تأیید مشاور<input maxLength={160} value={r.source??""} onChange={e=>edit(i,{source:e.target.value})}/></label><label>مهلت مطالعه<select value={r.deadlineDay??""} onChange={e=>edit(i,{deadlineDay:e.target.value===""?undefined:+e.target.value})}><option value="">بدون مهلت مشخص</option>{Array.from({length:p.weeksCount*7},(_,d)=><option key={d} value={d}>{when(p.startDate,d).caption}</option>)}</select></label></details>
          {rows.length>1&&<button type="button" onClick={()=>{setRows(v=>v.filter((_,j)=>i!==j));setPreview(undefined);}}>حذف مبحث</button>}
        </fieldset>)}
        <button type="button" disabled={rows.length>=12} onClick={()=>{setRows(v=>[...v,emptyRequest()]);setPreview(undefined);}}>افزودن مبحث</button>
        {!hasCapacity&&<p role="status">ظرفیت مطالعه مشخص نیست. در تنظیم روز یا پرونده دانش‌آموز تعیین کن.</p>}
        <button type="submit" disabled={pending||!level||!hasCapacity||(kind==="part"&&selected===undefined)}>{pending?"در حال بررسی ظرفیت…":"ساخت پیش‌نویس پیشنهادی"}</button>
        </fieldset>
      </form>
      {err&&<p role="alert">{err}</p>}
      {preview&&<>
        {stale?<p role="alert">برنامه تغییر کرده؛ دوباره پیشنهاد بگیر.</p>:<>
          <h4>پیش‌نمایش · {fa(preview.added)} پارت پیشنهادی</h4>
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
