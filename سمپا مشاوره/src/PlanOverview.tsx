import { useState, useRef } from "react";
import {
  CalendarDateIcon,
  CheckIcon,
  CupHotIcon,
  DownloadIcon,
} from "@solar-icons/react/bold-duotone";
import type { studyTrack } from "../studyTrack";
import { when } from "../plan";
import type { Version } from "./types";
import { stamp } from "./Goals";
import { Exports } from "./Exports";
import { PdfButton } from "./PdfButton";
import { fa } from "./ui";
import "./planOverview.css";

type Days = ReturnType<typeof studyTrack>;

export function CompletionRing({
  done,
  count,
  label,
}: {
  done: number;
  count: number;
  label: string;
}) {
  const percent = count ? Math.round((done * 100) / count) : 0;
  return (
    <div
      className="trackRing"
      role="progressbar"
      aria-label={label}
      aria-valuenow={percent}
      aria-valuetext={fa(done) + " از " + fa(count)}
    >
      <svg viewBox="0 0 64 64" aria-hidden="true">
        <circle cx="32" cy="32" r="28" />
        <circle
          cx="32"
          cy="32"
          r="28"
          pathLength="100"
          strokeDasharray="100"
          strokeDashoffset={100 - percent}
        />
      </svg>
      <b>{fa(percent)}٪</b>
    </div>
  );
}

export function PlanOverview({
  version,
  days,
}: {
  version: Version;
  days: Days;
}) {
  const p = version.plan;
  const count = days.reduce((n, d) => n + d.count, 0);
  const done = days.reduce((n, d) => n + d.done, 0);
  const trigger = useRef<HTMLButtonElement>(null);
  const [files, showFiles] = useState(false);
  const changes = version.changes || [];
  return (
    <>
      <div className="planCover">
        <div>
          <span>
            <CalendarDateIcon aria-hidden="true" />
            {stamp(days[0].date)} تا {stamp(days.at(-1)!.date)}
          </span>
          <h2>{p.meta.title}</h2>
          <span>
            {fa(done)} از {fa(count)} فعالیت انجام شده
          </span>
        </div>
        <button
          ref={trigger}
          className="planDownload"
          aria-label="دریافت برنامه"
          title="دریافت برنامه"
          aria-expanded={files}
          onClick={() => showFiles(!files)}
        >
          <DownloadIcon />
          <span>دریافت برنامه</span>
        </button>
        <CompletionRing done={done} count={count} label="پیشرفت کل برنامه" />
      </div>
      <div className="planInfo">
        {(p.meta.notes || version.reason || !!changes.length) && (
          <details>
            <summary>
              {changes.length
                ? "تغییرات مشاور (" + fa(changes.length) + ")"
                : "یادداشت مشاور"}
            </summary>
            {p.meta.notes && <p>{p.meta.notes}</p>}
            {version.reason && <p>{version.reason}</p>}
            {changes.map((k) => {
              const [d, i] = k.split("_").map(Number);
              return (
                <p key={k}>
                  {when(p.startDate, d).caption} ·{" "}
                  {k.includes("_g")
                    ? "هدف روزانه"
                    : "فعالیت " +
                      fa(i + 1) +
                      " · " +
                      (p.cells[k]?.subject || "حذف شده")}
                </p>
              );
            })}
          </details>
        )}
      </div>
      {files && (
        <div
          className="planFiles"
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              trigger.current?.focus();
              showFiles(false);
            }
          }}
        >
          <Exports p={p} inline={<PdfButton plan={p} />} />
        </div>
      )}
    </>
  );
}

export function WeekView({
  days,
  day,
  now,
  move,
}: {
  days: Days;
  day: number;
  now: number;
  move: (index: number) => void;
}) {
  const [week, choose] = useState(Math.floor(day / 7));
  const start = week * 7;
  const visible = days.slice(start, start + 7);
  return (
    <div className="trackWeek">
      {days.length > 7 && (
        <div className="trackWeeks" role="group" aria-label="هفتهٔ برنامه">
          {[0, 1].map((w) => (
            <button key={w} aria-pressed={week === w} onClick={() => choose(w)}>
              {w === 0 ? "هفتهٔ اول" : "هفتهٔ دوم"}
              <small>
                {stamp(days[w * 7].date)} تا {stamp(days[w * 7 + 6].date)}
              </small>
            </button>
          ))}
        </div>
      )}
      <div
        className="planWeekList"
        key={week}
        role="group"
        aria-label="روزهای برنامه"
      >
        {visible.map(({ date, done, count, finished, steps, blocked }, i) => {
          const index = start + i;
          const study = steps.filter((s) => !s.rest);
          const minutes = study.reduce((sum, s) => sum + s.task.duration, 0);
          const topics = [
            ...new Set(
              study.map(({ task: t }) =>
                t.part < 0 ? t.topic : t.subject || t.topic || "فعالیت",
              ),
            ),
          ];
          const summary = blocked
            ? "تعطیل"
            : !count
              ? steps.length
                ? "استراحت"
                : "بدون فعالیت"
              : topics.join("، ");
          return (
            <button
              key={index}
              aria-current={index === now ? "date" : undefined}
              aria-pressed={day === index}
              onClick={() => move(index)}
            >
              <span className="weekDate" aria-hidden="true">
                {fa(date.day)}
                <small>{stamp(date).split(" ")[1]}</small>
              </span>
              <span className="weekTopics">
                <strong>
                  {date.caption.split(" ")[0]}
                  <span className="sr-only"> {stamp(date)}</span>
                  {index === now && <em>امروز</em>}
                </strong>
                <small title={summary}>
                  {!!minutes && (
                    <span>
                      {fa(minutes)} دقیقه
                      {study.some((s) => s.task.part < 0)
                        ? " زمان‌بندی‌شده"
                        : ""}{" "}
                      ·{" "}
                    </span>
                  )}
                  {summary}
                </small>
              </span>
              {count > 0 ? (
                <span className="weekProgress">
                  <small>
                    {finished && <CheckIcon />}
                    {fa(done)} از {fa(count)}
                    <span className="sr-only"> فعالیت</span>
                  </small>
                  <i aria-hidden="true">
                    <i style={{ width: (100 * done) / count + "%" }} />
                  </i>
                </span>
              ) : (
                <CupHotIcon aria-hidden="true" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
