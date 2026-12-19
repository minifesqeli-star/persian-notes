import { useState, useSyncExternalStore } from "react";
import { PlannerDrawer } from "./PlannerDrawer";
import {
  AltArrowDownIcon,
  CheckCircleIcon,
  MenuDotsIcon,
  EyeIcon,
  GraphUpIcon,
  MaximizeIcon,
  SettingsIcon,
  WidgetIcon,
  UndoRightIcon,
  UndoLeftIcon,
  CalendarIcon,
} from "@solar-icons/react/bold-duotone";
import { Student } from "./types";
import { Plan } from "../plan";
import { PdfButton } from "./PdfButton";
import "./phonePlanner.css";
const query = "(max-width:1119px), (max-width:1366px) and (pointer:coarse)";
const tabletQuery =
  "(min-width:761px) and (max-width:1119px), (min-width:761px) and (max-width:1366px) and (pointer:coarse)";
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
export function useTabletPlanner() {
  return useSyncExternalStore(
    listenMedia(tabletQuery),
    () => window.matchMedia(tabletQuery).matches,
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
export function PhoneTop({
  students,
  switchStudent,
  s,
  p,
  status,
  preview,
  focus,
  undo,
  redo,
  publish,
  mode,
  action,
  dayView,
  phone,
}: Picker & {
  s: Student;
  p: Plan;
  status: string;
  preview: boolean;
  focus: boolean;
  undo?: () => void;
  redo?: () => void;
  publish: () => void;
  mode: string;
  action: (id: string) => void;
  dayView?: boolean;
  phone?: boolean;
}) {
  const [sheet, set] = useState("");
  const close = () => {
    set("");
  };
  function run(id: string) {
    close();
    action(id);
  }
  return (
    <div className="phoneTop">
      <StudentPicker {...{ s, students, switchStudent }} />
      <div className="tabletShortcuts">
        <button
          title="بازانجام"
          aria-label="بازانجام"
          disabled={preview || !redo}
          onClick={redo}
        >
          <UndoLeftIcon />
        </button>
        <button
          title="واگرد"
          aria-label="واگرد"
          disabled={preview || !undo}
          onClick={undo}
        >
          <UndoRightIcon />
        </button>
        <button
          title={focus ? "خروج از تمرکز" : "تمرکز"}
          aria-label={focus ? "خروج از تمرکز" : "تمرکز"}
          aria-pressed={focus}
          disabled={preview}
          onClick={() => run("focus")}
        >
          <MaximizeIcon />
        </button>
        <button
          title="تحلیل و عملکرد"
          aria-label="تحلیل"
          disabled={preview}
          onClick={() => run("analysis")}
        >
          <GraphUpIcon />
        </button>
      </div>
      <button
        title={preview ? "ویرایش" : "پیش‌نمایش"}
        aria-label={preview ? "ویرایش" : "پیش‌نمایش"}
        onClick={() => run("preview")}
      >
        <EyeIcon />
        <span>{preview ? "ویرایش" : "پیش‌نمایش"}</span>
      </button>
      <button
        className="phoneTools"
        title="ابزارها"
        aria-label="ابزارها"
        aria-haspopup="dialog"
        disabled={preview}
        onClick={() => run("ابزارها")}
      >
        <WidgetIcon />
        <span>ابزارها</span>
      </button>
      <button className="phonePublish" onClick={publish}>
        انتشار
      </button>
      <button
        className="phoneMenu"
        aria-label="گزینه‌های برنامه"
        aria-haspopup="dialog"
        onClick={() => set("گزینه‌های برنامه")}
      >
        <MenuDotsIcon />
      </button>
      <div role="status" className="phoneSave">
        {status === "ذخیره شد" && <CheckCircleIcon />}
        {status || "ذخیرهٔ خودکار"}
      </div>
      {sheet && (
        <Sheet title={sheet} close={close}>
          <>
            <button className="menuPreview" onClick={() => run("preview")}>
              <EyeIcon />
              {preview ? "بازگشت به ویرایش" : "پیش‌نمایش"}
            </button>
            {!preview && (
              <>
                <button onClick={() => run("mode")}>
                  <CalendarIcon />
                  {mode === "goals"
                    ? "پارت‌بندی و نمای حرفه‌ای"
                    : "بازگشت به اهداف روزانه"}
                </button>
                {dayView && mode !== "goals" && (
                  <button onClick={() => run("نما و عملیات روز")}>
                    <CalendarIcon />
                    نما و عملیات روز
                  </button>
                )}
                {phone && (
                  <>
                    <button onClick={() => run("ابزارها")}>
                      <WidgetIcon />
                      ابزارها
                    </button>
                    <button
                      disabled={!undo}
                      onClick={() => {
                        close();
                        undo?.();
                      }}
                    >
                      <UndoRightIcon />
                      واگرد
                    </button>
                    <button
                      disabled={!redo}
                      onClick={() => {
                        close();
                        redo?.();
                      }}
                    >
                      <UndoLeftIcon />
                      بازانجام
                    </button>
                  </>
                )}
                <button onClick={() => run("analysis")}>
                  <GraphUpIcon />
                  تحلیل و عملکرد
                </button>
                <button onClick={() => run("focus")}>
                  <MaximizeIcon />
                  {focus ? "خروج از تمرکز" : "حالت تمرکز"}
                </button>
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
      {" "}
      <button
        className="phoneStudent"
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
