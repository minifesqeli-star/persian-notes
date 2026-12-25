import { useEffect, useRef, useState } from "react";
import { Suggestion, proposals, propose } from "../suggestions";
import { Plan, when, sessions } from "../plan";
import { Form, api, fa } from "./ui";
import { Changes } from "./Revisions";
import { localPlanBatch, validateLocalPlanBatch } from "../localPlanSuggestion";
import { draftContextMatches, planDraftContext } from "../planDraftContext";
export function Assistant({
  p,
  student,
  capacity,
  apply,
}: {
  p: Plan;
  student: string;
  capacity: number;
  apply: (v: Plan) => void;
}) {
  const [items, set] = useState<Suggestion[]>([]),
    [chosen, pick] = useState<number[]>([]),
    [source, setSource] = useState<"local" | "external">("local"),
    [externalAvailable, setExternalAvailable] = useState(false),
    [taskCount, setTaskCount] = useState(1),
    [unplaced, setUnplaced] = useState<ReturnType<typeof localPlanBatch>["unplaced"]>([]),
    [draftContext,setDraftContext] = useState<string>(),[lateNotice,setLateNotice]=useState(false);
  const context=planDraftContext(student,p,capacity);
  const currentContext=useRef(context),requestRevision=useRef(0);
  currentContext.current=context;
  const stale=(items.length>0||unplaced.length>0)&&!draftContextMatches(draftContext,context);
  function reset(){
    requestRevision.current++;
    set([]);pick([]);setUnplaced([]);setDraftContext(undefined);setLateNotice(false);
  }
  useEffect(() => {
    let active = true;
    setExternalAvailable(false);
    api("advisor/" + student + "/availability").then((data) => {
      if (active) setExternalAvailable(data.available === true);
    }).catch(() => {});
    return () => { active = false; };
  }, [student]);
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
  if (!stale && chosen.length)
    try {
      const selected = items.filter((_, i) => chosen.includes(i));
      candidate = source === "local"
        ? validateLocalPlanBatch(p, selected, capacity)
        : propose(p, selected, capacity);
    } catch (e) {
      error = (e as Error).message;
    }
  return (
    <details open>
      <summary>دستیار برنامه‌ساز · پیشنهاد و بازبینی</summary>
      <p>پیشنهاد محلی، بدون ارسال داده به بیرون: تا پنج فعالیت را با مدت و حجم تمرین مشخص کن. دستیار فقط پارت‌های خالی سازگار با ظرفیت را پیشنهاد می‌دهد؛ هیچ برنامه‌ای خودکار منتشر نمی‌شود.</p>
      <Form label="ساخت پیش‌نویس محلی" save={async (v) => {
        reset(); setSource("local");
        const tasks = Array.from({length:taskCount}, (_,i)=>({
          subject: v["subject"+i], topic: v["topic"+i],
          minutes: Number(v["minutes"+i]), tests: Number(v["tests"+i]),
        }));
        const draft = localPlanBatch(p, tasks, capacity);
        setDraftContext(context); set(draft.items); pick(draft.items.map((_,i)=>i)); setUnplaced(draft.unplaced);
      }}>
        {Array.from({ length: taskCount }, (_, i) => <fieldset key={i} className="stack">
          <legend>فعالیت {fa(i+1)}</legend>
          <label>درس<input name={"subject"+i} required maxLength={120} /></label>
          <label>مبحث<input name={"topic"+i} required maxLength={300} /></label>
          <label>مدت مطالعه (دقیقه)<input type="number" name={"minutes"+i} required min={1} max={360} /></label>
          <label>تعداد تست<input type="number" name={"tests"+i} required min={0} max={500} defaultValue={0} /></label>
        </fieldset>)}
        <div className="row">
          {taskCount<5 && <button type="button" onClick={()=>setTaskCount(n=>n+1)}>افزودن فعالیت</button>}
          {taskCount>1 && <button type="button" onClick={()=>setTaskCount(n=>n-1)}>حذف فعالیت آخر</button>}
        </div>
      </Form>
      {(stale||lateNotice)&&<p role="status">برنامه یا ظرفیت تغییر کرده است؛ پیش‌نویس قبلی قابل اعمال نیست. پیشنهاد تازه بساز.</p>}
      {!stale && !!unplaced.length && <section role="status">
        <p>این فعالیت‌ها در ظرفیت موجود جا نشدند. هیچ فعالیت ضروری یا قفل‌شده‌ای جابه‌جا نشده است.</p>
        <ul>{unplaced.map(t=><li key={t.index}>{t.subject} · {t.topic}</li>)}</ul>
      </section>}
      <details>
        <summary>پیشنهاد مدل بیرونی (در صورت فعال بودن)</summary>
      {!externalAvailable ? <p role="status">مدل بیرونی برای این پرونده فعال نیست. پیشنهاد محلی در دسترس است.</p> : <>
      <p>
        با رضایت دانش‌آموز، درس، مبحث، زمان‌ها و عملکرد درسی برای تحلیل ارسال
        می‌شود. در متن نام و اطلاعات شخصی ننویس.
      </p>
      <Form
        label="دریافت پیشنهاد"
        save={async (v) => {
          reset();
          const revision=requestRevision.current;
          const requestedContext=context;
          setSource("external");
          const r = await api("advisor/" + student, {
            operation: "revise",
            plan: p,
            prompt: v.prompt,
          });
          if(revision!==requestRevision.current) return;
          if(!draftContextMatches(requestedContext,currentContext.current)){setLateNotice(true);return;}
          const list = proposals.parse(r.items);
          setDraftContext(requestedContext);set(list);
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
      </>}
      </details>
      {!stale && items.map((t, i) => (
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
          <button type="button" onClick={() => {
            if (candidate && draftContextMatches(draftContext,currentContext.current)) { apply(candidate); reset(); }
          }}>
            اعمال {fa(chosen.length)} پیشنهاد
          </button>
        </>
      )}
      {!!items.length && (
        <button
          onClick={() => {
            reset();
          }}
        >
          رد همه
        </button>
      )}
    </details>
  );
}
