import { askUser } from "./Prompt";
import {
  PlayCircleIcon,
  PauseCircleIcon,
} from "@solar-icons/react/bold-duotone";
import { useEffect, useState } from "react";
import { Field, fa } from "./ui";
import { Report } from "./types";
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
export function ReportFields({ r }: { r?: Report }) {
  return (
    <>
      <div className="pair">
        <Field
          type="number"
          label="درست"
          name="correct"
          value={r?.correct ?? ""}
          optional
        />
        <Field
          type="number"
          label="غلط"
          name="wrong"
          value={r?.wrong ?? ""}
          optional
        />
      </div>
      <small>اگر درست و غلط را وارد کنی، باقی تست‌ها نزده حساب می‌شوند.</small>
      <div className="pair">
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
      <Field
        optional
        label="اگر ناتمام ماند، دلیلش چه بود؟"
        value={r?.reason}
        name="reason"
      />
    </>
  );
}
