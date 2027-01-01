import {DesktopRowButton} from "./DesktopRowButton";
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
  FilterIcon,
  PlayCircleIcon,
  CheckCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { serial, today, when, type tasksFor } from "../plan";
import { studyTrack, todayTrack } from "../studyTrack";
import type { Report, Version } from "./types";
import { PdfButton } from "./PdfButton";
import { PlanOverview, CompletionRing, WeekView } from "./PlanOverview";
import { fa } from "./ui";
import {useStudentLayout} from "./StudentAdaptive";
import { stamp } from "./Goals";

type Activity = ReturnType<typeof tasksFor>[number];
type Props = {
  version: Version;
  reports: Report[];
  standalone: boolean;
  coach: boolean;
  detail: (task: Activity) => ReactNode;
  clockSlot: string;
  phoneHome?: boolean;
  openPlan?:()=>void;
  desktopExtras?:ReactNode;
};
const digits = (s: string) => s.replace(/[0-9]/g, (n) => fa(+n));

export function useStudyDate() {
  const [date, setDate] = useState(today);
  useEffect(() => {
    let timer: number;
    function sync() {
      const next = today();
      setDate((previous) =>
        serial(previous) === serial(next) ? previous : next,
      );
      window.clearTimeout(timer);
      timer = window.setTimeout(sync, 60000 - (Date.now() % 60000));
    }
    sync();
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, []);
  return date;
}
function dateCaption(date: ReturnType<typeof when>) {
  return date.caption.split(" ")[0] + " " + stamp(date);
}
export function DailyTrack(props: Props) {
  const date = useStudyDate();
  return props.standalone ? (
    <PlanPreview {...props} date={date} />
  ) : (
    <Today {...props} date={date} />
  );
}

type DatedProps = Props & { date: ReturnType<typeof today> };

function Today(props: DatedProps) {
  const { version, reports, date } = props;
  const current = useMemo(
    () => todayTrack(version, reports, date),
    [version, reports, date],
  );
  const start = version.plan.startDate;
  return (
    <section className={"dailyTrack"+(props.phoneHome?" dailyTrack--phone":"")} aria-label="مسیر امروز">
      {(!props.phoneHome||!current?.count)&&<div className="trackDate" aria-live="polite">
        <strong>امروز، {dateCaption(when(date))}</strong>
        {version.plan.meta.title && <small>{version.plan.meta.title}</small>}
      </div>}
      {current ? (
        <TrackBody key={serial(date)} {...props} current={current} />
      ) : (
        <div className="trackActivities">
          <p className="trackEmpty" role="status">
            <CalendarDateIcon aria-hidden="true" />
            {serial(date) < serial(start)
              ? "برنامه از " + dateCaption(when(start)) + " شروع می‌شود."
              : "برنامهٔ قبلی به پایان رسیده و برای امروز برنامه‌ای منتشر نشده."}
          </p>
          {props.phoneHome&&props.openPlan&&<button className="phoneOpenPlan" onClick={props.openPlan}>مشاهدهٔ برنامه</button>}
        </div>
      )}
    </section>
  );
}

function PlanPreview(props: DatedProps) {
  const { version, reports, date } = props;
  const days = useMemo(() => studyTrack(version, reports), [version, reports]);
  const now = serial(date) - serial(version.plan.startDate);
  const [picked, pick] = useState<number>();
  const day = Math.min(days.length - 1, Math.max(0, picked ?? now));
  const dateButton = useRef<HTMLButtonElement>(null);
  const [browsing, browse] = useState(false);
  const inRange = now >= 0 && now < days.length;
  const dateLabel = dateCaption(days[day].date);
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
  }

  return (
    <section className="dailyTrack" aria-label="مسیر مطالعه">
      <PlanOverview version={version} days={days} />
      <div className="trackCalendar">
        <div className="trackTop">
          <button
            ref={dateButton}
            aria-label={
              "انتخاب روز، " + (day === now ? "امروز، " : "") + dateLabel
            }
            className="openTrackDays"
            onClick={() => browse(!browsing)}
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

      {browsing ? (
        <WeekView {...{ days, day, now, move }} />
      ) : (
        <TrackBody key={day} {...props} current={days[day]} />
      )}
    </section>
  );
}

