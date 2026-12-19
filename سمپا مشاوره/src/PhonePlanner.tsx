import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  ReactNode,
} from "react";
import { createPortal } from "react-dom";
import {
  AltArrowDownIcon,
  CloseIcon,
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
const query = "(max-width:760px)";
function subscribe(update: () => void) {
  const media = window.matchMedia(query);
  media.addEventListener("change", update);
  return () => media.removeEventListener("change", update);
}
export function usePhone() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(query).matches,
    () => false,
  );
}
export function Sheet({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!,
      trigger = document.activeElement;
    dialog.showModal();
    return () => {
      dialog.close();
      if (trigger instanceof HTMLElement && trigger.isConnected)
        trigger.focus({ preventScroll: true });
    };
  }, []);
  return createPortal(
    <dialog
      className="phoneSheet"
      dir="rtl"
      aria-label={title}
      ref={ref}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="sheetTitle">
        <h2>{title}</h2>
        <button aria-label="بستن" onClick={close}>
          <CloseIcon />
        </button>
      </div>
      <div className="sheetBody">{children}</div>
    </dialog>,
    document.body,
  );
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
            <button onClick={() => run("preview")}>
              <EyeIcon />
              {preview ? "بازگشت به ویرایش" : "پیش‌نمایش"}
            </button>
            {!preview && (
              <>
                <button onClick={() => run("analysis")}>
                  <GraphUpIcon />
                  تحلیل و عملکرد
                </button>
                <button onClick={() => run("mode")}>
                  <CalendarIcon />
                  {mode === "goals"
                    ? "پارت‌بندی و نمای حرفه‌ای"
                    : "بازگشت به اهداف روزانه"}
                </button>
                <button onClick={() => run("ابزارها")}>
                  <WidgetIcon />
                  ابزارها و قالب‌ها
                </button>
                <div className="sheetPair">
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
                </div>
                <button onClick={() => run("focus")}>
                  <MaximizeIcon />
                  {focus ? "خروج از تمرکز" : "حالت تمرکز"}
                </button>
                <button onClick={() => run("تنظیم برنامه")}>
                  <SettingsIcon />
                  تنظیم برنامه
                </button>
              </>
            )}
            <PdfButton plan={p} />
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
export function GoalOptions({
  phone,
  children,
  close,
}: {
  phone: boolean;
  children: ReactNode;
  close: () => void;
}) {
  return phone ? (
    <Sheet title="عملیات هدف" close={close}>
      {children}
    </Sheet>
  ) : (
    <>{children}</>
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
