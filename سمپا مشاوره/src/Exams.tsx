import {DesktopRowButton} from "./DesktopRowButton";
import {ScoreStrip} from "./AnswerRow";
import {usePhoneLayout} from "./preferences";
import {useStudentLayout} from "./StudentAdaptive";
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
  DocumentTextIcon,AltArrowLeftIcon,AltArrowRightIcon,CheckIcon,UploadIcon,DownloadIcon,TrashBinTrashIcon,AltArrowDownIcon,MagnifierIcon,
} from "@solar-icons/react/bold-duotone";
import { useEffect, useRef, useState, lazy, Suspense } from "react";
import {createLatestRequestGate} from "../latestRequestGate";
import type {PanelReadCache} from "../panelReadCache";
import { api, fa, Field, Form, token } from "./ui";
import { Context } from "./types";
import { Question, Result, sheet } from "../academic";
import { analyzeExamEvidence, netPercent, type EvidenceTopic } from "../examEvidence";
import { examReviewDraft } from "../examReviewDraft";
import { CoachExamAnalysis } from "./CoachExamAnalysis";
const ExamMetadataImport=lazy(()=>import("./ExamMetadataImport").then(m=>({default:m.ExamMetadataImport})));
import type {ExamPlanHandoff} from "../examPlanHandoff";
import { PLAN_NAMES } from "../planIdentity";
import { ExamSheet } from "./ExamSheet";
import { ExamReportUpload } from "./examReportUpload";
import { examDay } from "./examDateFields";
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
  files: { at: string; _id: string; name?:string; mime?:string }[];
  level: number;
};
type Review = { items: Question[]; answers: number[] };
export function Library({
  admin = false,
  start,mobileStudent=false,compactCoach=false,caseReads,
}: {
  admin?: boolean;
  start?: (r: Resource) => void;
  mobileStudent?:boolean;compactCoach?:boolean;caseReads?:PanelReadCache;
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
    try { set(await (!admin&&caseReads?caseReads.read<Resource[]>("catalog",()=>api("catalog")):api(admin?"admin/library":"catalog"))); }
    catch (e) { fail((e as Error).message); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void load();
  }, [admin,caseReads]);
  useEffect(()=>{if(preview){previewRef.current?.focus({preventScroll:true});previewRef.current?.scrollIntoView({block:"start"});}},[preview?._id]);
  const stateOf=(r:Resource)=>r.hidden?"بایگانی":r.publicationState==="draft"?"پیش‌نویس":r.publicationState==="published"?"منتشرشده":"نیازمند بازبینی حقوق";
  const normalized=(v:string)=>v.trim().toLowerCase().replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c]/g,"");
  const visible=admin?entries.filter(r=>(!kindFilter||r.kind===kindFilter)&&(!stateFilter||stateOf(r)===stateFilter)&&normalized([r.title,r.kind,r.date].join(" ")).includes(normalized(query))):entries;
  const Container=admin||mobileStudent?"section":"details";
  return (
    <Container open={admin||mobileStudent?undefined:true} className={"panel"+(admin?" adminLibrary":mobileStudent?" phoneResourceList":"")}>
      {!admin&&compactCoach&&<h3 className="coachLibraryHeading">منابع، بودجه‌بندی و بانک آزمون</h3>}{admin?<div className="adminLibraryHeading"><div><h2>منابع و بانک آزمون</h2><small>{fa(entries.length)} محتوا</small></div><button type="button" className="primary" aria-expanded={create} onClick={()=>setCreate(v=>!v)}>{create?"بستن فرم":"افزودن پیش‌نویس"}</button></div>:mobileStudent?null:<summary><Book2Icon /> منابع، بودجه‌بندی و بانک آزمون</summary>}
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
      {!loading && !error && !entries.length && (mobileStudent?<ExamEmpty art="resources">هنوز محتوایی منتشر نشده</ExamEmpty>:<p>هنوز محتوایی {admin ? "ثبت" : "منتشر"} نشده.</p>)}
      {admin&&!loading&&!error&&entries.length>0&&!visible.length&&<p role="status">محتوایی با این فیلتر پیدا نشد.</p>}
      {visible.map((r) => (
        <details key={r._id} className={admin?"adminLibraryEntry":undefined}>
          {admin?<summary><span><b>{r.title}</b><small>{r.kind}{r.date?" · "+r.date:""}</small></span><small className="adminLibraryState" data-state={r.hidden?"archived":r.publicationState||"review"}>{stateOf(r)}</small></summary>:mobileStudent?<summary><Book2Icon/><span><b>{r.title}</b><small>{r.kind}{r.date?" · "+r.date:""}</small></span><AltArrowDownIcon/></summary>:<summary>{r.kind} • {r.title} {r.date}</summary>}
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
function EvidenceBar({row}:{row:{correct:number;wrong:number;blank:number}}){return <span className="coachEvidenceBar" aria-hidden="true">{row.correct>0&&<i data-tone="correct" style={{flex:row.correct}}/>}{row.wrong>0&&<i data-tone="wrong" style={{flex:row.wrong}}/>}{row.blank>0&&<i data-tone="blank" style={{flex:row.blank}}/>}</span>}
const evidenceSuggestion: Record<EvidenceTopic["suggestion"], string> = {
  "more-evidence": "تمرین بیشتر",
  "review-errors": "مرور راه‌حل سؤال‌های غلط",
  "practice-unanswered": "تمرین سؤال‌های نزده",
  "maintain": "مرور دوره‌ای",
};
function ExamEmpty({art,children}:{art:string;children:React.ReactNode}){return <div className="examTrueEmpty"><img alt="" src={"/exam-empty-"+art+".webp"}/><b>{children}</b></div>}
export function ExamEvidencePanel({ results,prepareMessage,selectedResult,onSelect,coach=false,advisor,externalAvailable=false,disabledReason="",onPlan,serviceLevel=0,compactCoach=false,phone=false }: { phone?:boolean;compactCoach?:boolean;results: Result[];prepareMessage?:(text:string)=>void;selectedResult?:string;onSelect?:(id:string)=>void;coach?:boolean;advisor?:string;externalAvailable?:boolean;disabledReason?:string;serviceLevel?:number;onPlan?:(v:ExamPlanHandoff)=>void }) {
  const [local,select]=useState<string>(),[focus,filter]=useState<"all"|"review">(phone||compactCoach?"review":"all");
  const result=results.find(r=>r._id===(selectedResult ?? local))||results[0];
  if(!result)return null;
  const evidence = analyzeExamEvidence(result);
  const review=examReviewDraft(result);
  const evidenceContent=evidence.status==="unavailable" ? <p className="coachEvidenceNotice" role="status">اطلاعات پاسخ‌ها ناقص یا ناسازگار است.</p> : <>
        {(phone||compactCoach)&&<div className="phoneEvidenceHeading"><b>عملکرد درس‌ها</b><small>درصد خالص</small></div>}<div className="coachEvidenceSubjects">
          {evidence.subjects.map(row=>{
            const percent=netPercent(row);
            return <div key={row.subject} className="coachEvidenceSubject">
              <div className="coachEvidenceSubjectHead"><strong>{row.subject}</strong><b>{percent===null?"—":fa(percent)+"٪"}</b></div>
              <EvidenceBar row={row}/>
              <dl className="coachEvidenceCounts"><div><dt>درست</dt><dd>{fa(row.correct)}</dd></div><div><dt>غلط</dt><dd>{fa(row.wrong)}</dd></div><div><dt>نزده</dt><dd>{fa(row.blank)}</dd></div></dl>
            </div>;
          })}
        </div>
        <div className="coachEvidenceTopicTop"><h4>مباحث</h4><select aria-label="نمایش مباحث" value={focus} onChange={event=>filter(event.target.value as "all"|"review")}><option value="all">همه مباحث</option><option value="review">غلط یا نزده</option></select></div>
        {focus==="review"&&review.status==="ready"&&!review.actions.length&&<p role="status">غلط یا نزده‌ای ثبت نشده است.</p>}
        <div className="coachEvidenceTopicList">
        {evidence.topics.filter(row=>focus==="all"||row.wrong+row.blank>0).map(row=><details className="coachEvidenceTopic examEvidenceTopic" key={JSON.stringify([row.subject,row.topic])}>
          <summary><span><strong>{row.subject} · {row.topic}</strong><small>{fa(row.total)} سؤال · {fa(row.correct)} درست · {fa(row.wrong)} غلط · {fa(row.blank)} نزده</small>{compactCoach&&<EvidenceBar row={row}/>}</span>{row.sampleSmall&&<small className="coachEvidenceSample">نمونه کم</small>}</summary>
          <div className="coachEvidenceTopicBody">{phone&&<p>{fa(row.correct)} درست، {fa(row.wrong)} غلط، {fa(row.blank)} نزده</p>}<small>سؤال‌های {row.questionNumbers.map(fa).join("، ")}</small><p>{evidenceSuggestion[row.suggestion]}</p>{(phone||compactCoach)&&row.sampleSmall&&<small>این تعداد سؤال برای نتیجه‌گیری درباره تسلط کافی نیست.</small>}</div>
        </details>)}
        </div>
        {coach&&review.status==="ready"&&review.actions.length>0&&<details className="coachEvidenceChecklist">
          <summary>چک‌لیست بازبینی مشاور ({fa(review.actions.length)})</summary>
          {review.actions.map(row=><div key={JSON.stringify([row.subject,row.topic])}>
            <strong>{row.subject} · {row.topic}</strong><p>{evidenceSuggestion[row.kind]}</p>
            <small>سؤال‌های {row.questionNumbers.map(fa).join("، ")} · {fa(row.wrong)} غلط، {fa(row.blank)} نزده</small>
          </div>)}
        </details>}
      </>;
  const analysis=coach&&advisor&&<CoachExamAnalysis prepareMessage={prepareMessage} result={result} history={results} serviceLevel={serviceLevel} advisor={advisor} externalAvailable={externalAvailable} disabledReason={disabledReason} onPlan={onPlan} compactCoach={compactCoach}>{compactCoach?evidenceContent:null}</CoachExamAnalysis>;
  return (
    <section className="panel stack examEvidencePanel examEvidenceStudent coachExamEvidence">
      <label className="coachEvidencePicker">{phone?"کارنامه":"انتخاب کارنامه"}<select value={result._id} onChange={event=>{(onSelect ?? select)(event.target.value);filter(compactCoach?"review":"all");}}>
        {results.map(r=><option key={r._id} value={r._id}>{r.title} · {r.source&&r.source!=="نامشخص"?r.source:fa(r.correct+r.wrong+r.blank)+" سؤال"}{r.examDate?" · "+examDay(r.examDate):""}</option>)}
      </select></label>
      {compactCoach&&analysis?analysis:evidenceContent}
      {!compactCoach&&analysis}
    </section>
  );
}
function QuestionBreakdown({ rows,open,compactCoach=false }: { rows: Result["rows"];open?:boolean;compactCoach?:boolean }) {
  const [status, choose] = useState("همه");
  const shown = rows.filter(row => status === "همه" || status === row.status);
  return (
    <details className="examQuestionFold" open={open}>
      <summary>جزئیات پاسخ‌ها{compactCoach?" · "+fa(rows.length)+" سؤال":""}</summary>
      <div className="answerFilters" role="group" aria-label="وضعیت پاسخ‌ها">
        {["همه", "غلط", "نزده", "درست"].map(label =>
          <button type="button" key={label} aria-pressed={status === label}
            onClick={() => choose(label)}>{label}{compactCoach&&label!=="همه"?" "+fa(rows.filter(row=>row.status===label).length):""}</button>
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

function CaseExamResults({results,analyze,onReview,coach,prepareMessage,openFiles,newSheet,reviewing=false,compactCoach=false,phone=false}: {phone?:boolean;compactCoach?:boolean;reviewing?:boolean;openFiles:()=>void;newSheet:()=>void;results:Result[];prepareMessage:(text:string)=>void;analyze:(id:string)=>void;onReview:(r:Result)=>void;coach:boolean}) {
  const layout=useStudentLayout(),wide=layout.wide&&!coach,desktop=layout.desktop&&!coach;
  const [detail,setDetail]=useState<string>();
  const [query, search] = useState("");
  const term = normalize(query);
  const filtered = !term ? results : results.filter(result =>
    normalize([result.title, result.source, ...(result.rows ?? []).map(row => row.subject + " " + row.topic)].join(" ")).includes(term)
  );
  const renderBody=(r:Result,full=false)=>{
    const compactBody=full||compactCoach;
    const actions=<div className="resultActions">
              <button type="button" className="analyzeScore" onClick={()=>{setDetail(undefined);analyze(r._id)}}>
                <ChartSquareIcon aria-hidden="true"/>{compactBody?"تحلیل کارنامه":"تحلیل"}
              </button>
              <button type="button" className="discussScore"
                onClick={()=>{setDetail(undefined);prepareMessage("دربارهٔ «" + r.title + "» (" + fa(r.percent) + "٪)\n")}}>
                <ChatSquareIcon aria-hidden="true"/>{full?"گفت‌وگو با مشاور":"گفت‌وگو"}
              </button>
            </div>;
    const reviewButton=r.paper&&<button aria-haspopup={full?undefined:"dialog"} className="reviewTrigger" onClick={()=>onReview(r)}>پاسخ تشریحی</button>;
    return <div className={"examResultBody"+(full?" phoneExamResult":"")}>
      <div className="examResultMetrics">
      {full&&<><div className="phoneExamFacts"><small>{r.source&&r.source!=="نامشخص"?r.source:""}{r.examDate?" · "+examDay(r.examDate):""}</small><small>{fa(r.correct+r.wrong+r.blank)} سؤال</small></div><div className="phoneExamScore"><strong><bdi>{fa(r.percent)}٪</bdi></strong><small>درصد خالص</small></div><ScoreStrip score={r}/>{"officialVerification" in r&&r.officialVerification==="unverified-coach-import"&&<small>کلید رسمی تأیید نشده</small>}</>}
            <dl className="examResultCounts">
              <div><dt>درست</dt><dd>{fa(r.correct)}</dd></div>
              <div><dt>غلط</dt><dd>{fa(r.wrong)}</dd></div>
              <div><dt>نزده</dt><dd>{fa(r.blank)}</dd></div>
            </dl>
            {(r.scaled!=null||r.rank!=null)&&<div className="examRankLine">
              {r.scaled!=null&&<span>تراز <b>{fa(r.scaled)}</b></span>}
              {r.rank!=null&&<span>رتبه <b>{fa(r.rank)}</b></span>}
            </div>}
      </div>
      {compactBody&&actions}{compactBody&&reviewButton}
      {Array.isArray(r.rows)&&r.rows.length>0&&<QuestionBreakdown rows={r.rows} open={full||undefined} compactCoach={compactCoach}/>}
      {!compactBody&&reviewButton}{!compactBody&&actions}
    </div>;
  };
  const current=phone&&((desktop?filtered:results).find(r=>r._id===detail)||(wide?filtered[0]:undefined));
  return <section className="studentExamResults" data-adaptive-detail={wide&&!!results.length||undefined}>
    {(!phone||!!results.length)&&<div className="examResultsHeading">
      <button type="button" className="addResult" onClick={newSheet}><ClipboardCheckIcon aria-hidden="true"/>ثبت پاسخ‌نامه</button>
      <button type="button" className="discussScore" onClick={openFiles}><DocumentTextIcon aria-hidden="true"/>{coach ? "فایل‌های کارنامه" : "ارسال کارنامه"}</button>
    </div>}
    {!results.length && (compactCoach?<ExamEmpty art="results">هنوز کارنامه‌ای ثبت نشده</ExamEmpty>:phone?<><ExamEmpty art="results">هنوز کارنامه‌ای ثبت نشده</ExamEmpty><button type="button" className="addResult" onClick={newSheet}>ثبت پاسخ‌نامه<AltArrowLeftIcon/></button><button type="button" className="discussScore" onClick={openFiles}>ارسال کارنامه<UploadIcon/></button></>:<div className="examEmpty">کارنامه‌ای ثبت نشده است.</div>)}
    {!!results.length && <>
      {(phone||results.length > 1) && <>
        <label className="phoneResultSearch">{(phone||compactCoach)&&<MagnifierIcon aria-hidden="true"/>}<input type="search" className="findResult" value={query} onChange={event => search(event.target.value)}
          aria-label="جست‌وجو در کارنامه‌ها" placeholder="نام آزمون، درس یا مبحث" /></label>
      </>}
      {!filtered.length && <p role="status">کارنامه‌ای پیدا نشد. <button type="button" onClick={()=>search("")}>پاک کردن جست‌وجو</button></p>}
      {desktop?<div className="examResultList desktopExamTable desktopSurface"><table className="desktopDataTable"><colgroup><col style={{width:"42%"}}/><col style={{width:"19%"}}/><col style={{width:"13%"}}/><col style={{width:"13%"}}/><col style={{width:"13%"}}/></colgroup><thead><tr><th>آزمون</th><th>درصد</th><th>درست</th><th>غلط</th><th>نزده</th></tr></thead><tbody>{filtered.map(r=><tr key={r._id} data-selected={current&&current._id===r._id||undefined}><th scope="row"><DesktopRowButton className="desktopExamSelect" aria-pressed={!!current&&current._id===r._id} onClick={()=>setDetail(r._id)}><b>{r.title}</b><small>{r.source&&r.source!=="نامشخص"?r.source:""}{r.examDate?" · "+examDay(r.examDate):""}</small>{"officialVerification" in r&&r.officialVerification==="unverified-coach-import"&&<small>کلید رسمی تأیید نشده</small>}</DesktopRowButton></th><td><bdi>{fa(r.percent)}٪</bdi></td><td>{fa(r.correct)}</td><td>{fa(r.wrong)}</td><td>{fa(r.blank)}</td></tr>)}</tbody></table></div>:<div className="examResultList">
        {filtered.map(r=><details className="studentExamResult" key={r._id}>
          <summary aria-current={wide&&current&&current._id===r._id?"true":undefined} onClick={e=>{if(phone){e.preventDefault();setDetail(r._id)}}}>
            <span className="examResultTitle"><b>{r.title}</b><small>{r.source&&r.source!=="نامشخص"?r.source:fa(r.correct+r.wrong+r.blank)+" سؤال"}{r.examDate?" · "+examDay(r.examDate):""}</small>{"officialVerification" in r&&r.officialVerification==="unverified-coach-import"&&<small>کلید رسمی تأیید نشده</small>}</span>
            {phone&&<span className="phoneResultCounts"><span>{fa(r.correct)} درست</span><span>{fa(r.wrong)} غلط</span><span>{fa(r.blank)} نزده</span></span>}<span className="scorePreview">
              <strong className="examResultPercent"><bdi>{fa(r.percent)}٪</bdi></strong>
              <ScoreStrip score={r}/>
              <small>{phone?"درصد خالص":r.wrong + r.blank ? fa(r.wrong + r.blank) + " برای مرور" : "بدون خطا"}</small>{phone&&<AltArrowLeftIcon/>}
            </span>{compactCoach&&<AltArrowDownIcon aria-hidden="true" className="coachResultChevron"/>}
          </summary>
          {!phone&&renderBody(r)}
        </details>)}
      </div>}
    </>}
    {current&&!reviewing&&(wide?<div className="adaptiveExamDetail"><h3>{current.title}</h3>{renderBody(current,true)}</div>:<TaskPage title={current.title} close={()=>setDetail(undefined)}>{renderBody(current,true)}</TaskPage>)}
  </section>;
}
export function Exams({ ctx, onChat, onPlan, selected, selectResult, prepareMessage,caseReads }: {
  caseReads?: PanelReadCache;
  ctx: Context;
  prepareMessage: (text: string) => void;
  onChat: () => void;
  onPlan?: (v:ExamPlanHandoff) => void;
  selected?: string;
  selectResult: (id?: string) => void;
}) {
  const { s, coach, base, reload, notify } = ctx,
    path = "exams/" + s.student,
    advisor = "advisor/" + s.student;
  const [data, set] = useState<Scores | undefined>(()=>caseReads?.peek<Scores>(path)),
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
  const [section, setTab] = useState("");
  const layout=useStudentLayout(),compactCoach=usePhoneLayout(767)&&coach,compactStudent=usePhoneLayout(),phone=(compactStudent||layout.student)&&!coach;
  const tab = section || (phone||compactCoach||data?.results.length ? "results" : "sheet");
  const [revision, resetSheet] = useState(0);
  const [paperIndex,setPaperIndex]=useState(0),[paperReview,setPaperReview]=useState(false),[uploadOpen,setUploadOpen]=useState(false),[uploadBlocked,setUploadBlocked]=useState(false);
  const [answers, setAnswers] = useState<number[]>([]);
  const answered = answers.filter(Boolean).length;
  const filesPanel = useRef<HTMLDetailsElement>(null),coachFiles=useRef<HTMLHeadingElement>(null);
  const openFiles = () => {
    if(phone){setUploadOpen(true);return;}
    if(compactCoach){setTab("tools");requestAnimationFrame(()=>{coachFiles.current?.focus({preventScroll:true});coachFiles.current?.scrollIntoView({block:"start"});});return;}
    const panel = filesPanel.current;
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
      const active = top.current?.querySelector<HTMLButtonElement>('[aria-pressed=true]');
      active?.focus({preventScroll:true});
      active?.scrollIntoView({block:"nearest"});
    });
  };
  const requests=useRef(createLatestRequestGate());
  const load = async (force=true) => {
    const generation=requests.current.begin();
    try{
      const latest=caseReads?await caseReads.read<Scores>(path,()=>api(path),force):await api(path);
      if(requests.current.isCurrent(generation)){set(latest);fail("");}
    }catch(error){if(requests.current.isCurrent(generation)){if([401,403].includes((error as {status?:number})?.status||0))set(undefined);throw error;}}
  };
  useEffect(() => {
    load(false).catch((e) => fail(e.message));
    let active = true;
    setExternalEligible(false);
    setExternalConsent(false);
    setPlanningConsentRequired(false);
    api(advisor + "/availability").then((v) => {
      if (active) { setExternalEligible(v.eligible === true); setExternalConsent(v.consented === true); setPlanningConsentRequired(v.planningConsentRequired === true); allow(v.consented === true); }
    }).catch(() => {});
    return () => { active = false;requests.current.invalidate(); };
  }, [advisor,caseReads]);
  if (!data&&(phone||compactCoach))return <section className="phoneExamLoading" aria-busy={!error}>{error?<><p role="alert">دریافت آزمون‌ها ناموفق بود. اتصال را بررسی کن.</p><button type="button" className="primary" onClick={()=>{fail("");load().catch(e=>fail(e.message))}}>تلاش مجدد</button></>:<><p role="status">در حال دریافت آزمون‌ها…</p><div className="phoneExamSkel" aria-hidden="true"><i/><i/><i/></div></>}</section>;
  if (!data) return error ? (
    <div className="panel" role="alert">
      {error} <button type="button" onClick={()=>{fail("");load().catch(e=>fail(e.message));}}>تلاش مجدد</button>
    </div>
  ) : <p role="status">دریافت آزمون‌ها…</p>;
  async function start(r: Resource) {
    try {
      const next = await api(path + "/test/" + r._id);
      setAnswers(next.items.map(() => 0));
      setPaperIndex(0);setPaperReview(false);
      test({ ...next, key: r._id });
    } catch (e) {
      notify(String(e));
    }
  }
  const FilesContainer=phone||compactCoach?"section":"details";
  const metadata=coach&&data.level>=2&&<Suspense fallback={<small role="status">در حال آماده‌سازی ورود فراداده…</small>}><ExamMetadataImport key={s.student} student={s.student} onCommitted={load} compactCoach={compactCoach}/></Suspense>;
  return (
    <div className={"examsPage examsPage--" + (coach ? "coach" : "student")+(phone?" phoneExamSecondary":"")+(compactCoach?" coachExamR2":"")}>
    <div className="examPageHead">
      <h2 className={phone?"sr-only":undefined}>آزمون‌ها</h2>
      <button type="button" onClick={onChat} aria-label="گفت‌وگوی آزمون"><ChatSquareIcon aria-hidden="true"/>{!phone&&"گفت‌وگوی آزمون"}</button>
    </div>
    <div className="studentExamWorkspace">
      {!coach && (!phone||tab==="results")&&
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
              <span>{phone&&<small>آزمون تعیین‌شده</small>}{e.body}</span><b>{phone?"شروع":"شروع آزمون"}</b>
            </button>
          ))}
      <div className="examSections" ref={top} role="group" aria-label="بخش‌های آزمون">
        {([
          ["sheet","پاسخ‌نامه",ClipboardCheckIcon],
          ["results","کارنامه‌ها",DocumentTextIcon],
          ["analysis","تحلیل",ChartSquareIcon],
          ["tools","منابع",Book2Icon],
        ] as const).map(([key,title,Icon])=>
          <button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)}><Icon aria-hidden="true"/>{title}</button>)}
      </div>
      <div hidden={tab!=="sheet"} className="examSection">
        <ExamSheet phone={phone} compactCoach={compactCoach} headerActive={tab==="sheet"} key={revision} path={path} coach={coach} back={()=>move("results")} refresh={async()=>{
          await load();
          selectResult(undefined);
          resetSheet(current=>current+1);
          move("results");
        }}/>
      </div>
      <div hidden={tab!=="results"} className="examSection">
        <CaseExamResults phone={phone} compactCoach={compactCoach} key={revision} reviewing={!!review} newSheet={()=>move("sheet")} openFiles={openFiles} prepareMessage={prepareMessage} analyze={id=>{selectResult(id);move("analysis");}} results={data.results} coach={coach} onReview={async r=>{try{show(await api(path+"/review/"+r._id));}catch(e){notify(String(e));}}}/>
      </div>
      <div hidden={tab!=="tools"} className="examSection">
      <div className="studentExamTools">
      <Library caseReads={caseReads} mobileStudent={phone||compactCoach} compactCoach={compactCoach} start={coach ? undefined : start} />
      {!compactCoach&&metadata}
      <FilesContainer className={phone||compactCoach?"phoneExamFiles":"panel"} ref={phone||compactCoach?undefined:filesPanel}>
        {compactCoach?<h3 ref={coachFiles} tabIndex={-1} className="coachFileHeading">فایل کارنامه · {fa(data.files.length)}</h3>:phone?<div className="phoneFileHead"><b>فایل کارنامه</b><button type="button" className="sendExamFile" onClick={()=>setUploadOpen(true)}><UploadIcon/>ارسال فایل</button></div>:<summary>
          <DocumentTextIcon />
          فایل کارنامه • {fa(data.files.length)}
        </summary>}
        {coach && !data.files.length && (compactCoach?<div className="examTrueEmpty"><img alt="" src="/chat-empty-files.webp"/><b>هنوز فایلی ارسال نشده</b></div>:<small>فایلی ارسال نشده است.</small>)}
        {!coach&&!phone&&<ExamReportUpload path={path} refresh={load}/>}
        {!data.files.length&&phone&&<p className="emptyExamFiles">هنوز فایلی ارسال نشده است.</p>}
        <div className={phone||compactCoach?"phoneFileRows":undefined}>{data.files.map((f) => (
          <div className={phone||compactCoach?"phoneFileRow":"row"} key={f._id}>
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
                  a.download = f.name || "report." + b.type.split("/")[1];
                  a.click();
                  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
                } catch (e) {
                  notify(String(e));
                }
              }}
            >
              {phone||compactCoach?<><span><b>{f.name||"کارنامه"}</b><small>{new Date(f.at).toLocaleDateString("fa-IR-u-ca-persian",{timeZone:"Asia/Tehran"})}</small></span><DownloadIcon aria-hidden="true"/></>:<>دریافت {new Date(f.at).toLocaleDateString("fa-IR-u-ca-persian",{timeZone:"Asia/Tehran"})}</>}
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
               aria-label="حذف فایل کارنامه">
                {phone?<TrashBinTrashIcon aria-hidden="true"/>:"حذف"}
              </button>
            )}
          </div>
        ))}</div>
      </FilesContainer>
      {compactCoach&&metadata}
      </div>
      </div>
      {uploadOpen&&<TaskPage title="ارسال کارنامه" close={()=>{if(uploadBlocked){notify("ابتدا وضعیت ارسال فایل را بررسی کن.");return}setUploadOpen(false)}}><ExamReportUpload path={path} refresh={load} onBlock={setUploadBlocked} close={()=>{setUploadBlocked(false);setUploadOpen(false);move("tools")}}/></TaskPage>}
      {paper && (
        <TaskPage title={paperReview?"مرور پاسخ‌ها":paper.title} close={async () => {
          if (!answered || await askUser("خروج از آزمون", "پاسخ‌های ثبت‌نشده از دست می‌روند.", "خروج"))
            test(undefined);
        }}>
          <div className={"answerProgress"+(phone?" phoneExamProgress":"")} >
            <progress aria-label="پیشرفت آزمون" value={answered} max={paper.items.length} />
            <span role="status">{fa(answered)} از {fa(paper.items.length)} پاسخ داده شده</span>
            <b>{fa(paper.items.length-answered)} نزده</b>
            {phone&&!paperReview&&<div className="paperJump" role="group" aria-label="رفتن به سؤال">{paper.items.map((_,i)=><button type="button" key={i} aria-current={paperIndex===i?"step":undefined} aria-label={"سؤال "+fa(i+1)+(answers[i]?"، پاسخ داده‌شده":"، نزده")} onClick={()=>setPaperIndex(i)}>{fa(i+1)}{!!answers[i]&&<CheckIcon aria-hidden="true"/>}</button>)}</div>}
          </div>
          <Form
            label={phone&&!paperReview?"مرور و ثبت پاسخ‌ها":"ثبت نهایی پاسخ‌ها"}
            save={async (v) => {
              if(phone&&!paperReview){setPaperReview(true);return;}
              if(phone&&!await askUser("ثبت نهایی پاسخ‌ها",fa(answered)+" پاسخ ثبت‌شده · "+fa(paper.items.length-answered)+" نزده","ثبت نهایی"))return;
              await api(path + "/submit", {
                paper: paper.key,
                answers: phone?answers:paper.items.map((_, i) => +v[i]),
              });
              test(undefined);
              await load();
              move("results");
            }}
          >
            {paper.items.map((q, i) => (
              <fieldset key={i} className="paperQuestion" hidden={phone&&(paperReview||i!==paperIndex)}>
                <legend>
                  <span>{phone?"سؤال ":""}{fa(i + 1)}</span> {q.prompt}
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
                      {phone&&<small>{value?fa(value):"—"}</small>}{o}
                    </label>
                  );
                })}
              </fieldset>
            ))}
            {phone&&paperReview&&<div className="paperReviewList">{paper.items.map((_,i)=><button type="button" key={i} onClick={()=>{setPaperIndex(i);setPaperReview(false)}}><b>سؤال {fa(i+1)}</b><span>{answers[i]?"گزینه "+fa(answers[i]):"نزده"}</span><AltArrowLeftIcon/></button>)}</div>}
            {phone&&paperReview&&<p className="paperReviewWarning">بعد از ثبت نهایی، پاسخ‌ها قابل تغییر نیستند.</p>}
            {phone&&!paperReview&&<div className="paperStep"><button type="button" disabled={paperIndex===0} onClick={()=>setPaperIndex(i=>i-1)}>قبلی<AltArrowRightIcon aria-hidden="true"/></button><button type="button" className="primary" disabled={paperIndex>=paper.items.length-1} onClick={()=>setPaperIndex(i=>i+1)}>بعدی<AltArrowLeftIcon aria-hidden="true"/></button></div>}
          </Form>
          {phone&&paperReview&&<button type="button" className="paperReviewBack" onClick={()=>setPaperReview(false)}>بازگشت به آزمون</button>}
        </TaskPage>
      )}
      {review && <AnswerReview phone={phone||compactCoach} review={review} close={() => show(undefined)} />}
      <div hidden={tab!=="analysis"} className="examSection">
      {!!data.results.length&&<ExamEvidencePanel phone={phone} compactCoach={compactCoach} prepareMessage={prepareMessage} key={s.student} selectedResult={selected} onSelect={selectResult} results={data.results} serviceLevel={data.level} coach={coach} advisor={coach?advisor:undefined} externalAvailable={externalEligible&&externalConsent&&data.level>=2} onPlan={coach?onPlan:undefined} disabledReason={!externalEligible||!externalConsent?"مدل بیرونی برای این پرونده فعال نیست.":data.level<2?"سطح دسترسی لازم برای مدل بیرونی فعال نیست.":""}/>}
        {!data.results.length && <div className="examEmpty">
          {phone||compactCoach?<ExamEmpty art="analysis">هنوز داده‌ای برای تحلیل نیست</ExamEmpty>:<p>کارنامه‌ای ثبت نشده است.</p>}
          <button type="button" onClick={()=>move("sheet")}>ثبت پاسخ‌نامه</button>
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
          <p role="status">دستیار آنلاین غیرفعال است.</p>
        ) : data.level < 2 ? (
          <p>ویژهٔ {PLAN_NAMES.smart} و {PLAN_NAMES.all}</p>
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
                نوع تحلیل
                <select name="operation">

                  <option value="weekly">عملکرد هفته و تنظیم حجم</option>
                  <option value="meeting">آمادگی پیش از جلسه</option>
                  <option value="recovery">پیشنهاد جبران</option>
                </select>
              </label>
            ) : null}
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
  close,phone=false,
}: {
  review: Review;
  close: () => void;
  phone?:boolean;
}) {
  const [missed, filter] = useState(phone);
  const mistakes = review.items.filter(
    (q, i) => review.answers[i] !== q.answer,
  ).length;
  const Container=phone?TaskPage:PlannerDrawer;
  return (
    <Container title="بررسی پاسخ‌ها" subtitle={phone?undefined:fa(review.items.length - mistakes)+" پاسخ درست از "+fa(review.items.length)+" سؤال"} close={close}>
      {phone&&<div className="answerReviewSummary"><b>{fa(review.items.length-mistakes)} درست از {fa(review.items.length)} سؤال</b><small>{fa(review.items.length-mistakes)} درست · {fa(review.answers.filter((a,i)=>a!==0&&a!==review.items[i]?.answer).length)} غلط · {fa(review.answers.filter(a=>!a).length)} نزده</small></div>}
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
          <article className={"answerReview"+(phone?" phoneAnswerReview":"")} key={i} data-status={correct?"درست":answer?"غلط":"نزده"}>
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
    </Container>
  );
}
