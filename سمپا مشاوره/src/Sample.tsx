import { useState } from "react";
import { blank, when, times, sessions } from "../plan";
import { Brand, fa } from "./ui";
const data = [
  ["ژنتیک", "محلول‌ها", "توابع"],
  ["گردش مواد", "حرکت‌شناسی", "معادله"],
  ["تنظیم عصبی", "استوکیومتری", "احتمال"],
  ["ژنتیک", "دینامیک", "حد"],
  ["گردش مواد", "محلول‌ها", "توابع"],
  ["آزمون ترکیبی", "بررسی سؤال‌های غلط", "حل دوباره"],
  ["مرور نکات", "جبران عقب‌ماندگی", "تعیین هدف هفته بعد"],
];
function sample() {
  const p = blank("", "تجربی", "سمپا مشاوره");
  p.weeksCount = 1;
  p.parts = p.parts.slice(0, 3);
  p.breakMinutes = 30;
  p.meta.title = "هفتهٔ مرور و تمرین";
  data.forEach((row, d) =>
    row.forEach((topic, i) => {
      p.cells[d + "_" + i] = {
        subject:
          d >= 5
            ? "جمع‌بندی"
            : ["زیست‌شناسی", d % 2 ? "فیزیک" : "شیمی", "ریاضی"][i],
        topic,
        categoryId:
          d === 5 ? "exam_analysis" : d === 6 ? "review_book" : "edu_test",
        testCount: d < 5 ? String(15 - i * 5) : "",
      };
    }),
  );
  return p;
}
export default function Sample() {
  const [p] = useState(sample),
    [day, set] = useState(0),
    [checks, tick] = useState<string[]>([]);
  return (
    <>
      <label>
        نمونهٔ یک هفته مرور کنکور تجربی
        <select value={day} onChange={(e) => set(+e.target.value)}>
          {data.map((_, i) => (
            <option value={i} key={i}>
              {when(p.startDate, i).caption}
            </option>
          ))}
        </select>
      </label>
      {sessions(p)
        .filter((v) => v.day === day)
        .map((v) => (
          <label key={v.key} className="panel row">
            <input
              type="checkbox"
              checked={checks.includes(v.key)}
              onChange={() =>
                tick(
                  checks.includes(v.key)
                    ? checks.filter((k) => k !== v.key)
                    : [...checks, v.key],
                )
              }
            />
            <bdi>{times(p)[v.part].range}</bdi>
            {v.subject} • {v.topic} {v.tests > 0 && fa(v.tests) + " تست"}
          </label>
        ))}
      <small>پیشرفت در برنامهٔ نمونه • {fa(checks.length)} از ۲۱ پارت</small>
      <a
        className="btn"
        download="sampa-week.json"
        href={
          "data:application/json;charset=utf-8," +
          encodeURIComponent(JSON.stringify(p))
        }
      >
        دانلود قالب برنامه برای برنامه‌ساز
      </a>
    </>
  );
}

export function SamplePage() {
  return (
    <div className="wrap samplePage">
      <header>
        <Brand />
        <a href="/" className="btn">
          بازگشت به خانه
        </a>
      </header>
      <main id="content" className="stack">
        <h1>نمونه برنامهٔ هفتگی کنکور تجربی</h1>
        <p>
          یک روز رو انتخاب کن و پارت‌های مرور و تمرین رو ببین. تیک‌های این نمونه
          فقط تا وقتی این صفحه بازه باقی می‌مونن.
        </p>
        <section className="stack panel">
          <Sample />
        </section>
        <div className="row split">
          <a href="/study-plan.html">راهنمای تنظیم برنامه</a>
          <a className="btn primary" href="/#/signup">
            درخواست برنامهٔ شخصی
          </a>
        </div>
      </main>
    </div>
  );
}
