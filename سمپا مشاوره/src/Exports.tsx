import "./plannerEvidenceInteriors.css";
import { useState } from "react";
import { DownloadIcon,CalendarDateIcon } from "@solar-icons/react/bold-duotone";
import { Plan, scheduleError, dayString } from "../plan";
import { calendar } from "../calendar";
import { inform } from "./Prompt";
import {planPdfFilename} from "./pdfFilename";
export const programLink = "https://sampastudy.ir/?plan=1#/login";
export function Exports({
  p,
  expanded = false,
  downloadsOnly = false,
  inline,
  compact,
}: {
  p: Plan;
  expanded?: boolean;
  downloadsOnly?: boolean;
  inline?: React.ReactNode;
  compact?:boolean;
}) {
  const [busy, set] = useState(false),[error,fail]=useState("");
  function download(blob: Blob, name: string) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }
  const ics = (<button className="ptei-export" disabled={compact&&busy}
          onClick={() => {
            const issue = scheduleError(p);
            if (issue) return void(compact?fail(issue):inform(issue));
            if(compact)fail("");
            download(
              new Blob([calendar(p)], { type: "text/calendar;charset=utf-8" }),
              "sampa.ics",
            );
          }}
        >
          <span className="ptei-format">{compact?<CalendarDateIcon/>:"ICS"}</span><span><b>{compact?"افزودن به تقویم":downloadsOnly ? "دانلود فایل تقویم (ICS)" : "تقویم Google و Apple · ICS"}</b><small>{compact?"فایل ICS":"افزودن به تقویم"}</small></span>{compact&&<DownloadIcon/>}
        </button>);
  const choices = (
    <section className="ptei ptei-exports">
      {!downloadsOnly && (
        <p>
          لینک، برنامهٔ منتشرشدهٔ دانش‌آموز را پس از ورود باز می‌کند.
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
        {!compact&&ics}
        {["عمودی", "موبایل", "کم‌مصرف", "افقی"].map((t, i) => (
          <button
            className="ptei-export"
            key={i}
            disabled={busy}
            onClick={async () => {
              set(true);if(compact)fail("");
              try {
                const { dailyPdf } = await import("./dailyPdf");
                download(await dailyPdf(p, i), planPdfFilename(p.meta.student,dayString(p.startDate),t));
              } catch (e) {
                const message=e instanceof Error?e.message:"ساخت فایل ممکن نشد";compact?fail(message):inform(message);
              } finally {
                set(false);
              }
            }}
          >
            <span className={"ptei-format ptei-paper ptei-paper-"+i} aria-hidden="true"><i/><i/><i/></span><span><b>{compact?t:"PDF "+t}</b><small>{(compact?["A4 · PDF","PDF · صفحهٔ گوشی","PDF · سیاه‌وسفید","A4 · PDF"]:["A4 عمودی","مناسب گوشی","چاپ سیاه‌وسفید","A4 افقی"])[i]}</small></span>{compact&&<DownloadIcon/>}
          </button>
        ))}
        {compact&&ics}
      </div>
      {error&&<p role="alert">{error}</p>}{busy&&<p role="status">در حال ساخت فایل PDF…</p>}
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
