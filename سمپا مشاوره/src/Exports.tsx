import "./plannerEvidenceInteriors.css";
import { useState } from "react";
import { Plan, scheduleError, dayString } from "../plan";
import { calendar } from "../calendar";
import { inform } from "./Prompt";
export const programLink = "https://sampastudy.ir/?plan=1#/login";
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
    <section className="ptei ptei-exports">
      {!downloadsOnly && (
        <p>
          کد روی PDF و لینک فقط برنامهٔ منتشرشدهٔ خود دانش‌آموز را پس از ورود باز
          می‌کند.
        </p>
      )}
      <div className="ptei-exportGrid">
        {inline}
        {!downloadsOnly && (
          <button className="ptei-export ptei-link" 
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(programLink);
                inform("لینک برنامه کپی شد");
              } catch (e) {
                inform(programLink);
              }
            }}
          >
            <span className="ptei-format">URL</span><span><b>کپی لینک برنامه</b><small>فقط برنامهٔ منتشرشده</small></span>
          </button>
        )}
        <button className="ptei-export" 
          onClick={() => {
            const issue = scheduleError(p);
            if (issue) return void inform(issue);
            download(
              new Blob([calendar(p)], { type: "text/calendar;charset=utf-8" }),
              "sampa.ics",
            );
          }}
        >
          <span className="ptei-format">ICS</span><span><b>{downloadsOnly ? "دانلود فایل تقویم (ICS)" : "تقویم Google و Apple · ICS"}</b><small>افزودن به تقویم</small></span>
        </button>
        {["عمودی", "موبایل", "کم‌مصرف"].map((t, i) => (
          <button
            className="ptei-export"
            key={i}
            disabled={busy}
            onClick={async () => {
              set(true);
              try {
                const { dailyPdf } = await import("./dailyPdf");
                download(await dailyPdf(p, i), ("سمپا-" + (p.meta.student || "برنامه") + "-" + dayString(p.startDate) + "-" + t + ".pdf").replace(/[/\\:*?"<>|]/g, "-"));
              } catch (e) {
                inform(e instanceof Error ? e.message : "ساخت فایل ممکن نشد");
              } finally {
                set(false);
              }
            }}
          >
            <span className={"ptei-format ptei-paper ptei-paper-"+i} aria-hidden="true"><i/><i/><i/></span><span><b>PDF {t}</b><small>{["A4 خوانا · صفحه‌بندی خودکار","صفحه باریک و متن درشت","سیاه‌وسفید · A4 چاپ"][i]}</small></span>
          </button>
        ))}
      </div>
      {busy&&<p role="status">در حال ساخت فایل PDF…</p>}
    </section>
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
