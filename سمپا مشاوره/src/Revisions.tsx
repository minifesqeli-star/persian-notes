import "./plannerEvidenceInteriors.css";
import { useState } from "react";
import { Plan, sessions, when, cell } from "../plan";
import { diff, remaining, reportFor } from "../revisions";
import { distribute } from "../scheduling";
import { RecordData } from "./types";
import { fa, api, Form } from "./ui";
import { StudioProps } from "./Distribution";
export function Changes({ before, after }: { before: Plan; after: Plan }) {
  const rows = diff(before, after);
  return (
    <details className="ptei ptei-diff" open>
      <summary>مقایسه · {fa(rows.length)} تغییر در پارت‌ها</summary>
      {rows.map((t) => (
        <article className="ptei-diffRow" key={t.key}>
          <div><small>قبل</small><del>{t.before||"—"}</del></div>
          <div><small>بعد</small><strong>{t.after||"—"}</strong>{t.after === t.before && <small>جزئیات تغییر کرده</small>}</div>
        </article>
      ))}
    </details>
  );
}
type Props = StudioProps & {
  data: RecordData;
  base: string;
  backlog: ReturnType<typeof sessions>;
};
export function Revisions({
  p,
  data,
  base,
  day,
  capacity,
  apply,
  backlog,
}: Props) {
  const [candidate, set] = useState<Plan>(),
    [msg, tell] = useState("");
  const prev = data.current;
  return (
    <section className="ptei ptei-revisions">
      <details open className="ptei-fold">
        <summary>بازیابی و مقایسه نسخه‌ها <small>{fa(data.versions.length)} نسخه</small></summary>
        <p className="ptei-muted">نسخه‌ای را برای مقایسه انتخاب کن؛ تا زمان تأیید، برنامه تغییر نمی‌کند.</p>
        {!data.versions.length && (
          <p>هنوز نسخه‌ای برای بازیابی ثبت نشده است.</p>
        )}
        {data.versions.map((v) => (
          <button
            className="ptei-version"
            key={v._id}
            onClick={async () => {
              try {
                set((await api(base + "/history/" + v._id)).plan);
                tell("");
              } catch (e) {
                tell(String(e));
              }
            }}
          >
            <span><b>{v.plan.meta.title}</b><small>{new Date(v.at).toLocaleString("fa-IR")}</small></span><span aria-hidden="true">‹</span>
          </button>
        ))}
      </details>
      {prev && !!backlog.length && (
        <details className="ptei-fold">
          <summary>جبران کارهای ناتمام · {fa(backlog.length)}</summary>
          <Form
            label="پیش‌نمایش جبران"
            save={async (v, f) => {
              const keys = new FormData(f).getAll("task");
              if (!keys.length) throw Error("یک پارت انتخاب کن");
              const items = backlog
                .filter((t) => keys.includes(t.key))
                .map((t) => remaining(t, reportFor(data.reports, prev, t.key)));
              const first = v.mode === "next" ? 7 : day;
              const result = distribute(
                p,
                items,
                first,
                p.weeksCount * 7,
                capacity,
                v.mode === "next" ? "early" : v.mode,
              );
              tell(
                result.missing
                  ? fa(result.missing) +
                      " دقیقه جا نشد. فقط موارد نشان‌داده‌شده افزوده می‌شوند."
                  : "",
              );
              set(result.p);
            }}
          >
            {backlog.map((t) => {
              const c = remaining(t, reportFor(data.reports, prev, t.key));
              return (
                <label className="ptei-choice" key={t.key}>
                  <input type="checkbox" name="task" value={t.key} />
                  <span><b>{c.subject} · {c.topic}</b><small>{when(prev.plan.startDate, t.day).caption} · {c.testCount || "۰"} تست · {fa(c.duration || 0)} دقیقه</small></span>
                </label>
              );
            })}
            <label>
              انتقال
              <select name="mode">
                <option value="early">اولین زمان آزاد از روز انتخابی</option>
                <option value="balanced">تقسیم بین روزهای باقی‌مانده</option>
                {p.weeksCount === 2 && day < 7 && (
                  <option value="next">هفته دوم</option>
                )}
              </select>
            </label>
          </Form>
        </details>
      )}
      {msg&&<p role="status" className="ptei-muted">{msg}</p>}
      {candidate && (
        <>
          <Changes before={p} after={candidate} />
          <div className="ptei-actions"><button className="primary" onClick={() => apply(candidate)}>
            اعمال نسخه در پیش‌نویس
          </button>
          <button onClick={() => set(undefined)}>انصراف</button></div>
        </>
      )}
    </section>
  );
}
