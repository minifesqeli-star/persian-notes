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
    <details>
      <summary>مقایسه · {fa(rows.length)} تغییر در پارت‌ها</summary>
      {rows.map((t) => (
        <p key={t.key}>
          <del>{t.before}</del>
          <br />
          {t.after}
          {t.after === t.before && " · جزئیات تغییر کرده"}
        </p>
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
    <>
      <details open>
        <summary>بازیابی و مقایسه نسخه‌ها</summary>
        {!data.versions.length && (
          <p>هنوز نسخه‌ای برای بازیابی ثبت نشده است.</p>
        )}
        {data.versions.map((v) => (
          <button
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
            {v.plan.meta.title} · {new Date(v.at).toLocaleString("fa-IR")}
          </button>
        ))}
      </details>
      {prev && !!backlog.length && (
        <details>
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
                <label key={t.key}>
                  <input type="checkbox" name="task" value={t.key} />
                  {when(prev.plan.startDate, t.day).caption} · {c.subject}{" "}
                  {c.topic} · {c.testCount || "۰"} تست · {fa(c.duration || 0)}{" "}
                  دقیقه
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
      <small role="status">{msg}</small>
      {candidate && (
        <>
          <Changes before={p} after={candidate} />
          <button onClick={() => apply(candidate)}>
            اعمال نسخه در پیش‌نویس
          </button>
          <button onClick={() => set(undefined)}>انصراف</button>
        </>
      )}
    </>
  );
}
