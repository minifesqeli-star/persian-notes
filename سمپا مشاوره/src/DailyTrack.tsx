import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AltArrowDownIcon,
  CalendarIcon,
  CheckIcon,
  ClockCircleIcon,
  CupHotIcon,
  FlagCheckeredIcon,
  MedalStarIcon,
  ListCheckIcon,
} from "@solar-icons/react/bold-duotone";
import { serial, today, type tasksFor } from "../plan";
import { studyTrack } from "../studyTrack";
import type { Report, Version } from "./types";
import { PdfButton } from "./PdfButton";
import { PlanOverview, CompletionRing, WeekView } from "./PlanOverview";
import { fa } from "./ui";

export type TrackTarget = { day?: number; key?: string };
type Activity = ReturnType<typeof tasksFor>[number];
type Props = {
  version: Version;
  reports: Report[];
  target?: TrackTarget;
  standalone: boolean;
  coach: boolean;
  actions: (task: Activity) => ReactNode;
  extras: (task: Activity) => ReactNode;
  clockSlot: string;
};
const digits = (s: string) => s.replace(/[0-9]/g, (n) => fa(+n));
export function DailyTrack({
  version,
  reports,
  target,
  standalone,
  coach,
  actions,
  extras,
  clockSlot,
}: Props) {
  const p = version.plan;
  const days = useMemo(() => studyTrack(version, reports), [version, reports]);
  const now = serial(today()) - serial(p.startDate);
  const [picked, pick] = useState(target?.day);
  const day = Math.min(days.length - 1, Math.max(0, picked ?? now));
  const week = Math.floor(day / 7);
  const current = days[day];
  const running = current.steps.find(
    ({ task, report }) => !report?.done && version._id + task.key === clockSlot,
  )?.task.key;
  const next = running || current.next;
  const [expanded, expand] = useState(
    () => current.steps.find((s) => s.task.key === target?.key)?.task.key,
  );
  const [hideDone, hide] = useState(
    () => standalone && current.done > 1 && !current.finished,
  );
  const [weekly, setWeekly] = useState(false);
  const selected = expanded ?? next;
  const focusRow = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (target?.key && focusRow.current) {
      focusRow.current.focus({ preventScroll: true });
      focusRow.current.scrollIntoView({ block: "center" });
    }
  }, [target]);
  const path = useRef<HTMLElement>(null);
  const previous = useRef({ day, done: current.done });
  // When a saved report completes the open step, its trigger disappears.
  // Restore focus after the report editor closes, even on a long day.
  useEffect(() => {
    const prior = previous.current;
    previous.current = { day, done: current.done };
    if (coach || prior.day !== day || current.done <= prior.done) return;
    expand(undefined);
    const frame = requestAnimationFrame(() => {
      const row = path.current?.querySelector<HTMLElement>(
        '.trackWin, .trackStep[aria-current="step"]',
      );
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [coach, day, current]);
  function move(index: number) {
    if (weekly) {
      requestAnimationFrame(() => {
        const button = path.current?.querySelector<HTMLButtonElement>(
          '.trackWeek button[aria-pressed="true"]',
        );
        button?.focus({ preventScroll: true });
        button?.scrollIntoView({ block: "nearest" });
      });
    }
    setWeekly(false);
    pick(index);
    expand(undefined);
    hide(standalone && days[index].done > 1 && !days[index].finished);
  }
  const canHide = current.done > 0 && !current.finished;
  const visible = current.steps.filter(
    (s) => !(canHide && hideDone && s.report?.done && !s.rest),
  );
  return (
    <section ref={path} className="dailyTrack" aria-label="مسیر مطالعه">
      {standalone && <PlanOverview version={version} days={days} />}
      <div className="trackCalendar">
        <div className="trackTop">
          {!standalone && <h3>{p.meta.title}</h3>}
          <div>
            {days.length === 7 && standalone && <strong>برنامهٔ هفته</strong>}
            {days.length > 7 &&
              [0, 1].map((w) => (
                <button
                  key={w}
                  aria-pressed={week === w}
                  onClick={() =>
                    weekly ? pick(w * 7 + (day % 7)) : move(w * 7 + (day % 7))
                  }
                >
                  {w ? "هفته دوم" : "هفته اول"}
                </button>
              ))}
            {now >= 0 && now < days.length && day !== now && (
              <button onClick={() => move(now)}>امروز</button>
            )}
          </div>
          {standalone && (
            <button
              className="toggleWeek"
              aria-pressed={weekly}
              onClick={() => setWeekly(!weekly)}
            >
              <CalendarIcon />
              {weekly ? "نمای روز" : "نمای هفته"}
            </button>
          )}
        </div>
        {now < 0 && (
          <small>شروع برنامه از {digits(days[0].date.caption)}</small>
        )}
        {now >= days.length && <small>بازهٔ این برنامه تمام شده است.</small>}
        {!weekly && (
          <div className="trackWeek" role="group" aria-label="روزهای برنامه">
            {days
              .slice(week * 7, week * 7 + 7)
              .map(({ date, done, count, blocked, finished }, i) => {
                const index = week * 7 + i;
                const state = blocked
                  ? "تعطیل"
                  : count
                    ? fa(done) + " از " + fa(count) + " فعالیت"
                    : "بدون فعالیت";
                return (
                  <button
                    key={index}
                    aria-pressed={day === index}
                    aria-current={index === now ? "date" : undefined}
                    aria-label={digits(date.caption) + "، " + state}
                    title={state}
                    onClick={() => move(index)}
                  >
                    <span>{date.caption.split(" ")[0]}</span>
                    <b>{fa(date.day)}</b>
                    <i
                      aria-hidden="true"
                      className={
                        finished ? "isComplete" : count ? "hasPlan" : ""
                      }
                    >
                      {finished && <CheckIcon />}
                    </i>
                  </button>
                );
              })}
          </div>
        )}
      </div>
      {weekly ? (
        <WeekView {...{ days, week, day, now, move }} />
      ) : (
        <div className="trackBody">
          <div className="trackOverview">
            {current.count > 0 && (
              <CompletionRing
                done={current.done}
                count={current.count}
                label="پیشرفت روز"
              />
            )}
            <div className="trackTotals" aria-live="polite">
              <h3>
                {day === now ? "امروز" : digits(current.date.caption)}
                {current.count > 0 && (
                  <>
                    {" "}
                    · {fa(current.done)} از {fa(current.count)} فعالیت
                  </>
                )}
              </h3>
              {current.count > 0 && (
                <div>
                  <span>
                    <ClockCircleIcon />
                    {fa(current.minutes)} دقیقه
                  </span>
                  <span>
                    <ListCheckIcon />
                    {fa(current.tests)} تست
                  </span>
                  {current.left > 0 && (
                    <span>{fa(current.left)} تست مانده</span>
                  )}
                </div>
              )}
            </div>
            {canHide && (
              <button
                className="trackFilter"
                aria-pressed={hideDone}
                onClick={() => hide(!hideDone)}
              >
                {hideDone ? "نمایش همه" : "فقط ناتمام‌ها"}
              </button>
            )}
          </div>
          {current.finished && (
            <div className="trackWin" role="status" tabIndex={-1}>
              <MedalStarIcon />
              {coach
                ? "همهٔ فعالیت‌های این روز تکمیل شده‌اند."
                : "آفرین! همهٔ فعالیت‌های این روز رو انجام دادی."}
            </div>
          )}
          {!current.steps.length && (
            <p className="trackEmpty">
              {current.blocked
                ? "این روز تعطیل است."
                : "برای این روز فعالیتی ثبت نشده."}
            </p>
          )}
          <ol className="trackPath" aria-label="فعالیت‌های روز">
            {visible.map(({ task: t, rest, number, report: r, range }) => {
              const open = selected === t.key;
              const active = next === t.key;
              const state = rest
                ? "rest"
                : r?.done
                  ? "done"
                  : active
                    ? "active"
                    : r
                      ? "partial"
                      : "pending";
              const title = rest
                ? "استراحت"
                : t.part < 0
                  ? t.topic
                  : t.subject || "فعالیت";
              return (
                <li key={t.key} data-state={state}>
                  <button
                    type="button"
                    ref={target?.key === t.key ? focusRow : null}
                    className="trackStep"
                    aria-expanded={open}
                    aria-current={active ? "step" : undefined}
                    onClick={() => expand(open ? "" : t.key)}
                  >
                    <span className="trackNode" aria-hidden="true">
                      {rest ? (
                        <CupHotIcon />
                      ) : r?.done ? (
                        <CheckIcon />
                      ) : (
                        fa(number)
                      )}
                    </span>
                    <span className="trackName">
                      <strong>{title}</strong>
                      {t.part >= 0 && t.topic && <span>{t.topic}</span>}
                      <small>
                        {t.part < 0 ? (
                          "هدف روزانه"
                        ) : (
                          <bdi dir={t.floating ? "rtl" : "ltr"}>
                            {digits(range)}
                          </bdi>
                        )}
                        {t.tests > 0 && " · " + fa(t.tests) + " تست"}
                      </small>
                    </span>
                    {!rest && (
                      <span className="trackState">
                        {r?.done
                          ? "انجام شد"
                          : r
                            ? "ناتمام"
                            : active
                              ? running
                                ? "زمان‌سنج"
                                : "پیش رو"
                              : "در انتظار"}
                      </span>
                    )}
                    <AltArrowDownIcon
                      className="trackArrow"
                      aria-hidden="true"
                    />
                  </button>
                  {open && (
                    <div className="trackDetail lesson">
                      <small>
                        {[
                          t.grade,
                          t.chapter,
                          t.source,
                          t.pages && "صفحه " + t.pages,
                          t.testsRange && "تست " + t.testsRange,
                          t.priority,
                          t.difficulty,
                          !rest &&
                            p.categories.find((c) => c.id === t.categoryId)
                              ?.label,
                          t.duration > 0 && fa(t.duration) + " دقیقه",
                        ]
                          .filter(Boolean)
                          .join(" · ")}
                      </small>
                      {t.instruction && <p>{t.instruction}</p>}
                      {actions(t)}
                      {extras(t)}
                      {coach && !r && !rest && (
                        <small>هنوز گزارشی برای این فعالیت ثبت نشده.</small>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
            {current.count > 0 && (
              <li className="trackEnd">
                <FlagCheckeredIcon />{" "}
                {current.finished
                  ? "پایان روز"
                  : fa(current.count - current.done) + " فعالیت تا پایان روز"}
              </li>
            )}
          </ol>
          {!standalone && (
            <div className="trackBottom">
              <details>
                <summary>یادداشت و تغییرات برنامه</summary>
                <p>{p.meta.notes || version.reason || "یادداشتی ثبت نشده."}</p>
                {version.reason && p.meta.notes && <p>{version.reason}</p>}
                {!!version.changes?.length && (
                  <small>
                    {fa(version.changes.length)} تغییر در برنامهٔ فعلی
                  </small>
                )}
              </details>
              <PdfButton plan={p} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
