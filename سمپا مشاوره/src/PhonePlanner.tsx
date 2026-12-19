import { useState, useSyncExternalStore } from "react";
import { PlannerDrawer } from "./PlannerDrawer";
import {
  CalendarIcon,
  SettingsIcon,
  WidgetIcon,
  MenuDotsIcon,
} from "@solar-icons/react/bold-duotone";
import {
  AltArrowDownIcon,
  Chart2Icon,
  ClockCircleIcon,
  CloudCheckIcon,
  CloudCrossIcon,
  CloudSyncIcon,
  CloudIcon,
  EyeIcon,
  GraphUpIcon,
  MaximizeIcon,
  MinimizeIcon,
  PenNewSquareIcon,
} from "@solar-icons/react/linear";
import { useDisclosure } from "./Navigation";
import { Student } from "./types";
import { Plan } from "../plan";
import { PdfButton } from "./PdfButton";
import "./phonePlanner.css";
const query = "(max-width:1119px), (max-width:1366px) and (pointer:coarse)";
const phoneQuery = "(max-width:760px)";
function listenMedia(query: string) {
  return (update: () => void) => {
    const media = window.matchMedia(query);
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  };
}
export function useCompactPlanner() {
  return useSyncExternalStore(
    listenMedia(query),
    () => window.matchMedia(query).matches,
    () => false,
  );
}
export function usePhonePlanner() {
  return useSyncExternalStore(
    listenMedia(phoneQuery),
    () => window.matchMedia(phoneQuery).matches,
    () => false,
  );
}
export function Sheet(props: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  return <PlannerDrawer compact {...props} />;
}
export type Picker = {
  students: Student[];
  switchStudent: (id: string) => void;
};
function saveState(status: string | Error, scheduled?: string) {
  if (status instanceof Error)
    return { state: "failed", Icon: CloudCrossIcon, label: "ذخیره انجام نشد" };
  if (status === "ذخیره نشده" || status === "در حال ذخیره…")
    return { state: "pending", Icon: CloudSyncIcon, label: status };
  if (scheduled)
    return {
      state: "scheduled",
      Icon: ClockCircleIcon,
      label: "انتشار زمان‌بندی‌شده",
    };
  if (status) return { state: "synced", Icon: CloudCheckIcon, label: status };
  return { state: "idle", Icon: CloudIcon, label: "ذخیرهٔ خودکار" };
}

function SaveIndicator({
  status,
  period,
  scheduled,
}: {
  status: string | Error;
  period: string;
  scheduled?: string;
}) {
  const [open, setOpen] = useState(false);
  const disclosure = useDisclosure(open, () => setOpen(false));
  const { state, Icon, label } = saveState(status, scheduled);
  return (
    <>
      <button
        {...disclosure.button}
        type="button"
        className="saveIndicator"
        data-state={state}
        data-tip={open ? undefined : label}
        aria-label={"وضعیت برنامه، " + label}
        onClick={() => setOpen(!open)}
      >
        <Icon aria-hidden="true" />
      </button>
      <span className="sr-only" role="status">
        {label}
      </span>
      {open && (
        <div {...disclosure.panel} className="saveDetails">
          <strong>{label}</strong>
          <span>{period}</span>
          {scheduled && (
            <span>
              {new Date(scheduled).toLocaleString("fa-IR")} · با ویرایش لغو
              می‌شود.
            </span>
          )}
        </div>
      )}
    </>
  );
}

