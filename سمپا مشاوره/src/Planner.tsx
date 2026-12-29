import { UndoLeftIcon, UndoRightIcon } from "@solar-icons/react/linear";
import "./widePlanner.css";
import {
  PlannerTop,
  StudentPicker,
  CompactOptions,
  useCompactPlanner,
  usePhonePlanner,
  type Picker,
} from "./PhonePlanner";
import { GoalPart } from "./CoachTools";
import { DayWriter } from "./DayWriter";
import { PlanningEvidence } from "./PlanningEvidence";
import type {ExamPlanHandoff} from "../examPlanHandoff";
import {ExamPlanTransfer} from "./ExamPlanTransfer";
import { studentDisplay } from "../studentDisplay";
import { finishPlannerSave, type PlannerSaveOutcome } from "../plannerSaveOutcome";
import { insertGoals } from "../goalEditing";
import {
  PenNewSquareIcon,
  CalendarDateIcon,
  LockKeyholeIcon,
  BookIcon,
  ClipboardCheckIcon,
  AddCircleIcon,
  ClipboardPenIcon,
  StarsIcon,
  ListCheckIcon,
  MenuDotsIcon,
  Tuning2Icon,
  AltArrowDownIcon,
  CopyIcon,
  ClockCircleIcon,
  UserRoundedIcon,
  TrashBinTrashIcon,
  WidgetIcon,
  FileUserIcon,
} from "@solar-icons/react/bold-duotone";
import { Goals, stamp } from "./Goals";
import { newWeek, calendarWeeks, editedPlanStart, correctedPlanDay, hasDatedPlanContent, tasksFor, saturday } from "../plan";
import {preferredPlanningDay} from "../plannerScope";
import "./plannerCalendar.css";
import "./plannerInlineInteriors.css";
import "./plannerMaturity.css";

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
import { rectangle, lockedChange, hasDraftWriting, clearDraftWriting } from "../editing";
import "./studio.css";
import "./coachTools.css";
import { PlannerDrawer, ToolIndex } from "./PlannerDrawer";
import { askUser, inform } from "./Prompt";
import {
  DangerCircleIcon,
  AltArrowLeftIcon,
  SettingsIcon,
  CalendarIcon,
  EyeIcon,
  CheckCircleIcon,
} from "@solar-icons/react/bold-duotone";
import "./writing.css";
import "./plannerToolbar.css";
import "./plannerDensity.css";
import "./plannerSettings.css";
import "./coachPlannerMobile.css";
import { Bank } from "./Bank";
import { PdfButton } from "./PdfButton";
import { catchUp, conflicts } from "../plan";
import { useEffect, useRef, useState } from "react";
import {
  blank,
  faDayString,
  serial,
  today,
  when,
  sessions,
  times,
  Plan,
  schema,
  scheduleError,
  count,
  timingIssue,
  Cell,
  publishable,
  cell,
} from "../plan";
import { Form, Field, api, fa } from "./ui";
import { Context } from "./types";
const localizedTime = (time: string) => time.replace(/[0-9]/g, (n) => fa(+n));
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
  examHandoff,
  discardExamHandoff,
}: Context & Picker & { studentView: (p: Plan) => React.ReactNode;examHandoff?:ExamPlanHandoff;discardExamHandoff?:()=>void }) {
  const compact = useCompactPlanner();
  const phone = usePhonePlanner();
  const [p, set] = useState<Plan>(() => {
    const draft=data.draft?schema.parse(data.draft.plan):newWeek(s.name,s.grade,name);
    // Only content-free legacy drafts can align to the current Saturday.
    // Recorded cells, goals, availability and locks retain exact date offsets.
    if(!draft.retainStartDate&&!hasDatedPlanContent(draft)&&(serial(draft.startDate)<serial(saturday(today()))||serial(draft.startDate)!==serial(saturday(draft.startDate))))return {...draft,startDate:saturday(serial(draft.startDate)<serial(saturday(today()))?today():draft.startDate)};
    return draft;
  });
  const [day, select] = useState(()=>preferredPlanningDay(p,Math.max(0,serial(today())-serial(p.startDate)))),
    [key, setKey] = useState(""),
    [modal, showPanel] = useState(examHandoff?"پیشنهاد آزمون":""),
    [panelStack, navigate] = useState<string[]>([]),
    [query, search] = useState(""),
    [ignored, ignore] = useState<string[]>([]),
    [status, statusText] = useState<string | Error>(""),
    [preview, display] = useState(false),
    [selected, choose] = useState<string[]>([]),
    [clip, copy] = useState<Cell>();
  const editorContext = useRef({plan:p,day,selection:selected.join("|")});
  editorContext.current = {plan:p,day,selection:selected.join("|")};
  const panelContext = useRef({...editorContext.current,version:0});
  const [,refreshTool] = useState(0);
  function capturePanel(target = day) {
    panelContext.current = {...editorContext.current,day:target,version:panelContext.current.version+1};
  }
  const [view, setView] = useState(() =>
    !p.parts.length || Object.keys(p.goals || {}).length
      ? "goals"
      : compact
        ? "daily"
        : "grid",
  );
  const [selectionMode,setSelectionMode]=useState(false);
  const [menuPart,setMenuPart]=useState("");
  const changeDay=(d:number)=>{select(d);choose([]);setSelectionMode(false);};
  const [conversion, convertGoal] = useState<{
    d: number;
    id: string;
    text: string;
  }>();
  function edit(id: string) {
    open("");
    setKey(id);
  }
  function open(id: string) {
    capturePanel();
    navigate([]);
    search("");
    if(modal==="پیشنهاد آزمون"&&id!=="پیشنهاد آزمون")discardExamHandoff?.();
    showPanel(id);
  }
  function visit(id: string, target=day) {
    capturePanel(target);
    navigate([...panelStack, modal]);
    showPanel(id);
  }
  function back() {
    capturePanel();
    showPanel(panelStack.at(-1) || "");
    navigate(panelStack.slice(0, -1));
  }
  const reference = [
    "ابزارها",
    "تحلیل و عملکرد",
    "پرونده",
    "حجم مطالعه",
    "کنترل برنامه",
  ].includes(modal);
  // The tool index owns one dock throughout its descendant navigation. A
  // transactional child can be displayed beside the editor without silently
  // reusing form state or preview output after the editor's target changes.
  const toolChild = panelStack.includes("ابزارها");
  const toolTransaction = toolChild && !reference && modal !== "دریافت خروجی";
  const toolVersion = panelContext.current.version;
  function toolContextChanged() {
    const opened=panelContext.current, current=editorContext.current;
    return opened.plan!==current.plan || opened.day!==current.day || opened.selection!==current.selection;
  }
  const toolStale = toolTransaction && toolContextChanged();
  const toolsOpen=modal==="ابزارها"||toolChild;
  const dismissTools = useRef<(() => void) | null>(null);
  function togglePanel(title: string) {
    if (title === "ابزارها" && toolsOpen && dismissTools.current) {
      dismissTools.current();
      return;
    }
    open((title === "ابزارها" ? toolsOpen : title === modal) ? "" : title);
  }
  const evidence = modal === "تحلیل و عملکرد";
  function analyze() {
    open("تحلیل و عملکرد");
  }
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
    issue = timingIssue(p, all),
    dates = Array.from({ length: p.weeksCount * 7 }, (_, i) =>
      when(p.startDate, i),
    );
  const weeks=calendarWeeks(p.startDate,p.weeksCount*7);
  // Calendar display can include non-editable boundary days; preview/export
  // remains the actual recorded plan range and existing task keys are unchanged.
  const displayDays=preview?dates.map((date,offset)=>({date,offset,inPlan:true})):weeks.flatMap(w=>w.days);
  const calendarWeekName=(i:number)=>["هفته اول","هفته دوم","هفته سوم"][i]||"هفته "+fa(i+1);
  function affectedSlot() {
    if (!issue || issue.day === null) return;
    if (issue.kind === "conflict") return issue.day + "_" + issue.part;
    // A longer or fixed slot can push a later, empty slot past midnight.
    for (let i = issue.part; i >= 0; i--) {
      const id = issue.day + "_" + i;
      const slot = p.cells[id];
      if (slot && !slot.floating && (slot.fixed || slot.duration)) return id;
    }
  }
  const timingKey = affectedSlot();
  function correctTiming() {
    if (!issue) return;
    if (issue.day === null) {
      open("اصلاح زمان پارت‌ها");
      return;
    }
    select(issue.day);
    if (timingKey) {
      choose([]);
      edit(timingKey);
    } else open("زمان و ظرفیت روز");
  }
  const planHint = issue && (
    <button
      type="button"
      className="plannerHint"
      aria-haspopup="dialog"
      onMouseDown={(e) => {
        // Blurring a goal hides its metadata and shifts the action before click.
        if (document.activeElement?.matches("textarea[data-goal]"))
          e.preventDefault();
      }}
      onClick={correctTiming}
    >
      <DangerCircleIcon aria-hidden="true" />
      <span>
        پارت {fa(issue.part + 1)}
        {issue.day !== null && " " + dates[issue.day].caption}
        {issue.kind === "overflow"
          ? " از نیمه‌شب می‌گذرد"
          : " تداخل زمانی دارد"}
      </span>
      <strong>
        اصلاح زمان <AltArrowLeftIcon aria-hidden="true" />
      </strong>
    </button>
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
    setView(compact ? "daily" : "grid");
  }
  function change(fn: (x: Plan) => void, unlock = false, fromTool = false) {
    if (editorContext.current.plan !== p) {
      inform("پیش‌نویس تغییر کرده؛ دوباره بررسی کن.");
      return false;
    }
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
          ([d, v]) => +d >= 7 * next.weeksCount && v.some((t) => t.text.trim()) &&
            (+d < 7 * p.weeksCount || JSON.stringify(v) !== JSON.stringify(p.goals?.[d])),
        )
      )
        throw Error("هفته دوم دارای هدف است");
      schema.parse(next);
      const issue = scheduleError(next);
      if (issue) throw Error(issue);
    } catch (e) {
      (key || modal ? inform : notify)(
        e instanceof Error && e.name === "Error"
          ? e.message
          : "اطلاعات پارت معتبر نیست",
      );
      return false;
    }
    undo.current = [...undo.current.slice(-39), p];
    redo.current = [];
    editorContext.current.plan = next;
    if (fromTool) panelContext.current.plan = next;
    set(next);
    statusText("ذخیره نشده");
    return true;
  }
  function toolChange(fn: (x: Plan) => void, unlock = false) {
    if (!active.current || panelContext.current.version !== toolVersion || (toolTransaction && toolContextChanged())) {
      inform("پیش‌نویس یا ابزار فعال تغییر کرده؛ دوباره بررسی کن.");
      return false;
    }
    return change(fn,unlock,true);
  }
  function replace(v: Plan, fromTool = false) {
    if (
      !(fromTool ? toolChange : change)((x) => {
        delete x.days;
        delete x.goals;
        delete x.retainStartDate;
        Object.assign(x, v);
      })
    )
      return false;
    select(Math.min(day, v.weeksCount * 7 - 1));
    choose([]);
    return true;
  }
  function applyPlan(v: Plan) {
    if (!replace(v,true)) return false;
    open("");
    return true;
  }
  const shared = { p, day, capacity: s.dailyMinutes || 0, apply: applyPlan };
  function move(a: Plan[], b: Plan[]) {
    const v = a.pop();
    if (v) {
      b.push(p);
      editorContext.current.plan=v;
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
    const pending = queue.current.then(async ():Promise<PlannerSaveOutcome> => {
      if (mode === "draft" && saved.current === p) return {kind:"confirmed"};
      if (active.current) statusText("در حال ذخیره…");
      const outcome = await finishPlannerSave(
        () => api(base + "/plan", { plan: p, rev: rev.current, mode, reason, due }),
        (r) => {
          if (mode !== "template") {
            rev.current = r.rev;
            saved.current = p;
          }
        },
        active.current && (mode !== "draft" || data.draft?.due) ? reload : undefined,
      );
      if (active.current) {
        if (outcome.kind === "failed") statusText(outcome.error);
        else {
          const message = mode === "publish" ? (due ? "زمان‌بندی شد" : "منتشر شد")
            : mode === "draft" ? "ذخیره شد" : "قالب ذخیره شد";
          const caption = outcome.kind === "stale" ? message + "؛ دریافت نمای تازه انجام نشد" : message;
          statusText(caption);
          if (mode !== "draft") notify(caption);
        }
      }
      return outcome;
    });
    // The queue itself always settles so later draft edits can still run.
    queue.current = pending.then(() => undefined, () => undefined);
    return pending;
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
      if (e.isComposing || document.querySelector("dialog:modal")) return;
      if (
        !preview &&
        !e.altKey &&
        (e.metaKey || e.ctrlKey) &&
        e.code === "KeyK"
      ) {
        e.preventDefault();
        if (!e.repeat) togglePanel("ابزارها");
        return;
      }
      if (
        preview ||
        (modal && !reference && !(e.target instanceof Element && e.target.closest(".planStudio") && document.querySelector("dialog.planDrawer[data-dock][open]"))) ||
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
  const studyTasks=all.filter(t=>t.categoryId!=="rest");
  const studyMinutes=studyTasks.reduce((n,t)=>n+t.duration,0);
  const subjectShares=Array.from(new Set(studyTasks.map(t=>t.subject))).filter(Boolean).map(subject=>({subject,minutes:studyTasks.filter(t=>t.subject===subject).reduce((n,t)=>n+t.duration,0)}));
  const previousRows=data.reports.filter(r=>Date.parse(r.at)>Date.now()-604800000);
  const previous=previousRows.reduce((a,t)=>a+t.minutes,0);
  const books = (s.books || s.resources || "")
    .split(/[،,\n]/)
    .map((t) => t.trim())
    .filter(Boolean);
  const [helper, assist] = useState("");
  const [partDirty, setPartDirty] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [publishLongWait, setPublishLongWait] = useState(false);
  const publishingRef=useRef(false);
  const currentModal=useRef(modal);
  currentModal.current=modal;
  useEffect(()=>{if(!publishing){setPublishLongWait(false);return;}const timer=window.setTimeout(()=>setPublishLongWait(true),30000);return()=>clearTimeout(timer);},[publishing]);
  const partForm = useRef<HTMLDivElement>(null);
  const [parsed, fill] = useState<Cell>();
  useEffect(() => {
    if (!key) {
      fill(undefined);
      assist("");
      setPartDirty(false);
    }
  }, [key]);
  const current = parsed || p.cells[key] || cell.parse({});
  const partTargets = [...new Set([...selected,key])].filter(Boolean);
  const partLocked = partTargets.some(id=>p.cells[id]?.locked);
  const singleLocked = partTargets.length===1 && !!p.cells[key]?.locked;
  const confirmPartDiscard = () => !partDirty || askUser("تغییرات ذخیره نشده","اگر ادامه دهید تغییرات این فرم حفظ نمی‌شوند.","ادامه بدون ذخیره");
  async function previewPart(v: Cell) {
    if(partLocked || !(await confirmPartDiscard()))return;
    fill(v);setPartDirty(true);assist("");
  }

  function apply(v?: Cell) {
    if (
      !change((x) => {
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
      })
    )
      return false;
    setPartDirty(false);
    edit("");
    choose([]);setSelectionMode(false);
    return true;
  }
  function copyDay(a: number, b: number, x: Plan) {
    p.parts.forEach((_, i) => {
      const v = p.cells[a + "_" + i];
      if (v) x.cells[b + "_" + i] = v;
      else delete x.cells[b + "_" + i];
    });
  }
  function load(v: Plan) {
    applyPlan({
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
        close={() => open("")}
        add={(items) => {
          if (
            change((x) => {
              for (const item of items) insertGoals(x, item.day, [item.text]);
            })
          ) {
            setView("goals");
            notify(fa(items.length) + " هدف ثبت شد");
            if (innerWidth < 1120) open("");
          }
        }}
      />
    ) : null;
  const goals = view === "goals" || !p.parts.length;
  const editHistory = (
    <div role="group" aria-label="تاریخچهٔ ویرایش" className="editHistory">
      <button
        aria-label="واگرد"
        data-tip="واگرد · Ctrl+Z"
        aria-keyshortcuts="Control+z Meta+z"
        disabled={!undo.current.length}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => move(undo.current, redo.current)}
      >
        <UndoRightIcon />
      </button>
      <button
        aria-label="بازانجام"
        data-tip="بازانجام · Ctrl+Y"
        aria-keyshortcuts="Control+y Meta+Shift+z"
        disabled={!redo.current.length}
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => move(redo.current, undo.current)}
      >
        <UndoLeftIcon />
      </button>
    </div>
  );
  const historyControls = !compact && !preview && (
    <>
      {!goals && selected.length > 0 && (
        <strong className="editorCount">{fa(selected.length)} انتخاب</strong>
      )}
      {editHistory}
    </>
  );
  const canClear = !preview && !publishing && hasDraftWriting(p);
  const clearing = useRef(false);
  async function clearWriting() {
    if (!canClear || clearing.current) return;
    clearing.current = true;
    try {
      const confirmed = await askUser(
        "پاک کردن نوشته‌های برنامه",
        "اهداف، یادداشت و پارت‌های بدون قفل همین پیش‌نویس پاک می‌شوند. پارت‌های قفل‌شده، تنظیمات و برنامهٔ منتشرشده حفظ می‌شوند." +
          (data.draft?.due ? " زمان‌بندی انتشار با این ویرایش لغو می‌شود." : ""),
        "پاک کردن نوشته‌ها",
      );
      if (!confirmed || !active.current || !change(clearDraftWriting)) return;
      choose([]);
      setSelectionMode(false);
      setKey("");
      open("");
      notify("نوشته‌های پیش‌نویس پاک شد؛ با واگرد می‌تونی برشون گردونی.");
    } finally { clearing.current = false; }
  }
  function toolbarAction(id: string) {
    if (id === "preview") {
      open("");
      display(!preview);
    } else if (id === "analysis") togglePanel("تحلیل و عملکرد");
    else if (id === "ابزارها") togglePanel("ابزارها");
    else if (id === "mode") {
      open("");
      if (goals) startParts();
      else setView("goals");
    } else if (id === "focus") {
      focus(!focusMode);
      open("");
    } else if (id === "clear") {
      void clearWriting();
    } else if (id === "print" || id === "png") {
      open("");
      requestAnimationFrame(() =>
        id === "print" ? window.print() : void png(),
      );
    } else open(id);
  }
  const [goalMenu, setGoalMenu] = useState<HTMLDivElement | null>(null);

  const dayCommand = modal ? visit : open;
  const mobileDraftStatus=status instanceof Error?"ذخیره نشد":status==="در حال ذخیره…"||status==="ذخیره نشده"?"در حال ذخیره پیش‌نویس…":status||(data.draft?"پیش‌نویس ذخیره شد":"پیش‌نویس جدید");
  const openPartMenu=(k:string)=>{setMenuPart(k);open("عملیات پارت");};
  const mobileEditor=<div className="p3Context"><StudentPicker mobile {...{s,students,switchStudent}}/><button className="p3Publish" aria-label="انتشار برنامه" aria-haspopup="dialog" disabled={publishing} onClick={()=>open("انتشار برنامه")}>{publishing?"در انتظار پاسخ":"انتشار"}</button></div>;
  const mobileModes= <div className="p3ModeBar"><div className="p3Views" role="group" aria-label="نمای برنامه">{[["daily","روزانه"],["grid","جدول"],["calendar","تقویم"]].map(([v,t])=><button type="button" key={v} disabled={!p.parts.length} aria-pressed={view===v} onClick={()=>{setView(v);choose([]);setSelectionMode(false);open("");}}>{t}</button>)}</div><button className="p3Mode" aria-haspopup="dialog" onClick={()=>open("حالت برنامه‌ریزی")}><AltArrowDownIcon aria-hidden="true"/>{goals?"اهداف":"پارت‌بندی"}</button></div>;
  const scheduledNotice = data.draft?.due && (
    <p>
      انتشار زمان‌بندی‌شده · {new Date(data.draft.due).toLocaleString("fa-IR")}{" "}
      · با ویرایش لغو می‌شود{" "}
      <button
        onClick={() => {
          saved.current = structuredClone(p);
          void save("draft");
        }}
      >
        لغو زمان‌بندی
      </button>
    </p>
  );
  const daySessions = all.filter(task=>task.day===day);
  const dayStudyMinutes = daySessions.filter(task=>task.categoryId!=="rest").reduce((n,task)=>n+task.duration,0);
  const dayCapacity = p.days?.[day]?.capacity || s.dailyMinutes || 0;
  const dayClosed = p.blocked.includes(day);
  const dayLocked = daySessions.filter(task=>task.locked).length;
  const weekDays=weeks.find(w=>w.days.some(d=>d.offset===day))?.days.filter(slot=>slot.inPlan)||[];
  const mobileDaily=!preview&&phone&&!goals&&view==="daily";
  // The phone ledger enters selection via a deliberate hold, without blocking
  // native scrolling. A subsequent pointer click must not undo the hold.
  const partHold=useRef<{key:string;pointer:number;x:number;y:number;timer?:number;fired:boolean;moved:boolean}|null>(null);
  const cancelPartHold=(suppressClick=false)=>{
    const press=partHold.current;
    if(!press)return;
    window.clearTimeout(press.timer);
    press.timer=undefined;
    if(suppressClick&&!press.fired)press.moved=true;
  };
  function selectMobilePart(k:string){
    setSelectionMode(true);
    choose(old=>old.includes(k)?old:[...old,k]);
  }
  function beginPartHold(k:string,e:React.PointerEvent<HTMLButtonElement>){
    cancelPartHold();
    partHold.current=null;
    if(!e.isPrimary||e.button!==0||selectionMode)return;
    const press={key:k,pointer:e.pointerId,x:e.clientX,y:e.clientY,fired:false,moved:false,timer:undefined as number|undefined};
    partHold.current=press;
    press.timer=window.setTimeout(()=>{
      if(partHold.current!==press||press.moved)return;
      press.timer=undefined;
      press.fired=true;
      selectMobilePart(k);
    },600);
  }
  function movePartHold(e:React.PointerEvent<HTMLButtonElement>){
    const press=partHold.current;
    if(press&&press.pointer===e.pointerId&&!press.fired&&Math.hypot(e.clientX-press.x,e.clientY-press.y)>10)cancelPartHold(true);
  }
  function finishPartHold(e:React.PointerEvent<HTMLButtonElement>,cancelled=false){
    if(partHold.current?.pointer===e.pointerId)cancelPartHold(cancelled);
  }
  function tapMobilePart(k:string,e:React.MouseEvent<HTMLButtonElement>){
    const press=partHold.current;
    cancelPartHold();
    partHold.current=null;
    if(e.detail>0&&press?.key===k&&(press.fired||press.moved))return;
    if(e.shiftKey){selectMobilePart(k);return;}
    if(selectionMode)choose(old=>old.includes(k)?old.filter(x=>x!==k):[...old,k]);
    else{choose([]);edit(k);}
  }
  useEffect(()=>{
    if(!mobileDaily)return;
    const scroll=()=>cancelPartHold(true);
    window.addEventListener("scroll",scroll,{capture:true,passive:true});
    return ()=>{
      window.removeEventListener("scroll",scroll,true);
      cancelPartHold();
      partHold.current=null;
    };
  },[mobileDaily,day,s.student]);
  useEffect(()=>{if(!mobileDaily)return;const rail=document.querySelector<HTMLElement>(".p3Days"),chosen=rail?.querySelector<HTMLElement>("[aria-pressed=true]");if(rail&&chosen){const r=rail.getBoundingClientRect(),c=chosen.getBoundingClientRect();if(c.left<r.left)rail.scrollBy({left:c.left-r.left,behavior:"instant"});else if(c.right>r.right)rail.scrollBy({left:c.right-r.right,behavior:"instant"});}},[mobileDaily,day]);
  const mobileLedger=mobileDaily&&<section className="p3Daily" aria-label="پارت‌های روز">
    <div className="p3Date"><strong>{dates[day].caption.split(" ")[0]} {stamp(dates[day])}</strong><button onClick={()=>open("عملیات روز")}><CalendarDateIcon aria-hidden="true"/>عملیات روز</button></div>
    <div className="p3Week" role="group" aria-label="انتخاب هفته">{weeks.length>1&&weeks.map((w,i)=><button key={w.startOffset} aria-pressed={w.days.some(d=>d.offset===day)} onClick={()=>changeDay(w.days.find(d=>d.inPlan)!.offset)}>{calendarWeekName(i)}</button>)}</div>
    <div className="p3Days" role="group" aria-label="روزهای هفته">{weekDays.map(({offset,date})=>{const n=all.filter(t=>t.day===offset).length;const blocked=p.blocked.includes(offset);return <button key={offset} aria-pressed={day===offset} aria-label={date.caption+"، "+(blocked?"تعطیل":fa(n)+" پارت")} onClick={()=>changeDay(offset)}><small>{date.caption.split(" ")[0][0]}</small><b>{fa(date.day)}</b>{blocked?<small className="p3Closed">تعطیل</small>:<span className="p3Dots" aria-hidden="true">{"•".repeat(Math.min(n,3))}</span>}</button>})}</div>
    <div className="p3Capacity"><div><div className="p3CapTop"><b>{fa(dayStudyMinutes)}{dayCapacity?" از "+fa(dayCapacity):""} دقیقه</b><small>{fa(daySessions.reduce((n,t)=>n+t.tests,0))} تست · {fa(dayLocked)} قفل</small></div>{dayCapacity>0&&<progress aria-label="ظرفیت مطالعه" max={dayCapacity} value={Math.min(dayStudyMinutes,dayCapacity)} data-over={dayStudyMinutes>dayCapacity}/>}</div><button onClick={()=>open("زمان و ظرفیت روز")}><Tuning2Icon aria-hidden="true"/>ظرفیت</button></div>
    {dayClosed?<div className="p3Blocked" role="status">این روز تعطیل است.<button onClick={()=>open("عملیات روز")}>عملیات روز</button></div>:<>
      {selectionMode?<div className="p3Selection"><strong>{fa(selected.length)} انتخاب شده</strong><button className="p3Publish" disabled={!selected.length} onClick={()=>open("ویرایش گروهی")}>ویرایش گروهی</button><button onClick={()=>{choose([]);setSelectionMode(false);}}>لغو</button></div>:<div className="p3ActionBand" role="group" aria-label="فرمان‌های روز">
      <button disabled={!Array.from({length:limit(p,day)},(_,j)=>day+"_"+j).some(k=>!p.cells[k])} onClick={()=>{const k=Array.from({length:limit(p,day)},(_,j)=>day+"_"+j).find(k=>!p.cells[k]);if(k){choose([]);edit(k);}}}><AddCircleIcon aria-hidden="true"/>افزودن</button>
      <button onClick={()=>open("نوشتن گروهی روز")}><ClipboardPenIcon aria-hidden="true"/>نوشتن گروهی</button><button onClick={()=>open("دستیار برنامه‌ساز")}><StarsIcon aria-hidden="true"/>دستیار</button><button onClick={()=>open("ابزارها")}><WidgetIcon aria-hidden="true"/>ابزارها</button><button className="p3ClearDraft" title="پاک کردن نوشته‌های پیش‌نویس؛ برنامهٔ منتشرشده حفظ می‌شود" aria-label="پاک کردن نوشته‌های برنامه" aria-haspopup="dialog" disabled={!canClear} onClick={clearWriting}><TrashBinTrashIcon aria-hidden="true"/>حذف نوشته‌ها</button></div>}
      <div className="p3Ledger">{Array.from({length:limit(p,day)},(_,i)=>{const k=day+"_"+i,c=p.cells[k],t=times(p,day)[i],sel=selected.includes(k);return <article key={k} className={"p3Part"+(!c?" p3Empty":"")+(sel?" p3Selected":"")}>
      <button className="p3PartMain" aria-label={(selectionMode?"انتخاب":c?"ویرایش "+(c.subject||"فعالیت"):"افزودن")+"، پارت "+fa(i+1)} aria-pressed={selectionMode?sel:undefined} aria-keyshortcuts="Shift+Enter Shift+Space" onPointerDown={e=>beginPartHold(k,e)} onPointerMove={movePartHold} onPointerUp={e=>finishPartHold(e)} onPointerCancel={e=>finishPartHold(e,true)} onLostPointerCapture={e=>{if(partHold.current?.timer!==undefined)finishPartHold(e,true);}} onPointerLeave={e=>{if(e.pointerType==="mouse")finishPartHold(e,true);}} onContextMenu={e=>e.preventDefault()} onKeyDown={e=>{if(e.shiftKey&&(e.key==="Enter"||e.key===" ")){e.preventDefault();selectMobilePart(k);}}} onClick={e=>tapMobilePart(k,e)}><span className="p3Number">{selectionMode&&sel?<CheckCircleIcon aria-hidden="true"/>:fa(i+1)}</span>{c?<><span className="p3PartInfo"><b>{c.subject||"فعالیت"} {c.locked&&<span className="p3Lock"><LockKeyholeIcon aria-hidden="true"/>قفل</span>}</b>{c.topic&&<span>{c.topic}</span>}<small>{[p.categories.find(x=>x.id===c.categoryId)?.label,c.source,c.pages,c.testsRange].filter(Boolean).join(" · ")}</small>{conflicts(p,day,i)&&<small className="p3Closed">تداخل با کلاس</small>}</span><span className="p3PartMetric"><b>{fa(c.duration??p.parts[i].duration)} دقیقه</b><small>{count(c)>0?fa(count(c))+" تست":c.floating?"شناور":<bdi dir="ltr">{localizedTime(t.range)}</bdi>}</small></span></>:<><span className="p3PartInfo">افزودن پارت</span><AddCircleIcon aria-hidden="true"/></>}</button>{c&&!selectionMode&&<button className="p3Menu" aria-label={"عملیات پارت "+fa(i+1)} onClick={()=>openPartMenu(k)}><MenuDotsIcon aria-hidden="true"/></button>}</article>})}</div></>}
  </section>;
  const daySummary = (showCapacityAction=false) => (
    <section className="plannerInlineDaySummary" aria-label="جزئیات روز">
      <header><CalendarDateIcon aria-hidden="true"/><strong>{dates[day].caption}</strong>{dayClosed&&<span className="plannerInlineDayClosed">تعطیل</span>}{showCapacityAction&&<button type="button" onClick={()=>dayCommand("زمان و ظرفیت روز")}>تنظیم ظرفیت</button>}</header>
      {!dayClosed&&<>
        <dl>
          <div><dt><ClipboardCheckIcon aria-hidden="true"/><span>پارت ثبت‌شده</span></dt><dd>{fa(daySessions.length)}</dd></div>
          <div><dt><ClockCircleIcon aria-hidden="true"/><span>زمان مطالعه</span></dt><dd>{fa(dayStudyMinutes)} دقیقه</dd></div>
          <div><dt><LockKeyholeIcon aria-hidden="true"/><span>پارت قفل‌شده</span></dt><dd>{fa(dayLocked)}</dd></div>
        </dl>
        <div className={"plannerInlineDayCapacity"+(dayCapacity&&dayStudyMinutes>dayCapacity?" over":"")}>
          <span>ظرفیت مطالعه: <strong>{dayCapacity?fa(dayCapacity)+" دقیقه":"ثبت نشده"}</strong></span>
          {dayCapacity>0&&<span>{dayStudyMinutes>dayCapacity?fa(dayStudyMinutes-dayCapacity)+" دقیقه بیش از ظرفیت":fa(dayCapacity-dayStudyMinutes)+" دقیقه باقی‌مانده"}</span>}
          {dayCapacity>0&&<progress value={Math.min(dayStudyMinutes,dayCapacity)} max={dayCapacity} aria-label="زمان مطالعه نسبت به ظرفیت"/>}
        </div>
      </>}
    </section>
  );
  const dayPanel = !preview && !goals && (
    <>
      <div className="row dayTools">
        <button
          title="عملیات روز"
          aria-label="عملیات روز"
          aria-haspopup="dialog"
          onClick={() => dayCommand("عملیات روز")}
        >
          <CalendarIcon aria-hidden="true" />
          <span>عملیات روز</span><AltArrowLeftIcon aria-hidden="true" />
        </button>
        {compact && view === "daily" && (
          <button onClick={() => dayCommand("اصلاح تاریخ")}>اصلاح تاریخ</button>
        )}
        {!compact && selected.length > 0 && (
          <button onClick={() => visit("ویرایش گروهی")}>
            ویرایش گروهی · {fa(selected.length)} انتخاب
          </button>
        )}
        {selected.length > 0 && (
          <button onClick={() => choose([])}>
            لغو انتخاب
          </button>
        )}
        {clip && (
          <button onClick={() => copy(undefined)}>پاک‌کردن حافظهٔ کپی</button>
        )}
      </div>
      <div className="plannerViewGroup"><h4>نمای برنامه</h4>
      <div className="studioBar" role="group" aria-label="نمای برنامه">
        {[
          ...(compact ? [["goals", "اهداف"]] : []),
          ["grid", "جدول"],
          ["calendar", "تقویم"],
          ["daily", "روزانه"],
        ].map(([v, title]) => {const Icon=v==="grid"?WidgetIcon:v==="calendar"?CalendarIcon:v==="daily"?CalendarDateIcon:ClipboardCheckIcon;return (
          <button
            key={v}
            aria-pressed={view === v}
            onClick={() => {
              setView(v);
              open("");
            }}
          >
            <Icon aria-hidden="true"/><span>{title}</span>
          </button>
        );})}
      </div></div><div className="plannerReferenceGroup"><h4>اطلاعات دانش‌آموز</h4><div className="plannerRefs">
        {["پرونده", "منابع"].map((t) => (
          <button
            key={t}
            aria-expanded={modal === t}
            onClick={() => dayCommand(t)}
          >
            {t==="پرونده"?<FileUserIcon aria-hidden="true"/>:<BookIcon aria-hidden="true"/>}<span>{t}</span><AltArrowLeftIcon aria-hidden="true"/>
          </button>
        ))}
      </div></div>
    </>
  );
  const partControls = !preview &&
    !goals &&
    (compact || modal === "عملیات بیشتر") && (
      <section
        className={compact ? "studioControls" : "partMenu"}
        aria-label="تنظیم نما و روز"
      >
        <div className="partDate">
          {!compact && <h4>روز برنامه</h4>}
          {compact && <CalendarDateIcon aria-hidden="true" />}
          <select
            aria-label="روز"
            value={day}
            onChange={(e) => {
              const nextDay = +e.target.value;
              select(nextDay);
              if (view === "grid")
                document.querySelector(`.sheet tbody tr[data-plan-day="${nextDay}"]`)?.scrollIntoView({ block: "nearest" });
            }}
          >
            {weeks.map((week,index) => (
              <optgroup key={week.startOffset} label={calendarWeekName(index)}>
                {week.days.filter(slot=>slot.inPlan).map(slot => {
                  const i=slot.offset,d=slot.date;
                  return (
                    <option key={i} value={i}>
                      {compact && view === "daily"
                        ? d.caption.split(" ")[0] + " " + stamp(d)
                        : d.caption}{" "}
                      ·{" "}
                      {p.blocked.includes(i)
                        ? "تعطیل"
                        : fa(
                            all
                              .filter(
                                (a) => a.day === i && a.categoryId !== "rest",
                              )
                              .reduce((n, a) => n + a.duration, 0),
                          ) + " دقیقه"}
                    </option>
                  );
                })}
              </optgroup>
            ))}
          </select>
          <button
            disabled={p.blocked.includes(day)}
            aria-label="نوشتن گروهی روز"
            title="نوشتن گروهی روز"
            onClick={() => dayCommand("نوشتن گروهی روز")}
          >
            <PenNewSquareIcon />
            {compact ? "نوشتن گروهی" : "نوشتن گروهی روز"}
          </button>
        </div>
        {compact && editHistory}
        {!compact && <div className="partControls">{dayPanel}</div>}
      </section>
    );
  const partHelpers=(<div className="partHelpers">
            <div
              className="helperSwitch"
              role="group"
              aria-label="ابزارهای پارت"
            >
              {["ورود سریع", "بانک مباحث", "عملکرد"].map((t) => (
                <button
                  key={t}
                  aria-expanded={helper === t}
                  disabled={partLocked&&t!=="عملکرد"}
                  onClick={() => assist(helper === t ? "" : t)}
                >
                  {t}
                </button>
              ))}
            </div>
            {helper === "بانک مباحث" && (
              <Bank
                mobile={phone}
                expanded
                booksForStudent={books}
                plan={p}
                rows={data.reports}
                apply={previewPart}
              />
            )}
            {helper === "عملکرد" && (
              <Evidence s={s} data={data} subject={current.subject} />
            )}
            {helper === "ورود سریع" && (
              <Quick books={books} subjects={subjects} fill={previewPart} />
            )}
          </div>);
  return (
    <div
      onFocusCapture={(event) => {
        if (event.target.matches("[data-tip]:focus-visible"))
          event.currentTarget.dataset.keyboardTips = "";
      }}
      onPointerOverCapture={(event) => {
        if (event.pointerType === "mouse")
          delete event.currentTarget.dataset.keyboardTips;
      }}
      className={
        "stack planner planStudio" +
        (compact ? " compactPlanner" : "") +
        (phone&&!preview ? " coachMobilePlanner" : "") +
        (focusMode ? " studioFocus" : "")
      }
    >
      <div className="editorBar">
        {phone&&!preview ? <>{mobileEditor}<div className="p3Save"><span role="status">{status instanceof Error?<DangerCircleIcon aria-hidden="true"/>:status==="در حال ذخیره…"||status==="ذخیره نشده"?<ClockCircleIcon aria-hidden="true"/>:status||data.draft?<CheckCircleIcon aria-hidden="true"/>:null}{mobileDraftStatus}</span>{status instanceof Error&&<button onClick={()=>void save("draft")}>تلاش دوباره</button>}{editHistory}</div></> : <PlannerTop
          {...{
            s,
            status,
            students,
            switchStudent,
            preview,
            modal,
            compact,
            phone,
          }}
          period={stamp(dates[0]) + " تا " + stamp(dates.at(-1)!)}
          scheduled={data.draft?.due}
          focus={focusMode}
          canClear={canClear}
          toolsOpen={toolsOpen}
          action={toolbarAction}
        >
          {focusMode && historyControls}
        </PlannerTop>}
        {status instanceof Error && (
          <p role="alert" className="editorNotice">
            {status.message}
          </p>
        )}
        {typeof status === "string" && status.includes("دریافت نمای تازه") && (
          <div className="editorNotice" role="status">
            <span>{status}؛ انتشار را تکرار نکن.</span>
            <button type="button" onClick={async () => {
              try { await reload(); statusText("اطلاعات به‌روز شد"); }
              catch { notify("دریافت اطلاعات هنوز ناموفق است."); }
            }}>دریافت مجدد اطلاعات</button>
          </div>
        )}
        {!compact && !preview && !focusMode && (
          <div className="editorRow">
            <div
              className="modeSwitch"
              role="group"
              aria-label="حالت برنامه‌ریزی"
            >
              <button
                aria-pressed={goals}
                onClick={() => {
                  open("");
                  setView("goals");
                }}
              >
                اهداف روزانه
              </button>
              <button
                aria-pressed={!goals}
                onClick={() => {
                  open("");
                  startParts();
                }}
              >
                پارت‌بندی
              </button>
            </div>
            {historyControls}
          </div>
        )}
      </div>
      {compact && preview && (
        <>
          <div className="previewActions">
            <button onClick={() => open("نمای دانش‌آموز")}>
              نمای دانش‌آموز
            </button>
            <button onClick={() => open("دریافت خروجی")}>دریافت خروجی</button>
          </div>
        </>
      )}
      {compact && scheduledNotice}
      {phone&&!preview&&mobileModes}
      {phone&&!preview&&(!mobileDaily||dayClosed)&&<div className="p3FallbackActions"><button onClick={()=>open("ابزارها")}><WidgetIcon aria-hidden="true"/>ابزارها</button><button onClick={()=>open("گزینه‌های برنامه")}><MenuDotsIcon aria-hidden="true"/>گزینه‌ها</button></div>}
      {mobileLedger}
      {phone&&focusMode&&!preview&&<button className="p3ExitFocus" onClick={()=>toolbarAction("focus")}>خروج از تمرکز</button>}
      {!preview && (view === "goals" || !p.parts.length) && (
        <Goals
          desktopMenu={goalMenu}
          closeMenu={() => open("")}
          editHistory={editHistory}
          compact={compact}
          analyze={analyze}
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
      {compact && !phone && partControls}
      {compact && !mobileDaily && !preview && !goals && selected.length > 0 && (
        <button className="batchShortcut" onClick={() => open("ویرایش گروهی")}>
          ویرایش گروهی · {fa(selected.length)} انتخاب
        </button>
      )}
      {!mobileDaily && (preview || (view !== "goals" && !!p.parts.length)) && (
        <div className={"studioGrid " + (preview ? "" : view)}>
          {!preview && view === "calendar" ? (
            <div className="studioAgenda">
              {displayDays.map(slot=>{
                const i=slot.offset,d=slot.date;
                if(!slot.inPlan)return <section key={i} className="calendarOutsideDay" data-calendar-day={i}><strong>{d.caption}</strong><small>خارج از بازهٔ برنامه</small></section>;
                return (<section key={i} data-plan-day={i}>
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
                </section>);
              })}
            </div>
          ) : (
            <div
              className="tableBox"
              tabIndex={0}
              role="region"
              aria-label="جدول برنامهٔ درسی"
            >
              {!preview && view === "daily" && daySummary(true)}
              <div className={"sheet " + (preview ? "preview" : "")}>
                <h3 className={preview ? undefined : "plannerSheetTitle"}>
                  {preview ? <>{p.meta.title} • {p.meta.student} • {p.meta.grade} •{" "}{p.meta.counselor}</> :
                    <><span className="plannerEditorTitle">{p.meta.title || "برنامهٔ مطالعه"}</span><small className="plannerEditorTitle">{stamp(dates[0])} تا {stamp(dates.at(-1)!)}</small><span className="plannerExportTitle">{p.meta.title} • {p.meta.student} • {p.meta.grade} • {p.meta.counselor}</span></>}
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
                          <bdi dir="ltr">{localizedTime(t.range)}</bdi>
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {displayDays.map(slot=>{
                      const i=slot.offset,d=slot.date;
                      if(!slot.inPlan)return <tr key={i} className="calendarOutsideRow" data-calendar-day={i}><th scope="row">{d.caption}</th><td colSpan={Math.max(1,p.parts.length+(Object.keys(p.goals||{}).length?1:0))}>خارج از بازهٔ برنامه</td></tr>;
                      return (<tr className={day === i ? "focusDay" : ""} key={i} data-plan-day={i}>
                        <th scope="row">
                          <button
                            title="اصلاح تاریخ"
                            disabled={preview}
                            onClick={() => {
                              select(i);
                              if(phone){setView("daily");choose([]);}else open("اصلاح تاریخ");
                            }}
                          >
                            {preview ? (
                              d.caption
                            ) : (
                              <>
                                <b>{d.caption.split(" ")[0]}</b>{" "}
                                <small>{stamp(d)}</small>
                                {i === day &&
                                  !p.blocked.includes(i) &&
                                  !compact && (
                                    <small className="partMinutes">
                                      {fa(
                                        all
                                          .filter(
                                            (a) =>
                                              a.day === i &&
                                              a.categoryId !== "rest",
                                          )
                                          .reduce((n, t) => n + t.duration, 0),
                                      )}{" "}
                                      دقیقه
                                    </small>
                                  )}
                              </>
                            )}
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
                                  className={!preview ? "planCellAction" : undefined}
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
                                    {localizedTime(t.range)}
                                  </small>
                                  {c ? (
                                    preview ? <>
                                      <b>{c.locked && <LockKeyholeIcon aria-label="قفل شده" />}{c.subject}</b>
                                      <small>{c.source} {c.pages} {c.testsRange}</small>
                                      <span>{c.topic}</span>
                                      <small>{cat?.label}{" "}{c.testCount && " · " + c.testCount + " تست"}</small>
                                    </> : <>
                                      <b className="planCellSubject">{c.locked&&<LockKeyholeIcon aria-label="قفل شده"/>}{c.subject || "فعالیت"}</b>
                                      {!!c.topic&&<span className="planCellTopic">{c.topic}</span>}
                                      {(c.source||c.pages||c.testsRange)&&<small className="planCellResources">
                                        {!!c.source&&<span>{c.source}</span>}
                                        {!!c.pages&&<span><BookIcon aria-hidden="true"/><span className="sr-only">صفحه </span>{c.pages}</span>}
                                        {!!c.testsRange&&<span><ClipboardCheckIcon aria-hidden="true"/><span className="sr-only">بازه تست </span>{c.testsRange}</span>}
                                      </small>}
                                      {(cat?.label||!!c.testCount)&&<small className="planCellFacts">
                                        {cat?.label&&<span>{cat.label}</span>}
                                        {!!c.testCount&&<span>{localizedTime(c.testCount)} تست</span>}
                                      </small>}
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
                      </tr>);
                    })}
                  </tbody>
                </table>
                <p>{p.meta.notes}</p>
              </div>
            </div>
          )}
        </div>
      )}
      {planHint}
      {key && (
        <PlannerDrawer
          subtitle={
            s.name +
            " · " +
            dates[+key.split("_")[0]].caption +
            " · پارت " +
            fa(+key.split("_")[1] + 1)
          }
          title={(p.cells[key]||!phone?"ویرایش پارت":"افزودن پارت") + (selected.length ? "‌های انتخابی" : "")}
          close={() => edit("")}
          confirmDismiss={confirmPartDiscard}
          footer={<div className="plannerMaturityFooter">
            {!phone&&<span role="status">{partLocked?"قفل‌شده":partDirty?"تغییرات ذخیره نشده":"پیش‌نویس پارت"}</span>}
            <button type="button" className="primary" disabled={partLocked} onClick={()=>partForm.current?.querySelector("form")?.requestSubmit()}>{phone?p.cells[key]?"ثبت تغییرات":"ثبت پارت":"ذخیره"}</button>
            {phone&&<button type="button" className="p3Cancel" onClick={async()=>{if(await confirmPartDiscard())edit("");}}>انصراف</button>}
          </div>}
        >
          <div className="plannerMaturityPart" data-multi={partTargets.length>1||undefined} aria-label="ویرایش پارت">
            <div className="plannerMaturityContext">
              <div className="plannerPartMetric"><ClockCircleIcon aria-hidden="true"/><div><small>زمان پارت</small><strong><bdi dir="ltr">{localizedTime(times(p,+key.split("_")[0])[+key.split("_")[1]]?.range||"")}</bdi></strong></div></div>
              <div className="plannerPartMetric"><ClipboardCheckIcon aria-hidden="true"/><div><small>پارت انتخابی</small><strong>{fa(partTargets.length)}</strong></div></div>
            </div>
            {partLocked&&<div className="plannerMaturityLock" role="status"><LockKeyholeIcon aria-hidden="true"/><div><strong>پارت قفل‌شده</strong><small>برای ویرایش باید قفل باز شود.</small></div>
              {singleLocked?<button type="button" onClick={async()=>{if(await askUser("باز کردن قفل پارت","این پارت پس از باز شدن قفل قابل ویرایش است.","باز کردن قفل"))change(x=>{x.cells[key]={...x.cells[key],locked:false}},true);}}>باز کردن قفل</button>:<button type="button" onClick={()=>choose([])}>لغو انتخاب گروهی</button>}
            </div>}
          {!phone&&partHelpers}
          <div className="plannerMaturityForm" ref={partForm} onChangeCapture={()=>setPartDirty(true)}>
          <Form
            key={JSON.stringify(current)}
            save={async (v) => {
              if(partLocked)throw Error("ابتدا قفل پارت را باز کن");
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
              if(!apply(
                cell.parse({
                  ...current,
                  ...v,
                  offsets,
                  floating: !!v.floating,
                }),
              ))throw Error("تغییر ثبت نشد؛ اطلاعات پارت را بررسی کن.");
            }}
          >
            <fieldset className="plannerMaturityInputs" disabled={partLocked}>
            <label>
              درس
              <input
                list="subjects"
                name="subject"
                defaultValue={current.subject}
                placeholder="مثلاً زیست‌شناسی"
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
            <div className="partPair">
              <label>
                مدت (دقیقه)
                <input
                  name="duration"
                  type="number"
                  inputMode="numeric"
                  defaultValue={current.duration ?? ""}
                  placeholder="مثلاً ۶۰"
                  min={1}
                  max={360}
                />
              </label>
              <label>
                تعداد تست
                <input
                  name="testCount"
                  type="number"
                  inputMode="numeric"
                  defaultValue={current.testCount}
                  placeholder="۰"
                  min={0}
                  max={500}
                />
              </label>
            </div>{" "}
            {phone?<PartDetails mobile timing={key===timingKey} current={current} books={books} onEdit={()=>setPartDirty(true)}/>:<details className="partDetails" open={key === timingKey}>
              <summary>جزئیات پارت، مرور و پیوند جزوه</summary>
              <PartDetails current={current} books={books} onEdit={()=>setPartDirty(true)} />
            </details>}
            </fieldset>
          </Form>
          </div>
          {phone&&partHelpers}
          <div className="plannerMaturityPartActions" aria-label="عملیات پارت">
            <button type="button" disabled={!p.cells[key]} onClick={()=>copy(p.cells[key])}>{clip===p.cells[key]?"کپی شد":"کپی"}</button>
            <button type="button" disabled={!clip||partLocked} onClick={()=>clip&&void previewPart(clip)}>چسباندن</button>
            <button type="button" className="plannerMaturityDelete" disabled={partLocked||!partTargets.some(id=>p.cells[id])} onClick={async()=>{if(await askUser("پاک کردن پارت","پارت‌های انتخاب‌شده از پیش‌نویس حذف می‌شوند.","پاک کردن"))apply();}}><TrashBinTrashIcon aria-hidden="true"/>پاک کردن</button>
          </div>
          </div>
        </PlannerDrawer>
      )}
      {modal && (
        <PlannerDrawer
          title={modal}
          subtitle={
            s.name +
            " · " +
            dates[day].caption.split(" ")[0] +
            " " +
            stamp(dates[day])
          }
          reference={reference || toolChild}
          dismissRef={toolsOpen ? dismissTools : undefined}
          pending={modal==="انتشار برنامه"&&publishing&&!publishLongWait}
          back={panelStack.length ? back : undefined}
          close={() => open("")}
        >
          {toolStale ? <section className="plannerToolStale" role="status">
            <DangerCircleIcon aria-hidden="true"/>
            <strong>برنامه تغییر کرده</strong>
            <p>برای حفظ تغییرات جدید، نتیجه یا فرم قبلی این ابزار اعمال نمی‌شود.</p>
            <button type="button" className="primary" onClick={()=>{capturePanel();refreshTool(n=>n+1);}}>بازخوانی ابزار</button>
          </section> : <>
          {analysis}
          {modal === "حالت برنامه‌ریزی"&&<div className="dayCommands"><button aria-pressed={goals} onClick={()=>{setView("goals");open("");}}>اهداف روزانه</button><button aria-pressed={!goals} onClick={()=>{open("");startParts();}}>پارت‌بندی</button></div>}
          {modal === "عملیات پارت"&&p.cells[menuPart]&&<div className="dayCommands"><button onClick={()=>{choose([]);select(+menuPart.split("_")[0]);edit(menuPart);}}><PenNewSquareIcon aria-hidden="true"/>ویرایش پارت</button>{mobileDaily&&<button onClick={()=>{selectMobilePart(menuPart);open("");}}><ListCheckIcon aria-hidden="true"/>انتخاب چند پارت</button>}<button onClick={()=>visit("کپی پارت")}><CopyIcon aria-hidden="true"/>کپی به پارت دیگر</button><button onClick={()=>{copy(p.cells[menuPart]);open("");}}>کپی به حافظه</button><button onClick={async()=>{const c=p.cells[menuPart];if(c.locked&&!(await askUser("باز کردن قفل پارت","این پارت پس از باز شدن قفل قابل ویرایش است.","باز کردن قفل")))return;if(toolChange(x=>{x.cells[menuPart]={...c,locked:!c.locked};},true))open("");}}><LockKeyholeIcon aria-hidden="true"/>{p.cells[menuPart].locked?"باز کردن قفل":"قفل کردن"}</button><button disabled={p.cells[menuPart].locked} onClick={async()=>{if(await askUser("پاک کردن پارت","پارت از پیش‌نویس حذف می‌شود.","پاک کردن")&&toolChange(x=>{delete x.cells[menuPart]}))open("");}}><TrashBinTrashIcon aria-hidden="true"/>پاک کردن پارت</button></div>}
          {modal === "کپی پارت"&&p.cells[menuPart]&&<Form label="پیش‌نمایش کپی" save={async v=>{const k=String(v.target);const [d,i]=k.split("_").map(Number);if(!p.cells[menuPart]||p.cells[k]||p.blocked.includes(d)||i>=limit(p,d)||d<0||d>=dates.length)throw Error("مقصد خالی معتبر نیست");if(!(await askUser("تأیید کپی پارت",dates[d].caption+" · پارت "+fa(i+1),"کپی")))return;if(toolContextChanged())throw Error("پیش‌نویس تغییر کرده؛ دوباره بررسی کن");if(!toolChange(x=>{x.cells[k]={...x.cells[menuPart],locked:false,chain:undefined,reviewOf:undefined,offsets:undefined};}))return;open("");}}><strong>{p.cells[menuPart].subject} · {p.cells[menuPart].topic}</strong><label>مقصد کپی<select name="target" required><option value="">انتخاب پارت خالی</option>{dates.flatMap((d,i)=>p.blocked.includes(i)?[]:Array.from({length:limit(p,i)},(_,j)=>{const k=i+"_"+j;return p.cells[k]?null:<option key={k} value={k}>{d.caption} · پارت {fa(j+1)}</option>}))}</select></label></Form>}
          {modal === "نما و عملیات روز" && (
            <div className="dayViewPanel">{daySummary()}{dayPanel}</div>
          )}
          {modal === "گزینه‌های برنامه" && (
            <CompactOptions
              p={p}
              preview={preview}
              goals={goals}
              focus={focusMode}
              phone={phone}
              canClear={canClear}
              run={toolbarAction}
              visit={visit}
            />
          )}
          {modal === "عملیات بیشتر" && (
            <div className="dayCommands planCommands plannerSettings">
              {scheduledNotice}
              {preview && (
                <>
                  <button onClick={() => visit("نمای دانش‌آموز")}>
                    <EyeIcon /> نمای دانش‌آموز
                  </button>
                  <button onClick={() => visit("دریافت خروجی")}>
                    دریافت خروجی
                  </button>
                </>
              )}
              {!preview &&
                (goals ? (
                  <div className="goalMenu" ref={setGoalMenu} />
                ) : (
                  partControls
                ))}
              <section className="plannerSettingsSection" aria-label="خروجی و تنظیمات برنامه"><h4>خروجی و تنظیمات</h4>
              <PdfButton plan={p} />
              {preview ? (
                <>
                  <button
                    onClick={() => {
                      open("");
                      requestAnimationFrame(() => window.print());
                    }}
                  >
                    چاپ
                  </button>
                  <button
                    onClick={() => {
                      open("");
                      void png();
                    }}
                  >
                    تصویر PNG
                  </button>
                </>
              ) : (
                <button onClick={() => visit("تنظیم برنامه")}>
                  <SettingsIcon />
                  تنظیم برنامه
                  <AltArrowLeftIcon aria-hidden="true" />
                </button>
              )}
              </section>
            </div>
          )}
          {modal === "عملیات روز" && (
            <div className="dayCommands">
              {daySummary()}
              <button
                onClick={() =>
                  toolChange((x) => {
                    x.blocked = p.blocked.includes(day)
                      ? p.blocked.filter((d) => d !== day)
                      : [...p.blocked, day];
                  })
                }
              >
                {p.blocked.includes(day) ? "لغو تعطیلی" : "تعطیل کردن روز"}
              </button>
              <button onClick={() => visit("زمان و ظرفیت روز")}>
                زمان و ظرفیت روز
              </button>
              <button onClick={() => visit("کپی روز")}>کپی روز</button>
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
                      toolChange((x) => {
                        for (let i = 0; i < 7; i++) copyDay(i, i + 7, x);
                      });
                  }}
                >
                  تکرار هفته
                </button>
              )}
            </div>
          )}
          {modal === "پرونده" && (
            <div className="studentBrief">
              <h3>{s.grade}</h3>
              <p>{s.goal}</p>
              <strong>
                هدف روزانه ·{" "}
                {s.dailyMinutes ? fa(s.dailyMinutes) + " دقیقه" : "ثبت نشده"}
              </strong>
              {s.availability && <p>{s.availability}</p>}
              {s.subjects?.map((a) => (
                <div key={a.subject}>
                  <b>
                    {a.subject} · {a.rating}
                  </b>
                  {a.strong && <p>نقطهٔ قوت · {a.strong}</p>}
                  {a.weak && <p>نیاز به تمرین · {a.weak}</p>}
                </div>
              ))}
              {s.exams && (
                <div>
                  <b>آزمون‌ها</b>
                  <p>{s.exams}</p>
                </div>
              )}
            </div>
          )}
          {modal === "ویرایش گروهی" && (
            <Batch
              p={p}
              keys={selected}
              change={(f, u) => {
                if (toolChange(f, u)) {
                  choose([]);setSelectionMode(false);
                  open("");
                }
              }}
            />
          )}
          {modal === "حجم مطالعه" && (
            <section className="plannerInlineInterior workloadTool" aria-label="حجم و تعادل مطالعه">
              <dl className="plannerInlineStats" aria-label="مجموع برنامه">
                <div><dt><CalendarDateIcon aria-hidden="true"/><span>پارت</span></dt><dd>{fa(all.length)}</dd></div>
                <div><dt><ClockCircleIcon aria-hidden="true"/><span>مطالعه (دقیقه)</span></dt><dd>{fa(studyMinutes)}</dd></div>
                <div><dt><ClipboardCheckIcon aria-hidden="true"/><span>تست</span></dt><dd>{fa(all.reduce((n,t)=>n+t.tests,0))}</dd></div>
              </dl>
              <div className="plannerInlineSection">
                <h3>سهم درس‌ها</h3>
                {subjectShares.length?subjectShares.map(row=><div key={row.subject} className="workloadShare">
                  <div><strong>{row.subject}</strong><b>{fa(row.minutes)} دقیقه</b></div>
                  <progress aria-label={"زمان "+row.subject} max={Math.max(1,studyMinutes)} value={row.minutes}/>
                </div>):<p role="status" className="plannerQuiet">فعالیت مطالعه ثبت نشده است.</p>}
              </div>
              <div className="plannerInlineSection">
                <h3>حجم هفته‌ها</h3>
                <div className="workloadPrevious"><small>مطالعه ثبت‌شده · ۷ روز اخیر</small><b>{previousRows.length?fa(previous)+" دقیقه":"بدون گزارش"}</b></div>
                {weeks.map((week,index)=>{
                  const offsets=week.days.filter(slot=>slot.inPlan).map(slot=>slot.offset);
                  const minutes=studyTasks.filter(t=>offsets.includes(t.day)).reduce((n,t)=>n+t.duration,0);
                  const full=offsets.length===7,target=(s.weekly||0)*60;
                  return <div className="workloadWeek" key={week.startOffset}>
                    <div className="workloadWeekTitle"><div><strong>{calendarWeekName(index)}</strong><small>{stamp(week.days[0].date)} تا {stamp(week.days[6].date)}</small></div><b>{fa(minutes)} دقیقه</b></div>
                    {full&&target>0?<><progress aria-label={"بار هفته "+fa(index+1)} max={target} value={minutes}/><small>{minutes>target?"بیشتر از هدف هفتگی":"هدف هفتگی"} · {fa(s.weekly||0)} ساعت</small></>:<small>{full?"هدف هفتگی ثبت نشده":"بازهٔ ناقص؛ مقایسهٔ هفتگی انجام نمی‌شود."}</small>}
                    {full&&previous>0&&minutes>previous*1.3&&<p className="plannerInlineWarning" role="status">بیش از ۳۰٪ بیشتر از گزارش هفتهٔ اخیر؛ کامل بودن گزارش‌ها را بررسی کن.</p>}
                  </div>;
                })}
              </div>
              <div className="plannerShortcutLegend" aria-label="میانبرها"><span>ذخیره <kbd dir="ltr">Ctrl+S</kbd></span><span>واگرد <kbd dir="ltr">Ctrl+Z</kbd></span><span>بازانجام <kbd dir="ltr">Ctrl+Y</kbd></span></div>
            </section>
          )}
          {modal === "کنترل برنامه" && (
            <Quality
              ignored={ignored}
              ignore={ignore}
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

          {modal === "تبدیل هدف به پارت" && conversion && (
            <GoalPart
              {...conversion}
              books={books}
              p={p}
              change={toolChange}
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
                if (
                  !toolChange((x) => {
                    x.cells = v.cells;
                  })
                )
                  return;
                open("");
              }}
            />
          )}
          {modal === "انتخاب پارت‌بندی" && (
            <Form
              label="ساخت پارت‌ها"
              save={async (v) => {
                if (
                  !toolChange((x) => {
                    x.parts = Array.from({ length: +v.n }, (_, i) => ({
                      id: "p" + i,
                      duration: +v.minutes,
                    }));
                  })
                )
                  return;
                setView(compact ? "daily" : "grid");
                if(panelStack.at(-1)==="دستیار برنامه‌ساز")back();else open("");
              }}
            >
              <small className="plannerInlineNote">هدف‌ها حفظ می‌شوند؛ مدت هر پارت قابل تغییر است.</small>
              <div className="plannerInlinePair">
              <label>
                تعداد پارت در روز
                <input
                  name="n"
                  type="number"
                  inputMode="numeric"
                  placeholder="مثلاً ۴"
                  min={1}
                  max={14}
                  required
                />
              </label>
              <label>
                مدت هر پارت به دقیقه
                <input
                  name="minutes"
                  type="number"
                  inputMode="numeric"
                  placeholder="مثلاً ۶۰"
                  min={1}
                  max={360}
                  required
                />
              </label>
              </div>
            </Form>
          )}
          {modal === "نمای دانش‌آموز" && studentView(p)}
          {modal === "انتشار برنامه" && (
            <>
              <div className="plannerPublishTarget" aria-label="پرونده مقصد انتشار">
                <div className="plannerPublishIdentity"><UserRoundedIcon aria-hidden="true"/><div><small>مقصد انتشار</small><strong>{s.name}</strong></div></div>
                <div className="plannerPublishMeta"><small>{studentDisplay(s).grade}</small><small><bdi>{studentDisplay(s).reference}</bdi></small><small>{studentDisplay(s).state}</small></div>
              </div>
              {planHint || (
                <p className={publishable(p)?"plannerInlineWarning":"plannerInlineNote"}>
                  {publishable(p)||"نسخه برای دانش‌آموز ارسال می‌شود؛ گزارش‌های قبلی محفوظ‌اند."}
                </p>
              )}
              {data.current && <Changes before={data.current.plan} after={p} />}
              {publishing&&<p role="status" className="plannerMaturityPublishStatus">{publishLongWait?"پاسخ انتشار هنوز تأیید نشده است. می‌توانی این پنل را ببندی؛ تا روشن شدن نتیجه دوباره انتشار نکن.":"در انتظار پاسخ انتشار…"}</p>}
              {!publishable(p) && (
                <Form
                  label="تأیید انتشار"
                  save={async (v) => {
                    const due = v.due
                      ? new Date(v.due).toISOString()
                      : undefined;
                    if (due && Date.parse(due) <= Date.now())
                      throw Error("زمان آینده را انتخاب کن");
                    if(publishingRef.current)throw Error("انتشار قبلی هنوز در انتظار پاسخ است");
                    publishingRef.current=true;
                    setPublishing(true);
                    try {
                      const outcome = await save("publish", v.reason, due);
                      if (outcome.kind === "failed") throw Error("ثبت انتشار تأیید نشد؛ " + outcome.error.message);
                      if(currentModal.current==="انتشار برنامه")open("");
                    } finally {publishingRef.current=false;setPublishing(false);}
                  }}
                >
                  <label>
                    توضیح تغییرات برای دانش‌آموز
                    <input name="reason" maxLength={300} placeholder="توضیح تغییرات (اختیاری)" />
                  </label>
                  <label>
                    انتشار زمان‌بندی‌شده (اختیاری)
                    <input type="datetime-local" name="due" />
                    <small>ساعت محلی دستگاه؛ خالی یعنی اکنون. ویرایش بعدی زمان‌بندی را لغو می‌کند.</small>
                  </label>
                </Form>
              )}
            </>
          )}
          {modal === "زمان و ظرفیت روز" && (
            <>
              <div className="plannerDayContext"><CalendarDateIcon aria-hidden="true"/><div><strong>{dates[day].caption}</strong>{s.availability&&<small>{s.availability}</small>}</div></div>
              <section className="plannerInlineSection">
              <h3>زمان‌بندی و ظرفیت</h3>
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
                  if (
                    !toolChange((x) => {
                      x.days = {
                        ...x.days,
                        [day]: {
                          start: v.start,
                          limit: +v.limit,
                          capacity: v.capacity.trim() ? +v.capacity : undefined,
                          gap: +v.gap,
                        },
                      };
                    })
                  )
                    return;
                  if(panelStack.at(-1)==="دستیار برنامه‌ساز")back();else open("");
                }}
              >
                <div className="plannerInlinePair">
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
                </div>
                <div className="plannerInlinePair">
                <label>
                  ظرفیت مطالعه به دقیقه
                  <input
                    type="number"
                    min={1}
                    max={1440}
                    name="capacity"
                    placeholder="ثبت نشده"
                    defaultValue={p.days?.[day]?.capacity || s.dailyMinutes || ""}
                  />
                  <small>خالی: ظرفیت پرونده؛ اگر ثبت نشده باشد، نامشخص.</small>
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
                </div>
              </Form>
              <button type="button" className="plannerInlineSecondary" disabled={!p.days?.[day]}
                onClick={()=>toolChange(x=>{if(x.days)delete x.days[day];})}>
                بازگشت به ساعت‌های عمومی
              </button>
              </section>
              <section className="plannerInlineSection">
              <h3>محدودیت‌های زمانی</h3>
              <Form
                label="ثبت محدودیت"
                save={async (v) => {
                  if (v.start >= v.end)
                    throw Error("زمان پایان باید بعد از شروع باشد.");
                  if (p.busy.length >= 60)
                    throw Error("ظرفیت بازه‌ها تکمیل است.");
                  if (
                    !toolChange((x) =>
                      x.busy.push({
                        kind: v.kind,
                        day,
                        start: v.start,
                        end: v.end,
                      }),
                    )
                  )
                    return;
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
                <div className="plannerInlinePair">
                <Field name="start" label="شروع" type="time" />
                <Field name="end" label="پایان" type="time" />
                </div>
              </Form>
              <div className="plannerBusyList">
                {p.busy.map((b,i)=>b.day===day&&<div key={i}><ClockCircleIcon aria-hidden="true"/><span><strong>{b.kind||"محدودیت"}</strong><small><bdi dir="ltr">{b.start} – {b.end}</bdi></small></span>
                  <button type="button" title="حذف محدودیت" aria-label={"حذف محدودیت "+b.start+" تا "+b.end} onClick={()=>toolChange(x=>x.busy.splice(i,1))}><TrashBinTrashIcon aria-hidden="true"/></button></div>)}
              </div>
              </section>
            </>
          )}
          {modal === "کپی روز" && (
            <Form
              save={async (v) => {
                if (
                  !toolChange((x) => {
                    copyDay(day, Number(v.target), x);
                    if (v.swap) copyDay(Number(v.target), day, x);
                  })
                )
                  return;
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
                const d=correctedPlanDay(p.startDate,day,v.date);
                if(serial(d)===serial(p.startDate)){open("");return;}
                if(hasDatedPlanContent(p)&&!(await askUser("تغییر تاریخ برنامه","تاریخ همهٔ فعالیت‌های پیش‌نویس به اندازهٔ این تغییر جابه‌جا می‌شود. نسخه‌های قبلی تغییر نمی‌کنند.","تغییر تاریخ")))return;
                if (!toolChange((x) => (x.startDate = d))) return;
                open("");
              }}
            >
              <Field
                name="date"
                label="تاریخ شمسی این روز (همان روز هفته)"
                value={faDayString(dates[day])}
              />
            </Form>
          )}
          {modal === "تنظیم برنامه" && <Settings p={p} done={applyPlan} />}
          {modal === "اصلاح زمان پارت‌ها" && issue && (
            <Settings p={p} done={applyPlan} timingHelp={issue.message} />
          )}
          {modal === "ابزارها" && (
            <ToolIndex
              mobile={phone}
              query={query}
              search={search}
              parts={!!p.parts.length}
              blocked={p.blocked.includes(day)}
              choose={visit}
            />
          )}
          {modal === "منابع" && (
            <>
              <h3>کتاب‌های دانش‌آموز</h3>
              <p>{s.books || s.resources || "ثبت نشده"}</p>
              {p.parts.length ? (
                <Bank
                  mobile={phone}
                  expanded
                  booksForStudent={books}
                  plan={p}
                  rows={data.reports}
                  replace={applyPlan}
                />
              ) : (
                <>
                  <p>
                    برای چیدن مباحث کتاب‌ها تا روز آزمون، ابتدا پارت‌های مطالعه
                    را تعیین کن.
                  </p>
                  <button onClick={() => visit("انتخاب پارت‌بندی")}>
                    انتخاب پارت‌بندی
                  </button>
                </>
              )}
            </>
          )}
          {modal === "مرورهای مرتبط" && (
            <Reviews {...shared} previous={data.current} rows={data.reports} />
          )}
          {modal === "توزیع مطالعه" && <Distribution {...shared} />}
          {modal === "تاریخچه" && (
            <Revisions {...shared} data={data} backlog={backlog} base={base} />
          )}
          {modal === "پیشنهاد آزمون" && examHandoff && <ExamPlanTransfer handoff={examHandoff} p={p} student={s.student} capacity={s.dailyMinutes||0} apply={v=>{if(replace(v,true)){open("");}}} reject={()=>open("")}/>}
          {modal === "دستیار برنامه‌ساز" && (
            <Assistant key={s.student} {...shared} apply={draft=>{if(!applyPlan(draft))return false;setView(compact?"daily":"grid");return true;}} student={s.student} profile={s} data={data} base={base}
              configureParts={()=>visit("انتخاب پارت‌بندی")}
              configureDay={d=>{select(d);visit("زمان و ظرفیت روز",d);}}
              configurePlan={()=>visit("تنظیم برنامه")}
              extendWeek={p.weeksCount===1?()=>{
                if(!toolChange(x=>{x.weeksCount=2;}))return;
                panelContext.current.day=7;select(7);return true;
              }:undefined}
            />
          )}
          {modal === "قالب‌ها" && (
            <Templates
              {...shared}
              data={data}
              keys={selected}
              base={base}
              reload={reload}
            />
          )}
          {modal === "دریافت خروجی" && (
            <>
              <PdfButton plan={p} />
              <Exports p={p} expanded />
            </>
          )}
          {modal === "مدیریت داده‌ها" && (
            <>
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
                    } catch {
                      await inform(
                        "فایل برنامه معتبر نیست. فایل JSON خروجی برنامه‌ساز رو انتخاب کن.",
                      );
                    }
                  }}
                />
              </label>
            </>
          )}
          {modal === "فعالیت‌ها" && (
            <>
              <Form
                label="افزودن فعالیت"
                save={async (v) => {
                  if (
                    !toolChange((x) =>
                      x.categories.push({
                        id: crypto.randomUUID(),
                        label: v.cat,
                        color: "purple",
                        hasTest: true,
                      }),
                    )
                  )
                    return;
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
                    toolChange(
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
            </>
          )}
          {modal === "مدیریت داده‌ها" && (
            <button
              className="clearPlan"
              disabled={!canClear}
              aria-haspopup="dialog"
              onClick={clearWriting}
            >
              پاک کردن نوشته‌های برنامه
            </button>
          )}
          </>}
        </PlannerDrawer>
      )}
    </div>
  );
}
function DetailGroup({title,mobile,open,children}:{title:string;mobile:boolean;open?:boolean;children:React.ReactNode}) {return mobile?<details className="partDetails" open={open}><summary>{title}</summary>{children}</details>:<>{children}</>}
function PartDetails({ current, books, onEdit,mobile=false,timing }: { current: Cell; books: string[]; onEdit:()=>void;mobile?:boolean;timing?:boolean }) {
  const [offsets, setOffsets] = useState<number[]>(current.offsets || []);
  const reviewDays = Array.from(new Set([1, 3, 7, 14, 30, ...offsets])).sort(
    (a, b) => a - b,
  );
  const priorities = ["ضروری", "زیاد", "متوسط", "کم"];
  const difficulties = ["آسان", "متوسط", "سخت"];
  function toggle(n: number) {
    onEdit();
    setOffsets((prev) =>
      prev.includes(n)
        ? prev.filter((v) => v !== n)
        : [...prev, n].sort((a, b) => a - b),
    );
  }
  return (
    <>
      <DetailGroup mobile={mobile} title="زمان و مرور" open={timing}>
      {!current.reviewOf && (
        <fieldset className="partField reviewDays">
          <legend>مرور خودکار (روز پس از مطالعه)</legend>
          <div
            className="reviewChips"
            role="group"
            aria-label="روزهای مرور پس از مطالعه"
          >
            {reviewDays.map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={offsets.includes(n)}
                onClick={() => toggle(n)}
              >
                {fa(n)} روز
              </button>
            ))}
          </div>
          <input type="hidden" name="intervals" value={offsets.join(",")} />
          {!offsets.length&&<small>بدون مرور خودکار</small>}
        </fieldset>
      )}
      <div className="partPair">
        <label>
          ساعت شروع
          <input
            type="time"
            name="fixed"
            dir="ltr"
            defaultValue={current.fixed}
          />
          <small>خالی: ساعت پیش‌فرض برنامه.</small>
        </label>
        <label className="partCheck">
          <input
            type="checkbox"
            name="floating"
            defaultChecked={current.floating}
          />
          <span>ساعت به انتخاب دانش‌آموز</span>
        </label>
      </div>
      </DetailGroup>
      <DetailGroup mobile={mobile} title="پایه، منبع و شماره‌ها">
      <datalist id="mybooks">
        {books.map((b, i) => (
          <option key={i}>{b}</option>
        ))}
      </datalist>
      <datalist id="grades">
        {["دهم", "یازدهم", "دوازدهم"].map((t) => (
          <option key={t}>{t}</option>
        ))}
      </datalist>
      <div className="partPair">
        <label>
          پایه
          <input
            name="grade"
            list="grades"
            defaultValue={String(current.grade ?? "")}
            placeholder="مثلاً دوازدهم"
            maxLength={160}
          />
        </label>
        <label>
          فصل
          <input
            name="chapter"
            defaultValue={String(current.chapter ?? "")}
            placeholder="مثلاً فصل ۳"
            maxLength={160}
          />
        </label>
      </div>
      <div className="partPair">
        <label>
          منبع
          <input
            name="source"
            list="mybooks"
            defaultValue={String(current.source ?? "")}
            placeholder="نام کتاب"
            maxLength={160}
          />
        </label>
        <label>
          صفحات
          <input
            name="pages"
            defaultValue={String(current.pages ?? "")}
            placeholder="مثلاً ۱۲ تا ۱۵"
            maxLength={160}
          />
        </label>
      </div>
      <div className="partPair">
        <label>
          بازهٔ تست
          <input
            name="testsRange"
            defaultValue={String(current.testsRange ?? "")}
            placeholder="مثلاً ۱ تا ۲۰"
            maxLength={160}
          />
        </label>
        <label>
          اولویت
          <select name="priority" defaultValue={current.priority || ""}>
            <option value="">بدون اولویت</option>
            {(priorities.includes(current.priority || "")
              ? priorities
              : [...priorities, current.priority || ""]
            )
              .filter(Boolean)
              .map((t) => (
                <option key={t}>{t}</option>
              ))}
          </select>
        </label>
      </div>
      </DetailGroup>
      <DetailGroup mobile={mobile} title="اولویت، توصیه و پیوست">
      <div className="partPair">
        <label>
          دشواری
          <select name="difficulty" defaultValue={current.difficulty || ""}>
            <option value="">بدون تعیین</option>
            {(difficulties.includes(current.difficulty || "")
              ? difficulties
              : [...difficulties, current.difficulty || ""]
            )
              .filter(Boolean)
              .map((t) => (
                <option key={t}>{t}</option>
              ))}
          </select>
        </label>
        <label>
          پیوند جزوهٔ سمپا نوت
          <input
            type="url"
            name="noteUrl"
            dir="ltr"
            inputMode="url"
            defaultValue={current.noteUrl ?? ""}
            placeholder="https://sampanote.ir/editor/…"
            maxLength={500}
          />
          <small>دسترسی باید از قبل برای دانش‌آموز فعال باشد.</small>
        </label>
      </div>
      <label>
        توصیهٔ مشاور
        <textarea
          name="instruction"
          className="partArea"
          defaultValue={current.instruction ?? ""}
          placeholder="توصیهٔ کوتاه برای این پارت"
          maxLength={500}
        />
      </label>
      <div className="partPair">
        <label>
          تمرین و بخش تحویلی
          <input
            name="exercise"
            defaultValue={String(current.exercise ?? "")}
            placeholder="مثلاً تمرین ۱ تا ۱۰ جزوه"
            maxLength={160}
          />
        </label>
        <label>
          پیوند فایل یا تدریس
          <input
            type="url"
            name="attachment"
            dir="ltr"
            inputMode="url"
            defaultValue={current.attachment ?? ""}
            placeholder="https://…"
            maxLength={500}
          />
        </label>
      </div>
      </DetailGroup>
    </>
  );
}
function Settings({
  p,
  done,
  timingHelp,
}: {
  p: Plan;
  done: (x: Plan) => void;
  timingHelp?: string;
}) {
  const [n, set] = useState(p.parts.length);
  return (
    <Form
      save={async (v) => {
        const startDate=timingHelp?p.startDate:editedPlanStart(p.startDate,v.date);
        if(!timingHelp&&serial(startDate)!==serial(p.startDate)&&hasDatedPlanContent(p)&&!(await askUser(
          "تغییر تاریخ شروع برنامه",
          "فعالیت‌های پیش‌نویس به شروع جدید "+faDayString(startDate)+" منتقل می‌شوند. سوابق و نسخه‌های منتشرشده تغییر نمی‌کنند.",
          "تغییر تاریخ",
        )))return;
        done(schema.parse({
          ...p,
          ...(!timingHelp&&{meta:{...p.meta,title:v.title,notes:v.notes},startDate,weeksCount:+v.weeks}),
          morningStart:v.morning,eveningStart:v.evening,breakMinutes:+v.gap,
          parts:Array.from({length:n},(_,i)=>({id:p.parts[i]?.id??crypto.randomUUID(),duration:+v["part"+i]})),
        }));
      }}
    >
      {timingHelp ? <p className="plannerInlineWarning" role="status">{timingHelp}</p> : (
        <fieldset className="plannerInlineFields">
          <legend>مشخصات</legend>
          <Field name="title" label="عنوان برنامه" value={p.meta.title} placeholder="عنوان برنامه"/>
          <div className="plannerInlinePair">
            <Field name="date" label="تاریخ شروع (شنبه برای بازهٔ جدید)" value={faDayString(p.startDate)} placeholder="۱۴۰۵/۱۰/۵"/>
            <label>مدت برنامه<select name="weeks" defaultValue={p.weeksCount}>
              <option value="1">یک هفته</option><option value="2">دو هفته</option>
            </select></label>
          </div>
          {hasDatedPlanContent(p)&&<small className="plannerInlineNote">تغییر تاریخ، پیش‌نویس را جابه‌جا می‌کند؛ سایر تنظیمات تاریخ را تغییر نمی‌دهند.</small>}
        </fieldset>
      )}
      <fieldset className="plannerInlineFields">
        <legend>زمان‌بندی</legend>
        <div className="plannerInlinePair">
          <Field type="time" name="morning" label="شروع صبح" value={p.morningStart}/>
          <Field type="time" name="evening" label="شروع پارت ششم" value={p.eveningStart}/>
        </div>
        <Field name="gap" type="number" label="فاصله بین پارت‌ها (دقیقه)" value={p.breakMinutes} placeholder="۱۵"/>
      </fieldset>
      <fieldset className="plannerInlineFields">
        <legend>پارت‌ها</legend>
        <label className="plannerPartCount"><span>تعداد پارت‌ها <strong>{fa(n)}</strong></span>
          <input type="range" aria-label="تعداد پارت‌ها" min="0" max="14" value={n} onChange={e=>set(+e.target.value)}/>
        </label>
        {!!n&&<div className="plannerPartDurations"><h4>مدت هر پارت (دقیقه)</h4><div>
          {Array.from({length:n},(_,i)=><Field key={i} name={"part"+i} label={"پارت "+fa(i+1)} type="number" value={p.parts[i]?.duration||60} placeholder="۶۰"/>)}
        </div></div>}
      </fieldset>
      {!timingHelp&&<fieldset className="plannerInlineFields"><legend>یادداشت برنامه</legend><Field name="notes" type="area" label="توصیه و اهداف" value={p.meta.notes} placeholder="یادداشت (اختیاری)" optional/></fieldset>}
    </Form>
  );
}
