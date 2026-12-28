import { PlannerDrawer } from "./PlannerDrawer";
import "./examStudent.css";
import "./adminLibrary.css";
import "./coachExamEvidence.css";
import { normalize } from "./adminData";
import { TaskPage } from "./Navigation";
import { askUser } from "./Prompt";
import {
  Book2Icon,
  ChartSquareIcon,
  ChatSquareIcon,
  Tuning2Icon,
  StarsIcon,
  ClipboardCheckIcon,
  DocumentTextIcon,
} from "@solar-icons/react/bold-duotone";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import {createLatestRequestGate} from "../latestRequestGate";
import { api, fa, Field, Form, token } from "./ui";
import { Context } from "./types";
import { Question, Result, sheet } from "../academic";
import { analyzeExamEvidence, netPercent, type EvidenceTopic } from "../examEvidence";
import { examReviewDraft } from "../examReviewDraft";
import { CoachExamAnalysis } from "./CoachExamAnalysis";
const ExamMetadataImport=lazy(()=>import("./ExamMetadataImport").then(m=>({default:m.ExamMetadataImport})));
import type {ExamPlanHandoff} from "../examPlanHandoff";
import { PLAN_NAMES } from "../planIdentity";
import { EXAM_SOURCES, EXAM_DIFFICULTIES, EXTERNAL_SCORE_RULE, previewExternalAnswers } from "../externalExamInput";
type Resource = {
  title: string;
  kind: string;
  body: string;
  date: string;
  _id: string;
  publicationState?: "draft" | "published";
  hidden?: boolean;
};
type DraftPreview = Resource & { items?: Question[]; source?: string; edition?: string; pages?: string };
type Scores = {
  results: Result[];
  files: { at: string; _id: string }[];
  level: number;
};
type Review = { items: Question[]; answers: number[] };
export function Library({
  admin = false,
  start,
}: {
  admin?: boolean;
  start?: (r: Resource) => void;
}) {
  const [entries, set] = useState<Resource[]>([]),
    [error, fail] = useState(""),
    [mode, pick] = useState("منبع"),
    [preview, setPreview] = useState<DraftPreview>(),
    [loading, setLoading] = useState(true),
    [create,setCreate]=useState(false),[query,searchLibrary]=useState(""),[kindFilter,setKindFilter]=useState(""),[stateFilter,setStateFilter]=useState(""),[libraryFilters,setLibraryFilters]=useState(false);
  const previewRef=useRef<HTMLElement>(null);
  const load = async () => {
    setLoading(true);
    fail("");
    try { set(await api(admin ? "admin/library" : "catalog")); }
    catch (e) { fail((e as Error).message); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void load();
  }, [admin]);
  useEffect(()=>{if(preview){previewRef.current?.focus({preventScroll:true});previewRef.current?.scrollIntoView({block:"start"});}},[preview?._id]);
  const stateOf=(r:Resource)=>r.hidden?"بایگانی":r.publicationState==="draft"?"پیش‌نویس":r.publicationState==="published"?"منتشرشده":"نیازمند بازبینی حقوق";
  const normalized=(v:string)=>v.trim().toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c]/g,"");
  const visible=admin?entries.filter(r=>(!kindFilter||r.kind===kindFilter)&&(!stateFilter||stateOf(r)===stateFilter)&&normalized([r.title,r.kind,r.date].join(" ")).includes(normalized(query))):entries;
  const Container=admin?"section":"details";
  return (
    <Container className={"panel"+(admin?" adminLibrary":"")}>
      {admin?<div className="adminLibraryHeading"><div><h2>منابع و بانک آزمون</h2><small>{fa(entries.length)} محتوا</small></div><button type="button" className="primary" aria-expanded={create} onClick={()=>setCreate(v=>!v)}>{create?"بستن فرم":"افزودن پیش‌نویس"}</button></div>:<summary><Book2Icon /> منابع، بودجه‌بندی و بانک آزمون</summary>}
      {admin && create && (
        <Form
          label="ذخیره پیش‌نویس"
          save={async (v, f) => {
            const items =
              mode === "آزمون" ? sheet.parse(JSON.parse(v.items)) : undefined;
            await api("admin/library", {
              ...Object.fromEntries(
                Object.entries(v).filter(
                  ([k, t]) => t || k === "date" || k === "body",
                ),
              ),
              kind: mode,
              items,
            });
            await load();
            f.reset();
            pick("منبع");
            setCreate(false);
          }}
        >
          <label>
            نوع
            <select value={mode} onChange={(e) => pick(e.target.value)}>
              {["منبع", "بودجه‌بندی", "آزمون"].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          {mode !== "آزمون" && (
            <small>
              برای برنامه‌ساز، عنوان را به صورت «درس | پایه | فصل» و هر مبحث را
              در یک خط جدا وارد کن.
            </small>
          )}
          <Field name="title" label="عنوان" placeholder="عنوان محتوا" />
          {mode !== "آزمون" && (
            <details>
              <summary>مشخصات مشترک مباحث</summary>
              {Object.entries({
                source: "کتاب",
                edition: "سال چاپ",
                pages: "صفحات",
                duration: "دقیقه هر مبحث",
                difficulty: "سطح",
                prerequisite: "پیش‌نیاز",
              }).map(([k, t]) => (
                <Field optional key={k} name={k} label={t} />
              ))}
            </details>
          )}
          <Field name="date" label="تاریخ شمسی" placeholder="۱۴۰۵/۱۰/۰۱" optional max={40} />
          <Field name="body" label="توضیحات و سرفصل‌ها" type="area" optional />
          {mode === "آزمون" && (
            <label>
              سؤالات دارای مجوز، آرایه JSON
              <textarea
                required
                name="items"
                dir="ltr"
                placeholder={
                  '[{"prompt":"...","options":["الف","ب","ج","د"],"subject":"زیست","topic":"ژنتیک","difficulty":"متوسط","answer":2,"explanation":"..."}]'
                }
              />
            </label>
          )}
        </Form>
      )}
      {admin&&<><div className="adminLibraryToolbar"><input type="search" aria-label="جست‌وجوی منابع" placeholder="جست‌وجو…" value={query} onChange={e=>searchLibrary(e.target.value)}/><button type="button" aria-label="فیلترهای منابع" aria-expanded={libraryFilters} title="فیلترها" onClick={()=>setLibraryFilters(v=>!v)}><Tuning2Icon aria-hidden="true"/></button></div><div className="adminLibraryFilters" hidden={!libraryFilters}><select aria-label="نوع محتوا" value={kindFilter} onChange={e=>setKindFilter(e.target.value)}><option value="">همه انواع</option>{["منبع","بودجه‌بندی","آزمون"].map(k=><option key={k}>{k}</option>)}</select><select aria-label="وضعیت محتوا" value={stateFilter} onChange={e=>setStateFilter(e.target.value)}><option value="">همه وضعیت‌ها</option>{["پیش‌نویس","منتشرشده","بایگانی","نیازمند بازبینی حقوق"].map(k=><option key={k}>{k}</option>)}</select></div><div className="adminLibraryResult"><small>{fa(visible.length)} نتیجه</small>{(query||kindFilter||stateFilter)&&<button type="button" onClick={()=>{searchLibrary("");setKindFilter("");setStateFilter("");}}>پاک کردن فیلترها</button>}</div></>}
      {loading && <p role="status">در حال دریافت فهرست منابع…</p>}
      {error && <p role="alert">{error} <button type="button" onClick={load}>تلاش مجدد</button></p>}
      {!loading && !error && !entries.length && <p>هنوز محتوایی {admin ? "ثبت" : "منتشر"} نشده.</p>}
      {admin&&!loading&&!error&&entries.length>0&&!visible.length&&<p role="status">محتوایی با این فیلتر پیدا نشد.</p>}
      {visible.map((r) => (
        <details key={r._id} className={admin?"adminLibraryEntry":undefined}>
          {admin?<summary><span><b>{r.title}</b><small>{r.kind}{r.date?" · "+r.date:""}</small></span><small className="adminLibraryState" data-state={r.hidden?"archived":r.publicationState||"review"}>{stateOf(r)}</small></summary>:<summary>{r.kind} • {r.title} {r.date}</summary>}
          <p>{r.body}</p>
          {admin ? (
            <>
              {!r.hidden && r.publicationState === "draft" && (
                <button type="button" onClick={async () => {
                  fail("");
                  try { setPreview(await api("admin/library/draft/" + r._id)); }
                  catch (e) { fail((e as Error).message); }
                }}>پیش‌نمایش و بازبینی پیش‌نویس</button>
              )}
              {!r.hidden && <button type="button" onClick={async () => {
                if(!await askUser("بایگانی محتوا","این محتوا از فهرست قابل استفاده خارج می‌شود.","بایگانی"))return;
                try {
                  await api("admin/library/archive", { key: r._id });
                  if (preview?._id === r._id) setPreview(undefined);
                  await load();
                } catch (e) { fail((e as Error).message); }
              }}>بایگانی</button>}
            </>
          ) : (
            start &&
            r.kind === "آزمون" && (
              <button onClick={() => start(r)}>شروع آزمون جامع</button>
            )
          )}
        </details>
      ))}
      {admin && preview && (
        <section className="panel stack adminLibraryPreview" ref={previewRef} tabIndex={-1} aria-label="بازبینی پیش‌نویس">
          <div className="row split"><h3>{preview.title}</h3><button type="button" onClick={() => setPreview(undefined)}>بستن</button></div>
          <p>{preview.body}</p>
          {preview.source && <small>{preview.source} • {preview.edition} • {preview.pages}</small>}
          {preview.items?.map((q, i) => (
            <details key={i}><summary>{fa(i + 1)}. {q.prompt}</summary><ol>{q.options.map((option, j) => <li key={j}>{option}</li>)}</ol><p>پاسخ: {fa(q.answer)} • {q.explanation}</p></details>
          ))}
          <Form label="تأیید و انتشار" key={preview._id} save={async (v) => {
            await api("admin/library/publish", {
              key: preview._id, rightsKind: v.rightsKind,
              rightsReference: v.rightsReference, educationalReview: v.educationalReview,
              confirmed: v.confirmed === "on",
            });
            setPreview(undefined);
            await load();
          }}>
            <label>مبنای حق استفاده<select name="rightsKind" required><option value="">انتخاب کنید</option><option value="original">محتوای تألیفی و دارای حق انتشار</option><option value="written-permission">اجازه کتبی صاحب اثر</option></select></label>
            <Field name="rightsReference" label="مرجع داخلی مدرک حق استفاده (بدون اطلاعات حساس)" />
            <Field name="educationalReview" label="مرجع بازبینی آموزشی" />
            <label className="row"><input type="checkbox" name="confirmed" required /> حق انتشار و صحت آموزشی را بررسی و تأیید کرده‌ام.</label>
          </Form>
        </section>
      )}
    </Container>
  );
}
const evidenceSuggestion: Record<EvidenceTopic["suggestion"], string> = {
  "more-evidence": "برای نتیجه‌گیری، سؤال‌های بیشتری از همین مبحث بررسی شود.",
  "review-errors": "پاسخ سؤال‌های غلط همراه با راه‌حل و دلیل خطا بررسی شود.",
  "practice-unanswered": "سؤال‌های نزده بررسی و تمرین مشابه انتخاب شود.",
  "maintain": "برای حفظ یادگیری، مرور و تمرین متناسب در نظر گرفته شود.",
};
export function ExamEvidencePanel({ results,prepareMessage,selectedResult,onSelect,coach=false,advisor,externalAvailable=false,disabledReason="",onPlan,serviceLevel=0 }: { results: Result[];prepareMessage?:(text:string)=>void;selectedResult?:string;onSelect?:(id:string)=>void;coach?:boolean;advisor?:string;externalAvailable?:boolean;disabledReason?:string;serviceLevel?:number;onPlan?:(v:ExamPlanHandoff)=>void }) {
  const [local,select]=useState<string>(),[focus,filter]=useState<"all"|"review">("all");
  const result=results.find(r=>r._id===(selectedResult ?? local))||results[0];
  if(!result)return null;
  const evidence = analyzeExamEvidence(result);
  const review=examReviewDraft(result);
  if(coach) return (
    <details open className="panel stack examEvidencePanel examEvidenceStudent coachExamEvidence">
      <summary>تحلیل شواهد آزمون <small className="coachAnalysisSummaryHint"> · بازبینی و پیشنهاد</small></summary>
      <label className="coachEvidencePicker">کارنامه<select value={result._id} onChange={event=>{(onSelect ?? select)(event.target.value);filter("all");}}>
        {results.map(r=><option key={r._id} value={r._id}>{r.title} · {r.source||"منبع نامشخص"}{r.examDate?" · "+new Date(r.examDate+"T12:00:00Z").toLocaleDateString("fa-IR"):""}</option>)}
      </select></label>
      {evidence.status==="unavailable" ? <p className="coachEvidenceNotice" role="status">اطلاعات سؤال‌به‌سؤال کامل یا سازگار نیست؛ ابتدا کارنامه را بررسی کن.</p> : <>
        <small className="coachEvidenceMethod">محاسبه محلی · نمره منفی یک‌سوم · بدون تشخیص قطعی علت خطا</small>
        <h4>جمع‌بندی درس‌ها</h4>
        <div className="coachEvidenceSubjects">
          {evidence.subjects.map(row=>{
            const percent=netPercent(row);
            return <div key={row.subject} className="coachEvidenceSubject">
              <div className="coachEvidenceSubjectHead"><strong>{row.subject}</strong><b>{percent===null?"—":fa(percent)+"٪"}</b></div>
              <div className="coachEvidenceBar" aria-hidden="true">
                {row.correct>0&&<i data-tone="correct" style={{flex:row.correct}}/>}
                {row.wrong>0&&<i data-tone="wrong" style={{flex:row.wrong}}/>}
                {row.blank>0&&<i data-tone="blank" style={{flex:row.blank}}/>}
              </div>
              <dl className="coachEvidenceCounts"><div><dt>درست</dt><dd>{fa(row.correct)}</dd></div><div><dt>غلط</dt><dd>{fa(row.wrong)}</dd></div><div><dt>نزده</dt><dd>{fa(row.blank)}</dd></div></dl>
            </div>;
          })}
        </div>
        <div className="coachEvidenceTopicTop"><h4>مباحث قابل بررسی</h4><select aria-label="نمایش مباحث" value={focus} onChange={event=>filter(event.target.value as "all"|"review")}><option value="all">همه مباحث</option><option value="review">غلط یا نزده</option></select></div>
        {focus==="review"&&review.status==="ready"&&!review.actions.length&&<p role="status">غلط یا نزده‌ای ثبت نشده است.</p>}
        <div className="coachEvidenceTopicList">
        {evidence.topics.filter(row=>focus==="all"||row.wrong+row.blank>0).map(row=><details className="coachEvidenceTopic" key={JSON.stringify([row.subject,row.topic])}>
          <summary><span><strong>{row.subject} · {row.topic}</strong><small>{fa(row.total)} سؤال · {fa(row.wrong)} غلط · {fa(row.blank)} نزده</small></span>{row.sampleSmall&&<small className="coachEvidenceSample">نمونه کم</small>}</summary>
          <div className="coachEvidenceTopicBody"><small>سؤال‌های {row.questionNumbers.map(fa).join("، ")}</small><p>{evidenceSuggestion[row.suggestion]}</p></div>
        </details>)}
        </div>
        {review.status==="ready"&&review.actions.length>0&&<details className="coachEvidenceChecklist">
          <summary>چک‌لیست بازبینی مشاور ({fa(review.actions.length)})</summary>
          {review.actions.map(row=><div key={JSON.stringify([row.subject,row.topic])}>
            <strong>{row.subject} · {row.topic}</strong><p>{evidenceSuggestion[row.kind]}</p>
            <small>سؤال‌های {row.questionNumbers.map(fa).join("، ")} · {fa(row.wrong)} غلط، {fa(row.blank)} نزده</small>
          </div>)}
          <small>انتخاب تمرین و انتشار برنامه با مشاور است.</small>
        </details>}
      </>}
      {advisor&&<CoachExamAnalysis prepareMessage={prepareMessage} result={result} history={results} serviceLevel={serviceLevel} advisor={advisor} externalAvailable={externalAvailable} disabledReason={disabledReason} onPlan={onPlan}/>}
    </details>
  );
  return (
    <details open className="panel stack examEvidencePanel examEvidenceStudent">
      <summary>تحلیل شواهد آزمون • {result.title}</summary>
      <label>انتخاب کارنامه<select value={result._id} onChange={event=>{(onSelect ?? select)(event.target.value);filter("all");}}>
        {results.map(r=><option key={r._id} value={r._id}>{r.title} · {r.source||"منبع نامشخص"}{r.examDate?" · "+new Date(r.examDate+"T12:00:00Z").toLocaleDateString("fa-IR"):""}</option>)}
      </select></label>
      <small>تحلیل فقط برای کارنامه انتخاب‌شده است؛ درصد آزمون‌های متفاوت مستقیماً قابل مقایسه نیست.</small>
      {evidence.status === "unavailable" ? (
        <p role="status">جزئیات پاسخ‌ها موجود نیست یا با نمره ثبت‌شده سازگار نیست. پیش از تحلیل، اطلاعات کارنامه بررسی شود.</p>
      ) : (
        <>
          <small>محاسبه روی پاسخ‌های ثبت‌شده با نمره منفی یک‌سوم انجام شده است؛ بدون ارسال اطلاعات به ارائه‌دهنده بیرونی. این شواهد علت خطا یا میزان تسلط را قطعی نمی‌کنند.</small>
          <h4>جمع‌بندی درس‌ها</h4>
          {evidence.subjects.map((row) => (
            <p key={row.subject}><b>{row.subject}</b> • {fa(row.total)} سؤال • {fa(row.correct)} درست، {fa(row.wrong)} غلط، {fa(row.blank)} نزده • {fa(netPercent(row)!)}٪</p>
          ))}
          <div className="row split"><h4>مباحث قابل بررسی</h4><label>نمایش مباحث<select value={focus} onChange={event=>filter(event.target.value as "all"|"review")}><option value="all">همه مباحث</option><option value="review">غلط یا نزده</option></select></label></div>
          {focus==="review"&&review.status==="ready"&&!review.actions.length&&<p role="status">غلط یا نزده‌ای در شواهد این کارنامه ثبت نشده است.</p>}
          {evidence.topics.filter(row=>focus==="all"||row.wrong+row.blank>0).map((row) => (
            <section className="panel stack examEvidenceTopic" key={JSON.stringify([row.subject, row.topic])}>
              <b>{row.subject} · {row.topic}</b>
              <small>{fa(row.total)} سؤال • {fa(row.correct)} درست، {fa(row.wrong)} غلط، {fa(row.blank)} نزده{row.sampleSmall ? " · نمونه کم" : ""}</small>
              <small>شواهد: سؤال‌های {row.questionNumbers.map(fa).join("، ")}</small>
              <p>{evidenceSuggestion[row.suggestion]}</p>
            </section>
          ))}
          {coach&&review.status==="ready"&&review.actions.length>0&&<details className="panel stack">
            <summary>چک‌لیست بازبینی مشاور · فقط بر اساس شواهد همین کارنامه</summary>
            <p>این چک‌لیست علت خطا را حدس نمی‌زند و به برنامه اضافه یا منتشر نمی‌شود؛ تصمیم و زمان تمرین با مشاور است.</p>
            {review.actions.map(row=><div key={JSON.stringify([row.subject,row.topic])}>
              <b>{row.subject} · {row.topic}</b><p>{evidenceSuggestion[row.kind]}</p>
              <small>شماره سؤال‌های مبحث: {row.questionNumbers.map(fa).join("، ")} · {fa(row.wrong)} غلط و {fa(row.blank)} نزده</small>
            </div>)}
          </details>}
          <small>انتخاب تمرین و تصمیم نهایی درباره برنامه بر عهده مشاور است.</small>
        </>
      )}
    </details>
  );
}
function QuestionBreakdown({ rows }: { rows: Result["rows"] }) {
  const [status, choose] = useState("همه");
  const shown = rows.filter(row => status === "همه" || status === row.status);
  return (
    <details className="examQuestionFold">
      <summary>جزئیات پاسخ‌ها</summary>
      <div className="answerFilters" role="group" aria-label="وضعیت پاسخ‌ها">
        {["همه", "غلط", "نزده", "درست"].map(label =>
          <button type="button" key={label} aria-pressed={status === label}
            onClick={() => choose(label)}>{label}</button>
        )}
      </div>
      <div className="examQuestionList">
        {!shown.length && <small role="status">پاسخ {status} ثبت نشده است.</small>}
        {shown.map(row => <div key={row.number} className="examQuestionLine">
          <span className="examQuestionNumber">{fa(row.number)}</span>
          <span><b>{row.subject} · {row.topic}</b><small>{row.difficulty}</small></span>
          <strong data-status={row.status}>{row.status}</strong>
        </div>)}
      </div>
    </details>
  );
}

