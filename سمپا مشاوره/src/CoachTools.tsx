import { useState } from "react";
import { Plan, when, cell } from "../plan";
import { overview, studySequence, interpret, convert } from "../coaching";
import { fa, Form } from "./ui";
import "./plannerToolInteriors.css";

export function LoadChart({
  p,
  day,
  target,
  select,
}: {
  p: Plan;
  day: number;
  target: number;
  select: (d: number) => void;
}) {
  const { days, shares, minutes, tests, unknown } = overview(p, day, target);
  const peak = Math.max(1, ...days.map((d) => d.minutes));
  return (
    <div className="ptool loadChart plannerLoadTool">
      <div className="ptoolHead"><h3>برنامهٔ این هفته</h3></div>
      <div className="ptoolContext"><div><small>زمان مشخص‌شده</small><b>{fa(minutes)} دقیقه</b></div><div><small>تعداد تست</small><b>{fa(tests)} تست</b></div></div>
      <div className="loadDays">
        {days.map((d) => {
          const excess = d.capacity > 0 && d.minutes > d.capacity;
          const name = when(p.startDate, d.day).caption.split(" ")[0];
          return (
            <button
              key={d.day}
              aria-pressed={day === d.day}
              aria-label={name + " " + fa(d.minutes) + " دقیقه، " + (d.capacity > 0 ? "ظرفیت " + fa(d.capacity) + " دقیقه" : "ظرفیت ثبت نشده")}
              onClick={() => select(d.day)}
            >
              <span>{name}</span>
              <progress max={peak} value={d.minutes} />
              <b>
                {p.blocked.includes(d.day) ? "تعطیل" : fa(d.minutes)}
                {excess ? " ↑" : ""}
              </b>
            </button>
          );
        })}
      </div>
      {days
        .filter((d) => d.capacity && d.minutes > d.capacity)
        .map((d) => (
          <small key={d.day}>
            {when(p.startDate, d.day).caption} · {fa(d.minutes - d.capacity)}{" "}
            دقیقه بیشتر از ظرفیت
          </small>
        ))}
      {days.some(d => !p.blocked.includes(d.day) && d.capacity <= 0) && (
        <small>{fa(days.filter(d => !p.blocked.includes(d.day) && d.capacity <= 0).length)} روز فعال بدون ظرفیت ثبت‌شده؛ مقایسه با ظرفیت این روزها ممکن نیست.</small>
      )}
      {!!unknown && <p>{fa(unknown)} فعالیت بدون زمان مشخص</p>}
      {!!minutes && (
        <>
          <h4>سهم از زمان مشخص‌شده</h4>
          {shares.map(([n, v]) => (
            <div className="shareLine" key={n}>
              <span>{n}</span>
              <progress value={v} max={minutes} />
              <b>{fa(Math.round((v * 100) / minutes))}٪</b>
            </div>
          ))}
        </>
      )}
    </div>
  );
}
export function ExamAction({
  p,
  day,
  topic,
  apply,
}: {
  p: Plan;
  day: number;
  topic: string;
  apply: (items: { day: number; text: string }[]) => void;
}) {
  let sequence: ReturnType<typeof studySequence> = [],
    error = "";
  try {
    sequence = studySequence(p, day, topic);
  } catch (e) {
    error = (e as Error).message;
  }
  return (
    <details className="ptool examTask plannerExamAction">
      <summary>{topic}</summary>
      <button className="ptoolSecondary" type="button" onClick={() => apply([{ day, text: "مرور " + topic }])}>
        ＋ مرور در روز انتخابی
      </button>
      {error ? (
        <p className="ptoolWarning" role="alert">{error}</p>
      ) : (
        <>
          <div className="ptoolRows">{sequence.map((t) => (
            <div className="ptoolRow" key={t.day}><div><b>{t.text.split(" ")[0]}</b><small>{when(p.startDate, t.day).caption}</small></div></div>
          ))}</div>
          <button className="primary" type="button" onClick={() => apply(sequence)}>＋ ثبت هر سه هدف</button>
        </>
      )}
    </details>
  );
}
type Change = (fn: (x: Plan) => void) => boolean;
export function GoalPart({
  p,
  d,
  id,
  text,
  books,
  change,
  finish,
}: {
  p: Plan;
  d: number;
  id: string;
  text: string;
  books: string[];
  change: Change;
  finish: () => void;
}) {
  const parsed = interpret(text, books);
  const [error, setError] = useState("");
  if (!parsed)
    return (
      <p className="ptool ptoolWarning" role="alert">بازهٔ تست و زمان را بررسی کن. حداکثر مدت هر پارت ۳۶۰ دقیقه است.</p>
    );
  return (
    <section className="ptool goalPartTool">
    <div className="ptoolContext"><div><small>روز مقصد</small><b>{when(p.startDate, d).caption}</b></div><div><small>مدت پیشنهادی</small><b>{fa(Number(parsed.duration || 60))} دقیقه</b></div></div>
    <Form
      label="تأیید تبدیل به پارت"
      save={async (v) => {
        try {
          const c = cell.parse({
            ...parsed,
            ...v,
            subject: v.subject.trim(),
            testCount: v.testCount || "",
            testsRange:
              v.testCount === parsed.testCount ? parsed.testsRange : "",
            categoryId: v.testCount
              ? "edu_test"
              : parsed.categoryId === "edu_test"
                ? "textbook"
                : parsed.categoryId,
          });
          const candidate = structuredClone(p);
          convert(candidate, d, id, c);
          if (change((x) => Object.assign(x, candidate))) finish();
        } catch (e) {
          setError((e as Error).message);
        }
      }}
    >
      <small className="ptoolHint">اولین پارت آزاد · {text}{!p.parts.length && " · پارت‌بندی فعال می‌شود."}</small>
      <div className="ptoolFields convertFields">
        {(
          [
            ["subject", "درس"],
            ["grade", "پایه"],
            ["chapter", "فصل"],
            ["topic", "مبحث"],
            ["source", "منبع"],
            ["pages", "صفحه"],
            ["testCount", "تعداد تست"],
            ["duration", "دقیقه"],
          ] as const
        ).map(([k, label]) => (
          <label key={k}>
            {label}
            <input
              name={k}
              required={k === "subject" || k === "duration"}
              defaultValue={parsed[k] || (k === "duration" ? 60 : "")}
              type={k === "duration" || k === "testCount" ? "number" : "text"}
              placeholder={label}
              min={k === "duration" ? 1 : 0}
              max={k === "duration" ? 360 : undefined}
            />
          </label>
        ))}
      </div>
      {parsed.testsRange && (
        <small>
          بازهٔ تست {parsed.testsRange} · با تغییر تعداد، بازه پاک می‌شود.
        </small>
      )}
      {error && <p className="ptoolWarning" role="alert">{error}</p>}
    </Form>
    </section>
  );
}
