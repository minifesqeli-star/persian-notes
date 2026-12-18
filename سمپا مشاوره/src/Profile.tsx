import { useEffect, useRef, useState } from "react";
import {
  UserRoundedIcon,
  AltArrowLeftIcon,
  AltArrowRightIcon,
  CheckCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { api, digits, fa } from "./ui";
import { PageIntro } from "./Experience";
import { Bridge } from "./Bridge";
import { Requests } from "./Office";
import { Coach, Student, SubjectReview, ratings } from "./types";
import "./profile.css";

const steps = ["هدف", "زمان", "درس‌ها", "منابع", "تأیید"];
const titles = [
  "برای چه هدفی درس می‌خونی؟",
  "روزت رو چطور می‌گذرونی؟",
  "توی هر درس کجای کاری؟",
  "با چه منابعی درس می‌خونی؟",
  "اطلاعاتت رو مرور کن",
];
const resources = [
  ["books", "کتاب‌ها و جزوه‌ها", "مثلاً زیست خیلی سبز و جزوهٔ دبیر شیمی"],
  ["courses", "کلاس‌ها و دوره‌ها", "مثلاً کلاس آنلاین فیزیک، دو جلسه در هفته"],
  ["exams", "آزمون‌های آزمایشی", "مثلاً قلم‌چی، هر دو هفته یک بار"],
  ["examResult", "نتیجهٔ آخرین آزمون", "مثلاً تراز ۵۸۰۰، زیست ۶۰٪ و شیمی ۴۵٪"],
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
      {data.level && <div>توضیحات درسی · {data.level}</div>}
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
const emptySubject: SubjectReview = {
  subject: "",
  rating: "",
  strong: "",
  weak: "",
};
const normalize = (value: string) =>
  digits(value).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
export function Profile({
  s,
  saved,
}: {
  s?: Student;
  saved: () => Promise<void>;
}) {
  const [step, setStep] = useState(0),
    [visited, visit] = useState(s ? 4 : 0);
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const [coaches, setCoaches] = useState<Coach[]>([]);
  const [data, set] = useState({
    grade: s?.grade || "",
    goal: s?.goal || "",
    school: s?.school || "",
    average: s?.average || "",
    availability: s?.availability || "",
    preferred:
      s?.preferred || (!s && sessionStorage.getItem("preferred")) || "",
    level: s?.level || "",
    resources: s?.resources || "",
    books: s?.books || "",
    courses: s?.courses || "",
    exams: s?.exams || "",
    examResult: s?.examResult || "",
  });
  const [subjects, change] = useState<SubjectReview[]>(
    s?.subjects?.length ? s.subjects : [emptySubject],
  );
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
  const rows = subjects.filter((row) =>
    Object.values(row).some((x) => x.trim()),
  );
  useEffect(() => {
    api("coaches")
      .then(setCoaches)
      .catch(() => setCoaches([]));
  }, []);
  function go(n: number) {
    fail("");
    setStep(n);
    visit(Math.max(visited, n));
    requestAnimationFrame(() => {
      title.current?.focus({ preventScroll: true });
      title.current?.scrollIntoView({ block: "start" });
    });
  }
  function check(n: number) {
    const issue =
      !data.grade.trim() || !data.goal.trim()
        ? 0
        : !validTime
          ? 1
          : rows.some((r) => !r.subject.trim())
            ? 2
            : -1;
    if (issue >= 0 && issue < n) {
      go(issue);
      fail(
        [
          "پایه و هدف رو بنویس.",
          "زمان روزانه باید بین صفر و ۲۴ ساعت و دقیقه کمتر از ۶۰ باشه.",
          "برای هر درسی که توضیح دادی، نام درس رو هم بنویس.",
        ][issue],
      );
      return false;
    }
    return true;
  }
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
          maxLength={max}
          value={data[name]}
          placeholder={example}
          onChange={(e) => set({ ...data, [name]: e.target.value })}
        />
      </label>
    );
  }
  function update(i: number, patch: Partial<SubjectReview>) {
    change(subjects.map((row, j) => (j === i ? { ...row, ...patch } : row)));
  }
  return (
    <div className="panel stack profileForm">
      <PageIntro
        title={s ? "پروندهٔ من" : "درخواست مشاوره"}
        icon={UserRoundedIcon}
        hint={
          s
            ? "بخش موردنظرت رو انتخاب کن و در مرحلهٔ آخر تغییرات رو ذخیره کن."
            : "از پایه و هدفت شروع کن. بقیهٔ جزئیات رو بعداً هم می‌تونی تکمیل کنی."
        }
      />
      <nav className="profileSteps" aria-label="مراحل پرونده">
        {steps.map((label, i) => (
          <button
            type="button"
            key={label}
            disabled={i > visited || busy}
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
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy || !check(step + 1)) return;
          if (step < 4) {
            go(step + 1);
            return;
          }
          if (!consent) return;
          wait(true);
          fail("");
          try {
            await api("profile", {
              ...data,
              subjects: rows,
              consent,
              ...(s && dailyMinutes === minutes(s) ? {} : { dailyMinutes }),
            });
            await saved();
          } catch (err) {
            fail((err as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        <h3 ref={title} tabIndex={-1} aria-live="polite">
          <small>مرحلهٔ {fa(step + 1)} از ۵</small>
          {titles[step]}
        </h3>
        {step === 0 && (
          <>
            <div className="pair">
              {field("grade", "پایه و رشته", "مثلاً دوازدهم تجربی", 140, true)}
              {field(
                "goal",
                "هدف و سال کنکور",
                "مثلاً پزشکی شیراز، ۱۴۰۶",
                140,
                true,
              )}
            </div>
            <div className="pair">
              {field("school", "مدرسه (اختیاری)", "نام مدرسه", 140)}
              {field("average", "معدل (اختیاری)", "مثلاً ۱۸٫۵", 20)}
            </div>
          </>
        )}
        {step === 1 && (
          <>
            <div className="stack">
              <b>هدف مطالعهٔ روزانه (اختیاری)</b>
              <small>زمان مطالعهٔ شخصی رو بدون ساعت مدرسه و کلاس وارد کن.</small>
              <div className="pair timePair">
                {(
                  [
                    ["ساعت", hours, setHours],
                    ["دقیقه", mins, setMins],
                  ] as const
                ).map(([label, value, edit], i) => (
                  <label key={label}>
                    {label}
                    <input
                      name={i ? "minutes" : "hours"}
                      inputMode="numeric"
                      maxLength={2}
                      placeholder="۰"
                      value={value}
                      onChange={(e) => {
                        edit(normalize(e.target.value));
                        fail("");
                      }}
                    />
                  </label>
                ))}
              </div>
              <div className="profileChoices">
                {[2, 4, 6, 8].map((n) => (
                  <button
                    type="button"
                    key={n}
                    aria-pressed={dailyMinutes === n * 60}
                    onClick={() => {
                      setHours(String(n));
                      setMins("");
                      fail("");
                    }}
                  >
                    {fa(n)} ساعت
                  </button>
                ))}
              </div>
            </div>
            <label>
              چه ساعت‌هایی آزاد یا سر کلاس هستی؟ (اختیاری)
              <textarea
                name="availability"
                maxLength={2000}
                value={data.availability}
                placeholder="مثلاً شنبه تا چهارشنبه تا ۱۴ مدرسه‌ام، عصرها از ۱۶ تا ۲۰ آزادم."
                onChange={(e) => set({ ...data, availability: e.target.value })}
              />
            </label>
          </>
        )}
        {step === 2 && (
          <>
            <small>
              از درسی شروع کن که بیشتر به کمک نیاز داری. اگر هنوز مطمئن نیستی،
              این مرحله اختیاریه.
            </small>
            {subjects.map((row, i) => (
              <fieldset className="stack subjectEntry" key={i}>
                <legend>درس {fa(i + 1)}</legend>
                <div className="pair">
                  <label>
                    نام درس
                    <input
                      name="subject"
                      maxLength={80}
                      value={row.subject}
                      placeholder="مثلاً ریاضی"
                      onChange={(e) => update(i, { subject: e.target.value })}
                    />
                  </label>
                  <label>
                    سطحت در این درس
                    <select
                      name="rating"
                      value={row.rating}
                      onChange={(e) =>
                        update(i, {
                          rating: e.target.value as SubjectReview["rating"],
                        })
                      }
                    >
                      <option value="">هنوز نمی‌دونم</option>
                      {ratings.map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <div className="pair">
                  <label>
                    کدوم مبحث رو خوب بلدی؟
                    <input
                      name="strong"
                      maxLength={400}
                      value={row.strong}
                      placeholder="مثلاً معادله و تابع"
                      onChange={(e) => update(i, { strong: e.target.value })}
                    />
                  </label>
                  <label>
                    کجا به تمرین نیاز داری؟
                    <input
                      name="weak"
                      maxLength={400}
                      value={row.weak}
                      placeholder="مثلاً تست زمان‌دار مشتق"
                      onChange={(e) => update(i, { weak: e.target.value })}
                    />
                  </label>
                </div>
                {(subjects.length > 1 || Object.values(row).some(Boolean)) && (
                  <button
                    type="button"
                    className="ghost"
                    onClick={() =>
                      change(
                        subjects.length === 1
                          ? [emptySubject]
                          : subjects.filter((_, j) => i !== j),
                      )
                    }
                  >
                    حذف درس {fa(i + 1)}
                  </button>
                )}
              </fieldset>
            ))}
            {subjects.length < 20 && (
              <button
                type="button"
                disabled={!subjects.at(-1)?.subject.trim()}
                onClick={() => {
                  change([...subjects, emptySubject]);
                  requestAnimationFrame(() =>
                    document
                      .querySelectorAll<HTMLInputElement>(
                        ".subjectEntry input[name=subject]",
                      )
                      [subjects.length]?.focus(),
                  );
                }}
              >
                + افزودن درس دیگر
              </button>
            )}
            {s?.level && field("level", "یادداشت قبلی دربارهٔ درس‌ها", "", 2000)}
          </>
        )}
        {step === 3 && (
          <>
            <small>
              فقط مواردی رو بنویس که استفاده می‌کنی. اگر آزمون نمی‌دی، قسمت
              آزمون رو خالی بذار.
            </small>
            {resources.map(([name, label, example]) => (
              <div key={name}>{field(name, label, example)}</div>
            ))}
            {s?.resources &&
              field("resources", "یادداشت قبلی دربارهٔ منابع", "", 2000)}
          </>
        )}
        {step === 4 && (
          <>
            <div className="profileReview">
              <b>
                {data.grade} · {data.goal}
              </b>
              <div>
                {[data.school, data.average && "معدل " + data.average]
                  .filter(Boolean)
                  .join(" · ")}
              </div>
              <div>هدف روزانه · {dailyLabel({ dailyMinutes })}</div>
              {data.availability && <div>زمان آزاد · {data.availability}</div>}
              <StudyDetails data={{ ...data, subjects: rows }} />
            </div>
            <label>
              مشاور پیشنهادی (اختیاری)
              <select
                name="preferred"
                value={data.preferred}
                onChange={(e) => set({ ...data, preferred: e.target.value })}
              >
                <option value="">انتخاب توسط مجموعه</option>
                {data.preferred &&
                  !coaches.some((c) => c.uid === data.preferred) && (
                    <option value={data.preferred}>انتخاب قبلی</option>
                  )}
                {coaches.map((c) => (
                  <option key={c.uid} value={c.uid}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="profileConsent">
              <input
                type="checkbox"
                required
                checked={consent}
                onChange={(e) => agree(e.target.checked)}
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
        {error && <div role="alert">{error}</div>}
        <div className="profileActions">
          {step > 0 && (
            <button type="button" disabled={busy} onClick={() => go(step - 1)}>
              <AltArrowRightIcon />
              قبلی
            </button>
          )}
          <button type="submit" className="primary" disabled={busy}>
            {step === 4
              ? busy
                ? "در حال ثبت…"
                : s
                  ? "ذخیره تغییرات"
                  : "ثبت درخواست"
              : "ادامه"}
            {step < 4 && <AltArrowLeftIcon />}
          </button>
        </div>
      </form>
      <Bridge />
      {s && <Requests />}
    </div>
  );
}