function CaseExamResults({results,analyze,onReview,coach,prepareMessage}: {results:Result[];prepareMessage:(text:string)=>void;analyze:(id:string)=>void;onReview:(r:Result)=>void;coach:boolean}) {
  const [query, search] = useState("");
  const term = normalize(query);
  const filtered = !term ? results : results.filter(result =>
    normalize([result.title, result.source, ...(result.rows ?? []).map(row => row.subject + " " + row.topic)].join(" ")).includes(term)
  );
  return <section className="studentExamResults">
    <div className="examResultsHeading"><h3>{coach?"کارنامه‌های دانش‌آموز":"کارنامه‌های من"}</h3><small>{fa(results.length)} آزمون</small></div>
    {!results.length && <div className="examEmpty"><ClipboardCheckIcon aria-hidden="true"/><p>هنوز کارنامه‌ای ثبت نشده.</p></div>}
    {!!results.length && <>
      {results.length > 1 && <>
        <input type="search" className="findResult" value={query} onChange={event => search(event.target.value)}
          aria-label="جست‌وجو در کارنامه‌ها" placeholder="نام آزمون، درس یا مبحث" />
        <small className="examScoreCaution">فقط درصد آزمون‌های هم‌مبحث با نمره‌دهی یکسان را مقایسه کن.</small>
      </>}
      {!filtered.length && <p role="status">کارنامه‌ای پیدا نشد. <button type="button" onClick={()=>search("")}>پاک کردن جست‌وجو</button></p>}
      <div className="examResultList">
        {filtered.map(r=><details className="studentExamResult" key={r._id}>
          <summary>
            <span className="examResultTitle"><b>{r.title}</b><small>{r.source||"منبع نامشخص"}{r.examDate?" · "+new Date(r.examDate+"T12:00:00Z").toLocaleDateString("fa-IR"):""}</small>{"officialVerification" in r&&r.officialVerification==="unverified-coach-import"&&<small>وضعیت پاسخ واردشده؛ کلید رسمی تأیید نشده</small>}</span>
            <span className="scorePreview">
              <strong className="examResultPercent"><bdi>{fa(r.percent)}٪</bdi></strong>
              <span className="resultStrip" aria-hidden="true">
                <span style={{flex:r.correct}}/><span style={{flex:r.wrong}}/><span style={{flex:r.blank}}/>
              </span>
              <small>{r.wrong + r.blank ? fa(r.wrong + r.blank) + " برای مرور" : "بدون خطا"}</small>
            </span>
          </summary>
          <div className="examResultBody">
            <dl className="examResultCounts">
              <div><dt>درست</dt><dd>{fa(r.correct)}</dd></div>
              <div><dt>غلط</dt><dd>{fa(r.wrong)}</dd></div>
              <div><dt>نزده</dt><dd>{fa(r.blank)}</dd></div>
            </dl>
            {(r.scaled!=null||r.rank!=null)&&<div className="examRankLine">
              {r.scaled!=null&&<span>تراز <b>{fa(r.scaled)}</b></span>}
              {r.rank!=null&&<span>رتبه <b>{fa(r.rank)}</b></span>}
            </div>}
            {Array.isArray(r.rows) && r.rows.length > 0 && <QuestionBreakdown rows={r.rows} />}
            {r.paper&&<button aria-haspopup="dialog" className="reviewTrigger" onClick={()=>onReview(r)}>پاسخ تشریحی</button>}
            <div className="resultActions">
              <button type="button" className="analyzeScore" onClick={()=>analyze(r._id)}>
                <ChartSquareIcon aria-hidden="true"/>تحلیل این کارنامه
              </button>
              <button type="button" className="discussScore"
                onClick={()=>prepareMessage("دربارهٔ «" + r.title + "» (" + fa(r.percent) + "٪)\n")}>
                <ChatSquareIcon aria-hidden="true"/>گفت‌وگو دربارهٔ کارنامه
              </button>
            </div>
          </div>
        </details>)}
      </div>
    </>}
  </section>;
}
export function Exams({ ctx, onChat, onPlan, selected, selectResult, prepareMessage }: {
  ctx: Context;
  prepareMessage: (text: string) => void;
  onChat: () => void;
  onPlan?: (v:ExamPlanHandoff) => void;
  selected?: string;
  selectResult: (id: string) => void;
}) {
  const { s, coach, base, reload, notify } = ctx,
    path = "exams/" + s.student,
    advisor = "advisor/" + s.student;
  const [data, set] = useState<Scores>(),
    [error, fail] = useState(""),
    [ai, answer] = useState(""),
    [allowed, allow] = useState(!!s.ai),
    [externalEligible, setExternalEligible] = useState(false),
    [externalConsent, setExternalConsent] = useState(false),
    [planningConsentRequired,setPlanningConsentRequired]=useState(false),
    [paper, test] = useState<{
      title: string;
      key: string;
      items: Question[];
    }>(),
    [review, show] = useState<Review>();
  const [tab, setTab] = useState("results");
  const [answers, setAnswers] = useState<number[]>([]);
  const answered = answers.filter(Boolean).length;
  const externalPanel = useRef<HTMLDetailsElement>(null);
  const filesPanel = useRef<HTMLDetailsElement>(null);
  const openTool = (panel: HTMLDetailsElement | null) => {
    if (!panel) return;
    setTab("tools");
    panel.open = true;
    requestAnimationFrame(() => {
      const summary = panel.querySelector("summary");
      summary?.focus({preventScroll:true});
      summary?.scrollIntoView({block:"start"});
    });
  };
  const top = useRef<HTMLDivElement>(null);
  const move = (next: string) => {
    setTab(next);
    requestAnimationFrame(() => {
      const panel = top.current?.parentElement?.querySelector<HTMLDetailsElement>(".examEvidencePanel");
      if (next === "analysis" && panel) panel.open = true;
      const active = top.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
      active?.focus({preventScroll:true});
      active?.scrollIntoView({block:"nearest"});
    });
  };
  const [externalAnswers, setExternalAnswers] = useState("");
  const [externalKey, setExternalKey] = useState("");
  const [externalStale, setExternalStale] = useState(false);
  let externalPreview: ReturnType<typeof previewExternalAnswers> | undefined;
  let externalError = "";
  if (externalAnswers || externalKey) {
    try { externalPreview = previewExternalAnswers(externalAnswers, externalKey); }
    catch (e) { externalError = (e as Error).message; }
  }
  const requests=useRef(createLatestRequestGate());
  const load = async () => {
    const generation=requests.current.begin();
    try{
      const latest=await api(path);
      if(requests.current.isCurrent(generation)){set(latest);fail("");}
    }catch(error){if(requests.current.isCurrent(generation))throw error;}
  };
  useEffect(() => {
    load().catch((e) => fail(e.message));
    let active = true;
    setExternalEligible(false);
    setExternalConsent(false);
    setPlanningConsentRequired(false);
    api(advisor + "/availability").then((v) => {
      if (active) { setExternalEligible(v.eligible === true); setExternalConsent(v.consented === true); setPlanningConsentRequired(v.planningConsentRequired === true); allow(v.consented === true); }
    }).catch(() => {});
    return () => { active = false;requests.current.invalidate(); };
  }, [advisor]);
  if (!data) return error ? (
    <div className="panel" role="alert">
      {error} <button type="button" onClick={()=>{fail("");load().catch(e=>fail(e.message));}}>تلاش مجدد</button>
    </div>
  ) : <p role="status">دریافت آزمون‌ها…</p>;
  async function start(r: Resource) {
    try {
      const next = await api(path + "/test/" + r._id);
      setAnswers(next.items.map(() => 0));
      test({ ...next, key: r._id });
    } catch (e) {
      notify(String(e));
    }
  }
  return (
    <div className={"examsPage examsPage--" + (coach ? "coach" : "student")}>
    <div className="examPageHead">
      <h2>آزمون و کارنامه</h2>
      <button type="button" onClick={onChat}><ChatSquareIcon/>گفت‌وگوی آزمون</button>
    </div>
    <div className="studentExamWorkspace">
      <div className="examStats">
        <div>
          <ClipboardCheckIcon aria-hidden="true" />
          <small>آزمون‌های اخیر</small>
          <b>{fa(data.results.length)}</b>
        </div>
        <div>
          <ChartSquareIcon aria-hidden="true" />
          <small>آخرین درصد</small>
          <b>{data.results.length ? fa(data.results[0].percent) + "٪" : "—"}</b>
        </div>
        <div>
          <DocumentTextIcon aria-hidden="true" />
          <small>فایل‌ها</small>
          <b>{fa(data.files.length)}</b>
        </div>
      </div>
      {!coach &&
        ctx.data.events
          .filter(
            (e) => e.paper && !data.results.some((r) => r.paper === e.paper),
          )
          .map((e) => (
            <button className="assignedExam" type="button"
              key={e._id}
              onClick={() =>
                start({
                  _id: e.paper!,
                  title: e.body,
                  kind: "آزمون",
                  date: "",
                  body: "",
                })
              }
            >
              {e.body} • شروع
            </button>
          ))}
      <div className="examSections" ref={top} role="group" aria-label="بخش‌های آزمون">
        {[["results","کارنامه‌ها"],["analysis","تحلیل"],["tools","ثبت و منابع"]].map(([key,title])=>
          <button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)}>{title}</button>)}
      </div>
      <div hidden={tab!=="results"} className="examSection">
        <CaseExamResults prepareMessage={prepareMessage} analyze={id=>{selectResult(id);move("analysis");}} results={data.results} coach={coach} onReview={async r=>{try{show(await api(path+"/review/"+r._id));}catch(e){notify(String(e));}}}/>
        <div className="examShortcuts">
          <button type="button" className="addResult" onClick={()=>openTool(externalPanel.current)}>
            <ClipboardCheckIcon aria-hidden="true"/> ثبت پاسخ‌نامه
          </button>
          <button type="button" className="addResult" onClick={()=>openTool(filesPanel.current)}>
            <DocumentTextIcon aria-hidden="true"/> {coach ? "فایل‌های کارنامه" : "ارسال کارنامه"}
          </button>
        </div>
      </div>
      <div hidden={tab!=="tools"} className="examSection">
      <div className="studentExamTools">
      <h3>ثبت و منابع آزمون</h3>
      <Library start={coach ? undefined : start} />
      {coach&&data.level>=2&&<Suspense fallback={<small role="status">در حال آماده‌سازی ورود فراداده…</small>}><ExamMetadataImport key={s.student} student={s.student} onCommitted={load}/></Suspense>}
      {paper && (
        <TaskPage title={paper.title} close={async () => {
          if (!answered || await askUser("خروج از آزمون", "پاسخ‌های ثبت‌نشده از دست می‌روند.", "خروج"))
            test(undefined);
        }}>
          <div className="answerProgress" role="status">
            <progress aria-label="پیشرفت آزمون" value={answered} max={paper.items.length} />
            <span>{fa(answered)} از {fa(paper.items.length)} پاسخ داده شده</span>
            <b>{fa(paper.items.length-answered)} نزده</b>
          </div>
          <Form
            label="ثبت نهایی پاسخ‌ها"
            save={async (v) => {
              await api(path + "/submit", {
                paper: paper.key,
                answers: paper.items.map((_, i) => +v[i]),
              });
              test(undefined);
              await load();
              move("results");
            }}
          >
            {paper.items.map((q, i) => (
              <fieldset key={i} className="paperQuestion">
                <legend>
                  <span>{fa(i + 1)}</span> {q.prompt}
                </legend>
                {[...q.options, "بدون پاسخ"].map((o, j) => {
                  const value = j === q.options.length ? 0 : j + 1;
                  return (
                    <label key={j}>
                      <input
                        type="radio"
                        name={String(i)}
                        value={value}
                        checked={answers[i] === value}
                        onChange={() => setAnswers(current => current.map((a, index) => index === i ? value : a))}
                      />
                      {o}
                    </label>
                  );
                })}
              </fieldset>
            ))}
          </Form>
        </TaskPage>
      )}
      {review && <AnswerReview review={review} close={() => show(undefined)} />}
      <details className="panel" ref={externalPanel}>
        <summary>
          <ClipboardCheckIcon />
          ثبت پاسخ‌نامه و کلید یک مبحث
        </summary>
        <p>
          گزینه‌های ۱ تا ۴ را به‌ترتیب بنویس. برای سؤال نزده صفر بگذار. این
          تحلیل با نمرهٔ منفی یک‌سوم انجام می‌شود.
        </p>
        <Form
          label="محاسبه و ثبت"
          save={async (v, f) => {
            const preview = previewExternalAnswers(v.answers,v.key);
            await api(path + "/external", {
              ...v,
              scaled: v.scaled || undefined,
              rank: v.rank || undefined,
              examDate: v.examDate || undefined,
              scoringRule: EXTERNAL_SCORE_RULE,
              answers: preview.answers,
              key: preview.key,
            });
            f.reset();
            setExternalAnswers(""); setExternalKey("");
            notify("کارنامه ثبت شد.");
            try { await load(); setExternalStale(false); move("results"); }
            catch { setExternalStale(true); }
          }}
        >
          <Field name="title" label="نام آزمون" placeholder="نام یا عنوان آزمون" />
          <div className="pair">
            <label>منبع آزمون
              <select name="source" defaultValue="نامشخص">
                {EXAM_SOURCES.map(source=><option key={source}>{source}</option>)}
              </select>
            </label>
            <Field name="examDate" label="تاریخ میلادی (اختیاری)" type="date" optional />
          </div>
          <div className="pair">
            <Field
              type="number"
              optional
              label="تراز اعلام‌شده"
              placeholder="مثلاً ۵۸۰۰"
              name="scaled"
            />
            <Field type="number" optional label="رتبه" name="rank" placeholder="مثلاً ۱۲۰" />
          </div>
          <div className="pair">
            <Field name="subject" label="درس" placeholder="نام درس" />
            <Field name="topic" label="مبحث" placeholder="عنوان مبحث" />
          </div>
          <label>
            سطح اعلام‌شده برای مجموعه
            <select name="difficulty" defaultValue="نامشخص">
              {EXAM_DIFFICULTIES.map(difficulty=><option key={difficulty}>{difficulty}</option>)}
            </select>
          </label>
          <label>گزینه‌های انتخابی (صفر برای نزده)<input name="answers" inputMode="numeric" dir="ltr" placeholder="مثلاً ۱۲۰۴…" maxLength={400} required value={externalAnswers} onChange={e=>setExternalAnswers(e.target.value)} /></label>
          <label>{coach ? "کلید صحیح (۱ تا ۴)" : "کلید پاسخ‌نامه (۱ تا ۴)"}<input name="key" inputMode="numeric" dir="ltr" placeholder="مثلاً ۱۲۳۴…" maxLength={400} required value={externalKey} onChange={e=>setExternalKey(e.target.value)} /></label>
          {externalPreview ? <div className="panel stack examExternalPreview" role="status">
            <b>{fa(externalPreview.total)} سؤال · {fa(externalPreview.correct)} درست · {fa(externalPreview.wrong)} غلط · {fa(externalPreview.blank)} نزده</b>
            <small>درصد خام با نمره منفی یک‌سوم: {fa(externalPreview.percent)}٪ (در کارنامه تا یک رقم اعشار گرد می‌شود)</small>
          </div> : externalError && <p role="status">{externalError}</p>}
          <label><input type="checkbox" required name="confirmRule" /> قانون نمره‌دهی این آزمون، کسر یک پاسخ درست به ازای سه پاسخ غلط است.</label>
        </Form>
        {externalStale && <div role="status" className="stack">
          <small>کارنامه ثبت شده؛ نمایش اطلاعات هنوز تازه نیست. دوباره ثبت نکن.</small>
          <button type="button" onClick={async()=>{try{await load();setExternalStale(false);}catch{notify("دریافت اطلاعات ناموفق بود.");}}}>دریافت مجدد کارنامه‌ها</button>
        </div>}
      </details>
      <details className="panel" ref={filesPanel}>
        <summary>
          <DocumentTextIcon />
          فایل کارنامه • {fa(data.files.length)}
        </summary>
        <p>
          {coach ? data.files.length ? "فایل‌ها را برای بررسی دریافت کن." : "هنوز فایلی ارسال نشده است."
            : "برای تحلیل عددی، پاسخ‌نامه و کلید را هم ثبت کن."}
        </p>
        {!coach && (
          <Form
            label="ارسال برای مشاور"
            save={async (_, f) => {
              const file = new FormData(f).get("file") as File;
              if (file.size > 5 * 1024 ** 2) throw Error("حداکثر ۵ مگابایت");
              const r = await fetch("/api/" + path + "/file", {
                method: "POST",
                headers: {
                  Authorization: "Bearer " + sessionStorage.getItem(token),
                },
                body: file,
              });
              if (!r.ok) throw Error((await r.json()).error);
              f.reset();
              await load();
            }}
          >
            <div className="studentExamUploadField">
              <label htmlFor="student-exam-report-file">انتخاب فایل کارنامه</label>
              <small id="student-exam-report-file-hint">PDF، JPEG یا PNG؛ حداکثر ۵ مگابایت</small>
              <input
                id="student-exam-report-file"
                type="file"
                name="file"
                required
                aria-describedby="student-exam-report-file-hint"
                accept="image/jpeg,image/png,application/pdf"
              />
            </div>
          </Form>
        )}
        {data.files.map((f) => (
          <div className="row" key={f._id}>
            <button
              onClick={async () => {
                try {
                  const r = await fetch("/api/" + path + "/file/" + f._id, {
                    headers: {
                      Authorization: "Bearer " + sessionStorage.getItem(token),
                    },
                  });
                  if (!r.ok) throw Error("دریافت نشد");
                  const b = await r.blob();
                  const a = document.createElement("a");
                  a.href = URL.createObjectURL(b);
                  a.download = "report." + b.type.split("/")[1];
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
                } catch (e) {
                  notify(String(e));
                }
              }}
            >
              دریافت {new Date(f.at).toLocaleDateString("fa-IR")}
            </button>
            {!coach && (
              <button
                onClick={async () => {
                  if (
                    await askUser(
                      "حذف فایل کارنامه",
                      "بعد از حذف، برای مشاهدهٔ دوباره باید فایل رو بارگذاری کنی.",
                      "حذف فایل",
                    )
                  ) {
                    try {
                      await api(path + "/remove", { key: f._id });
                      await load();
                      notify("فایل حذف شد.");
                    } catch (e) {
                      notify((e as Error).message);
                    }
                  }
                }}
              >
                حذف
              </button>
            )}
          </div>
        ))}
      </details>
      </div>
      </div>
      <div hidden={tab!=="analysis"} className="examSection">
      {!!data.results.length&&<ExamEvidencePanel prepareMessage={prepareMessage} key={s.student} selectedResult={selected} onSelect={selectResult} results={data.results} serviceLevel={data.level} coach={coach} advisor={coach?advisor:undefined} externalAvailable={externalEligible&&externalConsent&&data.level>=2} onPlan={coach?onPlan:undefined} disabledReason={!externalEligible||!externalConsent?"مدل بیرونی برای این پرونده فعال نیست.":data.level<2?"سطح دسترسی لازم برای مدل بیرونی فعال نیست.":""}/>}
        {!data.results.length && <div className="examEmpty">
          <p>برای تحلیل، اول پاسخ‌نامه و کلید را ثبت کن.</p>
          <button type="button" onClick={()=>openTool(externalPanel.current)}>ثبت آزمون</button>
        </div>}
      <details className="panel examAnalysis">
        <summary>
          <StarsIcon />
          {coach ? "مدل آنلاین · هفته و جلسه" : "دستیار تحصیلی سمپا"}
        </summary>
        {!coach && (externalEligible || allowed) && (
          <>
            {externalEligible && <p>
              با اجازهٔ تو، پایه، هدف هفتگی، خلاصه گزارش‌ها، تمرکز و تسلط، مباحث،
              نتیجهٔ سؤال‌ها و متن درخواست برای ارائه‌دهندهٔ هوش مصنوعی ارسال
              می‌شود. برای برنامه‌ریزی، تاریخ و درس و مبحث پارت‌های اخیر، زمان و تعداد تست و ظرفیت ثبت‌شدهٔ روزانه/هفتگی نیز ارسال می‌شوند. اطلاعات شخصی را در متن وارد نکن.
            </p>}
            <button
              type="button"
              onClick={async () => {
                try {
                  await api(advisor + "/consent", { allow: !allowed,planningContextVersion: !allowed?"planning-history-v1":undefined });
                  allow(!allowed);
                  setExternalConsent(!allowed);
                  setPlanningConsentRequired(false);
                } catch (e) {
                  notify(String(e));
                }
              }}
            >
              {allowed ? "لغو اجازه" : "اجازهٔ تحلیل داده‌های درسی"}
            </button>
            {planningConsentRequired&&externalEligible&&<button type="button" onClick={async()=>{try{await api(advisor+"/consent",{allow:true,planningContextVersion:"planning-history-v1"});setPlanningConsentRequired(false);}catch(e){notify(String(e));}}}>تأیید رضایت برای اطلاعات برنامه‌ریزی</button>}
          </>
        )}
        {!externalEligible || !externalConsent ? (
          <p role="status">{coach ? "مدل بیرونی برای این پرونده فعال نیست." : "مدل بیرونی برای این پرونده فعال نیست؛ تحلیل شواهد آزمون بدون ارسال اطلاعات در بخش بالا در دسترس است."}</p>
        ) : data.level < 2 ? (
          <p>سطح دسترسی لازم برای این قابلیت، {PLAN_NAMES.smart} یا {PLAN_NAMES.all} است. تحلیل شواهد محلی و راهنمایی مشاور را می‌توان از مسیرهای موجود دنبال کرد.</p>
        ) : (
          <Form
            label={coach ? "پیش‌نویس تحلیل" : "پرسش از دستیار"}
            save={async (v) =>
              answer(
                (
                  await api(advisor, {
                    operation: coach ? v.operation : "help",
                    prompt: v.prompt,
                  })
                ).body,
              )
            }
          >
            {coach ? (
              <label>
                نوع تحلیل (تحلیل کارنامه در بخش شواهد)
                <select name="operation">

                  <option value="weekly">عملکرد هفته و تنظیم حجم</option>
                  <option value="meeting">آمادگی پیش از جلسه</option>
                  <option value="recovery">پیشنهاد جبران</option>
                </select>
              </label>
            ) : (
              <small>
                می‌توانی از برنامهٔ فعلی، روش مطالعه و عادت‌های درسی‌ات بپرسی.
              </small>
            )}
            <Field name="prompt" label="درخواست" type="area" optional={coach} />
          </Form>
        )}
        {ai &&
          (coach ? (
            <Form
              key={ai}
              label="تأیید و ارسال برای دانش‌آموز"
              save={async (v) => {
                await api(base + "/event", { kind: "analysis", body: v.body });
                answer("");
                await reload();
              }}
            >
              <Field name="body" label="بازبینی مشاور" type="area" value={ai} />
            </Form>
          ) : (
            <p className="analysisText">{ai}</p>
          ))}
      </details>
      </div>
    </div>
    </div>
  );
}

