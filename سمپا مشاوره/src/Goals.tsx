import { createPortal } from "react-dom";
import { Sheet } from "./PhonePlanner";
import { AltArrowDownIcon, GraphUpIcon } from "@solar-icons/react/bold-duotone";
import { interpret, batchGoals, overview } from "../coaching";
import { useRef, useState, useLayoutEffect } from "react";
import { Plan, when, serial, saturday, calendarWeeks, hasDatedPlanContent } from "../plan";
import "./plannerCalendar.css";
import {
  insertGoals,
  moveGoal,
  copyGoals,
  duplicateWeek,
  rows,
} from "../goalEditing";
import { fa } from "./ui";
import { askUser } from "./Prompt";
import {
  AltArrowRightIcon,
  AltArrowLeftIcon,
  MenuDotsIcon,
  AddCircleIcon,
  CopyIcon,
  ArrowUpIcon,
  ArrowDownIcon,
  ClockCircleIcon,
  ListCheckIcon,
  TrashBinTrashIcon,
  LayersIcon,
  CalendarIcon,
  CalendarDateIcon,
  CheckCircleIcon,
} from "@solar-icons/react/bold-duotone";
const months =
  "فروردین اردیبهشت خرداد تیر مرداد شهریور مهر آبان آذر دی بهمن اسفند".split(
    " ",
  );
