import { useEffect, useState } from "react";
import { tasksFor, serial, when, saturday } from "../plan";
import type { Result } from "../academic";
import type { RecordData, Version } from "./types";
import { reportFor } from "../revisions";
import { api, fa } from "./ui";
import { stamp } from "./Goals";
export function PlanningEvidence({
  student,
  base,
  data,
  day,
  add,
  close,
}: {
  student: string;
  base: string;
  data: RecordData;
  day: ReturnType<typeof when>;
  add: (t: string) => void;
  close: () => void;
}) {
  const [results, set] = useState<Result[] | null>(),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let alive = true;
    set(undefined);
    api("exams/" + student)
      .then((v) => {
        if (alive) set(v.results);
      })
      .catch(() => {
        if (alive) set(null);
      });
    return () => {
      alive = false;
    };
  }, [student, attempt]);
  const start = when(saturday(day), -7);
  const first = serial(start);
  const [history, load] = useState<Version[] | null>();
  useEffect(() => {
    let active = true;
    load(undefined);
    // Only fetch the newest applicable version for each date, once per version.
    const ids = new Set<string>();
    for (let i = 0; i < 7; i++) {
      const record = data.versions.find((v) => {
        if (!v.plan.startDate) return false;
        const offset = first + i - serial(v.plan.startDate);
        return offset >= 0 && offset < 7 * v.plan.weeksCount;
      });
      if (record) ids.add(record._id);
    }
    Promise.all(
      [...ids].map((id) =>
        data.current?._id === id ? data.current : api(base + "/history/" + id),
      ),
    )
      .then((items) => {
        if (active) load(items);
      })
      .catch(() => {
        if (active) load(null);
      });
    return () => {
      active = false;
    };
  }, [first, data.versions, data.current, base, attempt]);
  const versions = history || [];
  const tasks = Array.from({ length: 7 }, (_, i) => {
    const offset = (v: (typeof versions)[number]) =>
      serial(start) + i - serial(v.plan.startDate);
    const v = versions.find(
      (v) => offset(v) >= 0 && offset(v) < 7 * v.plan.weeksCount,
    );
    return v
      ? tasksFor(v.plan)
          .filter((t) => t.day === offset(v) && t.categoryId !== "rest")
          .map((t) => ({ t, r: reportFor(data.reports, v, t.key) }))
      : [];
  }).flat();
  const pending = tasks.filter(({ r }) => !r?.done);
  return (
    <section className="planningEvidence" aria-label="عملکرد دانش‌آموز">
      <div className="row split">
        <h3>عملکرد دانش‌آموز</h3>
        <button onClick={close}>بستن</button>
      </div>
      <p>افزودن به {day.caption}</p>
      <h4>
        هفته قبل · {stamp(start)} تا {stamp(when(start, 6))}
      </h4>
      {history === null ? (
        <button onClick={() => retry(attempt + 1)}>
          دریافت تاریخچه ناموفق بود · تلاش دوباره
        </button>
      ) : !history ? (
        <p>در حال دریافت…</p>
      ) : tasks.length ? (
        <>
          <p>
            {fa(tasks.length - pending.length)} از {fa(tasks.length)} انجام شده
            · {fa(tasks.reduce((s, v) => s + (v.r?.minutes || 0), 0))} دقیقه
          </p>
          {pending.map(({ t, r }) => {
            const title = t.part < 0 ? t.topic : t.subject + " " + t.topic;
            return (
              <button key={t.key} onClick={() => add(title)}>
                ＋ {title} · {r ? "ناتمام" : "بدون گزارش"}
              </button>
            );
          })}
        </>
      ) : (
        <p>برنامه‌ای برای این هفته پیدا نشد.</p>
      )}
      <h4>تحلیل آزمون‌ها</h4>
      {results === null ? (
        <button onClick={() => retry(attempt + 1)}>
          دریافت نشد · تلاش دوباره
        </button>
      ) : !results ? (
        <p>در حال دریافت…</p>
      ) : !results.length ? (
        <p>هنوز نتیجه‌ای ثبت نشده.</p>
      ) : (
        results.slice(0, 3).map((r, i) => (
          <details key={r._id} open={!i}>
            <summary>
              {r.title} · {fa(r.percent)}٪
            </summary>
            <p>
              {fa(r.correct)} درست · {fa(r.wrong)} غلط · {fa(r.blank)} نزده
            </p>
            {Array.from(
              new Set(
                r.rows
                  .filter((t) => t.status !== "درست")
                  .map((t) => t.subject + " · " + t.topic),
              ),
            ).map((t) => (
              <button key={t} onClick={() => add("مرور " + t)}>
                ＋ مرور {t}
              </button>
            ))}
          </details>
        ))
      )}
    </section>
  );
}
