import { useState } from "react";
import {
  Plan,
  cell,
  parseDate,
  serial,
  when,
  dayString,
  faDayString,
  sessions,
} from "../plan";
import { distribute, volume } from "../scheduling";
import { Form, fa } from "./ui";
export type StudioProps = {
  p: Plan;
  day: number;
  capacity: number;
  apply: (v: Plan) => void;
};
export function Distribution({ p, day, capacity, apply }: StudioProps) {
  const [result, set] = useState<ReturnType<typeof distribute>>();
  const [reverse, pick] = useState(false);
  return (
    <details open className="panel">
      <summary>هدف حجمی و مسیر تا آزمون</summary>
      <div onChange={() => set(undefined)}>
        <Form
          label="محاسبه و پیش‌نمایش"
          save={async (v, f) => {
            const until =
              serial(parseDate(v.date)) -
              serial(p.startDate) -
              (v.rest ? 1 : 0);
            if (until <= day) throw Error("مهلت باید بعد از روز انتخابی باشد");
            const c = cell.parse({
              subject: v.subject,
              topic: v.topic,
              source: v.source,
              duration: v.duration,
              categoryId: "edu_test",
            });
            const items = reverse
              ? new FormData(f)
                  .getAll("steps")
                  .map((t) => ({ ...c, categoryId: String(t) }))
              : volume(c, +v.total, +v.size, +v.start);
            if (!items.length) throw Error("یک مرحله انتخاب کن");
            set(distribute(p, items, day, until, capacity, v.mode));
          }}
        >
          <small>
            از {when(p.startDate, day).caption} تا قبل از آزمون، با رعایت ظرفیت
            روز و زمان‌های آزاد
          </small>
          <label>
            درس
            <input required name="subject" maxLength={160} />
          </label>
          <label>
            مبحث
            <input required name="topic" maxLength={300} />
          </label>
          <label>
            منبع
            <input name="source" maxLength={160} />
          </label>
          <label>
            تاریخ شمسی آزمون
            <input
              required
              name="date"
              defaultValue={faDayString(when(p.startDate, p.weeksCount * 7))}
            />
          </label>
          <label>
            توزیع
            <select
              name="mode"
              onChange={(e) => pick(e.target.value === "reverse")}
            >
              <option value="balanced">متعادل بر اساس ظرفیت</option>
              <option value="early">ابتدای بازه</option>
              <option value="holiday">اولویت جمعه</option>
              <option value="reverse">برنامه‌ریزی معکوس تا آزمون</option>
            </select>
          </label>
          <label>
            <input type="checkbox" name="rest" />
            روز قبل آزمون خالی بماند
          </label>
          {reverse ? (
            [
              "video",
              "textbook",
              "edu_test",
              "mastery_test",
              "timed_test",
              "review_book",
              "exam_time",
              "exam_analysis",
            ].map((id) => (
              <label key={id}>
                <input type="checkbox" name="steps" value={id} defaultChecked />
                {p.categories.find((c) => c.id === id)?.label || id}
              </label>
            ))
          ) : (
            <>
              <label>
                حجم کل تست
                <input
                  required
                  type="number"
                  min={1}
                  max={10000}
                  name="total"
                />
              </label>
              <label>
                اولین شماره
                <input
                  required
                  type="number"
                  min={1}
                  name="start"
                  defaultValue={1}
                />
              </label>
              <label>
                تست هر پارت
                <input
                  required
                  type="number"
                  min={1}
                  max={500}
                  name="size"
                  defaultValue={30}
                />
              </label>
            </>
          )}
          <label>
            دقیقه برای هر پارت
            <input
              type="number"
              required
              min={1}
              max={360}
              name="duration"
              defaultValue={60}
            />
          </label>
        </Form>
      </div>
      {result && (
        <div role="status">
          {sessions(result.p)
            .filter((t) => !p.cells[t.key])
            .map((t) => (
              <p key={t.key}>
                {when(p.startDate, t.day).caption} · پارت {fa(t.part + 1)} ·{" "}
                {t.subject}{" "}
                {t.testsRange ||
                  p.categories.find((c) => c.id === t.categoryId)?.label}
              </p>
            ))}
          {result.missing ? (
            <p>{fa(result.missing)} دقیقه جا نشد. ظرفیت یا حجم را تغییر بده.</p>
          ) : (
            <button onClick={() => apply(result.p)}>افزودن به پیش‌نویس</button>
          )}
        </div>
      )}
    </details>
  );
}
