import { reportFor } from "../revisions";
import { useEffect, useState } from "react";
import { warnings } from "../quality";
import { Plan, sessions, when } from "../plan";
import { api, fa } from "./ui";
import { RecordData, Student } from "./types";
import type { Result } from "../academic";
export function Quality({
  p,
  data,
  s,
  ignored,
  ignore,
  jump,
}: {
  p: Plan;
  data: RecordData;
  s: Student;
  ignored: string[];
  ignore: (keys: string[]) => void;
  jump: (k: string) => void;
}) {
  const tasks = sessions(p),
    issues = warnings(p, s.dailyMinutes || 0, data.reports).filter(
      (w) => !ignored.includes(w.key + w.reason),
    );
  const old = data.current ? sessions(data.current.plan) : [];
  const actual = old.flatMap(
    (t) => reportFor(data.reports, data.current!, t.key) ?? [],
  );
  const subjects = [
    ...new Set(
      [...old, ...tasks, ...actual].map((t) => t.subject).filter(Boolean),
    ),
  ];
  const sum = (list: typeof tasks, subject: string) =>
    list.reduce((a, t) => a + (t.subject === subject ? t.duration : 0), 0);
  return (
    <details open className="panel">
      <summary>
        کنترل برنامه · {fa(issues.length)} نکته ·{" "}
        {fa(
          tasks
            .filter((t) => t.categoryId.startsWith("review"))
            .reduce((a, t) => a + t.duration, 0),
        )}{" "}
        دقیقه مرور
      </summary>
      {issues.map((w) => {
        const [d, i] = w.key.split("_").map(Number);
        return (
          <div className="row" key={w.key + w.reason}>
            <button onClick={() => jump(w.key)}>
              {when(p.startDate, d).caption} · پارت {fa(i + 1)}
            </button>
            {w.reason}
            <button onClick={() => ignore([...ignored, w.key + w.reason])}>
              نادیده بگیر
            </button>
          </div>
        );
      })}
      {!!ignored.length && (
        <button onClick={() => ignore([])}>نمایش همه</button>
      )}
      <p>مقایسه به دقیقه · گزارش ثبت‌نشده با خط تیره مشخص شده</p>
      <div className="tableBox">
        <table>
          <thead>
            <tr>
              {["درس", "آخرین انتشار", "گزارش واقعی", "پیش‌نویس"].map((t) => (
                <th key={t}>{t}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {subjects.map((t) => (
              <tr key={t}>
                <th>{t}</th>
                <td>{fa(sum(old, t))}</td>
                <td>
                  {actual.some((r) => r.subject === t)
                    ? fa(
                        actual.reduce(
                          (a, r) => a + (r.subject === t ? r.minutes : 0),
                          0,
                        ),
                      )
                    : "—"}
                </td>
                <td>{fa(sum(tasks, t))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}
export function Evidence({
  s,
  data,
  subject,
}: {
  s: Student;
  data: RecordData;
  subject: string;
}) {
  const [results, set] = useState<Result[]>([]);
  useEffect(() => {
    api("exams/" + s.student)
      .then((v) => set(v.results))
      .catch(() => set([]));
  }, [s.student]);
  const rows = data.reports.filter((r) => r.subject === subject),
    review = s.subjects?.find((r) => r.subject === subject);
  const scores = results
    .map((r) => r.rows.filter((q) => q.subject === subject))
    .filter((r) => r.length)
    .slice(0, 3);
  const all = scores.flat();
  const recent = (days: number) =>
    data.reports
      .filter((r) => Date.parse(r.at) > Date.now() - days * 86400000)
      .reduce((a, r) => a + r.minutes, 0);
  return (
    <details open>
      <summary>
        شواهد عملکرد {subject} · {fa(rows.length)} گزارش
      </summary>
      <p>
        میانگین روزانه کل با احتساب روزهای بدون گزارش · ۷ روز{" "}
        {fa(Math.round(recent(7) / 7))} و ۳۰ روز{" "}
        {fa(Math.round(recent(30) / 30))} دقیقه
      </p>
      {review && (
        <p>
          {review.rating} · قوت {review.strong || "—"} · ضعف{" "}
          {review.weak || "—"}
        </p>
      )}
      {!!rows.length && (
        <p>
          آخرین گزارش {new Date(rows[0].at).toLocaleDateString("fa-IR")} ·{" "}
          {fa(rows.filter((r) => r.done).length)} تکمیل‌شده از {fa(rows.length)}
        </p>
      )}
      {!!all.length && (
        <p>
          درصد با نمره منفی در {fa(scores.length)} آزمون اخیر ·{" "}
          {fa(
            Math.round(
              (100 *
                (all.filter((r) => r.status === "درست").length -
                  all.filter((r) => r.status === "غلط").length / 3)) /
                all.length,
            ),
          )}
          ٪ · مباحث غلط یا نزده{" "}
          {Array.from(
            new Set(all.filter((r) => r.status !== "درست").map((r) => r.topic)),
          )
            .slice(0, 5)
            .join("، ") || "ندارد"}
        </p>
      )}
    </details>
  );
}
