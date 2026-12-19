import "./widePlanner.css";
import {
  StudentPicker,
  PhoneTop,
  Sheet,
  usePhone,
  type Picker,
} from "./PhonePlanner";
import { GoalPart } from "./CoachTools";
import { DayWriter } from "./DayWriter";
import { PlanningEvidence } from "./PlanningEvidence";
import { insertGoals } from "../goalEditing";
import {
  MenuDotsIcon,
  GraphUpIcon,
  MaximizeIcon,
} from "@solar-icons/react/bold-duotone";
import { Goals, stamp } from "./Goals";
import { newWeek, saturday, tasksFor } from "../plan";
import { advance } from "../editing";
import { Templates } from "./Templates";
import { Exports } from "./Exports";
import { Assistant } from "./Assistant";
import { Changes, Revisions } from "./Revisions";
import { reportFor } from "../revisions";
import { Quality, Evidence } from "./Quality";
import { Reviews } from "./Reviews";
import { latin, subjects } from "../quick";
import { scheduleReviews } from "../scheduling";
import { Distribution } from "./Distribution";
import { Quick } from "./Quick";
import { limit } from "../plan";
import { Batch } from "./Batch";
import { rectangle, lockedChange } from "../editing";
import "./studio.css";
import "./coachTools.css";
import { TaskPage } from "./Navigation";
import { askUser, inform } from "./Prompt";
import {
  SettingsIcon,
  CalendarIcon,
  UndoLeftIcon,
  UndoRightIcon,
  WidgetIcon,
  EyeIcon,
  AltArrowLeftIcon,
  AltArrowRightIcon,
  CheckCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { Bank } from "./Bank";
import { PdfButton } from "./PdfButton";
import { catchUp, conflicts } from "../plan";
import { useEffect, useRef, useState } from "react";
import {
  blank,
  dayString,
  faDayString,
  serial,
  today,
  parseDate,
  when,
  sessions,
  times,
  Plan,
  schema,
  Cell,
  publishable,
  cell,
} from "../plan";
import { Form, Field, api, fa } from "./ui";
import { Context } from "./types";
function download(href: string, name: string) {
  const a = document.createElement("a");
  a.href = href;
  a.download = name;
  a.click();
}
export function Planner({
  s,
  data,
  name,
  base,
  notify,
  reload,
  students,
  switchStudent,
  studentView,
}: Context & Picker & { studentView: (p: Plan) => React.ReactNode }) {
  const phone = usePhone();
  const [p, set] = useState<Plan>(() =>
    data.draft ? schema.parse(data.draft.plan) : newWeek(s.name, s.grade, name),
  );
  const [day, select] = useState(0),
    [key, edit] = useState(""),
    [modal, open] = useState(""),
    [status, statusText] = useState(""),
    [preview, display] = useState(false),
    [selected, choose] = useState<string[]>([]),
    [clip, copy] = useState<Cell>();
  const [view, setView] = useState(() =>
      !p.parts.length || Object.keys(p.goals || {}).length
        ? "goals"
        : innerWidth < 1120
          ? "daily"
          : "grid",
    ),
    [side, panel] = useState("");
  const [conversion, convertGoal] = useState<{
    d: number;
    id: string;
    text: string;
  }>();
  const [evidence, setEvidence] = useState(false);
  const [focusMode, focus] = useState(false);
  const hold = useRef<number>(),
    held = useRef(false);
  const rev = useRef(data.draft?.rev || 0),
    saved = useRef(p),
    undo = useRef<Plan[]>([]),
    redo = useRef<Plan[]>([]),
    queue = useRef(Promise.resolve()),
    active = useRef(true);
  const ts = times(p),
    all = sessions(p),
    dates = Array.from({ length: p.weeksCount * 7 }, (_, i) =>
      when(p.startDate, i),
    );
  const backlog = data.current
    ? sessions(data.current.plan).filter((task) => {
        const report = reportFor(data.reports, data.current!, task.key);
        return (
          task.categoryId !== "rest" &&
          (report
            ? !report.done
            : task.day < serial(today()) - serial(data.current!.plan.startDate))
        );
      })
    : [];
  function startParts() {
    if (!p.parts.length) {
      open("انتخاب پارت‌بندی");
      return;
    }
    setView(innerWidth < 1120 ? "daily" : "grid");
  }
  function change(fn: (x: Plan) => void, unlock = false) {
    const next = structuredClone(p);
    try {
      fn(next);
      if (!unlock && lockedChange(p, next))
        throw Error("ابتدا قفل پارت را باز کن");
      if (
        Object.entries(next.cells).some(([k]) => {
          const [d, i] = k.split("_").map(Number);
          return (
            (!p.cells[k] || (i < limit(p, d) && d < p.weeksCount * 7)) &&
            (i >= limit(next, d) || d >= 7 * next.weeksCount)
          );
        })
      )
        throw Error("پارت‌های خارج از محدوده را ابتدا منتقل کن");
      if (
        Object.entries(next.goals || {}).some(
          ([d, v]) => +d >= 7 * next.weeksCount && v.some((t) => t.text.trim()),
        )
      )
        throw Error("هفته دوم دارای هدف است");
      schema.parse(next);
    } catch (e) {
      notify(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "اطلاعات پارت معتبر نیست",
      );
      return false;
    }
    undo.current = [...undo.current.slice(-39), p];
    redo.current = [];
    set(next);
    statusText("ذخیره نشده");
    return true;
  }
  function replace(v: Plan) {
    change((x) => {
      delete x.days;
      delete x.goals;
      Object.assign(x, v);
    });
    select(0);
    choose([]);
  }
  function move(a: Plan[], b: Plan[]) {
    const v = a.pop();
    if (v) {
      b.push(p);
      set(v);
      select(Math.min(day, v.weeksCount * 7 - 1));
      statusText(saved.current === v ? "ذخیره شد" : "ذخیره نشده");
      choose([]);
    }
  }
  function save(
    mode: "draft" | "publish" | "template",
    reason = "",
    due?: string,
  ) {
    queue.current = queue.current
      .then(async () => {
        if (mode === "draft" && saved.current === p) return;
        statusText("در حال ذخیره…");
        const r = await api(base + "/plan", {
          plan: p,
          rev: rev.current,
          mode,
          reason,
          due,
        });
        if (mode !== "template") {
          rev.current = r.rev;
          saved.current = p;
        }
        if (active.current) {
          statusText(
            mode === "publish"
              ? due
                ? "زمان‌بندی شد"
                : "منتشر شد"
              : mode === "draft"
                ? "ذخیره شد"
                : "قالب ذخیره شد",
          );
          if (mode !== "draft" || data.draft?.due) await reload();
        }
      })
      .catch((e) => statusText(e.message));
    return queue.current;
  }
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
    };
  }, []);
  useEffect(() => {
    if (saved.current === p) return;
    const timer = setTimeout(() => save("draft"), 600);
    const retry = () => {
      if (saved.current !== p) void save("draft");
    };
    window.addEventListener("online", retry);
    const warn = (e: BeforeUnloadEvent) => {
      if (saved.current !== p) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("online", retry);
      window.removeEventListener("beforeunload", warn);
    };
  }, [p]);
  useEffect(
    () => () => {
      if (!active.current && saved.current !== p) void save("draft");
    },
    [p],
  );
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if (
        preview ||
        modal ||
        key ||
        e.altKey ||
        !(e.metaKey || e.ctrlKey) ||
        e.repeat ||
        (e.target instanceof HTMLElement &&
          !e.target.matches("[data-goal]") &&
          e.target.matches("input,textarea,select,[contenteditable]"))
      )
        return;
      if (e.code === "KeyS") {
        e.preventDefault();
        void save("draft");
      }
      if (e.code === "KeyZ" || e.code === "KeyY") {
        e.preventDefault();
        if (e.shiftKey || e.code === "KeyY") move(redo.current, undo.current);
        else move(undo.current, redo.current);
      }
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  });
  const workload = (w: number) =>
    all
      .filter((x) => x.categoryId !== "rest" && Math.floor(x.day / 7) === w)
      .reduce((a, t) => a + t.duration, 0);
  const previous = data.reports
    .filter((r) => Date.parse(r.at) > Date.now() - 604800000)
    .reduce((a, t) => a + t.minutes, 0);
  const books = (s.books || s.resources || "")
    .split(/[،,\n]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const [parsed, fill] = useState<Cell>();
  useEffect(() => {
    if (!key) fill(undefined);
  }, [key]);
  const current = parsed || p.cells[key] || cell.parse({});
  function apply(v?: Cell) {
    change((x) => {
      for (const k of new Set([...selected, key]))
        if (v)
          x.cells[k] = {
            ...v,
            chain: v.offsets?.length
              ? x.cells[k]?.chain || crypto.randomUUID()
              : undefined,
          };
        else delete x.cells[k];
      if (v?.offsets?.length)
        x.cells = scheduleReviews(x, s.dailyMinutes || 0).cells;
    });
    edit("");
    choose([]);
  }
  function copyDay(a: number, b: number, x: Plan) {
    p.parts.forEach((_, i) => {
      const v = p.cells[a + "_" + i];
      if (v) x.cells[b + "_" + i] = v;
      else delete x.cells[b + "_" + i];
    });
  }
  function load(v: Plan) {
    replace({
      ...v,
      meta: { ...v.meta, student: s.name, grade: s.grade, counselor: name },
    });
  }
  async function png() {
    const el = document.querySelector<HTMLElement>(".sheet")!;
    el.classList.add("capture");
    try {
      await document.fonts.ready;
      const { toPng } = await import("html-to-image");
      download(
        await toPng(el, {
          pixelRatio: 1.5,
          backgroundColor: getComputedStyle(el).backgroundColor,
        }),
        "sampa.png",
      );
    } catch {
      notify("ساخت تصویر ممکن نشد. خروجی چاپ را امتحان کن.");
    } finally {
      el.classList.remove("capture");
    }
  }
  const analysis =
    evidence && !preview ? (
      <PlanningEvidence
        p={p}
        index={day}
        select={select}
        profile={s}
        base={base}
        key={s.student}
        student={s.student}
        data={data}
        day={dates[day]}
        close={() => setEvidence(false)}
        add={(items) => {
          if (
            change((x) => {
              for (const item of items) insertGoals(x, item.day, [item.text]);
            })
          ) {
            setView("goals");
            notify(fa(items.length) + " هدف ثبت شد");
            if (innerWidth < 1120) setEvidence(false);
          }
        }}
      />
    ) : null;
  const goals = view === "goals" || !p.parts.length;
  function phoneAction(id: string) {
    if (id === "preview") {
      setEvidence(false);
      display(!preview);
    } else if (id === "analysis") setEvidence(true);
    else if (id === "mode") {
      if (goals) startParts();
      else setView("goals");
    } else if (id === "focus") focus(!focusMode);
    else if (id === "print") window.print();
    else if (id === "png") void png();
    else open(id);
  }
  return (
    <div
      className={
        "stack planner planStudio" +
        (evidence && !preview ? " withEvidence" : "") +
        (focusMode ? " studioFocus" : "")
      }
    >
      {phone ? (
        <PhoneTop
          {...{ s, p, status, students, switchStudent, preview }}
          focus={focusMode}
          mode={goals ? "goals" : "parts"}
          publish={() => open("انتشار برنامه")}
          action={phoneAction}
          undo={
            undo.current.length
              ? () => move(undo.current, redo.current)
              : undefined
          }
          redo={
            redo.current.length
              ? () => move(redo.current, undo.current)
              : undefined
          }
        />
      ) : (
        <>
          <div className="planHeader">
            <div className="planIdentity">
              <h2>
                <StudentPicker {...{ s, students, switchStudent }} />
              </h2>
              <div>
                <span>
                  {stamp(dates[0])} تا {stamp(dates.at(-1)!)}
                </span>
                <span
                  role="status"
                  className={
                    status === "ذخیره شد" || status === "منتشر شد"
                      ? "synced"
                      : ""
                  }
                >
                  {status || "ذخیرهٔ خودکار"}
                </span>
              </div>
            </div>
            <div className="planActions">
              <button onClick={() => display(!preview)}>
                <EyeIcon />
                {preview ? "ویرایش" : "پیش‌نمایش"}
              </button>
              <button
                className="publishPlan"
                onClick={() => open("انتشار برنامه")}
              >
                انتشار برنامه
              </button>
              <details
                className="planMore"
                onBlur={(e) => {
                  if (!e.currentTarget.contains(e.relatedTarget))
                    e.currentTarget.open = false;
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") {
                    e.currentTarget.open = false;
                    e.currentTarget.querySelector("summary")?.focus();
                  }
                }}
              >
                <summary title="عملیات بیشتر" aria-label="عملیات بیشتر">
                  <MenuDotsIcon />
                </summary>
                <div>
                  <PdfButton plan={p} />
                  {preview && (
                    <>
                      <button onClick={() => window.print()}>چاپ</button>
                      <button onClick={png}>تصویر PNG</button>
                    </>
                  )}
                  {!preview && (
                    <button onClick={() => open("تنظیم برنامه")}>
                      <SettingsIcon />
                      تنظیم برنامه
                    </button>
                  )}
                </div>
              </details>
            </div>
          </div>
          {!preview && (
            <div className="planTools">
              {!focusMode && (
                <div
                  className="modeSwitch"
                  role="group"
                  aria-label="حالت برنامه‌ریزی"
                >
                  <button
                    aria-pressed={
                      !evidence && (view === "goals" || !p.parts.length)
                    }
                    onClick={() => {
                      setEvidence(false);
                      setView("goals");
                    }}
                  >
                    اهداف روزانه
                  </button>
                  <button
                    aria-pressed={
                      !evidence && view !== "goals" && !!p.parts.length
                    }
                    onClick={() => {
                      setEvidence(false);
                      startParts();
                    }}
                  >
                    پارت‌بندی
                  </button>
                  <button
                    aria-pressed={evidence}
                    onClick={() => setEvidence(!evidence)}
                  >
                    <GraphUpIcon />
                    تحلیل
                  </button>
                </div>
              )}
              {!focusMode && (
                <>
                  <button onClick={() => open("ابزارها")}>
                    <WidgetIcon />
                    ابزارها
                  </button>
                </>
              )}
              <button
                aria-pressed={focusMode}
                onClick={() => {
                  focus(!focusMode);
                  setEvidence(false);
                }}
              >
                <MaximizeIcon />
                {focusMode ? "خروج از تمرکز" : "تمرکز"}
              </button>
              <button
                aria-label="واگرد"
                title="واگرد (Ctrl+Z)"
                disabled={!undo.current.length}
                onClick={() => move(undo.current, redo.current)}
              >
                <UndoRightIcon />
              </button>
              <button
                aria-label="بازانجام"
                title="بازانجام (Ctrl+Y)"
                disabled={!redo.current.length}
                onClick={() => move(redo.current, undo.current)}
              >
                <UndoLeftIcon />
              </button>
            </div>
          )}
        </>
      )}
      {analysis &&
        (phone ? (
          <Sheet title="تحلیل و عملکرد" close={() => setEvidence(false)}>
            {analysis}
          </Sheet>
        ) : (
          analysis
        ))}
      {preview && (
        <>
          <button onClick={() => open("نمای دانش‌آموز")}>نمای دانش‌آموز</button>
          <Exports p={p} />
        </>
      )}
      {data.draft?.due && (
        <p>
          انتشار زمان‌بندی‌شده ·{" "}
          {new Date(data.draft.due).toLocaleString("fa-IR")} · با ویرایش لغو
          می‌شود{" "}
          <button
            onClick={() => {
              saved.current = structuredClone(p);
              save("draft").then(reload);
            }}
          >
            لغو زمان‌بندی
          </button>
        </p>
      )}
      {!preview && (view === "goals" || !p.parts.length) && (
        <Goals
          phone={phone}
          analyze={() => setEvidence(true)}
          books={books}
          target={s.dailyMinutes || 0}
          convert={(d, id, text) => {
            convertGoal({ d, id, text });
            open("تبدیل هدف به پارت");
          }}
          p={p}
          day={day}
          select={select}
          change={change}
          settings={() => open("تنظیم برنامه")}
          start={startParts}
        />
      )}
      {!preview && view !== "goals" && !!p.parts.length && (
        <section className="studioControls" aria-label="تنظیم نما و روز">
          {phone && (
            <div className="partDate">
              <select
                aria-label="روز"
                value={day}
                onChange={(e) => select(+e.target.value)}
              >
                {dates.map((d, i) => (
                  <option key={i} value={i}>
                    {d.caption}
                  </option>
                ))}
              </select>
              <button
                onClick={() => open("نوشتن گروهی روز")}
                disabled={p.blocked.includes(day)}
              >
                نوشتن گروهی
              </button>
            </div>
          )}
          <details className="partControls" open={!phone} key={String(phone)}>
            <summary>نما و عملیات روز</summary>
            <div className="row dayTools">
              <button
                className="icon"
                aria-label="روز قبل"
                disabled={day === 0}
                onClick={() => select(day - 1)}
              >
                <AltArrowRightIcon />
              </button>
              <select
                className="mini"
                aria-label="روز"
                value={day}
                onChange={(e) => select(+e.target.value)}
              >
                {dates.map((d, i) => (
                  <option value={i} key={i}>
                    {d.caption.replace(/[0-9]/g, (n) => fa(+n))}
                  </option>
                ))}
              </select>
              <button
                className="icon"
                aria-label="روز بعد"
                disabled={day === dates.length - 1}
                onClick={() => select(day + 1)}
              >
                <AltArrowLeftIcon />
              </button>
              <button
                disabled={p.blocked.includes(day)}
                onClick={() => open("نوشتن گروهی روز")}
              >
                نوشتن گروهی روز
              </button>
              <details className="dayOptions">
                <summary>
                  <CalendarIcon />
                  عملیات روز
                </summary>
                <div className="row">
                  {" "}
                  <button
                    onClick={() =>
                      change((x) => {
                        x.blocked = p.blocked.includes(day)
                          ? p.blocked.filter((d) => d !== day)
                          : [...p.blocked, day];
                      })
                    }
                  >
                    {p.blocked.includes(day) ? "لغو تعطیلی" : "تعطیل کردن روز"}
                  </button>
                  <button onClick={() => open("زمان و ظرفیت روز")}>
                    زمان و ظرفیت روز
                  </button>
                  <button onClick={() => open("کپی روز")}>کپی روز</button>
                  {p.weeksCount === 2 && (
                    <button
                      onClick={async () => {
                        if (
                          await askUser(
                            "تکرار هفته",
                            "برنامهٔ فعلی هفتهٔ دوم با محتوای هفتهٔ اول جایگزین می‌شه.",
                            "جایگزینی",
                          )
                        )
                          change((x) => {
                            for (let i = 0; i < 7; i++) copyDay(i, i + 7, x);
                          });
                      }}
                    >
                      تکرار هفته
                    </button>
                  )}
                </div>
              </details>
              {selected.length > 0 && (
                <button onClick={() => choose([])}>
                  لغو انتخاب ({fa(selected.length)})
                </button>
              )}
              {clip && (
                <button onClick={() => copy(undefined)}>
                  پاک‌کردن حافظهٔ کپی
                </button>
              )}
            </div>
            <div className="studioBar" role="group" aria-label="نمای برنامه">
              {[
                ...(phone ? [["goals", "اهداف"]] : []),
                ["grid", "جدول"],
                ["calendar", "تقویم"],
                ["daily", "روزانه"],
              ].map(([v, title]) => (
                <button
                  key={v}
                  aria-pressed={view === v}
                  onClick={() => setView(v)}
                >
                  {title}
                </button>
              ))}
              {["پرونده", "منابع"].map((t) => (
                <button
                  key={t}
                  aria-pressed={side === t}
                  onClick={() => panel(side === t ? "" : t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </details>
          <div className="studioDays">
            {dates.map((d, i) => (
              <button
                key={i}
                aria-current={day === i}
                onClick={() => {
                  select(i);
                  if (view === "grid")
                    document
                      .querySelectorAll(".sheet tbody tr")
                      [i]?.scrollIntoView({ block: "nearest" });
                }}
              >
                {d.caption}
                <small>
                  {p.blocked.includes(i)
                    ? "تعطیل"
                    : fa(
                        all
                          .filter((a) => a.day === i && a.categoryId !== "rest")
                          .reduce((n, a) => n + a.duration, 0),
                      ) + " دقیقه"}
                </small>
              </button>
            ))}
          </div>
        </section>
      )}
      {!preview && view !== "goals" && !!p.parts.length && (
        <Batch
          p={p}
          keys={selected}
          change={(f, u) => {
            change(f, u);
            choose([]);
          }}
        />
      )}
      {(preview || (view !== "goals" && !!p.parts.length)) && (
        <div className={"studioGrid " + (preview ? "" : view)}>
          {!preview && side === "پرونده" && (
            <section className="studioSide">
              <b>
                {s.name} · {s.grade}
              </b>
              <p>{s.goal}</p>هدف روزانه {fa(s.dailyMinutes || 0)} دقیقه
              <p>{s.availability}</p>
              {s.subjects?.map((a) => (
                <p key={a.subject}>
                  {a.subject} · {a.rating}
                  <br />
                  {a.weak}
                </p>
              ))}
              {s.exams}
            </section>
          )}
          {!preview && view === "calendar" ? (
            <div className="studioAgenda">
              {dates.map((d, i) => (
                <section key={i}>
                  <button
                    onClick={() => {
                      select(i);
                      setView("daily");
                    }}
                  >
                    {d.caption}
                  </button>
                  {p.blocked.includes(i) ? (
                    "تعطیل"
                  ) : (
                    <>
                      {p.busy
                        .filter((b) => b.day === i)
                        .map((b, j) => (
                          <small key={j}>
                            {b.kind || "کلاس"} {b.start} تا {b.end}
                          </small>
                        ))}
                      {all
                        .filter((a) => a.day === i)
                        .map((a) => (
                          <button
                            data-conflict={conflicts(p, i, a.part)}
                            key={a.key}
                            onClick={() => {
                              select(i);
                              edit(a.key);
                            }}
                          >
                            <bdi>{times(p, i)[a.part].range}</bdi>
                            {a.subject} {a.topic}
                          </button>
                        ))}
                      <button
                        onClick={() => {
                          select(i);
                          setView("daily");
                        }}
                      >
                        ویرایش روز
                      </button>
                    </>
                  )}
                </section>
              ))}
            </div>
          ) : (
            <div
              className="tableBox"
              tabIndex={0}
              role="region"
              aria-label="جدول برنامهٔ درسی"
            >
              <div className={"sheet " + (preview ? "preview" : "")}>
                <h3>
                  {p.meta.title} • {p.meta.student} • {p.meta.grade} •{" "}
                  {p.meta.counselor}
                </h3>
                <table>
                  <thead>
                    <tr>
                      <th scope="col">روز</th>
                      {(preview || !!Object.keys(p.goals || {}).length) && (
                        <th scope="col">اهداف</th>
                      )}
                      {ts.map((t, i) => (
                        <th scope="col" key={i}>
                          پارت {fa(i + 1)}
                          <br />
                          <bdi>{t.range}</bdi>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {dates.map((d, i) => (
                      <tr className={day === i ? "focusDay" : ""} key={i}>
                        <th scope="row">
                          <button
                            disabled={preview}
                            onClick={() => {
                              select(i);
                              open("اصلاح تاریخ");
                            }}
                          >
                            {d.caption}
                          </button>
                        </th>
                        {(preview || !!Object.keys(p.goals || {}).length) && (
                          <td>
                            <div className="goalPreview">
                              {!p.blocked.includes(i) &&
                                p.goals?.[i]?.map((g) => (
                                  <span key={g.id}>{g.text}</span>
                                ))}
                            </div>
                          </td>
                        )}
                        {p.blocked.includes(i) ? (
                          <td colSpan={p.parts.length}>تعطیل</td>
                        ) : (
                          times(p, i).map((t, j) => {
                            if (j >= limit(p, i))
                              return (
                                <td key={j} aria-label="خارج از ظرفیت">
                                  —
                                </td>
                              );
                            const k = i + "_" + j,
                              c = p.cells[k],
                              cat = p.categories.find(
                                (a) => a.id === c?.categoryId,
                              );
                            return (
                              <td
                                key={k}
                                className={
                                  selected.includes(k)
                                    ? "chosen"
                                    : conflicts(p, i, j)
                                      ? "busy"
                                      : ""
                                }
                              >
                                {!preview && (
                                  <input
                                    type="checkbox"
                                    aria-label={
                                      "انتخاب پارت " +
                                      fa(j + 1) +
                                      "، " +
                                      d.caption
                                    }
                                    checked={selected.includes(k)}
                                    onChange={() =>
                                      choose(
                                        selected.includes(k)
                                          ? selected.filter((v) => v !== k)
                                          : [...selected, k],
                                      )
                                    }
                                  />
                                )}
                                <button
                                  disabled={preview}
                                  onPointerDown={(e) => {
                                    held.current = false;
                                    if (e.pointerType === "touch") {
                                      clearTimeout(hold.current);
                                      hold.current = window.setTimeout(() => {
                                        held.current = true;
                                        choose((prev) =>
                                          prev.includes(k)
                                            ? prev.filter((t) => t !== k)
                                            : [...prev, k],
                                        );
                                      }, 480);
                                    }
                                  }}
                                  onPointerCancel={() =>
                                    clearTimeout(hold.current)
                                  }
                                  onPointerMove={(e) => {
                                    if (e.pointerType === "touch")
                                      clearTimeout(hold.current);
                                  }}
                                  onPointerUp={() => clearTimeout(hold.current)}
                                  draggable={!!c && !preview}
                                  onDragStart={(e) =>
                                    e.dataTransfer.setData("text/plain", k)
                                  }
                                  onDragOver={(e) => e.preventDefault()}
                                  onDrop={(e) => {
                                    const seed = e.dataTransfer.getData(
                                      "application/x-sampa-fill",
                                    );
                                    if (seed && p.cells[seed] && !preview) {
                                      e.preventDefault();
                                      const cells = rectangle(seed, k, p);
                                      if (
                                        cells[0] !== seed ||
                                        cells.slice(1).some((t) => p.cells[t])
                                      )
                                        return notify(
                                          "از خانه اول به سمت خانه‌های خالی بعدی بکش",
                                        );
                                      change((x) =>
                                        cells
                                          .slice(1)
                                          .forEach(
                                            (t, index) =>
                                              (x.cells[t] = advance(
                                                p.cells[seed],
                                                index + 1,
                                              )),
                                          ),
                                      );
                                      return;
                                    }
                                    const raw = e.dataTransfer.getData(
                                      "application/x-sampa-topic",
                                    );
                                    if (raw && !preview) {
                                      e.preventDefault();
                                      try {
                                        const entry = cell.parse(
                                          JSON.parse(raw),
                                        );
                                        select(i);
                                        edit(k);
                                        fill(entry);
                                      } catch {
                                        notify("مبحث معتبر نیست");
                                      }
                                      return;
                                    }
                                    const from =
                                      e.dataTransfer.getData("text/plain");
                                    if (!preview && p.cells[from] && from !== k)
                                      change((x) => {
                                        x.cells[k] = p.cells[from];
                                        if (c) x.cells[from] = c;
                                        else delete x.cells[from];
                                      });
                                  }}
                                  title={"پارت " + fa(j + 1) + " " + d.caption}
                                  onClick={(e) => {
                                    if (held.current && e.detail) {
                                      held.current = false;
                                      return;
                                    }
                                    if (e.shiftKey && selected.length) {
                                      choose(rectangle(selected[0], k, p));
                                      return;
                                    }
                                    select(i);
                                    edit(k);
                                  }}
                                >
                                  <span className="sr-only">
                                    پارت {fa(j + 1)} • {d.caption} •{" "}
                                    {conflicts(p, i, j) ? "تداخل با کلاس" : ""}
                                  </span>
                                  <small
                                    className={
                                      t.range !== ts[j].range
                                        ? "customTime"
                                        : "phoneTime"
                                    }
                                    dir="ltr"
                                  >
                                    {t.range}
                                  </small>
                                  {c ? (
                                    <>
                                      <b>
                                        {c.locked ? "🔒 " : ""}
                                        {c.subject}
                                      </b>
                                      <small>
                                        {c.source} {c.pages} {c.testsRange}
                                      </small>
                                      <span>{c.topic}</span>
                                      <small>
                                        {cat?.label}{" "}
                                        {c.testCount &&
                                          " · " + c.testCount + " تست"}
                                      </small>
                                    </>
                                  ) : !preview ? (
                                    <span
                                      aria-hidden="true"
                                      className="addPart"
                                    >
                                      ＋
                                    </span>
                                  ) : (
                                    ""
                                  )}
                                </button>
                                {c && !preview && !c.locked && (
                                  <span
                                    className="fillGrip"
                                    draggable
                                    title="ادامهٔ بازه با کشیدن به خانه‌های بعد"
                                    onDragStart={(e) =>
                                      e.dataTransfer.setData(
                                        "application/x-sampa-fill",
                                        k,
                                      )
                                    }
                                  />
                                )}
                              </td>
                            );
                          })
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
                <p>{p.meta.notes}</p>
              </div>
            </div>
          )}
          {!preview && side === "منابع" && (
            <section className="studioSide">
              <b>کتاب‌های دانش‌آموز</b>
              <p>{s.books || s.resources || "ثبت نشده"}</p>
              <Bank
                booksForStudent={books}
                plan={p}
                rows={data.reports}
                replace={replace}
              />
            </section>
          )}
        </div>
      )}
      {!preview && !!p.parts.length && (
        <details className="panel loadDetail">
          <summary>
            <b>{fa(all.length)} پارت</b> ·{" "}
            {fa(
              all
                .filter((v) => v.categoryId !== "rest")
                .reduce((a, c) => a + c.duration, 0),
            )}{" "}
            دقیقه · {fa(all.reduce((a, c) => a + c.tests, 0))} تست
          </summary>
          <div className="row">
            {" "}
            {Array.from(new Set(all.map((v) => v.subject)))
              .filter(Boolean)
              .map((sub) => (
                <small className="tag" key={sub}>
                  {sub}{" "}
                  {fa(
                    all
                      .filter((v) => v.subject === sub)
                      .reduce((a, c) => a + c.duration, 0),
                  )}{" "}
                  دقیقه
                </small>
              ))}
          </div>
          <p>
            تعادل برنامه • {fa(previous)} دقیقه مطالعه ثبت‌شده در ۷ روز اخیر
          </p>
          {Array.from({ length: p.weeksCount }, (_, i) => (
            <div key={i}>
              <b>
                هفته {fa(i + 1)} • {fa(workload(i))} دقیقه
              </b>
              {!!s.weekly && (
                <>
                  <progress
                    aria-label={"بار هفته " + fa(i + 1)}
                    max={s.weekly * 60}
                    value={workload(i)}
                  />
                  <small>
                    {workload(i) > s.weekly * 60
                      ? "بیشتر از هدف هفتگی"
                      : "هدف هفتگی"}{" "}
                    • {fa(s.weekly)} ساعت
                  </small>
                </>
              )}
              {previous > 0 && workload(i) > previous * 1.3 && (
                <p>
                  حجم برنامه بیش از ۳۰٪ بالاتر از گزارش هفتهٔ اخیر است. کامل بودن
                  گزارش‌ها را بررسی کن.
                </p>
              )}
            </div>
          ))}
          <small>ذخیره Ctrl+S • بازگشت Ctrl+Z • انجام دوباره Ctrl+Y</small>
        </details>
      )}
      {!preview && !!p.parts.length && (
        <Quality
          p={p}
          data={data}
          s={s}
          jump={(k) => {
            choose([]);
            select(+k.split("_")[0]);
            edit(k);
          }}
        />
      )}
      {!!all.length && publishable(p) && (
        <small className="plannerHint">{publishable(p)}</small>
      )}
      {key && (
        <TaskPage
          title={"ویرایش پارت" + (selected.length ? "‌های انتخابی" : "")}
          close={() => edit("")}
        >
          <Bank
            booksForStudent={books}
            plan={p}
            rows={data.reports}
            apply={apply}
          />
          <Evidence s={s} data={data} subject={current.subject} />
          <Quick books={books} subjects={subjects} fill={fill} />
          <Form
            key={JSON.stringify(current)}
            save={async (v) => {
              const offsets = [
                ...new Set(
                  latin(v.intervals || "")
                    .split(/[،,\s]+/)
                    .filter(Boolean)
                    .map(Number),
                ),
              ];
              if (
                offsets.some((n) => !Number.isInteger(n) || n < 1 || n > 90) ||
                offsets.length > 8
              )
                throw Error("حداکثر ۸ فاصله بین ۱ تا ۹۰ روز وارد کن");
              apply(
                cell.parse({
                  ...current,
                  ...v,
                  offsets,
                  floating: !!v.floating,
                }),
              );
            }}
          >
            <label>
              درس
              <input
                list="subjects"
                name="subject"
                defaultValue={current.subject}
              />
              <datalist id="subjects">
                {subjects.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </datalist>
            </label>
            <Field
              name="topic"
              label="مبحث یا صفحه"
              value={current.topic}
              optional
              max={500}
            />
            <label>
              نوع فعالیت
              <select name="categoryId" defaultValue={current.categoryId}>
                <option value="">انتخاب فعالیت</option>
                {p.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <details>
              <summary>جزئیات پارت</summary>
              {!current.reviewOf && (
                <label>
                  مرور خودکار، فاصله از روز مطالعه
                  <input
                    name="intervals"
                    placeholder="۱، ۳، ۷، ۱۴"
                    defaultValue={current.offsets?.join("، ")}
                  />
                  <small>
                    خالی برای غیرفعال کردن. مرورهای قبلاً درج‌شده را جداگانه
                    بررسی کن.
                  </small>
                </label>
              )}
              <datalist id="mybooks">
                {books.map((b, i) => (
                  <option key={i}>{b}</option>
                ))}
              </datalist>
              <label>
                شروع ثابت (خالی برای زمان پیش‌فرض)
                <input type="time" name="fixed" defaultValue={current.fixed} />
              </label>
              <label>
                <input
                  type="checkbox"
                  name="floating"
                  defaultChecked={current.floating}
                />
                شناور، انتخاب ساعت با دانش‌آموز
              </label>
              {Object.entries({
                grade: "پایه",
                chapter: "فصل",
                source: "منبع",
                pages: "صفحات",
                testsRange: "بازه تست",
                priority: "اولویت",
                difficulty: "دشواری",
                instruction: "توصیه مشاور",
                exercise: "تمرین جزوه و بخش تحویلی",
                attachment: "پیوند HTTPS فایل یا تدریس",
                duration: "مدت به دقیقه",
              }).map(([k, t]) => (
                <label key={k}>
                  {t}
                  <input
                    name={k}
                    list={k === "source" ? "mybooks" : undefined}
                    type={k === "duration" ? "number" : "text"}
                    defaultValue={String(current[k as keyof Cell] ?? "")}
                    maxLength={160}
                    min={1}
                    max={360}
                  />
                </label>
              ))}
            </details>
            <Field
              name="noteUrl"
              label="پیوند جزوهٔ سمپا نوت (دسترسی باید از قبل برقرار باشد)"
              value={current.noteUrl}
              optional
            />
            <Field
              name="testCount"
              label="تعداد تست"
              value={current.testCount}
              optional
              max={40}
            />
          </Form>
          <div className="row">
            <button
              onClick={() => {
                copy(current);
                edit("");
              }}
            >
              کپی
            </button>
            <button disabled={!clip} onClick={() => apply(clip)}>
              چسباندن
            </button>
            <button onClick={() => apply()}>پاک کردن</button>
          </div>
        </TaskPage>
      )}
      {modal && (
        <TaskPage title={modal} close={() => open("")}>
          {modal === "تبدیل هدف به پارت" && conversion && (
            <GoalPart
              {...conversion}
              books={books}
              p={p}
              change={change}
              finish={() => {
                open("");
                select(conversion.d);
                setView("daily");
                choose([]);
                convertGoal(undefined);
              }}
            />
          )}
          {modal === "نوشتن گروهی روز" && (
            <DayWriter
              p={p}
              day={day}
              subjects={subjects}
              books={books}
              apply={(v) => {
                change((x) => {
                  x.cells = v.cells;
                });
                open("");
              }}
            />
          )}
          {modal === "انتخاب پارت‌بندی" && (
            <Form
              label="ساخت پارت‌ها"
              save={async (v) => {
                change((x) => {
                  x.parts = Array.from({ length: +v.n }, (_, i) => ({
                    id: "p" + i,
                    duration: +v.minutes,
                  }));
                });
                setView(innerWidth < 1120 ? "daily" : "grid");
                open("");
              }}
            >
              <p>
                هدف‌ها حفظ می‌شوند. فقط اگر ساعت‌بندی می‌خواهی، تعداد و مدت را
                انتخاب کن.
              </p>
              <label>
                تعداد پارت در روز
                <input name="n" type="number" min={1} max={14} required />
              </label>
              <label>
                مدت هر پارت به دقیقه
                <input
                  name="minutes"
                  type="number"
                  min={1}
                  max={360}
                  required
                />
              </label>
            </Form>
          )}
          {modal === "نمای دانش‌آموز" && studentView(p)}
          {modal === "انتشار برنامه" && (
            <>
              <p>
                {publishable(p) ||
                  "این نسخه برای دانش‌آموز ارسال می‌شود. گزارش‌های قبلی در تاریخچه می‌مانند."}
              </p>
              {data.current && <Changes before={data.current.plan} after={p} />}
              {!publishable(p) && (
                <Form
                  label="تأیید انتشار"
                  save={async (v) => {
                    const due = v.due
                      ? new Date(v.due).toISOString()
                      : undefined;
                    if (due && Date.parse(due) <= Date.now())
                      throw Error("زمان آینده را انتخاب کن");
                    open("");
                    await save("publish", v.reason, due);
                  }}
                >
                  <label>
                    توضیح تغییرات برای دانش‌آموز
                    <input name="reason" maxLength={300} />
                  </label>
                  <label>
                    انتشار در ساعت محلی دستگاه، خالی برای همین حالا
                    <input type="datetime-local" name="due" />
                  </label>
                  <small>ویرایش بعدی پیش‌نویس، زمان‌بندی را لغو می‌کند.</small>
                </Form>
              )}
            </>
          )}
          {modal === "زمان و ظرفیت روز" && (
            <>
              <p>
                {dates[day].caption} • {s.availability}
              </p>
              <Form
                label="تنظیم همین روز"
                save={async (v) => {
                  if (
                    Object.keys(p.cells).some(
                      (k) =>
                        k.startsWith(day + "_") && +k.split("_")[1] >= +v.limit,
                    )
                  )
                    throw Error("ابتدا پارت‌های اضافی را منتقل کن");
                  change((x) => {
                    x.days = {
                      ...x.days,
                      [day]: {
                        start: v.start,
                        limit: +v.limit,
                        capacity: +v.capacity,
                        gap: +v.gap,
                      },
                    };
                  });
                  open("");
                }}
              >
                <label>
                  شروع پیوسته
                  <input
                    required
                    type="time"
                    name="start"
                    defaultValue={p.days?.[day]?.start ?? p.morningStart}
                  />
                </label>
                <label>
                  تعداد پارت
                  <input
                    required
                    type="number"
                    min={1}
                    max={p.parts.length}
                    name="limit"
                    defaultValue={limit(p, day)}
                  />
                </label>
                <label>
                  ظرفیت مطالعه به دقیقه
                  <input
                    required
                    type="number"
                    min={1}
                    max={1440}
                    name="capacity"
                    defaultValue={
                      p.days?.[day]?.capacity || s.dailyMinutes || 360
                    }
                  />
                </label>
                <label>
                  فاصله به دقیقه
                  <input
                    required
                    type="number"
                    min={0}
                    max={180}
                    name="gap"
                    defaultValue={p.days?.[day]?.gap ?? p.breakMinutes}
                  />
                </label>
              </Form>
              <button
                onClick={() =>
                  change((x) => {
                    if (x.days) delete x.days[day];
                  })
                }
              >
                بازگشت به ساعت‌های عمومی
              </button>
              <Form
                label="ثبت محدودیت"
                save={async (v) => {
                  if (v.start >= v.end)
                    throw Error("زمان پایان باید بعد از شروع باشد.");
                  if (p.busy.length >= 60)
                    throw Error("ظرفیت بازه‌ها تکمیل است.");
                  change((x) =>
                    x.busy.push({
                      kind: v.kind,
                      day,
                      start: v.start,
                      end: v.end,
                    }),
                  );
                  open("");
                }}
              >
                <label>
                  محدودیت
                  <select name="kind">
                    {[
                      "کلاس",
                      "مدرسه",
                      "رفت‌وآمد",
                      "خواب",
                      "غذا",
                      "ورزش",
                      "آزمون",
                      "شخصی",
                    ].map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </label>
                <Field name="start" label="شروع" type="time" />
                <Field name="end" label="پایان" type="time" />
              </Form>
              {p.busy.map(
                (b, i) =>
                  b.day === day && (
                    <button
                      key={i}
                      onClick={() => change((x) => x.busy.splice(i, 1))}
                    >
                      حذف محدودیت {b.start} تا {b.end}
                    </button>
                  ),
              )}
            </>
          )}
          {modal === "کپی روز" && (
            <Form
              save={async (v) => {
                change((x) => {
                  copyDay(day, Number(v.target), x);
                  if (v.swap) copyDay(Number(v.target), day, x);
                });
                open("");
              }}
            >
              <label>
                روز مقصد
                <select name="target">
                  {dates.map((d, i) => (
                    <option value={i} key={i}>
                      {d.caption}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                <input type="checkbox" name="swap" />
                تعویض محتوای دو روز به‌جای کپی
              </label>
            </Form>
          )}
          {modal === "اصلاح تاریخ" && (
            <Form
              save={async (v) => {
                const d = saturday(when(parseDate(v.date), -day));
                change((x) => (x.startDate = d));
                open("");
              }}
            >
              <Field
                name="date"
                label="تاریخ شمسی این روز"
                value={faDayString(dates[day])}
              />
            </Form>
          )}
          {modal === "تنظیم برنامه" && (
            <Settings
              p={p}
              done={(v) => {
                replace(v);
                open("");
              }}
            />
          )}
          {modal === "ابزارها" && (
            <>
              {!p.parts.length && (
                <button onClick={startParts}>
                  فعال‌سازی ابزارهای پارت‌بندی
                </button>
              )}
              {!!p.parts.length && (
                <>
                  <Reviews
                    p={p}
                    previous={data.current}
                    rows={data.reports}
                    day={day}
                    capacity={s.dailyMinutes || 0}
                    apply={(v) => {
                      replace(v);
                      open("");
                    }}
                  />
                  <Distribution
                    p={p}
                    day={day}
                    capacity={s.dailyMinutes || 0}
                    apply={(v) => {
                      replace(v);
                      open("");
                    }}
                  />
                  <Bank
                    plan={p}
                    rows={data.reports}
                    replace={(v) => {
                      replace(v);
                      open("");
                    }}
                  />
                </>
              )}
              <Revisions
                data={data}
                p={p}
                day={day}
                backlog={backlog}
                base={base}
                capacity={s.dailyMinutes || 0}
                apply={(v) => {
                  replace(v);
                  open("");
                }}
              />
              {!!p.parts.length && (
                <Assistant
                  p={p}
                  student={s.student}
                  capacity={s.dailyMinutes || 0}
                  apply={(v) => {
                    replace(v);
                    open("");
                  }}
                />
              )}
              <Templates
                data={data}
                p={p}
                day={day}
                keys={selected}
                base={base}
                reload={reload}
                capacity={s.dailyMinutes || 0}
                apply={(v) => {
                  replace(v);
                  open("");
                }}
              />
              <Exports p={p} />
              <button
                onClick={() =>
                  download(
                    "data:application/json;charset=utf-8," +
                      encodeURIComponent(JSON.stringify(p)),
                    "plan.json",
                  )
                }
              >
                خروجی JSON
              </button>
              <label>
                ورود برنامهٔ قدیمی یا JSON
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      if (file.size > 900000) throw Error();
                      load(schema.parse(JSON.parse(await file.text())));
                      open("");
                    } catch {
                      await inform(
                        "فایل برنامه معتبر نیست. فایل JSON خروجی برنامه‌ساز رو انتخاب کن.",
                      );
                    }
                  }}
                />
              </label>
              <Form
                label="افزودن فعالیت"
                save={async (v) => {
                  change((x) =>
                    x.categories.push({
                      id: crypto.randomUUID(),
                      label: v.cat,
                      color: "purple",
                      hasTest: true,
                    }),
                  );
                  open("");
                }}
              >
                <Field name="cat" label="دسته‌بندی جدید" />
              </Form>
              {p.categories.slice(11).map((c) => (
                <button
                  key={c.id}
                  disabled={Object.values(p.cells).some(
                    (a) => a.categoryId === c.id,
                  )}
                  onClick={() =>
                    change(
                      (x) =>
                        (x.categories = x.categories.filter(
                          (a) => a.id !== c.id,
                        )),
                    )
                  }
                >
                  حذف {c.label}
                </button>
              ))}
              <button
                onClick={async () => {
                  if (
                    !(await askUser(
                      "پاک کردن برنامه",
                      "محتوای همهٔ خانه‌های برنامه پاک می‌شه. برنامهٔ منتشرشده تا انتشار بعدی تغییر نمی‌کنه.",
                      "پاک کردن خانه‌ها",
                    ))
                  )
                    return;
                  change((x) => {
                    x.cells = {};
                    x.goals = {};
                  });
                  open("");
                }}
              >
                پاک کردن همهٔ خانه‌ها
              </button>
            </>
          )}
        </TaskPage>
      )}
    </div>
  );
}
function Settings({ p, done }: { p: Plan; done: (x: Plan) => void }) {
  const [n, set] = useState(p.parts.length);
  return (
    <Form
      save={async (v) =>
        done(
          schema.parse({
            ...p,
            meta: { ...p.meta, title: v.title, notes: v.notes },
            startDate:
              v.date === dayString(p.startDate)
                ? p.startDate
                : saturday(parseDate(v.date)),
            weeksCount: +v.weeks,
            morningStart: v.morning,
            eveningStart: v.evening,
            breakMinutes: +v.gap,
            parts: Array.from({ length: n }, (_, i) => ({
              id: "p" + (i + 1),
              duration: +v["part" + i],
            })),
          }),
        )
      }
    >
      <Field name="title" label="عنوان برنامه" value={p.meta.title} />
      <Field
        name="date"
        label="تاریخ شمسی (شروع از شنبهٔ هفتهٔ انتخابی)"
        value={faDayString(p.startDate)}
      />
      <label>
        طول برنامه
        <select name="weeks" defaultValue={p.weeksCount}>
          <option value="1">یک هفته</option>
          <option value="2">دو هفته</option>
        </select>
      </label>
      <div className="pair">
        <Field
          type="time"
          name="morning"
          label="شروع صبح"
          value={p.morningStart}
        />
        <Field
          type="time"
          name="evening"
          label="شروع پارت ششم"
          value={p.eveningStart}
        />
      </div>
      <Field
        name="gap"
        type="number"
        label="استراحت (دقیقه)"
        value={p.breakMinutes}
      />
      <label>
        تعداد پارت‌ها {fa(n)}
        <input
          type="range"
          min="0"
          max="14"
          value={n}
          onChange={(e) => set(+e.target.value)}
        />
      </label>
      <div className="pair">
        {Array.from({ length: n }, (_, i) => (
          <Field
            key={i}
            name={"part" + i}
            label={"پارت " + fa(i + 1) + " (دقیقه)"}
            type="number"
            value={p.parts[i]?.duration || 60}
          />
        ))}
      </div>
      <Field
        name="notes"
        type="area"
        label="توصیه و اهداف"
        value={p.meta.notes}
        optional
      />
    </Form>
  );
}
