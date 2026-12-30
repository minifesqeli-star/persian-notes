import "./plannerEvidenceInteriors.css";
import { useEffect,useState } from "react";
import { DownloadIcon,CalendarDateIcon,LinkIcon,CopyIcon,FileTextIcon,AltArrowLeftIcon } from "@solar-icons/react/bold-duotone";
import { Plan, scheduleError, dayString } from "../plan";
import { calendar } from "../calendar";
import { inform } from "./Prompt";
import {planPdfFilename} from "./pdfFilename";
import {Modal} from "./ui";
// Plan delivery/export layout only. The shared app-wide phone breakpoint stays unchanged.
export function usePlanCompactLayout(){
 const query="(max-width: 767px), (pointer: coarse) and (max-width: 980px) and (max-height: 480px)";
 const [compact,set]=useState(()=>typeof window!=="undefined"&&matchMedia(query).matches);
 useEffect(()=>{const media=matchMedia(query),sync=()=>set(media.matches);media.addEventListener("change",sync);sync();return()=>media.removeEventListener("change",sync)},[]);
 return compact;
}
export function PlanFormatPicker({p,copyLink=false}:{p:Plan;copyLink?:boolean}){
 const [open,show]=useState(false);
 return <><button type="button" className="sp-action planFormatTrigger" aria-haspopup="dialog" onClick={()=>show(true)}><FileTextIcon aria-hidden="true"/><span>فرمت‌های دیگر</span><AltArrowLeftIcon aria-hidden="true"/></button>{open&&<Modal title="فرمت دریافت" close={()=>show(false)}><div className="sp-sheet sp-formats"><Exports p={p} downloadsOnly={!copyLink} compact/></div></Modal>}</>;
}
export const programLink = "https://sampastudy.ir/app/login/?plan=1";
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
  const [busy, set] = useState(false),[error,fail]=useState(""),[copied,copy]=useState("");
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
  const copyControl = !downloadsOnly && (
          <button className="ptei-export ptei-link" 
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(programLink);
                compact?copy("لینک برنامه کپی شد"):inform("لینک برنامه کپی شد");
              } catch (e) {
                compact?copy(programLink):inform(programLink);
              }
            }}
          >
            <span className="ptei-format">{compact?<LinkIcon/>:"URL"}</span><span><b>{compact?"کپی لینک برنامهٔ جاری":"کپی لینک برنامه"}</b>{!compact&&<small>فقط برنامهٔ منتشرشده</small>}</span>{compact&&<CopyIcon aria-hidden="true"/>}
          </button>
        );
  const choices = (
    <section className="ptei ptei-exports">
      {!compact&&!downloadsOnly && (
        <p>
          لینک، برنامهٔ منتشرشدهٔ دانش‌آموز را پس از ورود باز می‌کند.
        </p>
      )}
      <div className="ptei-exportGrid">
        {inline}
        {!compact&&copyControl}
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
        {compact&&copyControl}
      </div>
      {copied&&<p className="sp-copy-result" role="status">{copied===programLink?<a href={programLink} dir="ltr">{programLink}</a>:copied}</p>}{error&&<p role="alert">{error}</p>}{busy&&<p role="status">در حال ساخت فایل PDF…</p>}
    </section>
  );
  return compact || inline || downloadsOnly ? (
    choices
  ) : (
    <details open={expanded} className="panel">
      <summary>خروجی موبایل، چاپ و تقویم</summary>
      {choices}
    </details>
  );
}