function TrackBody({
  version,
  current,
  standalone,
  coach,
  detail,
  clockSlot,
  phoneHome,desktopExtras,
}: Props & { current: ReturnType<typeof studyTrack>[number] }) {
  const {desktop}=useStudentLayout();
  const p = version.plan;
  const hasNotes = !!(
    p.meta.notes ||
    version.reason ||
    version.changes?.length
  );
  const running = current.steps.find(
    ({ task, report }) => !report?.done && version._id + task.key === clockSlot,
  )?.task.key;
  const next = running || current.next;
  const [expanded, expand] = useState<string>();
  const [hideDone, hide] = useState(
    () => standalone && current.done > 1 && !current.finished,
  );

  const selected = expanded ?? next;
  const path = useRef<HTMLDivElement>(null);
  const previous = useRef(current.done);
  // When a saved report completes the open step, its trigger disappears.
  // Restore focus after the report editor closes, even on a long day.
  useEffect(() => {
    const prior = previous.current;
    previous.current = current.done;
    if (coach || current.done <= prior) return;
    expand(undefined);
    const frame = requestAnimationFrame(() => {
      const row = path.current?.querySelector<HTMLElement>(
        '.trackWin, .trackStep[aria-current="step"]',
      );
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "center", behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [coach, current]);
  const canHide = current.done > 0 && !current.finished;
  const visible = current.steps.filter(
    (s) => !(canHide && hideDone && s.report?.done && !s.rest),
  );
  if(desktop&&phoneHome&&!coach&&!standalone){
    const selectedStep=visible.find(s=>s.task.key===selected)||visible.find(s=>s.task.key===next)||visible[0];
    const stateOf=({task,rest,report}:typeof visible[number]) =>
      rest?"rest":report?.done?"done":report?"partial":task.key===next?"active":"pending";
    const labels={rest:"استراحت",done:"انجام شد",partial:"ناتمام",active:"پیش رو",pending:"در انتظار"};
    const status=(step:typeof visible[number])=>{
      const state=stateOf(step);
      return <span className="desktopStatus" data-state={state}>{labels[state]}</span>;
    };
    const task=selectedStep?.task, report=selectedStep?.report;
    const metric=(label:string,goal:number,value?:number)=>(
      <div>
        <small>{label}</small>
        <b>{value!=null?<>{fa(value)} <small>از {fa(goal)}</small></>:fa(goal)}</b>
        {value!=null&&goal>0&&<progress aria-label={label} max={goal} value={Math.min(value,goal)}/>}
      </div>
    );
    return <div ref={path} className="desktopTrack">
      <section className="desktopDayBand" aria-label="خلاصه مسیر روز">
        <div className="desktopDayDate">
          <CompletionRing done={current.done} count={current.count} label="پیشرفت روز"/>
          <div><small>{dateCaption(current.date)}</small><b>{fa(current.done)} از {fa(current.count)} فعالیت</b></div>
        </div>
        <div><small>مطالعه ثبت‌شده</small><strong>{fa(current.minutes)} <small>دقیقه</small></strong></div>
        <div><small>تست زده‌شده</small><strong>{fa(current.tests)}</strong></div>
        <div><small>تست باقی‌مانده</small><strong>{fa(current.left)}</strong></div>
      </section>
      <div className="desktopTrackWorkspace">
        <div className="desktopTrackListColumn">
          <section className="desktopSurface desktopTaskTable" aria-label="فعالیت‌های روز">
            <div className="desktopCommand">
              <h2>فعالیت‌ها</h2>
              {canHide&&<button type="button" className="desktopFilter" aria-pressed={hideDone}
                onClick={()=>hide(!hideDone)}><FilterIcon aria-hidden="true"/>فقط ناتمام‌ها</button>}
            </div>
            {current.finished&&<p className="trackWin" role="status" tabIndex={-1}><MedalStarIcon/>همهٔ فعالیت‌های امروز تکمیل شدند.</p>}
            {!visible.length?<p className="trackEmpty" role="status"><CalendarDateIcon/>{current.blocked?"امروز روز استراحته.":"فعالیتی برای امروز ثبت نشده."}</p>:
              <table className="desktopDataTable">
                <thead><tr><th scope="col">درس و مبحث</th><th scope="col">زمان</th><th scope="col">تست</th><th scope="col">وضعیت</th></tr></thead>
                <tbody>{visible.map(step=>{
                  const {task:t,rest,report:r}=step;
                  const active=task?.key===t.key;
                  return <tr key={t.key} data-selected={active||undefined}>
                    <th scope="row">
                      <DesktopRowButton aria-controls="day-activity" aria-pressed={active} aria-current={t.key===next?"step":undefined}
                        className="desktopTaskSelect trackStep" onClick={()=>expand(t.key)}>
                        <span className="desktopSubjectGlyph" aria-hidden="true" data-state={stateOf(step)}>
                          {rest?<CupHotIcon/>:r?.done?<CheckCircleIcon/>:t.key===next?<PlayCircleIcon/>:<ClockCircleIcon/>}
                        </span>
                        <span><b>{rest?"استراحت":t.subject||"فعالیت"}</b>{t.topic&&<small>{t.topic}</small>}</span>
                      </DesktopRowButton>
                    </th>
                    <td>{fa(t.duration)} د</td><td>{t.tests?fa(t.tests):"—"}</td><td>{status(step)}</td>
                  </tr>;
                })}</tbody>
              </table>}
          </section>
          {desktopExtras&&<div className="studentDayExtras">{desktopExtras}</div>}
        </div>
        <section className="desktopSurface desktopTaskInspector" id="day-activity" aria-label="جزئیات فعالیت">
          {selectedStep?<><div className="desktopCommand" aria-live="polite" aria-atomic="true">
            <div><h2>{selectedStep.rest?"استراحت":task.subject||"فعالیت"}</h2>{task.topic&&<small>{task.topic}</small>}</div>
            {status(selectedStep)}
          </div>
          <div className="desktopTaskFacts">
            {metric(report?"مطالعه (دقیقه)":"زمان برنامه (دقیقه)",task.duration,report?.minutes)}
            {!selectedStep.rest&&metric(report?"تست":"تست برنامه",task.tests,report?.tests)}
          </div>
          {detail(task)}</>:<p className="trackEmpty">فعالیتی برای نمایش نیست.</p>}
          {hasNotes&&<details className="desktopTaskNotes"><summary>یادداشت برنامه</summary><p>{p.meta.notes||version.reason}</p>{version.reason&&p.meta.notes&&<p>{version.reason}</p>}</details>}
        </section>
      </div>
    </div>;
  }
  return (
    <div ref={path} className="trackBody">
      {phoneHome && current.count > 0 && <div className="phoneDaySummary"><div><small>{dateCaption(current.date)}</small><h2><bdi>{fa(current.done)} از {fa(current.count)}</bdi> <span>فعالیت تکمیل شده</span></h2><div className="phoneDayMetrics">{[[current.minutes,"دقیقه مطالعه"],[current.tests,"تست ثبت‌شده"],[current.left,"تست باقی‌مانده"]].map(([value,label])=><div key={label}><b>{fa(Number(value))}</b><small>{label}</small></div>)}</div></div><CompletionRing done={current.done} count={current.count} label="پیشرفت روز"/></div>}
      {!phoneHome && current.count > 0 && (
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
            {!standalone && current.count > 1 && current.count <= 30 && (
              <span className="stepSegments" aria-hidden="true">
                {current.steps
                  .filter((step) => !step.rest)
                  .map((step) => (
                    <i
                      key={step.task.key}
                      data-step={
                        step.report?.done
                          ? "done"
                          : step.task.key === next
                            ? "now"
                            : "later"
                      }
                    />
                  ))}
              </span>
            )}
            <div>
              <span>
                <ClockCircleIcon />
                <em>زمان مطالعه</em> <span>{fa(current.minutes)} دقیقه</span>
              </span>
              <span>
                <ListCheckIcon />
                <em>تست‌های ثبت‌شده</em> <span>{fa(current.tests)} تست</span>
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
      {phoneHome&&<div className="phoneDayHeading"><h2>فعالیت‌ها</h2>{canHide&&<button className="trackFilter" aria-pressed={hideDone} onClick={()=>hide(!hideDone)}><FilterIcon aria-hidden="true"/>{hideDone?"نمایش همه":"فقط ناتمام‌ها"}</button>}</div>}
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
              ? standalone
                ? "این روز تعطیل است."
                : "امروز روز استراحته."
              : standalone
                ? "برای این روز فعالیتی ثبت نشده."
                : "برای امروز فعالیتی ثبت نشده."}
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
              <li key={t.key} data-state={state} data-open={open || undefined}>
                <button
                  type="button"
                  className="trackStep"
                  aria-expanded={open}
                  aria-current={active ? "step" : undefined}
                  onClick={() => expand(open ? "" : t.key)}
                >
                  <span className="trackNode" aria-hidden="true">
                    {rest ? (
                      <CupHotIcon />
                    ) : r?.done ? (
                      phoneHome ? <CheckCircleIcon/> : <CheckIcon />
                    ) : phoneHome ? (active?<PlayCircleIcon/>:<ClockCircleIcon/>) : (
                      fa(number)
                    )}
                  </span>
                  <span className="trackName">
                    <strong>{title}</strong>
                    {t.part >= 0 && t.topic && <span>{t.topic}</span>}
                    <small>
                      {phoneHome ? ([t.tests>0?fa(t.tests)+" تست":"", t.duration>0?fa(t.duration)+" دقیقه":"",t.part<0?"هدف روزانه":""].filter(Boolean).join(" · ")) : t.part < 0 ? (
                        "هدف روزانه"
                      ) : (
                        <bdi dir={t.floating ? "rtl" : "ltr"}>
                          {digits(range)}
                        </bdi>
                      )}
                      {!phoneHome && t.tests > 0 && " · " + fa(t.tests) + " تست"}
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
                  <AltArrowDownIcon className="trackArrow" aria-hidden="true" />
                </button>
                {open && detail(t)}
              </li>
            );
          })}
          {!phoneHome && current.count > 0 && (
            <li className="trackEnd">
              <FlagCheckeredIcon />{" "}
              {current.finished
                ? "پایان روز"
                : fa(current.count - current.done) + " فعالیت تا پایان روز"}
            </li>
          )}
        </ol>
      </div>
      {!standalone && (coach || hasNotes) && (
        <div className="trackBottom">
          {hasNotes && (
            <details>
              <summary>یادداشت و تغییرات برنامه</summary>
              <p>{p.meta.notes || version.reason || "یادداشتی ثبت نشده."}</p>
              {version.reason && p.meta.notes && <p>{version.reason}</p>}
              {!!version.changes?.length && (
                <small>{fa(version.changes.length)} تغییر در برنامهٔ فعلی</small>
              )}
            </details>
          )}
          {coach && <PdfButton plan={p} />}
        </div>
      )}
    </div>
  );
}
