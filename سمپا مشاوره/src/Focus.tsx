import "./studentPanels.css";
import { askUser } from "./Prompt";
import {
  PlayCircleIcon,
  PauseCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { useEffect, useState } from "react";
import { Field, fa } from "./ui";
import { Report } from "./types";
import { countInput, reportBlank } from "./studentReportCounts";
type Clock = { slot: string; started: number; seconds: number };
const empty = { slot: "", started: 0, seconds: 0 };
export function useClock(uid: string) {
  const key = "consult.clock." + uid;
  const [c, set] = useState<Clock>(
    () => JSON.parse(sessionStorage.getItem(key) || "null") || empty,
  );
  const [now, tick] = useState(Date.now);
  useEffect(() => {
    if (c.started) {
      const id = setInterval(() => tick(Date.now()), 1000);
      return () => clearInterval(id);
    }
  }, [c.started]);
  const elapsed =
    c.seconds +
    (c.started ? Math.max(0, Math.floor((now - c.started) / 1000)) : 0);
  function save(next: Clock) {
    tick(Date.now());
    set(next);
    sessionStorage.setItem(key, JSON.stringify(next));
  }
  return {
    slot: c.slot,
    minutes: (slot: string) =>
      c.slot === slot && elapsed
        ? Math.min(1440, Math.ceil(elapsed / 60))
        : undefined,
    reset: (slot: string) => {
      if (c.slot === slot) save(empty);
    },
    control: (slot: string) => (
      <button
        className="startClock"
        aria-pressed={c.slot === slot && !!c.started}
        onClick={async () => {
          if (
            c.slot &&
            c.slot !== slot &&
            !(await askUser(
              "تغییر زمان‌سنج",
              "با شروع این پارت، زمان ثبت‌نشدهٔ پارت قبلی پاک می‌شه.",
              "شروع پارت جدید",
            ))
          )
            return;
          save({
            slot,
            seconds: c.slot === slot ? elapsed : 0,
            started: c.slot === slot && c.started ? 0 : Date.now(),
          });
        }}
      >
        {c.slot === slot && c.started ? (
          <PauseCircleIcon />
        ) : (
          <PlayCircleIcon />
        )}
        {c.slot !== slot
          ? "شروع مطالعه"
          : (c.started ? "توقف" : "ادامه") +
            " • " +
            fa(Math.floor(elapsed / 60)) +
            ":" +
            fa(elapsed % 60).padStart(2, "۰")}
      </button>
    ),
  };
}
export function ReportFields({
  r,
  topic,
  minutes,
}: {
  r?: Report;
  topic: string;
  minutes?: number;
}) {
  const [done, setDone] = useState(r?.done ?? true);
  const [tests, total] = useState(String(r?.tests ?? 0));
  const [correct, right] = useState(String(r?.correct ?? ""));
  const [wrong, miss] = useState(String(r?.wrong ?? ""));
  const testCount = countInput(tests), correctCount = countInput(correct), wrongCount = countInput(wrong);
  const remaining = reportBlank({ tests: testCount, correct: correctCount, wrong: wrongCount });
  const issue = testCount !== undefined && (correctCount ?? 0) + (wrongCount ?? 0) > testCount
    ? "جمع درست و غلط از تعداد تست‌ها بیشتر است." : "";
  return (
    <div className="activityReport">
      {topic && <p>{topic}</p>}
      <div className="reportPair">
        <label>
          زمان واقعی (دقیقه)
          <input
            type="number"
            inputMode="numeric"
            name="minutes"
            min={0}
            max={1440}
            required
            defaultValue={minutes ?? r?.minutes ?? ""}
          />
        </label>
        <label>
          کل تست‌ها
          <input
            type="number"
            inputMode="numeric"
            name="tests"
            aria-invalid={!!issue}
            ref={(input) => {
              input?.setCustomValidity(issue);
            }}
            min={0}
            max={9999}
            required
            value={tests}
            onChange={(e) => total(e.target.value)}
          />
        </label>
      </div>
      {(Number(tests) > 0 || !!correct || !!wrong) && (
        <>
          <div className="reportPair">
            <label>
              درست
              <input
                type="number"
                inputMode="numeric"
                name="correct"
                min={0}
                max={9999}
                value={correct}
                onChange={(e) => right(e.target.value)}
                placeholder="اختیاری"
              />
            </label>
            <label>
              غلط
              <input
                type="number"
                inputMode="numeric"
                name="wrong"
                min={0}
                max={9999}
                value={wrong}
                onChange={(e) => miss(e.target.value)}
                placeholder="اختیاری"
              />
            </label>
          </div>
          {issue ? (
            <small role="alert">{issue}</small>
          ) : (
            <small role="status">
              {remaining !== undefined
                ? fa(remaining) + " تست نزده"
                : correctCount === undefined || wrongCount === undefined
                  ? "برای محاسبهٔ تعداد نزده، هر دو مقدار درست و غلط را وارد کن."
                  : "برای محاسبهٔ تعداد نزده، تعداد کل تست‌ها را وارد کن."}
            </small>
          )}
        </>
      )}
      <fieldset className="completion">
        <legend>وضعیت فعالیت</legend>
        <div>
          {[true, false].map((flag) => (
            <label key={String(flag)}>
              <input
                type="radio"
                name="done"
                value={flag ? "yes" : ""}
                checked={flag === done}
                onChange={() => setDone(flag)}
              />
              {flag ? "کامل شد" : "ناتمام"}
            </label>
          ))}
        </div>
      </fieldset>
      <div hidden={done}>
        <Field
          optional
          label="دلیل ناتمام ماندن"
          value={r?.reason}
          name="reason"
        />
      </div>
      <div className="reportPair">
        {(["focus", "mastery"] as const).map((k) => (
          <label key={k}>
            {k === "focus" ? "تمرکز" : "تسلط"}
            <select name={k} defaultValue={r?.[k] || 0}>
              <option value={0}>بدون ارزیابی</option>
              {["خیلی کم", "کم", "متوسط", "خوب", "عالی"].map((t, i) => (
                <option key={i} value={i + 1}>
                  {t}
                </option>
              ))}
            </select>
          </label>
        ))}
      </div>
      <label>
        یادداشت برای مشاور
        <textarea
          name="note"
          onFocus={(e) =>
            e.currentTarget.scrollIntoView({
              block: "nearest",
              behavior: "instant",
            })
          }
          rows={2}
          defaultValue={r?.note}
          maxLength={2000}
          placeholder="اختیاری"
        />
      </label>
    </div>
  );
}
