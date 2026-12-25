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
import "./plannerToolInteriors.css";
export type StudioProps = {
  p: Plan;
  day: number;
  capacity: number;
  apply: (v: Plan) => void;
};
export function Distribution({ p, day, capacity, apply }: StudioProps) {
  const [result, set] = useState<ReturnType<typeof distribute>>();
  const [reverse, pick] = useState(false);
  const placed = result ? sessions(result.p).filter((t) => !p.cells[t.key]) : [];
  return (
    <section className="ptool distributionTool">
      <div className="ptoolContext"><div><small>شروع توزیع</small><b>{when(p.startDate, day).caption}</b></div><div><small>ظرفیت روزانه</small><b>{capacity > 0 ? fa(capacity) + " دقیقه" : "ثبت نشده"}</b></div></div>
      <div className="ptoolGroup" onChange={() => set(undefined)}>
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
          <h3>مبحث و مهلت</h3>
          <div className="ptoolFields">
          <label>
            درس
            <input required name="subject" maxLength={160} placeholder="نام درس" />
          </label>
          <label>
            مبحث
            <input required name="topic" maxLength={300} placeholder="نام مبحث" />
          </label>
          <label>
            تاریخ شمسی آزمون
            <input
              required
              name="date"
              defaultValue={faDayString(when(p.startDate, p.weeksCount * 7))}
            />
          </label>
          </div>
          <h3>شیوهٔ توزیع</h3>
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
          <details className="ptoolMore"><summary>تنظیمات تکمیلی <small>منبع و روز استراحت</small></summary><label>منبع<input name="source" maxLength={160} placeholder="اختیاری" /></label><label className="ptoolCheck"><input type="checkbox" name="rest" /> روز قبل آزمون خالی بماند</label></details>
          {reverse ? (
            <fieldset className="ptoolChoiceGrid"><legend>مراحل مطالعه</legend>{[
              "video",
              "textbook",
              "edu_test",
              "mastery_test",
              "timed_test",
              "review_book",
              "exam_time",
              "exam_analysis",
            ].map((id) => (
              <label className="ptoolCheck" key={id}>
                <input type="checkbox" name="steps" value={id} defaultChecked />
                {p.categories.find((c) => c.id === id)?.label || id}
              </label>
            ))}</fieldset>
          ) : (
            <div className="ptoolFields ptoolFieldsThree">
              <label>
                حجم کل تست
                <input
                  required
                  type="number"
                  min={1}
                  max={10000}
                  name="total"
                  placeholder="تعداد تست"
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
            </div>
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
        <section className="ptoolPreview" aria-label="پیش‌نمایش توزیع" role="status">
          <div className="ptoolHead"><h3>پیش‌نمایش توزیع</h3><small>{fa(placed.length)} پارت</small></div>
          <div className="ptoolRows">
          {placed.map((t) => (
            <div className="ptoolRow" key={t.key}>
              <span className="ptoolIndex">{fa(t.part + 1)}</span>
              <div><b>{t.subject} {t.topic}</b><small>{when(p.startDate, t.day).caption} · پارت {fa(t.part + 1)}</small></div>
              <span className="ptoolRowMeta">{t.testsRange || p.categories.find((c) => c.id === t.categoryId)?.label}</span>
            </div>
          ))}
          </div>
          {result.missing ? (
            <><p className="ptoolWarning">{fa(result.missing)} دقیقه جا نشد. ظرفیت یا حجم را تغییر بده.</p><button className="ptoolSecondary" type="button" onClick={() => set(undefined)}>بستن پیش‌نمایش</button></>
          ) : (
            <div className="ptoolActions"><button className="primary" type="button" onClick={() => apply(result.p)}>افزودن به پیش‌نویس</button><button className="ptoolSecondary" type="button" onClick={() => set(undefined)}>انصراف</button></div>
          )}
        </section>
      )}
    </section>
  );
}
