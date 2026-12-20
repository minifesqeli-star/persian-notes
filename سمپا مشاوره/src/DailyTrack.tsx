import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import {
  AltArrowDownIcon,
  CalendarDateIcon,
  AltArrowLeftIcon,
  AltArrowRightIcon,
  CheckIcon,
  ClockCircleIcon,
  CupHotIcon,
  TargetIcon,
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
import { stamp } from "./Goals";
import { PlannerDrawer } from "./PlannerDrawer";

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
  const dateButton = useRef<HTMLButtonElement>(null);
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
  const [browsing, browse] = useState(false);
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
  const inRange = now >= 0 && now < days.length;
  const dateLabel =
    current.date.caption.split(" ")[0] + " " + stamp(current.date);
  function closeDays() {
    browse(false);
    requestAnimationFrame(() =>
      dateButton.current?.focus({ preventScroll: true }),
    );
  }
  function move(index: number) {
    if (index < 0 || index >= days.length) return;
    if (browsing) closeDays();
    else if (index === now || index === 0 || index === days.length - 1)
      dateButton.current?.focus({ preventScroll: true });
    if (index === day) return;
    pick(index);
    expand(undefined);
    hide(standalone && days[index].done > 1 && !days[index].finished);
  }
  const calendar = browsing && <WeekView {...{ days, day, now, move }} />;
  const canHide = current.done > 0 && !current.finished;
  const visible = current.steps.filter(
    (s) => !(canHide && hideDone && s.report?.done && !s.rest),
  );
  return (
    <section ref={path} className="dailyTrack" aria-label="مسیر مطالعه">
      {standalone && <PlanOverview version={version} days={days} />}
      <div className="trackCalendar">
        <div className="trackTop">
          <button
            ref={dateButton}
            aria-label={
              "انتخاب روز، " + (day === now ? "امروز، " : "") + dateLabel
            }
            className="openTrackDays"
            onClick={() => browse(!browsing)}
            aria-haspopup={standalone ? undefined : "dialog"}
            aria-expanded={browsing}
            title="انتخاب روز و مشاهدهٔ هفته"
          >
            <CalendarDateIcon aria-hidden="true" />
            <span>
              <strong aria-live="polite">
                {day === now && <span className="trackToday">امروز، </span>}
                {dateLabel}
                <AltArrowDownIcon aria-hidden="true" />
              </strong>
              {!standalone && p.meta.title && <small>{p.meta.title}</small>}
            </span>
          </button>
          <div
            className="trackArrows"
            role="group"
            aria-label="جابه‌جایی بین روزها"
          >
            {inRange && day !== now && (
              <button className="jumpToday" onClick={() => move(now)}>
                امروز
              </button>
            )}
            <button
              disabled={day === 0}
              onClick={() => move(day - 1)}
              aria-label="روز قبل"
              title="روز قبل"
            >
              <AltArrowRightIcon />
            </button>
            <button
              disabled={day === days.length - 1}
              onClick={() => move(day + 1)}
              aria-label="روز بعد"
              title="روز بعد"
            >
              <AltArrowLeftIcon />
            </button>
          </div>
        </div>
        {!inRange && (
          <small>
            {now < 0
              ? "شروع برنامه از " + stamp(days[0].date)
              : "بازهٔ این برنامه تمام شده است."}
          </small>
        )}
      </div>
      {browsing && !standalone && (
        <PlannerDrawer
          title="انتخاب روز"
          subtitle={p.meta.title}
          close={closeDays}
        >
          {calendar}
        </PlannerDrawer>
      )}
      {standalone && browsing ? (
        calendar
      ) : (
        <div className="trackBody">
          {current.count > 0 && (
            <div className="trackOverview">
              <CompletionRing
                done={current.done}
                count={current.count}
                label="پیشرفت روز"
              />
              <div className="trackTotals" aria-live="polite">
                <h3>
                  {fa(current.done)} از {fa(current.count)} فعالیت انجام شده
                </h3>
                <div>
                  <span>
                    <ClockCircleIcon />
                    <em>زمان مطالعه</em>{" "}
                    <span>{fa(current.minutes)} دقیقه</span>
                  </span>
                  <span>
                    <ListCheckIcon />
                    <em>تست‌های ثبت‌شده</em>{" "}
                    <span>{fa(current.tests)} تست</span>
                  </span>
                  {current.left > 0 && (
                    <span>
                      <TargetIcon />
                      <em>تست‌های باقی‌مانده</em>{" "}
                      <span>
                        {fa(current.left)} تست
                        <span className="leftLabel">مانده</span>
                      </span>
                    </span>
                  )}
                </div>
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
          )}
          <div className="trackActivities">
            {current.finished && (
              <div className="trackWin" role="status" tabIndex={-1}>
                <MedalStarIcon />
                {coach
                  ? "همهٔ فعالیت‌های این روز تکمیل شده‌اند."
                  : "آفرین! همهٔ فعالیت‌های این روز رو انجام دادی."}
              </div>
            )}
            {!current.steps.length && (
              <p className="trackEmpty" role="status">
                {current.blocked ? <CupHotIcon /> : <CalendarDateIcon />}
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
          </div>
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
