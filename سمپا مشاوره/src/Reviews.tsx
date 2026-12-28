import { Plan, when, sessions } from "../plan";
import { reviewQueue, scheduleReviews } from "../scheduling";
import { StudioProps } from "./Distribution";
import { Version, Report } from "./types";
import { fa } from "./ui";
import "./plannerToolInteriors.css";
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
    <section className="ptool reviewsTool">
      <div className="ptoolContext"><div><small>مرورهای در انتظار</small><b>{fa(queue.length)}</b></div><div><small>قابل درج در روزهای آزاد</small><b>{fa(added.length)}</b></div></div>
      {!!missing.length && <div className="ptoolWarning"><b>مطالعهٔ اولیه ناتمام</b>{missing.map((t) => <p key={t.key}>{t.subject} {t.topic}</p>)}</div>}
      {queue.length ? <div className="ptoolRows" aria-label="فهرست مرورها">
        {queue.map(({ task, n, day }) => {
          const ready = added.some((a) => a.reviewOf === task.chain && a.interval === n);
          const label = ready ? "قابل درج" : day < 0 ? "گذشته" : day >= 7 * p.weeksCount ? "برنامه بعدی" : "ظرفیت کافی نیست";
          return <div className="ptoolRow" key={task.chain + "_" + n}>
            <span className="ptoolIndex">{fa(n)}</span>
            <div><b>{task.subject} {task.topic}</b><small>{when(p.startDate, day).caption} · فاصلهٔ {fa(n)} روز</small></div>
            <span className="ptoolBadge" data-ready={ready}>{label}</span>
          </div>;
        })}
      </div> : <p role="status" className="ptoolEmpty">مروری در انتظار نیست. فاصلهٔ مرور را در ویرایش پارت مشخص کن.</p>}
      <button className="primary" type="button" disabled={!added.length} onClick={() => apply(next)}>درج {fa(added.length)} مرور در روزهای آزاد</button>
    </section>
  );
}
