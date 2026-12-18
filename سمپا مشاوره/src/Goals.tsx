import { Plan, setGoals, when, saturday, serial } from "../plan";
import { fa } from "./ui";
export function Goals({
  p,
  day,
  select,
  change,
  start,
}: {
  p: Plan;
  day: number;
  select: (d: number) => void;
  change: (f: (x: Plan) => void) => void;
  start: () => void;
}) {
  const base = day >= 7 ? 7 : 0;
  const days = Array.from({ length: 7 }, (_, i) => base + i);
  return (
    <section className="goalBook">
      <div className="weekTop">
        <div>
          <h3>اهداف روزانه</h3>
          <small>هر خط یک هدف است. می‌توانی کل فهرست را یک‌جا بچسبانی.</small>
        </div>
        <div className="row">
          <button
            aria-label="انتقال برنامه به هفته قبل"
            onClick={() =>
              change((x) => {
                x.startDate = saturday(when(x.startDate, -7));
              })
            }
          >
            →
          </button>
          <b>
            {when(p.startDate, base).caption} تا{" "}
            {when(p.startDate, base + 6).caption}
          </b>
          <button
            aria-label="انتقال برنامه به هفته بعد"
            onClick={() =>
              change((x) => {
                x.startDate = saturday(when(x.startDate, 7));
              })
            }
          >
            ←
          </button>
        </div>
      </div>
      {serial(p.startDate) !== serial(saturday(p.startDate)) && (
        <button
          onClick={() =>
            change((x) => {
              x.startDate = saturday(p.startDate);
            })
          }
        >
          تنظیم شروع روی شنبهٔ همین هفته
        </button>
      )}
      <div className="goalTabs">
        {Array.from({ length: p.weeksCount }, (_, w) => (
          <button
            key={w}
            aria-pressed={base === 7 * w}
            onClick={() => select(w * 7)}
          >
            هفته {fa(w + 1)}
          </button>
        ))}
        {p.weeksCount === 1 && (
          <button
            onClick={() => {
              change((x) => {
                x.weeksCount = 2;
              });
              select(7);
            }}
          >
            ＋ هفته دوم
          </button>
        )}
        <button onClick={start}>
          {p.parts.length ? "ویرایش پارت‌ها" : "＋ افزودن پارت‌بندی"}
        </button>
      </div>
      {days.map((i) => {
        const date = when(p.startDate, i),
          items = p.goals?.[i] || [],
          n = items.filter((a) => a.text.trim()).length;
        return (
          <div key={i} className={"goalLine" + (day === i ? " writing" : "")}>
            <label htmlFor={"goals-" + i}>
              <b>{date.caption.split(" ")[0]}</b>
              <small>
                {fa(date.month)} / {fa(date.day)}
              </small>
            </label>
            {p.blocked.includes(i) ? (
              <button
                onClick={() =>
                  change((x) => {
                    x.blocked = x.blocked.filter((d) => d !== i);
                  })
                }
              >
                تعطیل · فعال کن
              </button>
            ) : (
              <textarea
                id={"goals-" + i}
                onFocus={() => select(i)}
                aria-label={"اهداف " + date.caption}
                rows={Math.min(12, Math.max(2, items.length + 1))}
                placeholder={
                  i === base
                    ? "مثلاً مرور فصل اول زیست\nحل ۲۰ تست تابع"
                    : "هدف‌های این روز…"
                }
                value={items.map((a) => a.text).join("\n")}
                onChange={(e) => change((x) => setGoals(x, i, e.target.value))}
              />
            )}
            <small>{n ? fa(n) + " هدف" : "—"}</small>
          </div>
        );
      })}
      <div className="goalFoot">
        <small>بدون ساعت و مدت اجباری · هر هدف گزارش جدا دارد</small>
        <button
          onClick={() =>
            change((x) => {
              x.blocked = x.blocked.includes(day)
                ? x.blocked.filter((d) => d !== day)
                : [...x.blocked, day];
            })
          }
        >
          {p.blocked.includes(day) ? "فعال کردن" : "تعطیل کردن"}{" "}
          {when(p.startDate, day).caption}
        </button>
      </div>
    </section>
  );
}
