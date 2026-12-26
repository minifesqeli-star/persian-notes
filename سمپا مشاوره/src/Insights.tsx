import { Push } from "./Chat";
import { useEffect, useState } from "react";
import { BellIcon } from "@solar-icons/react/bold-duotone";
import { useDisclosure } from "./Navigation";
import { api, fa } from "./ui";
import { Report } from "./types";
import { buildNotices } from "../noticeModel";
export type Pulse = {
  tag?: string;
  unanswered?: boolean;
  review?: boolean;
  drop?: boolean;
  name: string;
  student: string;
  assigned: boolean;
  pending: number;
  scheduled?: number;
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
export type PulseStatus = "loading" | "ready" | "stale" | "error";
export function usePulse(uid?: string, revision = 0) {
  const [snapshot, set] = useState<{uid:string;rows:Pulse[];status:PulseStatus}>();
  const [attempt,retry] = useState(0);
  useEffect(() => {
    if (!uid) return;
    let valid = true, generation = 0;
    const load = () => {
      if (document.hidden) return;
      const ticket = ++generation;
      api("pulse")
        .then((v) => {
          if (!Array.isArray(v)) throw Error("Invalid pulse");
          if (valid && ticket === generation) set({uid,rows:v,status:"ready"});
        })
        .catch(() => {
          if (valid && ticket === generation) set(previous => previous?.uid===uid &&
            (previous.status==="ready"||previous.status==="stale")
            ? {...previous,status:"stale"}
            : {uid,rows:[],status:"error"});
        });
    };
    load();
    const timer=setInterval(load,45000);
    const onVisible=()=>{ if (!document.hidden) load(); };
    document.addEventListener("visibilitychange",onVisible);
    return () => {
      valid=false;
      clearInterval(timer);
      document.removeEventListener("visibilitychange",onVisible);
    };
  },[uid,revision,attempt]);
  return {
    rows:snapshot && snapshot.uid===uid ? snapshot.rows : [],
    status:snapshot && snapshot.uid===uid ? snapshot.status : "loading" as PulseStatus,
    retry:()=>retry(a=>a+1),
  };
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
  status,
  retry,
  visit,
}: {
  rows: Pulse[];
  coach: boolean;
  status: PulseStatus;
  retry: () => void;
  visit: (s: string, p: string) => void;
}) {
  const [visible, open] = useState(false);
  const menu = useDisclosure(visible, () => open(false));
  const notices=buildNotices(rows,coach);
  const [read,markRead]=useState<ReadonlySet<string>>(new Set());
  const unread=notices.filter(n=>!read.has(n.key)).length;
  function mark(key:string) { markRead(old=>new Set([...old,key])); }
  return (
    <>
      <button
        className="icon"
        {...menu.button}
        title="رویدادها"
        aria-label={"رویدادها · " + fa(unread) + " خوانده نشده در این نشست"}
        onClick={() => open(!visible)}
      >
        <BellIcon />
        {unread > 0 && (
          <span className="eventCount" aria-hidden="true">
            {fa(unread)}
          </span>
        )}
      </button>
      {visible && (
        <div
          {...menu.panel}
          role="region"
          aria-label="رویدادها و یادآوری‌ها"
          className="panel stack deskMenu"
        >
          <b>رویدادها و یادآوری‌ها</b>
          <Push />
          {status === "loading" && <p role="status">در حال دریافت رویدادها…</p>}
          {(status === "stale" || status === "error") && <div role="status" className="stack">
            <small>{status === "stale" ? "نمایش آخرین رویدادهای دریافت‌شده؛ به‌روزرسانی ناموفق بود." : "دریافت رویدادها ناموفق بود."}</small>
            <button type="button" onClick={retry}>تلاش دوباره</button>
          </div>}
          {status === "ready" && !notices.length && <p>رویدادی ثبت نشده.</p>}
          {unread > 0 && <button type="button" onClick={()=>markRead(old=>new Set([...old,...notices.map(e=>e.key)]))}>علامت همه به‌عنوان خوانده‌شده در این نشست</button>}
          {notices.map((e) => (
            <button
              key={e.key}
              className="row split"
              onClick={() => {
                mark(e.key);
                open(false);
                visit(e.id, e.page);
              }}
            >
              <span>{e.label} {!read.has(e.key) && <small>جدید</small>}</span>
              <small>{date(e.at)}</small>
            </button>
          ))}
        </div>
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
    const items = rows.filter(
      (r) => short(+new Date(r.recorded || r.at)) === label,
    );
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