export function PlannerTop({
  children,
  students,
  switchStudent,
  s,
  p,
  status,
  period,
  scheduled,
  preview,
  focus,
  mode,
  action,
  modal,
  compact,
  phone,
}: Picker & {
  children?: React.ReactNode;
  s: Student;
  p: Plan;
  status: string | Error;
  period: string;
  scheduled?: string;
  preview: boolean;
  focus: boolean;
  mode: "goals" | "parts";
  action: (id: string) => void;
  modal: string;
  compact: boolean;
  phone: boolean;
}) {
  const [sheet, set] = useState("");
  const close = () => set("");
  function run(id: string) {
    close();
    action(id);
  }
  const focusLabel = focus ? "خروج از تمرکز" : "تمرکز";
  const viewLabel = preview ? "ویرایش" : "پیش‌نمایش";
  const moreLabel = compact ? "گزینه‌های برنامه" : "عملیات بیشتر";
  return (
    <div className="editorHeader">
      <div className="editorStudent">
        <StudentPicker {...{ s, students, switchStudent }} />
        <SaveIndicator {...{ status, period, scheduled }} />
      </div>
      {children}
      <div
        className="editorCommands"
        role="group"
        aria-label="فرمان‌های برنامه"
      >
        {!preview && (
          <div
            className="editorUtilities"
            role="group"
            aria-label="ابزارهای برنامه"
          >
            {!phone && (
              <>
                <button
                  data-tip={focusLabel}
                  aria-label={focusLabel}
                  aria-pressed={focus}
                  onClick={() => run("focus")}
                >
                  {focus ? <MinimizeIcon /> : <MaximizeIcon />}
                </button>
                <button
                  data-tip="تحلیل و عملکرد"
                  aria-label="تحلیل"
                  aria-expanded={modal === "تحلیل و عملکرد"}
                  aria-haspopup="dialog"
                  onClick={() => run("analysis")}
                >
                  <Chart2Icon />
                </button>
              </>
            )}
            <button
              data-tip="ابزارها · Ctrl+K"
              aria-label="ابزارها"
              aria-keyshortcuts="Control+k Meta+k"
              aria-expanded={modal === "ابزارها"}
              aria-haspopup="dialog"
              className="openTools"
              onClick={() => run("ابزارها")}
            >
              <WidgetIcon />
            </button>
          </div>
        )}
        {(!phone || preview) && (
          <button
            data-tip={viewLabel}
            aria-label={viewLabel}
            onClick={() => run("preview")}
          >
            {preview ? (
              <>
                <PenNewSquareIcon />
                <span>ویرایش</span>
              </>
            ) : (
              <EyeIcon />
            )}
          </button>
        )}
        <button
          className="publishPlan"
          aria-haspopup="dialog"
          aria-label="انتشار برنامه"
          onClick={() => run("انتشار برنامه")}
        >
          انتشار
        </button>
        <button
          className="morePlan"
          data-tip={moreLabel}
          aria-label={moreLabel}
          aria-haspopup="dialog"
          onClick={() => (compact ? set(moreLabel) : run(moreLabel))}
        >
          <MenuDotsIcon />
        </button>
      </div>
      {sheet && (
        <Sheet title={sheet} close={close}>
          <>
            {phone && !preview && (
              <button className="menuPreview" onClick={() => run("preview")}>
                <EyeIcon /> پیش‌نمایش
              </button>
            )}
            {!preview && (
              <>
                <button onClick={() => run("mode")}>
                  <CalendarIcon />
                  {mode === "goals" ? "پارت‌بندی" : "بازگشت به اهداف روزانه"}
                </button>
                {mode !== "goals" && (
                  <button onClick={() => run("نما و عملیات روز")}>
                    <CalendarIcon />
                    نما و عملیات روز
                  </button>
                )}
                {phone && (
                  <>
                    {mode !== "goals" && (
                      <button onClick={() => run("analysis")}>
                        <GraphUpIcon />
                        تحلیل و عملکرد
                      </button>
                    )}
                    <button onClick={() => run("focus")}>
                      <MaximizeIcon />
                      {focus ? "خروج از تمرکز" : "حالت تمرکز"}
                    </button>
                  </>
                )}
              </>
            )}
            <div className="menuOutput">
              <PdfButton plan={p} />
            </div>
            {!preview && (
              <button onClick={() => run("تنظیم برنامه")}>
                <SettingsIcon />
                تنظیم برنامه
              </button>
            )}
            {preview && (
              <div className="sheetPair">
                <button onClick={() => run("print")}>چاپ</button>
                <button onClick={() => run("png")}>تصویر PNG</button>
              </div>
            )}
          </>
        </Sheet>
      )}
    </div>
  );
}
export function StudentPicker({
  s,
  students,
  switchStudent,
}: Picker & { s: Student }) {
  const [visible, setVisible] = useState(false),
    [search, filter] = useState("");
  function close() {
    setVisible(false);
    filter("");
  }
  const matches = students.filter((t) =>
    (t.name + " " + t.grade).includes(search.trim()),
  );
  return (
    <>
      <button
        className="chooseStudent"
        title={s.name}
        aria-label={"انتخاب دانش‌آموز، " + s.name}
        onClick={() => setVisible(true)}
        aria-haspopup="dialog"
      >
        <strong>{s.name}</strong>
        <AltArrowDownIcon />
      </button>
      {visible && (
        <Sheet title="دانش‌آموزان" close={close}>
          <>
            <input
              type="search"
              aria-label="جست‌وجوی دانش‌آموز"
              placeholder="نام یا پایه…"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            {matches.map((t) => (
              <button
                key={t.student}
                aria-pressed={t.student === s.student}
                onClick={() => {
                  close();
                  switchStudent(t.student);
                }}
              >
                {t.name} · {t.grade}
              </button>
            ))}
            {!matches.length && <p>دانش‌آموزی پیدا نشد.</p>}
          </>
        </Sheet>
      )}
    </>
  );
}
