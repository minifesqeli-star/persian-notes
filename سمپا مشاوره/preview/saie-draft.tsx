import { createRoot } from "react-dom/client";
import { useState } from "react";
import "../src/style.css";
import "../src/plannerDrawer.css";
import { Assistant } from "../src/Assistant";
import { newWeek, when, times, tasksFor, type Plan } from "../plan";
import { fa } from "../src/ui";
import type { Student, RecordData } from "../src/types";
import "./saie-draft.css";

const profile: Student = {
  student: "sample",
  coach: "demo",
  name: "سارا محمدی",
  grade: "دوازدهم تجربی",
  goal: "کنکور",
  exams: "ماز",
  level: "متوسط",
  availability: "",
  resources: "",
  preferred: "",
};
const data: RecordData = {
  current: null,
  versions: [],
  draft: null,
  events: [],
  reports: [],
  templates: [],
};
// Keep the isolated sample on a real exam week, independent of the device date.
const fresh = () => ({
  ...newWeek(profile.name, profile.grade, "مشاور نمونه"),
  startDate: { year: 1405, month: 10, day: 5 },
});
function Preview() {
  const [p, setP] = useState(fresh),
    [saved, show] = useState(false);
  const tasks = tasksFor(p);
  function apply(next: Plan) {
    setP(next);
    show(true);
    window.scrollTo(0, 0);
  }
  return (
    <main className="saieDemo planDrawer" dir="rtl">
      <header>
        <img src="/mark.svg" width="44" height="38" alt="سمپا" />
        <div>
          <h1>دستیار برنامه‌ساز</h1>
          <p>{profile.name} · پروندهٔ نمونه</p>
        </div>
        <b>سمپا مشاوره</b>
      </header>
      <div className="drawerContent">
        {saved ? (
          <section className="demoResult">
            <h2>پیش‌نویس آماده است</h2>
            <p>{fa(tasks.length)} فعالیت در تقویم نمونه · بدون انتشار</p>
            {Array.from({ length: p.weeksCount * 7 }, (_, d) => {
              const day = tasks.filter((x) => x.day === d);
              return day.length ? (
                <article key={d}>
                  <h3>
                    {when(p.startDate, d).caption} ·{" "}
                    {fa(day.reduce((n, t) => n + t.tests, 0))} تست
                  </h3>
                  {day.map((t) => (
                    <p key={t.key}>
                      <bdi dir="ltr">
                        {times(p, d)[t.part]?.range.replace(
                          /\d/g,
                          (d) => "۰۱۲۳۴۵۶۷۸۹"[+d],
                        )}
                      </bdi>
                      {" · "}
                      <b>{t.subject}</b> · {t.topic} · {fa(t.duration)} دقیقه
                      {t.tests > 0 ? " · " + fa(t.tests) + " تست" : ""}
                    </p>
                  ))}
                </article>
              ) : null;
            })}
            <button
              onClick={() => {
                setP(fresh());
                show(false);
                window.scrollTo(0, 0);
              }}
              className="primary"
            >
              ساخت برنامهٔ جدید
            </button>
          </section>
        ) : (
          <Assistant
            p={p}
            student={profile.student}
            capacity={0}
            apply={apply}
            profile={profile}
            data={data}
            base="study/sample"
          />
        )}
      </div>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<Preview />);
