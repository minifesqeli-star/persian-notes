import { useState, useSyncExternalStore } from "react";
import {ClayAvatar} from "./ClayAvatar";
import { studentDisplay } from "../studentDisplay";
import { isWorkingCoachCase } from "../coachServiceState";
import {
  PlannerDrawer,
  DrawerSearch,
  SearchEmpty,
  normalizeSearch,
} from "./PlannerDrawer";
import {
  CalendarIcon,
  CalendarDateIcon,
  CheckCircleIcon,
  AltArrowLeftIcon,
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
  TrashBinTrashIcon,
} from "@solar-icons/react/linear";
import { useDisclosure } from "./Navigation";
import { Student } from "./types";
import { Plan } from "../plan";
import { PdfButton } from "./PdfButton";
import "./phonePlanner.css";
const query = "(max-width:1119px), (max-width:1366px) and (pointer:coarse)";
const phoneQuery = "(max-width:767px)";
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
  if (status.includes("دریافت نمای تازه"))
    return { state: "synced", Icon: CloudCheckIcon, label: status };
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
  status,
  period,
  scheduled,
  preview,
  focus,
  action: run,
  modal,
  compact,
  phone,
  canClear,
  toolsOpen,
}: Picker & {
  children?: React.ReactNode;
  s: Student;
  status: string | Error;
  period: string;
  scheduled?: string;
  preview: boolean;
  focus: boolean;
  action: (id: string) => void;
  modal: string;
  compact: boolean;
  phone: boolean;
  canClear: boolean;
  toolsOpen: boolean;
}) {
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
                  type="button"
                  className="clearWriting"
                  data-tip="پاک کردن کل پیش‌نویس"
                  title="پاک کردن کل پیش‌نویس"
                  aria-label="پاک کردن نوشته‌های برنامه"
                  aria-haspopup="dialog"
                  disabled={!canClear}
                  onClick={() => run("clear")}
                >
                  <TrashBinTrashIcon aria-hidden="true" />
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
              aria-expanded={toolsOpen}
              aria-haspopup="dialog"
              className="openTools"
              onClick={() => run("ابزارها")}
            >
              <WidgetIcon />
              <span className="commandLabel">ابزارها</span>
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
              <>
                <EyeIcon />
                <span className="commandLabel">پیش‌نمایش</span>
              </>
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
          aria-expanded={modal === moreLabel}
          onClick={() => run(moreLabel)}
        >
          <MenuDotsIcon />
        </button>
      </div>
    </div>
  );
}
export function CompactOptions({
  p,
  preview,
  goals,
  focus,
  phone,
  canClear,
  run,
  visit,
}: {
  p: Plan;
  preview: boolean;
  goals: boolean;
  focus: boolean;
  phone: boolean;
  canClear: boolean;
  run: (id: string) => void;
  visit: (id: string) => void;
}) {
  return (
    <div className="dayCommands planCommands plannerSettings">
      {!preview && (
        <section className="plannerSettingsSection" aria-label="نمای برنامه"><h4>نمای برنامه</h4>
        <button onClick={() => run("preview")}>
          <EyeIcon /> پیش‌نمایش
        </button></section>
      )}
      {!preview && (
        <section className="plannerSettingsSection" aria-label="ابزار و نگارش"><h4>ابزار و نگارش</h4>
          <button
            onClick={() =>
              p.parts.length ? run("mode") : visit("انتخاب پارت‌بندی")
            }
          >
            <CalendarIcon />
            {goals ? "پارت‌بندی" : "بازگشت به اهداف روزانه"}
            {!p.parts.length && <AltArrowLeftIcon aria-hidden="true" />}
          </button>
          {!goals && (
            <button onClick={() => visit("نما و عملیات روز")}>
              <CalendarDateIcon />
              نما و عملیات روز
              <AltArrowLeftIcon aria-hidden="true" />
            </button>
          )}
          {phone && !goals && (
            <button onClick={() => visit("تحلیل و عملکرد")}>
              <GraphUpIcon />
              تحلیل و عملکرد
              <AltArrowLeftIcon aria-hidden="true" />
            </button>
          )}
          {phone && (
            <div className="phoneFocusActions">
              <button onClick={() => run("focus")}>
                {focus ? <MinimizeIcon /> : <MaximizeIcon />}
                {focus ? "خروج از تمرکز" : "حالت تمرکز"}
              </button>
              <button type="button" className="clearWriting" title="پاک کردن کل پیش‌نویس" aria-label="پاک کردن نوشته‌های برنامه" aria-haspopup="dialog" disabled={!canClear} onClick={() => run("clear")}>
                <TrashBinTrashIcon aria-hidden="true" />
              </button>
            </div>
          )}
        </section>
      )}
      <section className="plannerSettingsSection" aria-label="خروجی و تنظیمات"><h4>خروجی و تنظیمات</h4>
      <PdfButton plan={p} />
      {preview ? (
        <div className="sheetPair">
          <button onClick={() => run("print")}>چاپ</button>
          <button onClick={() => run("png")}>تصویر PNG</button>
        </div>
      ) : (
        <button onClick={() => visit("تنظیم برنامه")}>
          <SettingsIcon />
          تنظیم برنامه
          <AltArrowLeftIcon aria-hidden="true" />
        </button>
      )}</section>
    </div>
  );
}
export function StudentPicker({
  s,
  students,
  switchStudent,
  mobile=false,
}: Picker & { s: Student;mobile?:boolean }) {
  const [visible, setVisible] = useState(false),
    [search, filter] = useState("");
  function close() {
    setVisible(false);
    filter("");
  }
  const term = normalizeSearch(search);
  const currentLabel = studentDisplay(s);
  const matches = students.filter((t) =>
    normalizeSearch(studentDisplay(t).label).includes(term),
  );
  return (
    <>
      <button
        className="chooseStudent"
        title={currentLabel.label}
        aria-label={"انتخاب دانش‌آموز، " + currentLabel.label}
        onClick={() => setVisible(true)}
        aria-haspopup="dialog"
      >
        <span className="writerInitial" aria-hidden="true">
          <ClayAvatar path={s.avatarPath} name={s.name}/>
        </span>
        <span className="studentPickLabel">
          <strong>{s.name}{mobile&&<AltArrowDownIcon aria-hidden="true"/>}</strong>
          <small>{currentLabel.grade} · <bdi>{currentLabel.reference}</bdi></small>
        </span>
        {!mobile&&<AltArrowDownIcon /> }
      </button>
      {visible && (
        <Sheet title="دانش‌آموزان" close={close}>
          <DrawerSearch
            label="جست‌وجوی دانش‌آموز"
            placeholder="نام، پایه، رشته یا شناسه نمایشی…"
            query={search}
            search={filter}
          />
          <div className="studentChoices">
            {matches.map((t) => (
              <button
                key={t.student}
                data-tool={t.student}
                aria-pressed={t.student === s.student}
                aria-current={t.student===s.student?"true":undefined}
                disabled={!isWorkingCoachCase(t.serviceState)}
                aria-label={studentDisplay(t).label}
                onClick={() => {
                  close();
                  if (t.student !== s.student) switchStudent(t.student);
                }}
              >
                <span className="studentInitial" aria-hidden="true">
                  <ClayAvatar path={t.avatarPath} name={t.name}/>
                </span>
                <span>
                  <strong>{t.name}</strong>
                  <small>{studentDisplay(t).grade} · <bdi>{studentDisplay(t).reference}</bdi> · {studentDisplay(t).state}</small>
                </span>
                {t.student === s.student && (
                  <CheckCircleIcon aria-hidden="true" />
                )}
              </button>
            ))}
            {!matches.length && (
              <SearchEmpty reset={() => filter("")}>
                دانش‌آموزی پیدا نشد.
              </SearchEmpty>
            )}
          </div>
        </Sheet>
      )}
    </>
  );
}
