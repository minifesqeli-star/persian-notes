import { useEffect, useState } from "react";
import { Suggestion, proposals, propose } from "../suggestions";
import { Plan, when, sessions } from "../plan";
import { Form, api, fa } from "./ui";
import { Changes } from "./Revisions";
import { localPlanSuggestion, validateLocalPlanSuggestion } from "../localPlanSuggestion";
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
    [externalAvailable, setExternalAvailable] = useState(false);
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
  if (chosen.length)
    try {
      const selected = items.filter((_, i) => chosen.includes(i));
      candidate = source === "local" && selected.length === 1
        ? validateLocalPlanSuggestion(p, selected[0], capacity)
        : propose(p, selected, capacity);
    } catch (e) {
      error = (e as Error).message;
    }
  return (
    <details open>
      <summary>دستیار برنامه‌ساز · پیشنهاد و بازبینی</summary>
      <p>پیشنهاد محلی، بدون ارسال داده به بیرون: درس، مبحث، مدت و حجم تمرین را تعیین کن؛ دستیار یک پارت خالی سازگار با ظرفیت و تعهدات فعلی پیشنهاد می‌کند. برنامه بدون تأیید تو تغییر نمی‌کند.</p>
      <Form label="پیشنهاد محلی پارت" save={async (v) => {
        set([]); pick([]); setSource("local");
        const suggestion = localPlanSuggestion(p, {
          subject: v.subject, topic: v.topic, minutes: Number(v.minutes), tests: Number(v.tests),
        }, capacity);
        if (!suggestion) throw new Error("پارت خالی سازگار با ظرفیت و زمان‌های ثبت‌شده پیدا نشد؛ پیشنهاد اجباری ساخته نشد.");
        set([suggestion]); pick([0]);
      }}>
        <label>درس<input name="subject" required maxLength={120} /></label>
        <label>مبحث<input name="topic" required maxLength={300} /></label>
        <label>مدت مطالعه (دقیقه)<input type="number" name="minutes" required min={1} max={360} /></label>
        <label>تعداد تست (در صورت نیاز)<input type="number" name="tests" required min={0} max={500} defaultValue={0} /></label>
      </Form>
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
          set([]);
          pick([]);
          setSource("external");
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
      </>}
      </details>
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
          <button type="button" onClick={() => {
            if (candidate) { apply(candidate); set([]); pick([]); }
          }}>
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
  );
}
