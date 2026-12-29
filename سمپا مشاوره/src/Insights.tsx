import { Push } from "./Chat";
import { useEffect, useState } from "react";
import { BellIcon, CalendarIcon, ClipboardCheckIcon, ChatRoundDotsIcon, GraphUpIcon, BookIcon, CheckCircleIcon, RefreshIcon, AltArrowRightIcon, AltArrowLeftIcon } from "@solar-icons/react/bold-duotone";
import { useDisclosure } from "./Navigation";
import {usePhoneLayout} from "./preferences";
import { api, fa } from "./ui";
import { Report } from "./types";
import { buildNotices, type Notice } from "../noticeModel";
import "./notificationCenter.css";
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
  const compact = usePhoneLayout() && coach;
  const [visible, open] = useState(false);
  const [onlyUnread, filterUnread] = useState(false);
  const menu = useDisclosure(visible, () => open(false));
  const notices=buildNotices(rows,coach);
  const [read,markRead]=useState<ReadonlySet<string>>(new Set());
  const unread=notices.filter(n=>!read.has(n.key)).length;
  const iconFor=(kind:Notice['kind'])=>kind==='message'?ChatRoundDotsIcon:kind==='exam'||kind==='score'?GraphUpIcon:kind==='report'?ClipboardCheckIcon:kind==='published'?BookIcon:CalendarIcon;
  const shown=onlyUnread?notices.filter(n=>!read.has(n.key)):notices;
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
          className="panel stack deskMenu noticeCenter"
          data-compact={compact||undefined}
        >
          <div className="noticeHead">{compact&&<button type="button" className="noticeBack" autoFocus aria-label="بازگشت" onClick={()=>{open(false);menu.button.ref.current?.focus({preventScroll:true});}}><AltArrowRightIcon aria-hidden="true"/></button>}<div><h3>{compact?"رویدادها":"رویدادها و یادآوری‌ها"}</h3><span>{fa(unread)} خوانده‌نشده در این نشست</span></div>{!compact&&<BellIcon aria-hidden="true"/>}</div>
          {notices.length>0&&<div className="noticeFilters" role="group" aria-label="فیلتر رویدادها"><button type="button" aria-pressed={!onlyUnread} onClick={()=>filterUnread(false)}>همه</button><button type="button" aria-pressed={onlyUnread} onClick={()=>filterUnread(true)}>خوانده‌نشده</button>{unread>0&&<button className="noticeMarkAll" type="button" aria-label="علامت همه به‌عنوان خوانده‌شده در این نشست" onClick={()=>markRead(old=>new Set([...old,...notices.map(e=>e.key)]))}><CheckCircleIcon aria-hidden="true"/><span>خواندن همه</span></button>}</div>}
          {status === "loading" && <p className="noticeStatus" role="status">در حال دریافت رویدادها…</p>}
          {(status === "stale" || status === "error") && <div role="status" className="noticeStatus">
            <small>{status === "stale" ? "نمایش آخرین رویدادهای دریافت‌شده؛ به‌روزرسانی ناموفق بود." : "دریافت رویدادها ناموفق بود."}</small>
            <button type="button" onClick={retry}><RefreshIcon aria-hidden="true"/> تلاش دوباره</button>
          </div>}
          {status==="ready"&&!shown.length&&<div className="noticeEmpty"><span><BellIcon aria-hidden="true"/></span><strong>{notices.length?"همه رویدادها خوانده شدند":"هنوز رویدادی نداری"}</strong><p>{notices.length?"برای مرور رویدادها، همه را انتخاب کن.":"پیام‌ها، یادآوری جلسه و رویدادهای برنامه اینجا نمایش داده می‌شوند."}</p></div>}
          {shown.length>0&&<div className="noticeList" aria-label="فهرست رویدادها">{shown.map(e=>{const Icon=iconFor(e.kind);const isUnread=!read.has(e.key);return <button type="button" key={e.key} className="noticeItem" data-unread={isUnread} onClick={()=>{markRead(old=>new Set([...old,e.key]));open(false);visit(e.id,e.page);}}><span className="noticeType"><Icon aria-hidden="true"/></span><span className="noticeText"><strong>{e.label}</strong><time dateTime={e.at}>{date(e.at)}</time></span>{isUnread&&<span className="noticeDot" aria-label="خوانده‌نشده"/>}</button>;})}</div>}
          <div className="noticeDevice">{compact?<button type="button" onClick={()=>{open(false);visit("","تنظیمات اعلان");}}><BellIcon aria-hidden="true"/> تنظیمات اعلان <AltArrowLeftIcon aria-hidden="true"/></button>:<Push/>}</div>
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
