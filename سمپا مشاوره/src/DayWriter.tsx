import { useState } from "react";
import { Plan, limit, conflicts, times, when } from "../plan";
import { quick } from "../quick";
import { fa, Form } from "./ui";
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
  const empty = Array.from({ length: limit(p, day) }, (_, j) => j).filter(
    (j) => !p.cells[day + "_" + j] && !conflicts(p, day, j),
  );
  return (
    <>
      <p>
        {when(p.startDate, day).caption} · {fa(empty.length)} خانه آزاد
      </p>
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
          هر سطر یک پارت، به ترتیب اولین خانه‌های آزاد
          <textarea
            required
            rows={7}
            maxLength={4200}
            name="lines"
            onChange={() => set(undefined)}
            placeholder={
              "زیست دوازدهم فصل ۲ تست ۱ تا ۲۰ ۴۵ دقیقه\nشیمی مرور فصل ۱ ۳۰ دقیقه"
            }
          />
        </label>
      </Form>
      {next && (
        <>
          <div>
            {empty.map((i) => {
              const c = next.cells[day + "_" + i];
              return (
                c && (
                  <div key={i} className="flowLine">
                    <bdi>{times(next, day)[i].range}</bdi>
                    <span>
                      {[
                        c.subject,
                        c.grade,
                        c.chapter,
                        c.topic,
                        c.source,
                        c.pages,
                        c.testsRange,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </div>
                )
              );
            })}
          </div>
          <button className="primary" onClick={() => apply(next)}>
            ثبت یک‌جای پارت‌ها
          </button>
        </>
      )}
    </>
  );
}
