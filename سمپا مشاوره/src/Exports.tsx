import { useState } from "react";
import { Plan, scheduleError } from "../plan";
import { calendar } from "../calendar";
import { inform } from "./Prompt";
export const programLink = "https://my.sampanote.ir/?plan=1#/login";
export function Exports({
  p,
  expanded = false,
  downloadsOnly = false,
  inline,
}: {
  p: Plan;
  expanded?: boolean;
  downloadsOnly?: boolean;
  inline?: React.ReactNode;
}) {
  const [busy, set] = useState(false);
  function download(blob: Blob, name: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const choices = (
    <>
      {!downloadsOnly && (
        <p>
          کد روی PDF و لینک فقط برنامهٔ منتشرشدهٔ خود دانش‌آموز را پس از ورود باز
          می‌کند.
        </p>
      )}
      <div className="row">
        {inline}
        {!downloadsOnly && (
          <button
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(programLink);
                inform("لینک برنامه کپی شد");
              } catch (e) {
                inform(programLink);
              }
            }}
          >
            کپی لینک برنامه
          </button>
        )}
        <button
          onClick={() => {
            const issue = scheduleError(p);
            if (issue) return void inform(issue);
            download(
              new Blob([calendar(p)], { type: "text/calendar;charset=utf-8" }),
              "sampa.ics",
            );
          }}
        >
          {downloadsOnly ? "دانلود فایل تقویم (ICS)" : "تقویم Google و Apple · ICS"}
        </button>
        {["عمودی", "موبایل", "کم‌مصرف"].map((t, i) => (
          <button
            key={i}
            disabled={busy}
            onClick={async () => {
              set(true);
              try {
                const { dailyPdf } = await import("./dailyPdf");
                download(await dailyPdf(p, i), "sampa-" + i + ".pdf");
              } catch (e) {
                inform(e instanceof Error ? e.message : "ساخت فایل ممکن نشد");
              } finally {
                set(false);
              }
            }}
          >
            PDF {t}
          </button>
        ))}
      </div>
    </>
  );
  return inline || downloadsOnly ? (
    choices
  ) : (
    <details open={expanded} className="panel">
      <summary>خروجی موبایل، چاپ و تقویم</summary>
      {choices}
    </details>
  );
}
