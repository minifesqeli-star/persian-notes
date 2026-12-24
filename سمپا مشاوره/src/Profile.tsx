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
import { PageIntro } from "./Experience";
import { Bridge } from "./Bridge";
import { Requests } from "./Office";
import { PrivacyPanel } from "./Purchase";
import { tracks } from "../purchase";
import { Student } from "./types";
import "./profile.css";

const steps = ["هدف", "زمان", "منابع", "تأیید"];
const titles = [
  "برای چه هدفی درس می‌خونی؟",
  "روزت رو چطور می‌گذرونی؟",
  "با چه منابعی درس می‌خونی؟",
  "اطلاعاتت رو مرور کن",
];
const resources = [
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
const grades = ["دهم", "یازدهم", "دوازدهم", "فارغ‌التحصیل"];
type Draft = {
  data: Record<string, string>;
  hours: string;
  mins: string;
  step: number;
};
const draftKey = (uid: string) => "sampa.profile." + uid;
function readDraft(uid: string): Draft | null {
  try {
    const d = JSON.parse(sessionStorage.getItem(draftKey(uid)) || "null");
    return d && typeof d.data === "object" ? d : null;
  } catch {
    return null;
  }
}
const normalize = (value: string) =>
  digits(value).replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 1632));
export function Profile({
  s,
  field: bought,
  uid,
  saved,
}: {
  s?: Student;
  field?: string;
  uid: string;
  saved: () => Promise<void>;
}) {
  // Unsent answers survive a refresh in this tab and are removed after saving.
  const [draft] = useState(() => readDraft(uid));
  const [step, setStep] = useState(draft?.step || 0),
    [visited, visit] = useState(s ? 3 : draft?.step || 0);
  const [busy, wait] = useState(false),
    [error, fail] = useState("");
  const title = useRef<HTMLHeadingElement>(null);
  const [coaches, setCoaches] = useState<
    { uid: string; name: string; fields: string[]; open: boolean }[]
  >([]);
  const [year, setYear] = useState(
      () =>
        draft?.data.year ||
        grades.find((g) => s?.grade.trim().startsWith(g)) ||
        "",
    ),
    [track, setTrack] = useState(
      () =>
        draft?.data.track ||
        s?.track ||
        bought ||
        tracks.find((t) => s?.grade.includes(t)) ||
        "",
    ),
    [issues, mark] = useState<{ [name: string]: string }>({});
  const [data, set] = useState({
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
    ...Object.fromEntries(
      Object.entries(draft?.data || {}).filter(
        ([k]) => k !== "year" && k !== "track",
      ),
    ),
  });
  const [hours, setHours] = useState(
    draft?.hours ?? (minutes(s) ? String(Math.floor(minutes(s) / 60)) : ""),
  );
  const [mins, setMins] = useState(
    draft?.mins ?? (minutes(s) % 60 ? String(minutes(s) % 60) : ""),
  );
  const [kept, keep] = useState(false),
    first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    try {
      sessionStorage.setItem(
        draftKey(uid),
        JSON.stringify({ data: { ...data, year, track }, hours, mins, step }),
      );
      keep(true);
    } catch {}
  }, [data, year, track, hours, mins, step]);
  // Older profiles hold free text. It stays valid until a year is chosen.
  const grade = year && track ? year + " " + track : s?.grade || "";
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
    const found: { [name: string]: string } = {};
    if (n > 0) {
      if (!grade && !year) found.year = "پایه‌ات رو انتخاب کن.";
      if (!grade && !track) found.track = "رشته‌ات رو انتخاب کن.";
      if (!data.goal.trim())
        found.goal = "هدف و سال کنکورت رو بنویس، مثلاً پزشکی ۱۴۰۶.";
    }
    const early = Object.keys(found).length > 0;
    if (n > 1 && !validTime)
      found.hours = "زمان روزانه بین صفر تا ۲۴ ساعت و دقیقه کمتر از ۶۰ باشه.";
    mark(found);
    if (!Object.keys(found).length) return true;
    const target = early ? 0 : 1;
    if (target !== step) go(target);
    fail("این مورد رو درست کن: " + Object.values(found).join(" "));
    requestAnimationFrame(() =>
      document
        .querySelector<HTMLElement>(
          '.profileForm [name="' + Object.keys(found)[0] + '"]',
        )
        ?.focus(),
    );
    return false;
  }
  const problem = (name: string) =>
    issues[name] ? (
      <small id={"issue-" + name} className="fieldIssue">
        {issues[name]}
      </small>
    ) : null;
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
          aria-invalid={!!issues[name] || undefined}
          aria-describedby={issues[name] ? "issue-" + name : undefined}
          onChange={(e) => {
            set({ ...data, [name]: e.target.value });
            if (issues[name]) mark({ ...issues, [name]: "" });
          }}
        />
        {problem(name)}
      </label>
    );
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
            className={i < step ? "done" : undefined}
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
          if (step < 3) {
            go(step + 1);
            return;
          }
          if (!consent) return;
          wait(true);
          fail("");
          try {
            await api("profile", {
              ...data,
              grade,
              ...(track ? { track } : {}),
              subjects: rows,
              consent,
              ...(s && dailyMinutes === minutes(s) ? {} : { dailyMinutes }),
            });
            sessionStorage.removeItem(draftKey(uid));
            await saved();
          } catch (err) {
            fail((err as Error).message);
          } finally {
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
              <label>
                پایه
                <select
                  name="year"
                  value={year}
                  aria-invalid={!!issues.year || undefined}
                  aria-describedby={issues.year ? "issue-year" : undefined}
                  onChange={(e) => {
                    setYear(e.target.value);
                    mark({ ...issues, year: "" });
                  }}
                >
                  <option value="">
                    {s?.grade && !year ? s.grade : "انتخاب کن"}
                  </option>
                  {grades.map((g) => (
                    <option key={g}>{g}</option>
                  ))}
                </select>
                {problem("year")}
              </label>
              <label>
                رشته
                <select
                  name="track"
                  value={track}
                  disabled={!!bought && !s}
                  aria-invalid={!!issues.track || undefined}
                  aria-describedby={issues.track ? "issue-track" : undefined}
                  onChange={(e) => {
                    setTrack(e.target.value);
                    mark({ ...issues, track: "" });
                  }}
                >
                  <option value="">انتخاب کن</option>
                  {tracks.map((t) => (
                    <option key={t}>{t}</option>
                  ))}
                </select>
                {bought && !s && <small>مطابق سفارشت</small>}
                {problem("track")}
              </label>
              {field("goal", "هدف و سال کنکور", "مثلاً پزشکی شیراز، ۱۴۰۶", 140)}
            </div>
            <div className="pair">
              {field("school", "مدرسه (اختیاری)", "نام مدرسه", 140)}
              {field("average", "معدل (اختیاری)", "مثلاً ۱۸٫۵", 20)}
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
                  {dailyMinutes ? dailyLabel({ dailyMinutes }) : "تعیین نشده"}
                </b>
              </div>
              <div>
                <span className="timeSummaryIcon">
                  <CalendarDateIcon />
                </span>
                <small>جمع هفتگی</small>
                <b>
                  {dailyMinutes ? weeklyLabel({ dailyMinutes }) : "تعیین نشده"}
                </b>
              </div>
            </div>
            <div className="stack timeGoal">
              <label htmlFor="profileHours">هدف مطالعهٔ روزانه (اختیاری)</label>
              <small>زمان مطالعهٔ شخصی رو بدون ساعت مدرسه و کلاس وارد کن.</small>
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
                    aria-invalid={!!issues.hours || undefined}
                    aria-describedby={issues.hours ? "issue-hours" : undefined}
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="۰"
                    value={hours}
                    onChange={(e) => {
                      setHours(normalize(e.target.value));
                      fail("");
                    }}
                  />
                </label>
                <label>
                  دقیقه
                  <input
                    name="minutes"
                    inputMode="numeric"
                    maxLength={2}
                    placeholder="۰"
                    value={mins}
                    onChange={(e) => {
                      setMins(normalize(e.target.value));
                      fail("");
                    }}
                  />
                </label>
              </div>
              {problem("hours")}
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
          </div>
        )}
        {step === 2 && (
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
        {step === 3 && (
          <>
            <div className="profileReview">
              <b>
                {grade} · {data.goal}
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
                {coaches
                  .filter((c) => !track || c.fields.includes(track))
                  .map((c) => (
                    <option key={c.uid} value={c.uid} disabled={!c.open}>
                      {c.name}
                      {c.open ? "" : " · ظرفیت تکمیل"}
                    </option>
                  ))}
              </select>
              <small>
                انتخابت ثبت می‌شه و مدیر با توجه به ظرفیت، مشاور نهایی رو تعیین
                می‌کنه. اگر مشاوری نباشه، می‌تونی منتظر بمونی یا انصراف بدی.
              </small>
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
        {kept && !error && (
          <small role="status">پیش‌نویس در همین مرورگر نگه داشته شد.</small>
        )}
        <div className="profileActions">
          {step > 0 && (
            <button type="button" disabled={busy} onClick={() => go(step - 1)}>
              <AltArrowRightIcon />
              قبلی
            </button>
          )}
          <button type="submit" className="primary" disabled={busy}>
            {step === 3
              ? busy
                ? "در حال ثبت…"
                : s
                  ? "ذخیره تغییرات"
                  : "ثبت درخواست"
              : "ادامه"}
            {step < 3 && <AltArrowLeftIcon />}
          </button>
        </div>
      </form>
      <Bridge />
      {s && <Requests />}
      <PrivacyPanel />
    </div>
  );
}
