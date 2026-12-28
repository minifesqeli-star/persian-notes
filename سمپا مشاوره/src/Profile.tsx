import {intakeDays,intakeMinutes} from "../studentIntake";
import { coachFieldText, coachMatchesGrade } from "../coachRoster";
import { useEffect, useRef, useState } from "react";
import {
  UserRoundedIcon,
  AltArrowLeftIcon,
  AltArrowRightIcon,
  CheckCircleIcon,
  ClockCircleIcon,
  CalendarDateIcon,
} from "@solar-icons/react/bold-duotone";
import { api, digits, fa } from "./ui";
import { Bridge } from "./Bridge";
import { StudentServiceViews, type StudentServiceView } from "./StudentServiceViews";
import { Student } from "./types";
import { readPublicCoaches, publicCoachProfileHref, type PublicCoach } from "../publicCoach";
import "./profile.css";
import {fieldNames,type PurchaseView} from "./purchaseFirstState";
import {StudentIntake} from "./StudentIntake";
import {usePhoneLayout} from "./preferences";
import "./mobileStudentProfile.css";
import type { StudyField } from "../orderServiceV2";

const steps = ["هدف", "زمان", "منابع", "تأیید"];
const titles = [
  "اطلاعات تحصیلی",
  "زمان مطالعه",
  "منابع مطالعاتی",
  "مرور و تأیید",
];
const resources = [
  ["courses", "کلاس‌ها و دوره‌ها", "مثلاً کلاس فیزیک"],
  ["exams", "آزمون‌های آزمایشی", "مثلاً قلم‌چی، دو هفته یک‌بار"],
  ["examResult", "نتیجهٔ آخرین آزمون", "مثلاً تراز ۵۸۰۰"],
] as const;
function minutes(s?: Partial<Student>) {
  return s?.dailyMinutes ?? Math.round(((s?.weekly || 0) * 60) / 7);
}
export function dailyLabel(s: Partial<Student>) {
  const n = minutes(s);
  return (
    [
      n >= 60 && fa(Math.floor(n / 60)) + " ساعت",
      n % 60 && fa(n % 60) + " دقیقه",
    ]
      .filter(Boolean)
      .join(" و ") || "تعیین نشده"
  );
}
export function weeklyLabel(s: Partial<Student>) {
  const total = minutes(s) * 7;
  const h = Math.floor(total / 60);
  return (
    [h && fa(h) + " ساعت", total % 60 && fa(total % 60) + " دقیقه"]
      .filter(Boolean)
      .join(" و ") || "تعیین نشده"
  );
}
export function StudyDetails({ data }: { data: Partial<Student> }) {
  return (
    <div className="studyDetails">
      {data.subjects?.map((row, i) => (
        <div key={i}>
          <b>
            {row.subject} {row.rating && "· " + row.rating}
          </b>
          {row.strong && <div>نقطهٔ قوت · {row.strong}</div>}
          {row.weak && <div>نیاز به تمرین · {row.weak}</div>}
        </div>
      ))}
      {data.intake&&<div className="intakeCoachSummary">
        <b>وضعیت مطالعه</b>
        {data.intake.actualMinutes!==null&&<div>میانگین واقعی: {intakeMinutes(data.intake.actualMinutes)}</div>}
        {data.intake.actualTests!==null&&<div>تست روزانه: {fa(data.intake.actualTests)}</div>}
        {!!data.intake.challenges.length&&<div>چالش‌ها: {data.intake.challenges.join("، ")}</div>}
        <b>ظرفیت مطالعه هفتگی</b><div className="intakeCoachCapacity">{intakeDays.map((day,i)=><span key={day}>{day} · {data.intake!.capacity[i]===null?"نامشخص":intakeMinutes(data.intake!.capacity[i]!)}</span>)}</div>
        {data.intake.fixed==="yes"?data.intake.blocks.map((block,i)=><div key={i}>{block.title} · {block.days.map(x=>intakeDays[x]).join("، ")} · <bdi dir="ltr">{block.start}–{block.end}</bdi></div>):<div>محدودیت ثابت ندارد</div>}
        {data.intake.callTime&&<div>زمان ترجیحی تماس: {data.intake.callTime}</div>}
        {data.intake.notes&&<div>توضیحات: {data.intake.notes}</div>}
      </div>}
      {data.level && <div>توضیحات درسی · {data.level}</div>}
      {data.books && <div>کتاب‌ها و جزوه‌ها · {data.books}</div>}
      {resources.map(
        ([name, label]) =>
          data[name] && (
            <div key={name}>
              {label} · {data[name]}
            </div>
          ),
      )}
      {data.resources && <div>توضیحات منابع · {data.resources}</div>}
    </div>
  );
}
const normalize = (value: string) =>
  digits(value).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