export function stamp(v: ReturnType<typeof when>) {
  return fa(v.day) + " " + months[v.month - 1];
}
export function Goals({
  desktopMenu,
  closeMenu,
  compact,
  editHistory,
  analyze,
  p,
  day,
  select,
  change,
  start,
  settings,
  target,
  books,
  convert,
}: {
  desktopMenu: HTMLDivElement | null;
  closeMenu: () => void;
  compact: boolean;
  editHistory: React.ReactNode;
  analyze: () => void;
  p: Plan;
  day: number;
  select: (d: number) => void;
  change: (f: (x: Plan) => void) => boolean;
  start: () => void;
  settings: () => void;
  target: number;
  books: string[];
  convert: (d: number, id: string, text: string) => void;
}) {
  const calendarGroups=calendarWeeks(p.startDate,p.weeksCount*7,14);
  const activeWeek=calendarGroups.find(w=>w.days.some(slot=>slot.offset===day))||calendarGroups[0];
  const base=activeWeek.startOffset;
  const days=activeWeek.days.filter(slot=>slot.inPlan).map(slot=>slot.offset);
  const date=(i:number)=>when(p.startDate,i);
  const weekName=(i:number)=>["هفته اول","هفته دوم","هفته سوم"][i]||"هفته "+fa(i+1);
  async function shiftWeek(delta:number){
    if(serial(p.startDate)!==serial(saturday(p.startDate))&&hasDatedPlanContent(p)&&!(await askUser("انتقال بازهٔ برنامه","تاریخ پیش‌نویس به اندازهٔ یک هفته تغییر می‌کند؛ سوابق قبلی حفظ می‌شوند.","انتقال برنامه")))return;
    const next=date(delta);change(x=>{x.startDate={year:next.year,month:next.month,day:next.day};});
  }
  // Browsing another week must not move the editor or change a draft.
  const [calendar, setCalendar] = useState<number | null>(null);
  const calendarView=calendarGroups.find(w=>w.startOffset===calendar)||activeWeek;
  const dayTitle = date(day).caption.split(" ")[0] + " " + stamp(date(day));
  const [menu, show] = useState(""),
    [drop, mark] = useState<number>();
  const [displaySingle, toggle] = useState<boolean>();
  const single = displaySingle ?? compact;
  const [editing, setEditing] = useState<number>();
  function describe(text: string) {
    const details = text.trim() ? interpret(text, books) : undefined;
    return details && (details.duration || details.testCount || details.source)
      ? [
          details.subject,
          details.chapter,
          details.source,
          details.testCount && fa(+details.testCount) + " تست",
          details.duration && fa(details.duration) + " دقیقه",
        ]
          .filter(Boolean)
          .join(" · ")
      : "";
  }
  const editingInfo =
    !compact && editing !== undefined
      ? describe(p.goals?.[day]?.[editing]?.text ?? "")
      : "";
  const [picked, pick] = useState<string[]>([]);
  const [destination, setDestination] = useState("");
  const selected = picked.filter((k) => {
    const [d, id] = k.split(":");
    return !p.blocked.includes(+d) && p.goals?.[+d]?.some((g) => g.id === id);
  });
  function batch(op: "delete" | "move" | "copy") {
    if (change((x) => batchGoals(x, selected, op, +destination))) {
      pick([]);
      if (op !== "delete") jump(+destination);
    }
  }
  const week = overview(p, day, target, days);
  const load = week.days.find(row=>row.day===day)!;
  const maxMinutes = Math.max(1, ...week.days.map((row) => row.minutes));
  const dayRatio = load.capacity > 0 ? Math.round((100 * load.minutes) / load.capacity) : 0;
  const drag = useRef<{ d: number; id: string }>();
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (CSS.supports("field-sizing", "content")) return;
    root.current?.querySelectorAll("textarea").forEach((el) => {
      el.style.height = "auto";
      el.style.height = el.scrollHeight + 2 + "px";
    });
  }, [p, base, day, single]);
  function jump(d: number, index = -1) {
    if (!compact && desktopMenu) closeMenu();
    setCalendar(null);
    select(d);
    show("");
    requestAnimationFrame(() => {
      const el = document.getElementById("goalDay" + d);
      el?.scrollIntoView({ block: "nearest" });
      if (index >= 0)
        el?.querySelectorAll("textarea")[index]?.focus({ preventScroll: true });
    });
  }
  function transfer(d: number, id: string, t: number, before?: string) {
    if (!change((x) => moveGoal(x, d, id, t, before))) return;
    show("");
    select(t);
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLTextAreaElement>('[data-goal="' + id + '"]')
        ?.focus(),
    );
  }
  const destinations = (d: number) =>
    Array.from({ length: p.weeksCount * 7 }, (_, t) => t)
      .filter((t) => t !== d && !p.blocked.includes(t))
      .map((t) => (
        <option key={t} value={t}>
          {date(t).caption}
        </option>
      ));
  function status(d: number) {
    if (p.blocked.includes(d)) return "تعطیل";
    const n = p.goals?.[d]?.filter((g) => g.text.trim()).length || 0;
    const parts = p.parts.filter((_, j) => p.cells[d + "_" + j]).length;
    return (
      [n && fa(n) + " هدف", parts && fa(parts) + " پارت"]
        .filter(Boolean)
        .join("، ") || "خالی"
    );
  }
  function chooseDay(d: number) {
    if(d<0||d>=14)return;
    if (
      d >= 7 &&
      p.weeksCount === 1 &&
      !change((x) => {
        x.weeksCount = 2;
      })
    ) {
      setCalendar(null);
      return;
    }
    jump(d);
  }
  const dateButton = (
    <button
      className={compact ? "datePicker" : "weekPicker"}
      aria-haspopup="dialog"
      aria-expanded={calendar !== null}
      aria-label={"انتخاب روز، " + dayTitle}
      onClick={() => setCalendar(base)}
    >
      <span>
        <strong>{dayTitle}</strong>
        {!compact && <small>{weekName(calendarGroups.indexOf(activeWeek))}</small>}
        {days.length<7&&calendarGroups.some(w=>w.startOffset!==activeWeek.startOffset&&w.days.some(x=>x.inPlan))&&<small>روزهای دیگر · انتخاب هفته</small>}
      </span>
      <AltArrowDownIcon aria-hidden="true" />
    </button>
  );
  const dayActions = (
    <div className="goalActions dayActions">
      <b>{date(day).caption}</b>
      <select
        value=""
        aria-label="کپی اهداف روز"
        disabled={
          p.blocked.includes(day) || !p.goals?.[day]?.some((g) => g.text.trim())
        }
        onChange={(e) => {
          const t = +e.target.value;
          if (change((x) => copyGoals(x, day, t))) jump(t);
        }}
      >
        <option value="" disabled>
          کپی اهداف به…
        </option>
        {destinations(day)}
      </select>
      <button
        onClick={() =>
          change((x) => {
            setCalendar(null);
            x.blocked = x.blocked.includes(day)
              ? x.blocked.filter((t) => t !== day)
              : [...x.blocked, day];
          })
        }
      >
        {p.blocked.includes(day) ? "فعال کردن" : "تعطیل کردن"}
      </button>
      <button
        onClick={() => {
          if (change(duplicateWeek)) jump(7);
        }}
      >
        {serial(p.startDate)===serial(saturday(p.startDate))?"کپی هفته اول به دوم":"کپی ۷ روز اول برنامه به ۷ روز بعد"}
      </button>
    </div>
  );
  const batchControls = !!selected.length && (
    <div
      className="goalActions multiGoals"
      role="group"
      aria-label="ویرایش گروهی اهداف"
    >
      <b>{fa(selected.length)} انتخاب</b>
      <select
        aria-label="روز مقصد"
        value={destination}
        onChange={(e) => setDestination(e.target.value)}
      >
        <option value="">روز مقصد…</option>
        {destinations(-1)}
      </select>
      <button disabled={!destination} onClick={() => batch("move")}>
        انتقال
      </button>
      <button disabled={!destination} onClick={() => batch("copy")}>
        کپی
      </button>
      <button onClick={() => batch("delete")}>حذف انتخاب‌ها</button>
      <button onClick={() => pick([])}>لغو</button>
    </div>
  );
  return (
    <section
      ref={root}
      className={"goalDesk" + (single ? " singleDay" : "")}
      aria-label="اهداف روزانه"
      onKeyDown={(e) => {
        if (e.key === "Escape" && e.currentTarget.contains(e.target as Node)) {
          show("");
          pick([]);
        }
      }}
    >
      <div className="calendarPanel">
        {compact ? (
          <div className="phoneDate">
            {dateButton}
            <button
              className="goalView"
              onClick={() => toggle(!single)}
              aria-label={single ? "نمای هفته" : "نمای روز"}
              title={single ? "نمای هفته" : "نمای روز"}
            >
              {single ? <CalendarIcon /> : <CalendarDateIcon />}
              <span>{single ? "نمای هفته" : "نمای روز"}</span>
            </button>
            {editHistory}
          </div>
        ) : (
          dateButton
        )}
        {calendar !== null && (
          <Sheet title="انتخاب روز" close={() => setCalendar(null)}>
            <div className="dateWeeks" data-three={calendarGroups.length>2||undefined} role="group" aria-label="انتخاب هفته">
              {calendarGroups.map((group,index)=><button key={group.startOffset}
                 aria-pressed={calendarView.startOffset===group.startOffset} onClick={()=>setCalendar(group.startOffset)}
                 title={stamp(group.days[0].date)+" تا "+stamp(group.days[6].date)}>
                {group.days.every(slot=>!slot.inPlan)&&group.days.some(slot=>slot.selectable)&&<span aria-hidden="true">＋</span>}
                {weekName(index)}
              </button>)}
            </div>
            {calendarView.days.some(slot=>slot.selectable&&!slot.inPlan)&&p.weeksCount===1&&(
              <small className="newWeekNote" role="status">انتخاب روز خارج از بازهٔ فعلی، هفتهٔ دوم برنامه را اضافه می‌کند.</small>
            )}
            <div className="dateDays" role="group" aria-label={"روزهای "+weekName(calendarGroups.indexOf(calendarView))}>
              {calendarView.days.map(slot=><button key={slot.offset} disabled={!slot.selectable}
                 data-calendar-day={slot.offset} data-in-plan={slot.inPlan} aria-pressed={day===slot.offset}
                 onClick={()=>chooseDay(slot.offset)}>
                 <strong>{slot.date.caption.split(" ")[0]}</strong>
                 <span>{stamp(slot.date)}</span>
                 <small>{slot.inPlan?status(slot.offset):slot.selectable?"افزودن به برنامه":slot.offset<0?"پیش از شروع":"پس از پایان"}</small>
                 {day===slot.offset&&<CheckCircleIcon aria-hidden="true"/>}
              </button>)}
            </div>
            {compact && calendar === base && (
              <details className="dateOptions">
                <summary>
                  عملیات {dayTitle}
                  <AltArrowDownIcon aria-hidden="true" />
                </summary>
                {dayActions}
              </details>
            )}
            {compact && (
              <button
                className="dateParts"
                onClick={() => {
                  setCalendar(null);
                  start();
                }}
              >
                {p.parts.length ? "ویرایش پارت‌ها" : "افزودن پارت‌بندی"}
                <AltArrowLeftIcon aria-hidden="true" />
              </button>
            )}
            <details className="dateOptions">
              <summary>
                تغییر تاریخ شروع کل برنامه
                <AltArrowDownIcon aria-hidden="true" />
              </summary>
              <div className="shiftWeek">
                <button
                  title="انتقال برنامه به هفته قبل"
                  aria-label="انتقال برنامه به هفته قبل"
                  onClick={()=>void shiftWeek(-7)}
                >
                  <AltArrowRightIcon />
                </button>
                <button
                  title="تنظیم تاریخ شروع"
                  onClick={() => {
                    setCalendar(null);
                    settings();
                  }}
                >
                  {stamp(date(0))} تا {stamp(date(p.weeksCount * 7 - 1))}
                </button>
                <button
                  title="انتقال برنامه به هفته بعد"
                  aria-label="انتقال برنامه به هفته بعد"
                  onClick={()=>void shiftWeek(7)}
                >
                  <AltArrowLeftIcon />
                </button>
              </div>
              {serial(p.startDate)!==serial(saturday(p.startDate))&&(
                hasDatedPlanContent(p)?<small className="legacyCalendarNote">بازهٔ ثبت‌شده حفظ می‌شود؛ روزهای خارج از بازه قابل ویرایش نیستند.</small>:
                <button onClick={()=>change(x=>{x.startDate=saturday(x.startDate);})}>شروع از شنبه</button>
              )}
            </details>
          </Sheet>
        )}
        {!compact && (
          <>
            <div className="railTotals dayTotals">
              <strong>جمع روز</strong>
              {!p.blocked.includes(day) && load.capacity > 0 && (
                <div className="writerCapacity">
                  <div
                    className="writerRing"
                    style={{
                      background:
                        "conic-gradient(" +
                        (dayRatio > 100 ? "var(--alert)" : "var(--accent)") +
                        " " +
                        Math.min(dayRatio, 100) +
                        "%, var(--line) 0)",
                    }}
                  >
                    <b>{fa(dayRatio)}٪</b>
                  </div>
                  <div>
                    <b>{fa(load.count)} فعالیت</b>
                    <small>
                      {load.minutes > load.capacity
                        ? fa(load.minutes - load.capacity) + " دقیقه بیشتر"
                        : fa(load.capacity - load.minutes) + " دقیقه آزاد"}
                    </small>
                  </div>
                </div>
              )}
              {p.blocked.includes(day) ? (
                <span>تعطیل</span>
              ) : (
                <>
                  <span>
                    <ClockCircleIcon />
                    {fa(load.minutes)}
                    {load.capacity > 0 && " از " + fa(load.capacity)} دقیقه
                  </span>
                  <span>
                    <ListCheckIcon />
                    {fa(load.tests)} تست
                  </span>
                  {load.capacity <= 0 && <small>ظرفیت ثبت نشده</small>}
                  {load.capacity > 0 && (
                    <progress
                      aria-label="ظرفیت مطالعهٔ روز"
                      max={load.capacity}
                      value={Math.min(load.minutes, load.capacity)}
                    />
                  )}
                  {load.unknown > 0 && (
                    <small>{fa(load.unknown)} بدون زمان</small>
                  )}
                </>
              )}
            </div>
            <div className="railTotals">
              <strong>جمع هفته</strong>
              <div
                className="weekLoad"
                role="img"
                aria-label={
                  "زمان مطالعه به دقیقه، " +
                  week.days
                    .map(
                      (r) =>
                        date(r.day).caption.split(" ")[0] + " " + fa(r.minutes),
                    )
                    .join("، ")
                }
              >
                {week.days.map((r) => (
                  <div
                    key={r.day}
                    title={
                      date(r.day).caption + " · " + fa(r.minutes) + " دقیقه"
                    }
                    data-current={day === r.day || undefined}
                  >
                    <i
                      style={{
                        height: Math.max(3, (r.minutes * 54) / maxMinutes),
                      }}
                    />
                    <small>{date(r.day).caption[0]}</small>
                  </div>
                ))}
              </div>
              <span>
                <ClockCircleIcon />
                {fa(week.minutes)} دقیقه
              </span>
              <span>
                <ListCheckIcon />
                {fa(week.tests)} تست
              </span>
              {!!week.unknown && (
                <small>{fa(week.unknown)} فعالیت بدون زمان</small>
              )}
            </div>
            {editingInfo && (
              <div className="goalData" id="goalDetails">
                <ClockCircleIcon aria-hidden="true" />
                {editingInfo}
              </div>
            )}
          </>
        )}
      </div>
      {compact && load.capacity > 0 && load.minutes > load.capacity && (
        <small className="phoneWarning">
          {fa(load.minutes - load.capacity)} دقیقه بیشتر از ظرفیت روز
        </small>
      )}
      {!compact &&
        desktopMenu &&
        createPortal(
          <>
            {batchControls}
            <button
              onClick={() => {
                toggle(!single);
                closeMenu();
              }}
            >
              {single ? <CalendarIcon /> : <CalendarDateIcon />}
              {single ? "نمای هفته" : "نمای روز"}
            </button>
            <details>
              <summary>
                <CalendarIcon />
                عملیات روز
              </summary>
              {dayActions}
            </details>
          </>,
          desktopMenu,
        )}
      {compact && batchControls}
      {(single ? [{offset:day,inPlan:true,date:date(day)}] : activeWeek.days).map(slot=> {
        const d=slot.offset;
        if(!slot.inPlan)return <div key={d} className="calendarOutsideDay" data-calendar-day={d}><strong>{slot.date.caption}</strong><small>خارج از بازهٔ برنامه</small></div>;
        const list = p.goals?.[d] || [],
          blocked = p.blocked.includes(d),
          label = date(d).caption,
          dayMinutes = week.days.find(row => row.day === d)?.minutes ?? 0;
        return (
          <div
            key={d}
            id={"goalDay" + d}
            className={
              "planDay" +
              (d === day ? " chosen" : "") +
              (d === drop ? " dropping" : "")
            }
            onDragOver={(e) => {
              if (drag.current && !blocked) {
                e.preventDefault();
                mark(d);
              }
            }}
            onDrop={(e) => {
              if (!drag.current || blocked) return;
              e.preventDefault();
              const { d: from, id } = drag.current;
              transfer(
                from,
                id,
                d,
                (e.target as HTMLElement).closest<HTMLElement>("[data-row]")
                  ?.dataset.row,
              );
              drag.current = undefined;
              mark(undefined);
            }}
          >
            <button
              className="dayLabel"
              aria-pressed={d === day}
              onClick={() => jump(d)}
            >
              <strong>{label.split(" ")[0]}</strong>
              <small>{stamp(date(d))}</small>
              {!compact && !blocked && dayMinutes > 0 && (
                <span className="daySum">
                  {fa(dayMinutes)} دقیقه
                </span>
              )}
            </button>
            {!compact &&
              d === day &&
              !blocked &&
              ((load.minutes > load.capacity && load.capacity > 0) ||
                selected.length > 0) && (
                <div className="rowAlert" role="status">
                  {selected.length > 0 && (
                    <span>{fa(selected.length)} انتخاب</span>
                  )}
                  {load.minutes > load.capacity && load.capacity > 0 && (
                    <span className="overLimit">
                      {fa(load.minutes - load.capacity)} دقیقه بیشتر از ظرفیت
                      روز
                    </span>
                  )}
                </div>
              )}
            {blocked ? (
              <button
                onClick={() =>
                  change((x) => {
                    x.blocked = x.blocked.filter((t) => t !== d);
                  })
                }
              >
                تعطیل · فعال کن
              </button>
            ) : (
              <div className="goalStack">
                {(list.length ? list : [{ id: "", text: "" }]).map(
                  ({ id, text }, i) => {
                    const metadata = describe(text);
                    const groupKey = d + ":" + id;
                    const tag = d + "-" + id,
                      expanded = menu === tag;
                    return (
                      <div key={i} data-row={id} className="goalBlock">
                        <div className="goalEntry">
                          {!!selected.length && id && (
                            <label className="multiCheck">
                              <input
                                type="checkbox"
                                aria-label={"انتخاب " + text}
                                checked={selected.includes(groupKey)}
                                onChange={(e) =>
                                  pick(
                                    e.target.checked
                                      ? [...selected, groupKey]
                                      : selected.filter((k) => k !== groupKey),
                                  )
                                }
                              />
                            </label>
                          )}
                          {!selected.length && (
                            <span className="goalNumber" aria-hidden="true">
                              {text.trim() ? fa(i + 1) : <AddCircleIcon />}
                            </span>
                          )}
                          <textarea
                            rows={1}
                            id={i === 0 ? "goals-" + d : undefined}
                            data-goal={id}
                            aria-label={"هدف " + fa(i + 1) + " " + label}
                            placeholder={
                              compact && single && !list.length
                                ? "اولین هدف این روز رو بنویس…"
                                : "افزودن هدف…"
                            }
                            value={text}
                            aria-describedby={
                              !compact &&
                              d === day &&
                              editing === i &&
                              editingInfo
                                ? "goalDetails"
                                : undefined
                            }
                            onBlur={() => setEditing(undefined)}
                            onFocus={() => {
                              setEditing(i);
                              select(d);
                              show("");
                            }}
                            onKeyDown={(e) => {
                              if (e.nativeEvent.isComposing) return;
                              if (e.key === "Enter" && !e.shiftKey) {
                                e.preventDefault();
                                if (!text.trim()) return;
                                change((x) => insertGoals(x, d, [""], i + 1));
                                jump(d, i + 1);
                              }
                              if (e.key === "Backspace" && !text && i > 0) {
                                e.preventDefault();
                                change((x) => {
                                  rows(x, d).splice(i, 1);
                                });
                                jump(d, i - 1);
                              }
                            }}
                            onChange={(e) => {
                              const lines = e.target.value.split("\n");
                              change((x) => {
                                const a = rows(x, d);
                                if (!a[i]) insertGoals(x, d, [""]);
                                if (lines[0].length > 300)
                                  throw Error("برای هر هدف تا ۳۰۰ نویسه بنویس");
                                a[i].text = lines[0];
                                if (lines.length > 1)
                                  insertGoals(x, d, lines.slice(1), i + 1);
                              });
                              if (lines.length > 1)
                                jump(d, i + lines.length - 1);
                            }}
                          />
                          {id && (
                            <button
                              draggable
                              onDragStart={(e) => {
                                drag.current = { d, id };
                                e.dataTransfer.setData(
                                  "application/x-sampa",
                                  id,
                                );
                                e.dataTransfer.effectAllowed = "move";
                              }}
                              onDragEnd={() => {
                                drag.current = undefined;
                                mark(undefined);
                              }}
                              aria-haspopup="dialog"
                              aria-expanded={expanded}
                              title="عملیات هدف یا کشیدن برای جابه‌جایی"
                              aria-label={
                                "عملیات هدف " + fa(i + 1) + " " + label
                              }
                              onClick={() => {
                                select(d);
                                show(expanded ? "" : tag);
                              }}
                            >
                              <MenuDotsIcon />
                            </button>
                          )}
                        </div>
                        {compact && metadata && (
                          <div className="goalData">
                            <ClockCircleIcon aria-hidden="true" />
                            {metadata}
                          </div>
                        )}
                        {expanded && id && (
                          <Sheet
                            title={
                              "هدف " +
                              fa(i + 1) +
                              " · " +
                              label.split(" ")[0] +
                              " " +
                              stamp(date(d))
                            }
                            close={() => show("")}
                          >
                            <div className="goalContext">
                              <p>{text || "هدف خالی"}</p>
                              {metadata && <small>{metadata}</small>}
                            </div>
                            <div className="goalActions goalCommands">
                              {!selected.length && (
                                <button
                                  onClick={() => {
                                    pick([groupKey]);
                                    show("");
                                  }}
                                >
                                  <ListCheckIcon />
                                  انتخاب گروهی
                                </button>
                              )}
                              {text.trim() && (
                                <button
                                  onClick={() => {
                                    show("");
                                    convert(d, id, text);
                                  }}
                                >
                                  <LayersIcon />
                                  تبدیل به پارت
                                </button>
                              )}
                              <button
                                disabled={!i}
                                className="shiftGoal"
                                title="بالا"
                                aria-label="بالا"
                                onClick={() =>
                                  transfer(d, id, d, list[i - 1].id)
                                }
                              >
                                <ArrowUpIcon />
                              </button>
                              <button
                                disabled={i === list.length - 1}
                                className="shiftGoal"
                                title="پایین"
                                aria-label="پایین"
                                onClick={() =>
                                  transfer(d, id, d, list[i + 2]?.id)
                                }
                              >
                                <ArrowDownIcon />
                              </button>
                              <button
                                onClick={() => {
                                  change((x) =>
                                    insertGoals(x, d, [text], i + 1),
                                  );
                                  jump(d, i + 1);
                                }}
                              >
                                <CopyIcon />
                                تکثیر
                              </button>
                              <select
                                aria-label="انتقال هدف به روز"
                                value=""
                                onChange={(e) =>
                                  transfer(d, id, +e.target.value)
                                }
                              >
                                <option disabled value="">
                                  انتقال به…
                                </option>
                                {destinations(d)}
                              </select>
                              <button
                                onClick={() => {
                                  change((x) => {
                                    rows(x, d).splice(i, 1);
                                  });
                                  jump(d, Math.max(i - 1, 0));
                                }}
                              >
                                <TrashBinTrashIcon />
                                حذف هدف
                              </button>
                            </div>
                          </Sheet>
                        )}
                      </div>
                    );
                  },
                )}
                {!!list.length && list.at(-1)?.text.trim() && (
                  <button
                    className="addGoal"
                    onClick={() => {
                      change((x) => insertGoals(x, d, [""]));
                      jump(d, list.length);
                    }}
                  >
                    <AddCircleIcon />
                    هدف جدید
                  </button>
                )}
              </div>
            )}
          </div>
        );
      })}
      {compact && (
        <button
          className="goalDigest"
          onMouseDown={(e) => {
            // Keep the focused goal's details in place until the click fires.
            if (root.current?.querySelector("textarea:focus"))
              e.preventDefault();
          }}
          onClick={analyze}
          title="تحلیل و عملکرد روز"
        >
          <span className="sr-only">تحلیل و عملکرد روز</span>
          {!single && <strong>{date(day).caption.split(" ")[0]}</strong>}
          <span>
            <ClockCircleIcon />
            {fa(load.minutes)}
            {load.capacity > 0 && " از " + fa(load.capacity)} دقیقه
          </span>
          <span>
            <ListCheckIcon />
            {fa(load.tests)} تست
          </span>
          <GraphUpIcon aria-hidden="true" />
          {load.capacity > 0 && (
            <i
              aria-hidden="true"
              data-excess={load.minutes > load.capacity || undefined}
            >
              <i
                style={{
                  width:
                    Math.min(100, (load.minutes * 100) / load.capacity) + "%",
                }}
              />
            </i>
          )}
        </button>
      )}
      {!compact && (
        <p className="goalHelp">
          با Enter هدف بعدی را بنویس یا چند خط را یک‌جا بچسبان.
        </p>
      )}
    </section>
  );
}
