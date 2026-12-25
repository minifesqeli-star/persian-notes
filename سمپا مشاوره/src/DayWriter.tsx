import { useState } from "react";
import { Plan, limit, conflicts, times, when } from "../plan";
import { quick } from "../quick";
import { fa, Form } from "./ui";
import "./plannerToolInteriors.css";
export function DayWriter({
  p,
  day,
  subjects,
  books,
  apply,
}: {
  p: Plan;
  day: number;
  subjects: string[];
  books: string[];
  apply: (p: Plan) => void;
}) {
  const [next, set] = useState<Plan>();
  const [lines, setLines] = useState("");
  const empty = Array.from({ length: limit(p, day) }, (_, j) => j).filter(
    (j) => !p.cells[day + "_" + j] && !conflicts(p, day, j),
  );
  const lineCount = lines.split("\n").filter(t => t.trim()).length;
  const blocked = p.blocked.includes(day);
  return (
    <section className="ptool dayWriterTool">
      <div className="ptoolContext"><div><small>روز انتخابی</small><b>{when(p.startDate, day).caption}</b></div><div><small>خانه‌های آزاد</small><b>{fa(empty.length)} پارت</b></div></div>
      {blocked || !empty.length ? <p className="ptoolWarning" role="status">{blocked ? "روز تعطیل است." : "برای این روز خانهٔ آزاد وجود ندارد."}</p> : <>
      <div className="ptoolSlots" aria-label="پارت‌های آزاد">{empty.map(i => <span key={i}>پارت {fa(i + 1)}</span>)}</div>
      <Form
        label="بررسی سطرها"
        save={async (v) => {
          if (p.blocked.includes(day)) throw Error("روز تعطیل است");
          const lines = v.lines
            .split("\n")
            .map((t) => t.trim())
            .filter(Boolean);
          if (!lines.length || lines.length > empty.length)
            throw Error("به تعداد خانه‌های آزاد سطر وارد کن.");
          const candidate = structuredClone(p);
          for (const [i, t] of lines.entries())
            candidate.cells[day + "_" + empty[i]] = quick(t, subjects, books);
          const slots = times(candidate, day);
          if (
            slots.some(
              (t, j) =>
                candidate.cells[day + "_" + j] &&
                (t.end > 1440 || conflicts(candidate, day, j)),
            )
          )
            throw Error(
              "با این مدت‌ها زمان کافی نیست. مدت یا ساعت شروع را تغییر بده.",
            );
          set(candidate);
        }}
      >
        <label>
          هر سطر یک پارت
          <textarea
            required
            rows={7}
            maxLength={4200}
            name="lines"
            value={lines}
            onChange={e => { setLines(e.target.value); set(undefined); }}
            placeholder={
              "زیست دوازدهم فصل ۲ تست ۱ تا ۲۰ ۴۵ دقیقه\nشیمی مرور فصل ۱ ۳۰ دقیقه"
            }
          />
        </label>
        <small className={lineCount > empty.length ? "ptoolWarning" : "ptoolHint"}>{fa(lineCount)} سطر از {fa(empty.length)} خانهٔ آزاد</small>
      </Form>
      {next && (
        <section className="ptoolPreview" aria-label="پیش‌نمایش پارت‌های روز">
          <div className="ptoolHead"><h3>پیش‌نمایش پارت‌ها</h3><small>{fa(empty.filter(i => next.cells[day + "_" + i]).length)} پارت</small></div>
          <div className="ptoolRows">
            {empty.map(i => {
              const c = next.cells[day + "_" + i];
              return c && <div key={i} className="ptoolRow">
                <span className="ptoolIndex">{fa(i + 1)}</span>
                <div><b>{[c.subject,c.grade,c.chapter,c.topic].filter(Boolean).join(" · ")}</b><small>{[c.source,c.pages,c.testsRange].filter(Boolean).join(" · ")}</small></div>
                <bdi className="ptoolRowMeta">{times(next, day)[i].range}</bdi>
              </div>;
            })}
          </div>
          <div className="ptoolActions"><button className="primary" type="button" onClick={() => apply(next)}>ثبت یک‌جای پارت‌ها</button><button className="ptoolSecondary" type="button" onClick={() => set(undefined)}>انصراف</button></div>
        </section>
      )}
      </>}
    </section>
  );
}
