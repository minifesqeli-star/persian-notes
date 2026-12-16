import { useEffect, useState } from "react";
import { BellIcon } from "@solar-icons/react/bold-duotone";
import { Modal, api, fa } from "./ui";
import { Report } from "./types";
type Pulse = {
  name: string;
  student: string;
  assigned: boolean;
  pending: number;
  remaining: number | null;
  latest?: string;
  published?: string;
  meeting?: string;
  event?: { kind: string; at: string };
  score?: { percent: number; at: string };
};
const date = (d: string) =>
  new Date(d).toLocaleString("fa-IR", {
    dateStyle: "short",
    timeStyle: "short",
    timeZone: "Asia/Tehran",
  });
export function usePulse(uid?: string, revision = 0) {
  const [rows, set] = useState<Pulse[]>([]);
  useEffect(() => {
    if (!uid) return;
    let valid = true;
    const load = () => {
      if (!document.hidden)
        api("pulse")
          .then((v) => {
            if (valid) set(v);
          })
          .catch(() => {});
    };
    load();
    const timer = setInterval(load, 45000);
    return () => {
      valid = false;
      clearInterval(timer);
    };
  }, [uid, revision]);
  return rows;
}
export function Summary({ v }: { v?: Pulse }) {
  if (!v) return null;
  return (
    <div className="row">
      {!v.assigned ? (
        <small>منتظر تعیین مشاور</small>
      ) : (
        <>
          <small className="tag">
            {v.remaining === null
              ? "بدون برنامه"
              : v.remaining <= 0
                ? "برنامه تمام شده"
                : fa(v.remaining) + " روز تا پایان"}
          </small>
          {v.pending > 0 && <small>{fa(v.pending)} پارت باز تا امروز</small>}
          {v.latest && <small>گزارش • {date(v.latest)}</small>}
          {v.meeting && <small>جلسه • {date(v.meeting)}</small>}
          {v.score && <small>آخرین نتیجه • {fa(v.score.percent)}٪</small>}
        </>
      )}
    </div>
  );
}
export function Alerts({
  rows,
  coach,
  visit,
}: {
  rows: Pulse[];
  coach: boolean;
  visit: (s: string, p: string) => void;
}) {
  const [visible, open] = useState(false);
  const notices = rows
    .flatMap((r) => {
      const events: Array<{
        at: string;
        label: string;
        page: string;
        id: string;
      }> = [];
      function add(at: string | undefined, label: string, page: string) {
        if (at)
          events.push({
            at,
            label: r.name + " • " + label,
            page,
            id: r.student,
          });
      }
      if (r.event)
        add(
          r.event.at,
          ["analysis", "exam"].includes(r.event.kind)
            ? "پیام آزمون"
            : "پیام یا جلسه",
          ["analysis", "exam"].includes(r.event.kind) ? "آزمون" : "گفت‌وگو",
        );
      if (coach) {
        add(r.latest, "گزارش مطالعه", "گزارش‌ها");
        add(r.score?.at, "نتیجه آزمون", "آزمون");
      } else add(r.published, "انتشار برنامه", "برنامه");
      add(r.meeting, "جلسه پیش رو", "گفت‌وگو");
      return events;
    })
    .sort((a, b) => b.at.localeCompare(a.at));
  return (
    <>
      <button
        className="icon"
        title="رویدادها"
        aria-label="رویدادها"
        onClick={() => open(true)}
      >
        <BellIcon />
      </button>
      {visible && (
        <Modal title="رویدادها و یادآوری‌ها" close={() => open(false)}>
          {!notices.length && <p>رویدادی ثبت نشده.</p>}
          {notices.map((e, i) => (
            <button
              key={i}
              className="row split"
              onClick={() => {
                open(false);
                visit(e.id, e.page);
              }}
            >
              {e.label}
              <small>{date(e.at)}</small>
            </button>
          ))}
        </Modal>
      )}
    </>
  );
}
export function Trends({ rows }: { rows: Report[] }) {
  const now = Date.now(),
    short = (t: number) =>
      new Date(t).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" });
  const week = Array.from({ length: 7 }, (_, i) => {
    const label = short(now - (6 - i) * 86400000);
    const items = rows.filter((r) => short(+new Date(r.at)) === label);
    return { label, time: items.reduce((a, r) => a + r.minutes, 0) };
  });
  const max = Math.max(1, ...week.map((d) => d.time));
  return (
    <article className="panel">
      <h3>دقیقهٔ مطالعه بر اساس زمان ثبت گزارش</h3>
      <div className="bars">
        {week.map((d) => (
          <div key={d.label}>
            <small>{fa(d.time)}</small>
            <i style={{ height: Math.max(3, (90 * d.time) / max) }} />
            <small>{d.label.split("/").slice(-2).join("/")}</small>
          </div>
        ))}
      </div>
    </article>
  );
}
export function Management() {
  const [values, set] = useState<number[]>([]);
  useEffect(() => {
    api("admin/insights")
      .then(set)
      .catch(() => set([]));
  }, []);
  return (
    <div className="panel">
      <h3>عملکرد ۳۰ روز گذشته</h3>
      <div className="row">
        {values.map((n, i) => (
          <span className="tag" key={i}>
            {
              [
                "برنامه",
                "آزمون",
                "گزارش",
                "درآمد (تومان)",
                "سهم مشاورها",
                "درخواست دستیار",
                "توکن",
              ][i]
            }{" "}
            • {fa(n)}
          </span>
        ))}
      </div>
    </div>
  );
}
