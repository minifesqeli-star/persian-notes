import { Plan, when, sessions } from "../plan";
import { reviewQueue, scheduleReviews } from "../scheduling";
import { StudioProps } from "./Distribution";
import { Version, Report } from "./types";
import { fa } from "./ui";
export function Reviews({
  p,
  capacity,
  apply,
  previous,
  rows,
}: StudioProps & { previous: Version | null; rows: Report[] }) {
  const queue = reviewQueue(p, previous?.plan);
  const next = scheduleReviews(p, capacity, previous?.plan);
  const added = sessions(next).filter((t) => !p.cells[t.key]);
  const missing = previous
    ? sessions(previous.plan).filter(
        (t) =>
          t.chain &&
          rows.some(
            (r) => r.version === previous._id && r.key === t.key && !r.done,
          ),
      )
    : [];
  return (
    <details open className="panel">
      <summary>مرورهای مرتبط · {fa(queue.length)} در انتظار</summary>
      <p>
        در ویرایش پارت فاصله‌های مرور را تعیین کن. برای مرورهایی که جا نشده‌اند
        یا خارج از بازه‌اند، تاریخ را بررسی کن.
      </p>
      {missing.map((t) => (
        <p key={t.key}>
          مطالعه اولیه ناتمام است · {t.subject} {t.topic}
        </p>
      ))}
      {queue.map(({ task, n, day }) => (
        <p key={task.chain + "_" + n}>
          {task.subject} {task.topic} · {when(p.startDate, day).caption} ·{" "}
          {added.some((a) => a.reviewOf === task.chain && a.interval === n)
            ? "قابل درج"
            : day < 0
              ? "گذشته"
              : day >= 7 * p.weeksCount
                ? "برنامه بعدی"
                : "ظرفیت کافی نیست"}
        </p>
      ))}
      <button disabled={!added.length} onClick={() => apply(next)}>
        درج {fa(added.length)} مرور در روزهای آزاد
      </button>
    </details>
  );
}
