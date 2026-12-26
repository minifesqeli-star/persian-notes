import { adaptivePlan, requestMinutes } from "../saie/adaptive";
import { useEffect, useMemo, useState, useRef, useId } from "react";
import {
  CalendarDateIcon,
  StarsIcon,
  Tuning2Icon,
  Book2Icon,
} from "@solar-icons/react/bold-duotone";
import { api, fa } from "./ui";
import { serial, type Plan } from "../plan";
import type { PlannerScope } from "../plannerScope";
import type { Student } from "./types";
import type { PersonalContext } from "../personalPlanSuggestion";
import {
  saieProfileSelection,
  type SaieGrade,
  type SaieField,
  type SaieGoal,
  type SaieLevel,
} from "../saieIntegrationProfile";
import {
  buildStrategicPlan,
  strategicTopicsFromPersonalContext,
  type StrategicPlanningInput,
  type StrategicTopic,
} from "../saie/strategicPlanning";
import { enrichSaieTopics } from "../saieKnowledgeContext";
import {
  isSaieContextView,
  type SaieContextView,
} from "../saieIntegrationView";
import "./saieStrategy.css";
export type StrategyDraft = ReturnType<typeof buildStrategicPlan>;
const gradeLabels: Record<SaieGrade, string> = {
  10: "دهم",
  11: "یازدهم",
  12: "دوازدهم",
  graduate: "فارغ‌التحصیل",
};
const fieldLabels: Record<SaieField, string> = {
  experimental: "تجربی",
  math: "ریاضی",
  humanities: "انسانی",
};
/** Coach review only. No save or outbound model request originates here. */
export function SaieStrategy({
  p,
  scope,
  fromDay,
  capacity,
  weekly,
  profile,
  student,
  evidence,
  adaptation,
  pending,
  planningReady = true,
  onGenerate,
}: {
  p: Plan;
  scope: PlannerScope;
  fromDay: number;
  capacity: number;
  weekly: number;
  profile: Student;
  student: string;
  evidence: PersonalContext;
  adaptation?: StrategicPlanningInput["adaptation"];
  pending: boolean;
  planningReady?: boolean;
  onGenerate: (draft: StrategyDraft, input: StrategicPlanningInput) => void;
}) {
  const goalHintId = useId();
  const normalized = useMemo(
    () => saieProfileSelection(profile),
    [profile.grade, profile.level, profile.goal],
  );
  const [brief, setBrief] = useState("");
  const [open, setOpen] = useState(true),
    [goal, setGoal] = useState<SaieGoal | "">(normalized.goal ?? "balanced"),
    [grade, setGrade] = useState<SaieGrade | "">(normalized.grade ?? ""),
    [field, setField] = useState<SaieField | "">(normalized.field ?? ""),
    [level, setLevel] = useState<SaieLevel>(normalized.level),
    [competitive, setCompetitive] = useState(false),
    [customLimit, setLimit] = useState(""),
    [remote, setRemote] = useState<SaieContextView | null>(),
    [attempt, setAttempt] = useState(0),
    [error, setError] = useState(""),
    [manualPhase, setManualPhase] = useState(""),
    [reviewedPrereqs, setReviewedPrereqs] = useState<string[]>([]),
    [manual, setManual] = useState<StrategicTopic[]>([]),
    [entry, setEntry] = useState({
      subject: "",
      topic: "",
      action: "learn" as StrategicTopic["action"],
      minutes: "",
      tests: "",
    });
  const retained = useRef<{ key: string; at: number }>(),
    manualRef = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    retained.current = undefined;
    setBrief("");
    setLimit("");
    setGoal(normalized.goal ?? "balanced");
    setGrade(normalized.grade ?? "");
    setField(normalized.field ?? "");
    setLevel(normalized.level);
    setRemote(undefined);
    setManualPhase("");
    setReviewedPrereqs([]);
  }, [normalized.grade, normalized.field, normalized.level, student]);
  useEffect(() => {
    if (!open) return;
    const key = JSON.stringify([
      student,
      attempt,
      normalized.grade,
      normalized.field,
    ]);
    if (
      remote &&
      retained.current?.key === key &&
      Date.now() - retained.current.at < 120000
    )
      return;
    const controller = new AbortController();
    let active = true;
    setRemote(undefined);
    api("advisor/" + student + "/saie-context", undefined, controller.signal)
      .then((v) => {
        if (active) {
          const valid = isSaieContextView(v);
          setRemote(valid ? v : null);
          if (valid) retained.current = { key, at: Date.now() };
        }
      })
      .catch(() => {
        if (active) setRemote(null);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [open, student, attempt, normalized.grade, normalized.field]);
  const suggested = requestMinutes(brief) ?? (capacity || 60);
  const dailyOverride = customLimit.trim() ? Number(customLimit) : suggested;
  const capValid =
    Number.isInteger(dailyOverride) &&
    dailyOverride > 0 &&
    dailyOverride <= 1440 &&
    (!capacity || dailyOverride <= capacity);
  const selectedMatches =
    grade === normalized.grade && field === normalized.field;
  // The pure motor can still use locally recorded history when the optional
  // contextual read fails. Never reinterpret an unverified calendar as current.
  const scientific = useMemo(
    () =>
      enrichSaieTopics({
        personal: [
          ...strategicTopicsFromPersonalContext(evidence).filter(
            (t) =>
              t.effort ||
              !manual.some(
                (m) => m.subject === t.subject && m.topic === t.topic,
              ),
          ),
          ...manual,
        ],
        knowledge: selectedMatches ? remote?.knowledge : null,
        targetDay: serial(p.startDate) + Math.max(fromDay, scope.day),
      }),
    [
      evidence,
      manual,
      remote,
      selectedMatches,
      p.startDate,
      fromDay,
      scope.day,
    ],
  );
  const topics = scientific.topics;
  const missingEffort = topics.filter((t) => !t.effort).slice(0, 10);
  function enterEffort(t: StrategicTopic) {
    setEntry({
      subject: t.subject,
      topic: t.topic,
      action: t.action,
      minutes: "",
      tests: "",
    });
    const d = manualRef.current;
    if (d) {
      d.open = true;
      requestAnimationFrame(() =>
        d
          .querySelector<HTMLInputElement>(
            'input[aria-label="مدت فعالیت راهبردی"]',
          )
          ?.focus(),
      );
    }
  }
  const requiredIds = [...new Set(topics.flatMap((t) => t.required || []))];
  const prerequisiteOptions = selectedMatches
    ? (remote?.knowledge?.topics || [])
        .filter((t) => requiredIds.includes(t.id))
        .slice(0, 10)
    : [];
  const curriculumVersion = remote?.knowledge?.versions.curriculum?.id;
  useEffect(
    () => setReviewedPrereqs([]),
    [curriculumVersion, grade, field, student],
  );
  const phaseOptions =
    selectedMatches && remote?.knowledge?.versions.phases
      ? (remote.knowledge.phaseOptions || []).filter(
          (x) =>
            (!x.profiles || x.profiles.includes(grade + "-" + field)) &&
            !x.startDate &&
            !x.endDate &&
            x.priorityActivityTypes.some((a) =>
              [
                "learn",
                "review",
                "catchup",
                "test",
                "written",
                "diagnostic",
                "timed",
              ].includes(String(a)),
            ),
        )
      : [];
  const relative = phaseOptions.find((x) => x.id === manualPhase);
  const relativeActions =
    relative?.priorityActivityTypes
      ?.filter((x) =>
        [
          "learn",
          "review",
          "catchup",
          "test",
          "written",
          "diagnostic",
          "timed",
        ].includes(String(x)),
      )
      .map((x) => x as StrategicTopic["action"]) || [];
  const selectedPhase =
    relative && remote?.knowledge?.versions.phases && relativeActions.length
      ? {
          id: relative.id,
          source: (
            "انتخاب صریح مشاور · " + relative.sourceIds.join("، ")
          ).slice(0, 240),
          version: remote.knowledge.versions.phases.version,
          priorityActivityTypes: relativeActions,
        }
      : scientific.phase;
  function addManual() {
    const minutes = Number(entry.minutes),
      tests = Number(entry.tests);
    if (
      !entry.subject.trim() ||
      !entry.topic.trim() ||
      !entry.minutes.trim() ||
      !entry.tests.trim() ||
      !Number.isInteger(minutes) ||
      minutes < 1 ||
      minutes > 360 ||
      !Number.isInteger(tests) ||
      tests < 0 ||
      tests > 500 ||
      (entry.action === "written" && tests !== 0) ||
      (["test", "timed"].includes(entry.action) && tests === 0)
    ) {
      setError(
        "درس، مبحث، مدت و تعداد تست متناسب با نوع فعالیت را مشخص کن؛ تمرین تشریحی صفر تست است.",
      );
      return;
    }
    setError("");
    setManual((old) => [
      ...old,
      {
        id: "saie-coach-" + Date.now() + "-" + old.length,
        subject: entry.subject.trim(),
        topic: entry.topic.trim(),
        action: entry.action,
        ...(typeof grade === "number" ? { grade } : {}),
        ...(field ? { field } : {}),
        source: { kind: "coach", ref: "فعالیت و حجم تعیین‌شده توسط مشاور" },
        effort: { minutes, tests, source: "coach" },
      },
    ]);
    setEntry({
      subject: "",
      topic: "",
      action: "learn",
      minutes: "",
      tests: "",
    });
  }
  function generate() {
    setError("");
    if (!planningReady || !goal || !capValid) {
      setError("هدف و محدودیت معتبر را مشخص کن.");
      return;
    }
    try {
      const base: StrategicPlanningInput = {
        plan: p,
        scope,
        fromDay,
        dailyCapacityMinutes: dailyOverride,
        weeklyCapacityHours: weekly,
        profile: {
          grade: grade || null,
          field: field || null,
          level,
          goal,
          competitiveTarget: goal !== "finals" && competitive,
        },
        topics,
        phase: selectedPhase,
        config: scientific.config,
        mastery: prerequisiteOptions
          .filter((t) => reviewedPrereqs.includes(t.id))
          .map((t) => ({
            topicId: t.id,
            source: (
              "تأیید صریح مشاور · " +
              t.title +
              " · " +
              (curriculumVersion || "")
            ).slice(0, 240),
            reviewed: true as const,
          })),
        adaptation,
      };
      const { input, result } = adaptivePlan(base, {
        text: brief,
        weak: (profile.subjects || [])
          .filter(
            (s) =>
              s.weak?.trim() ||
              ["شروع نکرده‌ام", "نیاز به تمرین"].includes(s.rating),
          )
          .map((s) => s.subject),
        examDate: selectedMatches ? scientific.nextExam?.date : undefined,
      });
      if (!result.items.length) {
        setError(
          [
            result.warnings[0],
            result.unplaced[0]?.reason,
            result.warnings.find((w) => w.includes("زمان آزاد")),
          ]
            .filter(Boolean)
            .join(" · "),
        );
        return;
      }
      onGenerate(
        {
          ...result,
          warnings: [
            ...new Set([
              ...result.warnings,
              ...scientific.gaps,
              ...(remote === undefined
                ? [
                    "دادهٔ تکمیلی در زمان تولید هنوز دریافت نشده بود؛ پیشنهاد از شواهد محلی ساخته شد.",
                  ]
                : []),
            ]),
          ],
        },
        input,
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "پیشنهاد راهبردی آماده نشد.");
    }
  }
  return (
    <details
      className="saieStrategy"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <StarsIcon aria-hidden="true" />
        <span>
          <b>برنامه‌ریزی هوشمند</b>
          <small>موتور محلی SAIE</small>
        </span>
        <span className="saieMode">SAIE</span>
      </summary>
      <div className="saieStrategyBody">
        <div className="saieFieldGrid">
          <label>
            پایه
            <select
              aria-label="پایه راهبرد"
              value={grade}
              onChange={(e) =>
                setGrade(
                  e.target.value === "graduate"
                    ? "graduate"
                    : e.target.value
                      ? (Number(e.target.value) as SaieGrade)
                      : "",
                )
              }
            >
              <option value="">تعیین کن</option>
              {Object.entries(gradeLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            رشته
            <select
              aria-label="رشته راهبرد"
              value={field}
              onChange={(e) => setField(e.target.value as SaieField | "")}
            >
              <option value="">تعیین کن</option>
              {Object.entries(fieldLabels).map(([k, v]) => (
                <option key={k} value={k}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label>
            سطح فعلی
            <select
              aria-label="سطح راهبرد"
              value={level}
              onChange={(e) => setLevel(e.target.value as SaieLevel)}
            >
              <option value="unknown">نامشخص</option>
              <option value="weak">نیازمند پایه‌سازی</option>
              <option value="average">متوسط</option>
              <option value="strong">قوی</option>
            </select>
          </label>
          <label>
            هدف این پیشنهاد
            <select
              aria-label="هدف راهبرد"
              value={goal}
              onChange={(e) => setGoal(e.target.value as SaieGoal | "")}
            >
              <option value="">تعیین کن</option>
              <option value="konkur">کنکور</option>
              <option value="finals">امتحانات نهایی</option>
              <option value="balanced">هردو</option>
            </select>
          </label>
        </div>
        {!selectedMatches && grade && field && (
          <small className="assistantHistoryNote">
            پایه یا رشته فقط برای این پیشنهاد انتخاب شده؛ پرونده تغییر نمی‌کند.
          </small>
        )}
        <label className="saieCheck">
          <input
            type="checkbox"
            checked={competitive && goal !== "finals"}
            disabled={!goal || goal === "finals"}
            onChange={(e) => setCompetitive(e.target.checked)}
          />
          <span>هدف رقابتی بالاتر</span>
        </label>
        <div className="saieCapacityRow">
          <label>
            <span>
              <Tuning2Icon aria-hidden="true" />
              سقف روزانهٔ پیشنهاد (دقیقه)
            </span>
            <input
              type="number"
              inputMode="numeric"
              aria-label="سقف روزانه راهبرد"
              min={1}
              max={capacity || 1440}
              value={customLimit}

              placeholder={String(suggested)}
              onChange={(e) => setLimit(e.target.value)}
            />
          </label>
        </div>
        {!capValid && (
          <small role="alert">سقف را از ظرفیت ثبت‌شده بالاتر نبر.</small>
        )}
        <label>
          درخواست مشاور
          <textarea
            rows={2}
            maxLength={400}
            value={brief}
            onChange={(e) => setBrief(e.target.value)}
            placeholder="فقط زیست و شیمی، مرور تا سه‌شنبه، روزی ۶۰ دقیقه"
          />
        </label>
        <small aria-live="polite">
          سقف روزانه {fa(dailyOverride)} دقیقه
          {!capacity && !customLimit && !requestMinutes(brief)
            ? " (تخمینی)"
            : ""}{" "}
          ·{" "}
          {!grade || !field
            ? "تمرین عمومی تا انتخاب پایه و رشته"
            : "پیشنهاد از پرونده و بانک تمرین"}
        </small>
        {!goal && (
          <small id={goalHintId} className="saieGoalHint">
            برای ساخت پیشنهاد، هدف را انتخاب کن.
          </small>
        )}
        {error && (
          <p role="alert" className="assistantNotice">
            {error}
          </p>
        )}
        <button
          type="button"

          className="primary saieGenerate"
          aria-describedby={!goal ? goalHintId : undefined}
          disabled={pending || !goal || !capValid || !planningReady}
          onClick={generate}
        >
          ساخت پیش‌نویس هوشمند
        </button>
        <small className="assistantHistoryNote">
          پیش‌نمایش قابل رد و ویرایش؛ بدون انتشار و تغییر پرونده.
        </small>
        <div className="saieSourceRow">
          <Book2Icon aria-hidden="true" />
          <span>
            <b>شواهد برنامه</b>
            <small>
              {fa(evidence.reported)} گزارش ثبت‌شده · {fa(evidence.unfinished)}{" "}
              ناتمام قطعی · {fa(topics.length)} موضوع قابل بررسی
            </small>
          </span>
        </div>
        {phaseOptions.length > 0 && (
          <label className="saiePhaseSelect">
            فاز مطالعاتی این پیشنهاد
            <select
              aria-label="فاز راهبردی"
              value={manualPhase}
              onChange={(e) => setManualPhase(e.target.value)}
            >
              <option value="">
                {scientific.phaseTitle ? "فاز تأییدشدهٔ جاری" : "بدون فاز قطعی"}
              </option>
              {phaseOptions.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.titleFa}
                </option>
              ))}
            </select>
          </label>
        )}
        {relative && selectedMatches && (
          <small className="assistantHistoryNote">
            فاز را مشاور برای این پیش‌نویس انتخاب کرده؛ تاریخ قطعی آزمون از آن
            استنباط نمی‌شود.
          </small>
        )}
        {prerequisiteOptions.length > 0 && (
          <details className="saiePrereqs">
            <summary>بازبینی پیش‌نیازها ({fa(requiredIds.length)})</summary>
            <small>فقط تسلطی را تأیید کن که واقعاً بررسی کرده‌ای.</small>
            {prerequisiteOptions.map((t) => (
              <label key={t.id} className="saieCheck">
                <input
                  type="checkbox"
                  checked={reviewedPrereqs.includes(t.id)}
                  onChange={(e) =>
                    setReviewedPrereqs((old) =>
                      e.target.checked
                        ? [...old, t.id]
                        : old.filter((id) => id !== t.id),
                    )
                  }
                />
                <span>
                  {t.subject} · {t.title}
                </span>
              </label>
            ))}
            {requiredIds.length > prerequisiteOptions.length && (
              <small>
                سایر پیش‌نیازها تأیید نشده‌اند؛ موتور آن‌ها را حدس نمی‌زند.
              </small>
            )}
          </details>
        )}

        {missingEffort.length > 0 && (
          <details className="saiePrereqs">
            <summary>
              فعالیت‌های نیازمند تعیین حجم ({fa(missingEffort.length)})
            </summary>
            {missingEffort.map((t) => (
              <div className="saieManualItem" key={t.id}>
                <span>
                  <b>
                    {t.subject} · {t.topic}
                  </b>
                  <small>حجم معتبر ثبت نشده</small>
                </span>
                <button
                  type="button"
                  disabled={manual.length >= 5}
                  onClick={() => enterEffort(t)}
                >
                  تعیین حجم
                </button>
              </div>
            ))}
          </details>
        )}
        <details className="saieManual" ref={manualRef}>
          <summary>
            فعالیت با تصمیم مشاور{" "}
            {manual.length > 0 ? "(" + fa(manual.length) + ")" : ""}
          </summary>
          {manual.map((t, i) => (
            <div className="saieManualItem" key={t.id}>
              <span>
                <b>
                  {t.subject} · {t.topic}
                </b>
                <small>
                  {fa(t.effort!.minutes)} دقیقه · {fa(t.effort!.tests)} تست
                </small>
              </span>
              <button
                type="button"
                aria-label={"حذف فعالیت راهبردی " + fa(i + 1)}
                onClick={() =>
                  setManual((old) => old.filter((v) => v.id !== t.id))
                }
              >
                حذف
              </button>
            </div>
          ))}
          {manual.length < 5 && (
            <div className="saieManualFields">
              <label>
                درس
                <input
                  aria-label="درس راهبردی"
                  placeholder="نام درس"
                  value={entry.subject}
                  maxLength={120}
                  onChange={(e) =>
                    setEntry({ ...entry, subject: e.target.value })
                  }
                />
              </label>
              <label>
                مبحث
                <input
                  aria-label="مبحث راهبردی"
                  placeholder="مبحث مطالعه"
                  value={entry.topic}
                  maxLength={300}
                  onChange={(e) =>
                    setEntry({ ...entry, topic: e.target.value })
                  }
                />
              </label>
              <label>
                نوع فعالیت
                <select
                  aria-label="نوع فعالیت راهبردی"
                  value={entry.action}
                  onChange={(e) =>
                    setEntry({
                      ...entry,
                      action: e.target.value as StrategicTopic["action"],
                    })
                  }
                >
                  <option value="learn">یادگیری</option>
                  <option value="review">مرور</option>
                  <option value="catchup">جبران</option>
                  <option value="test">تست</option>
                  <option value="written">تشریحی</option>
                  <option value="diagnostic">بررسی اولیه</option>
                  <option value="timed">تمرین زمان‌دار</option>
                </select>
              </label>
              <div className="saieFieldGrid">
                <label>
                  مدت (دقیقه)
                  <input
                    aria-label="مدت فعالیت راهبردی"
                    type="number"
                    min={1}
                    max={360}
                    placeholder="مدت"
                    value={entry.minutes}
                    onChange={(e) =>
                      setEntry({ ...entry, minutes: e.target.value })
                    }
                  />
                </label>
                <label>
                  تعداد تست
                  <input
                    aria-label="تست فعالیت راهبردی"
                    type="number"
                    min={0}
                    max={500}
                    placeholder="تعیین کن"
                    value={entry.tests}
                    onChange={(e) =>
                      setEntry({ ...entry, tests: e.target.value })
                    }
                  />
                </label>
              </div>
              <button type="button" onClick={addManual}>
                افزودن فعالیت به پیشنهاد
              </button>
            </div>
          )}
        </details>

        <div className="saieSourceRow">
          <CalendarDateIcon aria-hidden="true" />
          <span>
            <b>سال و تقویم آموزشی</b>
            <small>
              {remote?.calendar?.academicYear
                ? remote.calendar.academicYear.replace(
                    /\d/g,
                    (d) => "۰۱۲۳۴۵۶۷۸۹"[+d],
                  ) +
                  (remote.knowledge?.versions.calendar
                    ? ""
                    : " · تقویم تأییدشده موجود نیست")
                : remote === undefined
                  ? "در حال بررسی"
                  : "در دسترس نیست"}
            </small>
          </span>
        </div>
        {!relative && scientific.phaseTitle && selectedMatches && (
          <div className="saieSourceRow">
            <CalendarDateIcon aria-hidden="true" />
            <span>
              <b>فاز جاری</b>
              <small>{scientific.phaseTitle}</small>
            </span>
          </div>
        )}
        {scientific.nextExam && selectedMatches && (
          <small className="assistantHistoryNote">
            آزمون تأییدشده: {scientific.nextExam.provider} ·{" "}
            <bdi>
              {scientific.nextExam.jalaliDate ||
                new Intl.DateTimeFormat("fa-IR", {
                  calendar: "persian",
                  dateStyle: "short",
                  timeZone: "Asia/Tehran",
                }).format(new Date(scientific.nextExam.date + "T12:00:00Z"))}
            </bdi>
          </small>
        )}
        {remote === null && (
          <div className="saieInlineStatus" role="status">
            <span>داده تکمیلی سرور در دسترس نیست؛ موتور محلی آماده است.</span>
            <button type="button" onClick={() => setAttempt((x) => x + 1)}>
              تلاش دوباره
            </button>
          </div>
        )}
        {remote && (
          <details className="saieGaps">
            <summary>شناخت پرونده و شواهد</summary>
            <div className="saieProfileFacts">
              <span>سقف هفتگی ثبت‌شده</span>
              <b>
                {remote.profile.capacity.weeklyUpperBoundMinutes === null
                  ? "نامشخص"
                  : fa(remote.profile.capacity.weeklyUpperBoundMinutes) +
                    " دقیقه"}
              </b>
              <span>پوشش گزارش</span>
              <b>
                {remote.profile.history.totals.reportCoveragePct === null
                  ? "ناقص"
                  : fa(remote.profile.history.totals.reportCoveragePct) + "٪"}
              </b>
              <span>تکمیل فعالیت‌های گزارش‌شده</span>
              <b>
                {remote.profile.history.totals.completionAmongReportedPct ===
                null
                  ? "نامشخص"
                  : fa(
                      remote.profile.history.totals.completionAmongReportedPct,
                    ) + "٪"}
              </b>
            </div>
            {remote.profile.subjects.length > 0 && (
              <div className="saieProfileSubjects">
                {remote.profile.subjects.map((x, i) => (
                  <div key={i}>
                    <b>{x.subject}</b>
                    <small>
                      {x.rating || "سطح ثبت نشده"}
                      {x.weakNotePresent ? " · نقطه ضعف ثبت‌شده" : ""}
                      {x.strongNotePresent ? " · نقطه قوت ثبت‌شده" : ""}
                    </small>
                  </div>
                ))}
              </div>
            )}
            {remote.latestExam?.status === "ready" && (
              <small className="assistantHistoryNote">
                طبق کارنامهٔ اخیر: {fa(remote.latestExam.score.wrong)} غلط ·{" "}
                {fa(remote.latestExam.score.blank)} نزده ·{" "}
                {fa(remote.latestExam.actions.length)} اقدام قابل بازبینی
              </small>
            )}
          </details>
        )}
        {remote && (
          <details className="saieGaps">
            <summary>منابع و محدودیت داده</summary>
            <button
              className="saieRefresh"
              type="button"
              onClick={() => setAttempt((x) => x + 1)}
            >
              بازخوانی منابع
            </button>
            {selectedMatches && remote.knowledge && (
              <ul>
                {Object.entries(remote.knowledge.versions)
                  .filter(([, v]) => !!v)
                  .map(([k, v]) => (
                    <li key={k}>
                      {(
                        {
                          curriculum: "کتاب‌ها",
                          calendar: "تقویم",
                          phases: "فازها",
                          evidence: "شواهد علمی",
                          rules: "قواعد",
                          coverage: "پوشش",
                        } as Record<string, string>
                      )[k] || k}
                      : <bdi>{v?.version}</bdi>
                    </li>
                  ))}
                {Array.isArray(remote.knowledge.bundledDrafts) &&
                  remote.knowledge.bundledDrafts.length > 0 && (
                    <li>
                      {fa(remote.knowledge.bundledDrafts.length)} نسخهٔ پژوهشی در
                      انتظار بازبینی؛ در تصمیم اعمال نشده.
                    </li>
                  )}
              </ul>
            )}
            <ul>
              {[
                ...new Set([
                  ...(remote.limitations || []),
                  ...(selectedMatches ? remote.knowledge?.gaps || [] : []),
                  ...scientific.gaps,
                ]),
              ].map((x, i) => (
                <li key={i}>{x}</li>
              ))}
            </ul>
          </details>
        )}
      </div>
    </details>
  );
}