function AnswerReview({
  review,
  close,
}: {
  review: Review;
  close: () => void;
}) {
  const [missed, filter] = useState(false);
  const mistakes = review.items.filter(
    (q, i) => review.answers[i] !== q.answer,
  ).length;
  return (
    <PlannerDrawer
      title="بررسی پاسخ‌ها"
      subtitle={
        fa(review.items.length - mistakes) +
        " پاسخ درست از " +
        fa(review.items.length) +
        " سؤال"
      }
      close={close}
    >
      {!!mistakes && (
        <label className="reviewMistakes">
          <input
            type="checkbox"
            checked={missed}
            onChange={(e) => filter(e.target.checked)}
          />
          فقط غلط و نزده ({fa(mistakes)})
        </label>
      )}
      {review.items.map((q, i) => {
        const answer = review.answers[i];
        const correct = answer === q.answer;
        if (missed && correct) return null;
        return (
          <article className="answerReview" key={i}>
            <small>
              سؤال {fa(i + 1)} · {correct ? "درست" : answer ? "غلط" : "نزده"}
            </small>
            <h3>{q.prompt}</h3>
            {!correct && !!answer && <p>پاسخ من · {q.options[answer - 1]}</p>}
            <p>
              <b>پاسخ صحیح · {q.options[q.answer - 1]}</b>
            </p>
            {q.explanation && <p>{q.explanation}</p>}
          </article>
        );
      })}
    </PlannerDrawer>
  );
}