export function Profile({
  s,
  saved,
  purchaseField,
  completingPurchase = false,
  intakeView,
  refreshProfile,
  accountAvatarPath,
  registerExit,
}: {
  s?: Student;
  saved: () => Promise<void>;
  purchaseField?: StudyField;
  completingPurchase?: boolean;
  intakeView?: PurchaseView;
  refreshProfile?: ()=>Promise<void>;
  accountAvatarPath?: string;
  registerExit?: (guard?:()=>Promise<boolean>)=>void;
}) {
  const phone=usePhoneLayout(),mobileService=phone&&!completingPurchase,mobileActive=mobileService&&intakeView?.state==="active"&&!!intakeView.grade&&!!s?.intake;
  const [serviceView, setServiceView] = useState<StudentServiceView>("profile");
  const mobilePresentation=mobileActive||mobileService&&serviceView!=="profile";
  const [step, setStep] = useState(0),
    [visited, visit] = useState(s ? 3 : 0);
  const [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [saveConfirmed, confirmSave] = useState(false);
  const submitting = useRef(false);
  const title = useRef<HTMLHeadingElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [invalid, setInvalid] = useState<string[]>([]);
  const [coaches, setCoaches] = useState<PublicCoach[]>([]);
  const [coachState, setCoachState] = useState<"loading" | "ready" | "error">("loading");
  const [coachAttempt, retryCoaches] = useState(0);
  const [data, set] = useState({
    grade: s?.grade || (!s && sessionStorage.getItem("sampa.grade")) || "",
    goal: s?.goal || "",
    school: s?.school || "",
    average: s?.average || "",
    availability: s?.availability || "",
    preferred:
      purchaseField ? "" : s?.preferred || (!s && sessionStorage.getItem("preferred")) || "",
    level: s?.level || "",
    resources: s?.resources || "",
    books: s?.books || "",
    courses: s?.courses || "",
    exams: s?.exams || "",
    examResult: s?.examResult || "",
  });
  const [hours, setHours] = useState(
    minutes(s) ? String(Math.floor(minutes(s) / 60)) : "",
  );
  const [mins, setMins] = useState(
    minutes(s) % 60 ? String(minutes(s) % 60) : "",
  );
  const [consent, agree] = useState(false);
  const dailyMinutes = Number(hours) * 60 + Number(mins);
  const validTime =
    /^\d{0,2}$/.test(hours) &&
    /^\d{0,2}$/.test(mins) &&
    Number(mins) < 60 &&
    dailyMinutes <= 1440;
  const rows =
    s?.subjects?.filter((row) => Object.values(row).some((x) => x.trim())) ??
    [];
  useEffect(() => {
    if (purchaseField) { setCoachState("ready"); return; }
    const controller = new AbortController();
    let active = true;
    setCoachState("loading");
    api("coaches", undefined, controller.signal).then((response) => {
      if (!active) return;
      setCoaches(readPublicCoaches(response));
      setCoachState("ready");
    }).catch(() => {
      if (active) setCoachState("error");
    });
    return () => { active = false; controller.abort(); };
  }, [coachAttempt,purchaseField]);
  const eligibleCoaches=coaches.filter(c=>coachMatchesGrade(c.serviceFields??[],data.grade));
  function go(n: number, focusField?: string) {
    fail("");
    setInvalid([]);
    setStep(n);
    visit(Math.max(visited, n));
    requestAnimationFrame(() => {
      const field = focusField && formRef.current?.querySelector<HTMLElement>(`[name="${focusField}"]`);
      if (field) { field.focus(); return; }
      // A learner may already have focused the next step's editable control.
      // The queued heading focus must never interrupt that typing.
      if (formRef.current?.querySelector("input:focus,textarea:focus,select:focus")) return;
      title.current?.focus({ preventScroll: true });
      title.current?.scrollIntoView({ block: "start" });
    });
  }
  function check(n: number) {
    const missing = ["grade", "goal"].filter((name) => !data[name as "grade" | "goal"].trim());
    if(purchaseField&&!data.grade.includes(fieldNames[purchaseField])&&!missing.includes("grade"))missing.push("grade");
    const issue = missing.length ? 0 : !validTime ? 1 : -1;
    if (issue >= 0 && issue < n) {
      const fields = issue === 0 ? missing : [
        ...(!/^\d{0,2}$/.test(hours) || Number(hours) > 24 || dailyMinutes > 1440 ? ["hours"] : []),
        ...(!/^\d{0,2}$/.test(mins) || Number(mins) >= 60 ? ["minutes"] : []),
      ];
      go(issue, fields[0]);
      setInvalid(fields);
      fail(issue === 0
        ? missing.length === 2 ? "پایه و هدف را وارد کن." : missing[0] === "grade" ? "پایه و رشته را وارد کن." : "هدف و سال کنکور را وارد کن."
        : "زمان روزانه باید بین صفر و ۲۴ ساعت و دقیقه کمتر از ۶۰ باشد.");
      return false;
    }
    return true;
  }
  function clearValidation(name: string) {
    if (invalid.includes(name)) { setInvalid([]); fail(""); }
  }
  const errorAttrs = (name: string) => invalid.includes(name)
    ? {"aria-invalid": true as const, "aria-describedby": "profile-form-error"} : {};
  function field(
    name: keyof typeof data,
    label: string,
    example: string,
    max = 500,
    required = false,
  ) {
    return (
      <label>
        {label}
        <input
          name={name}
          required={required}
          disabled={busy || saveConfirmed}
          dir={name === "average" ? "ltr" : "rtl"}
          inputMode={name === "average" ? "decimal" : "text"}
          {...errorAttrs(name)}
          maxLength={max}
          value={data[name]}
          placeholder={example}
          onChange={(e) => { set({ ...data, [name]: e.target.value }); clearValidation(name); }}
        />
      </label>
    );
  }
  const views: {id: StudentServiceView; label: string}[] = [
    {id:"profile", label:"پرونده"},
    ...(s && !completingPurchase ? [{id:"rating" as const,label:"رضایت"}, {id:"change" as const,label:"تغییر مشاور"}] : []),
    ...(!completingPurchase ? [{id:"requests" as const,label:"درخواست‌های من"}] : []),
  ];
  function selectServiceView(next: StudentServiceView) {
    setServiceView(next);
    if(mobileService)requestAnimationFrame(()=>{window.scrollTo({top:0,behavior:"instant"});const el=next==="profile"?(document.querySelector<HTMLElement>(".mobileIntakeOverview [data-profile-service]")||document.querySelector<HTMLElement>('.studentServiceNav [aria-current="page"]')):document.querySelector<HTMLElement>("#student-service-"+next+" h2");el?.focus({preventScroll:true});});
    // Keep the selected navigation control focused, and keep the unfinished
    // profile draft mounted. A change of view is not a form submission.
  }
  return (
    <div className={"studentProfileWorkspace"+(mobilePresentation?" mobileStudentProfile":"")}>
      {!mobilePresentation&&<nav className="studentServiceNav" aria-label="بخش‌های پرونده و خدمات">
        {views.map(v=><button key={v.id} type="button" aria-current={serviceView===v.id?"page":undefined}
          aria-controls={`student-service-${v.id}`} onClick={()=>selectServiceView(v.id)}>{v.label}</button>)}
      </nav>}
    <div id="student-service-profile" className={mobileActive?"mobileProfileMain":"panel stack profileForm"} hidden={serviceView!=="profile"}>
      {!mobileActive&&<div className="pageIntro profileIntro">
        <span className="symbol"><UserRoundedIcon aria-hidden="true" /></span>
        <h2>{completingPurchase ? "تکمیل پروندهٔ تحصیلی" : s ? "پروندهٔ من" : "درخواست مشاوره"}</h2>
      </div>}
      {completingPurchase&&purchaseField&&<p className="purchaseProfileStatus" role="status"><CheckCircleIcon aria-hidden="true"/> پرداخت تأیید شده؛ دوره هنوز آغاز نشده است.</p>}
      {intakeView?.grade&&s?.intake?<StudentIntake view={intakeView} student={s} accountName={s.name} saved={mobileActive&&refreshProfile?refreshProfile:saved} active mobile={mobileActive} service={selectServiceView} avatarPath={accountAvatarPath} registerExit={registerExit}/>:<>
      <nav className="profileSteps" aria-label="مراحل پرونده">
        {steps.map((label, i) => (
          <button
            type="button"
            key={label}
            className={i < step ? "done" : undefined}
            disabled={i > visited || busy || saveConfirmed}
            aria-current={step === i ? "step" : undefined}
            onClick={() => {
              if (i <= step || check(i)) go(i);
            }}
          >
            <span>{i < step ? <CheckCircleIcon /> : fa(i + 1)}</span>
            {label}
          </button>
        ))}
      </nav>
      <form
        className="stack"
        ref={formRef}
        noValidate
        aria-busy={busy}
        onSubmit={async (e) => {
          e.preventDefault();
          if (submitting.current || busy || saveConfirmed || !check(step + 1)) return;
          if (step < 3) {
            go(step + 1);
            return;
          }
          if (!consent) {
            setInvalid(["consent"]);
            fail("برای ثبت اطلاعات، رضایت دسترسی مشاور را تأیید کن.");
            formRef.current?.querySelector<HTMLElement>('[name="consent"]')?.focus();
            return;
          }
          submitting.current = true;
          wait(true);
          fail("");
          try {
            await api("profile", {
              ...data,
              subjects: rows,
              consent,
              ...(s && dailyMinutes === minutes(s) ? {} : { dailyMinutes }),
            });
            confirmSave(true);
            try { await saved(); }
            catch { fail("اطلاعات ثبت شد؛ دریافت نمای تازه پنل انجام نشد. دوباره به‌روزرسانی کن."); }
          } catch (err) {
            fail((err as Error).message);
          } finally {
            submitting.current = false;
            wait(false);
          }
        }}
      >
        <h3 ref={title} tabIndex={-1} aria-live="polite">
          {titles[step]}
        </h3>
        {step === 0 && (
          <>
            <div className="pair">
              {purchaseField ? <label>پایه و رشته (الزامی)<select name="grade" required disabled={busy || saveConfirmed} value={data.grade} {...errorAttrs("grade")} onChange={e=>{set({...data,grade:e.target.value});clearValidation("grade");}}><option value="">پایه را انتخاب کن</option>{["دهم","یازدهم","دوازدهم","فارغ‌التحصیل"].map(g=><option key={g} value={g+" "+fieldNames[purchaseField]}>{g+" "+fieldNames[purchaseField]}</option>)}</select></label> : field("grade", "پایه و رشته (الزامی)", "مثلاً دوازدهم تجربی", 140, true)}
              {field(
                "goal",
                "هدف و سال کنکور (الزامی)",
                "مثلاً پزشکی شیراز، ۱۴۰۶",
                140,
                true,
              )}
            </div>
            <div className="pair">
              {field("school", "مدرسه (اختیاری)", "نام مدرسه", 140)}
              {field("average", "معدل (اختیاری)", "۱۸٫۵", 20)}
            </div>
          </>
        )}
        {step === 1 && (
          <div className="stack timeStep">
            <div className="timeSummary">
              <div>
                <span className="timeSummaryIcon">
                  <ClockCircleIcon />
                </span>
                <small>هدف مطالعهٔ روزانه</small>
                <b>
                  {validTime && dailyMinutes ? dailyLabel({ dailyMinutes }) : "تعیین نشده"}
                </b>
              </div>
              <div>
                <span className="timeSummaryIcon">
                  <CalendarDateIcon />
                </span>
                <small>جمع هفتگی</small>
                <b>
                  {validTime && dailyMinutes
                    ? weeklyLabel({ dailyMinutes })
                    : "تعیین نشده"}
                </b>
              </div>
            </div>
            <div className="stack timeGoal">
              <label htmlFor="profileHours">هدف مطالعهٔ روزانه (اختیاری)</label>
              <small>
                زمان مطالعهٔ شخصی رو بدون ساعت مدرسه و کلاس وارد کن.
              </small>
              <div className="profileChoices">
                {[2, 4, 6, 8].map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-pressed={validTime && dailyMinutes === n * 60}
                    disabled={busy || saveConfirmed}
                    onClick={() => {
                      setHours(String(n));
                      setMins("");
                      fail(""); setInvalid([]);
                    }}
                  >
                    <b>{fa(n)}</b>
                    <span>ساعت</span>
                  </button>
                ))}
              </div>
              <div className="pair timePair">
                <label>
                  ساعت
                  <input
                    id="profileHours"
                    name="hours"
                    dir="ltr"
                    disabled={busy || saveConfirmed}
                    {...errorAttrs("hours")}
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="۰"
                    value={hours}
                    onChange={(e) => {
                      setHours(normalize(e.target.value));
                      clearValidation("hours");
                    }}
                  />
                </label>
                <label>
                  دقیقه
                  <input
                    name="minutes"
                    dir="ltr"
                    disabled={busy || saveConfirmed}
                    {...errorAttrs("minutes")}
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="۰"
                    value={mins}
                    onChange={(e) => {
                      setMins(normalize(e.target.value));
                      clearValidation("minutes");
                    }}
                  />
                </label>
              </div>
            </div>
            <label>
              چه ساعت‌هایی آزاد یا سر کلاس هستی؟ (اختیاری)
              <textarea
                name="availability"
                disabled={busy || saveConfirmed}
                dir="rtl"
                maxLength={2000}
                value={data.availability}
                placeholder="مثلاً شنبه تا چهارشنبه تا ۱۴ مدرسه‌ام، عصرها از ۱۶ تا ۲۰ آزادم."
                onChange={(e) => set({ ...data, availability: e.target.value })}
              />
            </label>
          </div>
        )}
        {step === 2 && (
          <>
            {resources.map(([name, label, example]) => (
              <div key={name}>{field(name, `${label} (اختیاری)`, example)}</div>
            ))}
            {s?.resources &&
              field("resources", "یادداشت قبلی دربارهٔ منابع", "یادداشت منابع مطالعاتی", 2000)}
          </>
        )}
        {step === 3 && (
          <>
            <div className="profileReview">
              <b>
                {data.grade} · {data.goal}
              </b>
              {(data.school || data.average) && <div>
                {[data.school, data.average && "معدل " + data.average].filter(Boolean).join(" · ")}
              </div>}
              <div>هدف روزانه · {dailyLabel({ dailyMinutes })}</div>
              {data.availability && <div>زمان آزاد · {data.availability}</div>}
              <StudyDetails data={{ ...data, subjects: rows }} />
            </div>
            {!purchaseField&&<><label>
              مشاور پیشنهادی (اختیاری)
              <select
                name="preferred"
                disabled={coachState !== "ready" || busy || saveConfirmed}
                value={data.preferred}
                onChange={(e) => set({ ...data, preferred: e.target.value })}
              >
                <option value="">انتخاب توسط مجموعه</option>
                {data.preferred &&
                  !eligibleCoaches.some((c) => c.uid === data.preferred) && (
                    <option value={data.preferred}>ترجیح قبلی (نیازمند بازبینی رشته و ظرفیت)</option>
                  )}
                {eligibleCoaches.map((c) => (
                  <option key={c.uid} value={c.uid}>
                    {c.name}{c.serviceFields?.length?" · "+coachFieldText(c.serviceFields):""}
                  </option>
                ))}
              </select>
            </label>
            {coachState === "ready" && publicCoachProfileHref(coaches.find(c=>c.uid===data.preferred)) && (
              <a className="profileCoachPublicLink" href={publicCoachProfileHref(coaches.find(c=>c.uid===data.preferred))} target="_blank" rel="noopener">معرفی کامل مشاور انتخاب‌شده <AltArrowLeftIcon aria-hidden="true"/></a>
            )}
            {coachState === "loading" && <small role="status">دریافت فهرست مشاوران…</small>}
            {coachState === "error" && (
              <div role="alert" className="stack">
                <small>فهرست مشاوران فعلاً در دسترس نیست؛ انتخاب قبلی حفظ می‌شود و ظرفیت تأیید نشده است.</small>
                <button type="button" disabled={busy || saveConfirmed} onClick={() => { setCoachState("loading"); retryCoaches(n => n+1); }}>تلاش مجدد</button>
              </div>
            )}
            {coachState === "ready" && !eligibleCoaches.length && <small role="status">فعلاً مشاور قابل معرفی در فهرست نیست؛ مجموعه درخواست را بررسی می‌کند.</small>}
            {data.preferred && coachState !== "ready" && <button type="button" disabled={busy || saveConfirmed} onClick={() => set({ ...data, preferred:"" })}>حذف ترجیح قبلی (انتخاب توسط مجموعه)</button>}
            </>}
            <label className="profileConsent">
              <input
                type="checkbox"
                name="consent"
                required
                disabled={busy || saveConfirmed}
                {...errorAttrs("consent")}
                checked={consent}
                onChange={(e) => { agree(e.target.checked); clearValidation("consent"); }}
              />
              <span>
                با{" "}
                <a target="_blank" rel="noopener" href="/privacy.html">
                  حریم خصوصی
                </a>{" "}
                و دسترسی مشاور تعیین‌شده به پرونده و گزارش‌های درسی‌ام موافقم.
              </span>
            </label>
          </>
        )}
        {error && <div id="profile-form-error" className="profileError" role="alert">{error}</div>}
        <div className="profileActions">
          {step > 0 && (
            <button type="button" disabled={busy || saveConfirmed} onClick={() => go(step - 1)}>
              <AltArrowRightIcon />
              قبلی
            </button>
          )}
          {saveConfirmed && <button type="button" onClick={async () => {
            wait(true); fail("");
            try { await saved(); } catch { fail("اطلاعات ثبت شده؛ به‌روزرسانی ناموفق بود."); }
            finally { wait(false); }
          }} disabled={busy}>به‌روزرسانی پنل</button>}
          <button type="submit" className="primary" disabled={busy || saveConfirmed}>
            {step === 3
              ? busy
                ? "در حال ثبت…"
                : s
                  ? (completingPurchase?"ثبت پرونده و ادامه":"ذخیره تغییرات")
                  : (completingPurchase?"ثبت پرونده و ادامه":"ثبت درخواست")
              : "ادامه"}
            {step < 3 && <AltArrowLeftIcon />}
          </button>
        </div>
      </form></>}
      {!completingPurchase&&<Bridge />}
    </div>
      {!completingPurchase&&<StudentServiceViews view={serviceView} hasCase={!!s} hasCoach={!!s?.coach} showRequests={()=>selectServiceView("requests")} mobile={mobileService} back={()=>selectServiceView("profile")} />}
    </div>
  );
}
