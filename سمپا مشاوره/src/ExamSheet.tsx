import {useMobilePageBack} from "./MobilePageBack";
import { useRef, useState, type FormEvent } from "react";
import {
  AltArrowLeftIcon,
  AltArrowRightIcon,
  ClipboardCheckIcon,
} from "@solar-icons/react/bold-duotone";
import { api, fa } from "./ui";
import { AnswerRow,ScoreStrip } from "./AnswerRow";
import { ExamDateFields,examDay } from "./examDateFields";
import { netPercent } from "../examEvidence";
import {
  EXAM_SOURCES,
  EXAM_DIFFICULTIES,
  EXTERNAL_SCORE_RULE,
  normalizeAnswerString,
  previewExternalAnswers,
} from "../externalExamInput";

const pageSize = 10;
const limit = 200;
const emptySheet = () => Array<number>(limit).fill(0);
const pageOf = (index: number) => Math.floor(index / pageSize);
type Props = {
  path: string;
  coach: boolean;
  phone?:boolean;
  compactCoach?:boolean;
  refresh: () => Promise<void>;
  back?:()=>void;
  headerActive?:boolean;
};

export function ExamSheet({ path, coach, refresh,back,compactCoach=false,phone=false,headerActive=true }: Props) {
  const compact=phone||compactCoach,[info,showInfo]=useState(false),[reviewing,setReviewing]=useState(false);
  const [meta,setMeta]=useState<Record<string,FormDataEntryValue>>({}),[date,setDate]=useState(""),[datePartial,setDatePartial]=useState(false),[rule,setRule]=useState(false);
  const [size, setSize] = useState("10");
  const [page, setPage] = useState(0);
  const [answers, setAnswers] = useState(emptySheet);
  const [keys, setKeys] = useState(emptySheet);
  const [keyMode, setKeyMode] = useState(false);
  const [missing, markMissing] = useState<number>();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const sharedBack=useMobilePageBack({title:"ثبت پاسخ‌نامه",onBack:()=>back?.(),enabled:phone&&!coach&&headerActive&&!!back&&!saved,disabled:busy,priority:20,label:"بازگشت به آزمون‌ها"});
  const lock = useRef(false);
  const grid = useRef<HTMLDivElement>(null);
  const count = +size || 1;
  const start = page * pageSize;
  const pages = Math.ceil(count / pageSize);
  const active = keyMode ? keys : answers;
  const filled = active.slice(0, count).filter(Boolean).length;
  const firstMissing = keys.slice(0, count).indexOf(0);
  const score =
    firstMissing < 0
      ? previewExternalAnswers(
          answers.slice(0, count).join(""),
          keys.slice(0, count).join(""),
        )
      : undefined;

  function resize(value: string) {
    const n = Math.min(limit, Math.max(1, Number(value)));
    setSize(value ? String(n) : "");
    setPage((current) => Math.min(current, pageOf(n - 1)));
    markMissing(undefined);
  }
  function choose(index: number, choice: number) {
    const update = keyMode ? setKeys : setAnswers;
    update((current) => {
      const next = current.slice();
      next[index] = choice;
      return next;
    });
    if (missing === index) markMissing(undefined);
  }
  function jump(next: number, index?: number) {
    setPage(next);
    requestAnimationFrame(() => {
      const target =
        index === undefined
          ? grid.current
          : grid.current?.querySelector<HTMLButtonElement>(
              '[data-index="' + index + '"] button',
            );
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({
        block: index === undefined ? "start" : "center",
      });
    });
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (lock.current || saved) return;
    if(compact&&!keyMode){setKeyMode(true);jump(pageOf(Math.max(0,firstMissing)),firstMissing<0?undefined:firstMissing);return;}
    if (!score) {
      setKeyMode(true);
      if (keyMode) markMissing(firstMissing);
      jump(pageOf(firstMissing), firstMissing);
      return;
    }
    if(compact&&!info){showInfo(true);requestAnimationFrame(()=>document.querySelector<HTMLElement>(".examSheet--phone .sheetInfo input")?.focus({preventScroll:true}));return;}
    const form = event.currentTarget;
    if(datePartial){setError("تاریخ را کامل و معتبر وارد کن یا پاک کن.");form.querySelector<HTMLElement>(".examDateFields select")?.focus();return;}
    if (!form.reportValidity()) return;
    const values = Object.fromEntries(new FormData(form));
    if(compact&&!reviewing){setMeta(values);setReviewing(true);setError("");requestAnimationFrame(()=>form.querySelector<HTMLElement>(".sheetStageTitle")?.scrollIntoView({block:"start"}));return;}
    if(compact&&!rule)return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await api(path + "/external", {
        ...values,
        scaled: values.scaled || undefined,
        rank: values.rank || undefined,
        examDate: date || undefined,
        scoringRule: EXTERNAL_SCORE_RULE,
        answers: score.answers,
        key: score.key,
      });
      // A failed refresh must never repeat an accepted submission.
      setSaved(true);
      await refresh();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  if (saved)
    return (
      <div className="panel examEmpty" role="status">
        کارنامه ثبت شد.
        {!busy && (
          <button
            type="button"
            onClick={async () => {
              setBusy(true);
              try {
                await refresh();
              } catch {
                setBusy(false);
              }
            }}
          >
            دریافت مجدد کارنامه‌ها
          </button>
        )}
      </div>
    );

  const pager=pages > 1 && (
          <div className="sheetPages">
            <button
              type="button"
              aria-label="سؤال‌های قبلی"
              disabled={page === 0}
              onClick={() => jump(page - 1)}
            >
              <AltArrowRightIcon />
            </button>
            <select
              aria-label="بازهٔ سؤال‌ها"
              value={page}
              onChange={(e) => jump(+e.target.value)}
            >
              {Array.from({ length: pages }, (_, i) => (
                <option key={i} value={i}>
                  {fa(i * pageSize + 1)} تا{" "}
                  {fa(Math.min(count, (i + 1) * pageSize))}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-label="سؤال‌های بعدی"
              disabled={page === pages - 1}
              onClick={() => jump(page + 1)}
            >
              <AltArrowLeftIcon />
            </button>
          </div>
        );
  const progress=<div className="sheetProgress">
            <span aria-live="polite">
              {fa(filled)} از {fa(count)}
            </span>
            <progress
              aria-label={keyMode ? "کلیدهای ثبت‌شده" : "پاسخ‌های ثبت‌شده"}
              value={filled}
              max={count}
            />
          </div>;
  const step=info?2:keyMode?1:0;
  return (
    <form className={"examSheet"+(compact?" examSheet--phone":"")+(compactCoach?" examSheet--coachCompact":"")} onSubmit={submit} noValidate>
      {phone&&<div className="examSheetStage"><div><small className={sharedBack?"sr-only":undefined}>{"ثبت پاسخ‌نامه"}</small><small style={sharedBack?{marginInlineStart:"auto"}:undefined}>{fa(step+1)} از ۳</small></div><div aria-hidden="true">{[0,1,2].map(n=><i key={n} data-done={n<=step}/>)}</div><div className="sheetStageTitle"><h2>{["پاسخ‌نامهٔ من","کلید صحیح",reviewing?"مرور کارنامه":"مشخصات آزمون"][step]}</h2>{back&&!sharedBack&&<button type="button" aria-label="بازگشت به آزمون‌ها" onClick={back}><AltArrowRightIcon aria-hidden="true"/></button>}</div></div>}
      <fieldset disabled={busy} className="sheetPaper" hidden={compact&&info} aria-label="پاسخ‌نامه">
        <div className="sheetTop">
          <b>تعداد سؤال</b>
          <div className="sheetSize" dir="ltr">
            <button
              type="button"
              aria-label="کاهش تعداد سؤال"
              disabled={count <= 1}
              onClick={() => resize(String(count - 1))}
            >
              −
            </button>
            <input
              aria-label="تعداد سؤال"
              inputMode="numeric"
              autoComplete="off"
              value={size ? fa(count) : ""}
              onFocus={(e) => e.target.select()}
              onBlur={() => resize(String(count))}
              onChange={(event) => {
                const next = normalizeAnswerString(event.target.value);
                if (/^\d*$/.test(next)) resize(next);
              }}
            />
            <button
              type="button"
              aria-label="افزایش تعداد سؤال"
              disabled={count >= limit}
              onClick={() => resize(String(count + 1))}
            >
              +
            </button>
          </div>
        </div>
        {phone?progress:<div className="sheetMode" role="group" aria-label="نوع پاسخ">
          <button
            type="button"
            aria-pressed={!keyMode}
            onClick={() => {
              setKeyMode(false);
              markMissing(undefined);
            }}
          >
            {coach ? "پاسخ دانش‌آموز" : "پاسخ‌های من"}
          </button>
          <button
            type="button"
            aria-pressed={keyMode}
            onClick={() => setKeyMode(true)}
          >
            کلید صحیح
          </button>
        </div>}
        {phone&&pager}{compactCoach&&<div className="coachSheetNav">{progress}{pager}</div>}
        <div ref={grid} tabIndex={-1} className="sheetBoard" data-key={keyMode}>
          {!compact&&progress}
          {missing !== undefined && (
            <small role="alert">
              کلید سؤال {fa(missing + 1)} را انتخاب کن.
            </small>
          )}
          {compact&&<div className="sheetLabels" aria-hidden="true">{["سؤال","۱","۲","۳","۴",keyMode?"وضعیت":"نزده"].map(v=><span key={v}>{v}</span>)}</div>}
          <div
            className="sheetChoices"
            data-split={count - start > 5}
            key={start}
          >
            {Array.from(
              { length: Math.min(pageSize, count - start) },
              (_, i) => {
                const index = start + i;
                return (
                  <AnswerRow
                    key={index}
                    index={index}
                    value={active[index]}
                    missing={missing === index}
                    onChange={choose}
                    extra={compact?(keyMode?"key":"blank"):undefined}
                  />
                );
              },
            )}
          </div>
        </div>
        {!compact&&pager}
      </fieldset>
      {compact&&!info&&<div className="sheetStepActions">{keyMode&&!compactCoach&&<button type="button" onClick={()=>{setKeyMode(false);markMissing(undefined);}}>بازگشت به پاسخ‌ها</button>}<button type="submit" className="primary">{keyMode?(compactCoach?"مشخصات و مرور":"مرور و ثبت کارنامه"):"ورود کلید صحیح"}<AltArrowLeftIcon aria-hidden="true"/></button></div>}
      {compactCoach&&info&&<div className="sheetStageTitle"><h2>{reviewing?"مرور قبل از ثبت":"مشخصات آزمون"}</h2><button type="button" aria-label="بازگشت" onClick={()=>reviewing?setReviewing(false):showInfo(false)}><AltArrowRightIcon aria-hidden="true"/></button></div>}<fieldset className="sheetInfo" hidden={compact&&(!info||reviewing)} disabled={busy} aria-label="مشخصات آزمون">

        <label>
          نام آزمون
          <input name="title" maxLength={140} required pattern=".*\S.*" />
        </label>
        <div className="sheetPair">
          <label>
            درس
            <input name="subject" maxLength={140} required pattern=".*\S.*" />
          </label>
          <label>
            مبحث
            <input name="topic" maxLength={140} required pattern=".*\S.*" />
          </label>
        </div>
        <details
          onInvalidCapture={(event) => {
            event.currentTarget.open = true;
          }}
        >
          <summary>جزئیات اختیاری</summary>
          <div className="sheetPair">
            <label>
              منبع
              <select name="source" defaultValue="نامشخص">
                {EXAM_SOURCES.map((source) => (
                  <option key={source}>{source}</option>
                ))}
              </select>
            </label>
            <label>
              سطح
              <select name="difficulty" defaultValue="نامشخص">
                {EXAM_DIFFICULTIES.map((level) => (
                  <option key={level}>{level}</option>
                ))}
              </select>
            </label>
            <label>
              تراز
              <input name="scaled" type="number" min={0} max={99999} />
            </label>
            <label>
              رتبه
              <input name="rank" type="number" min={1} max={9999999} />
            </label>
          </div>
          <ExamDateFields onChange={(v,incomplete)=>{setDate(v);setDatePartial(incomplete);setError("")}} />
        </details>
        {!compact&&score && (
          <div className="sheetScore" role="status">
            <strong>
              <bdi>{fa(netPercent(score)!)}٪</bdi>
            </strong>
            <span>{fa(score.correct)} درست</span>
            <span>{fa(score.wrong)} غلط</span>
            <span>{fa(score.blank)} نزده</span>
          </div>
        )}
        {!compact&&<label className="sheetRule"><input type="checkbox" required name="confirmRule" /> نمرهٔ منفی یک‌سوم</label>}
        {error && <small role="alert">{error}</small>}
        <button type="submit" className="primary">
          <ClipboardCheckIcon aria-hidden="true" />
          {compact ? "مرور کارنامه" : busy
            ? "در حال ثبت…"
            : !score && !keyMode
              ? "ورود کلید"
              : "ثبت کارنامه"}
        </button>
        {compact&&<button type="button" onClick={()=>showInfo(false)}>ویرایش کلید</button>}
      </fieldset>
      {compact&&reviewing&&score&&<section className="sheetFinalReview"><dl className="reviewMeta">{[["نام آزمون",meta.title],["درس و مبحث",String(meta.subject)+" · "+String(meta.topic)],["تعداد سؤال",fa(count)],...(date?[["تاریخ آزمون",examDay(date)]]:[]),...(compactCoach&&meta.source&&meta.source!=="نامشخص"?[["منبع",meta.source]]:[])].map(([label,v])=><div key={String(label)}><dt>{label as string}</dt><dd>{String(v)}</dd></div>)}</dl><div className="sheetScore"><strong><bdi>{fa(netPercent(score)!)}٪</bdi><small>درصد خالص</small></strong><ScoreStrip score={score}/><div className="examResultCounts">{[["درست",score.correct],["غلط",score.wrong],["نزده",score.blank]].map(([label,n])=><div key={label}><dt>{label}</dt><dd>{fa(Number(n))}</dd></div>)}</div></div><label className="sheetRule"><input type="checkbox" required checked={rule} onChange={e=>setRule(e.target.checked)}/>نمرهٔ منفی یک‌سوم را تأیید می‌کنم.</label>{error&&<small role="alert">{error}</small>}<button type="submit" className="primary" disabled={!rule||busy}><ClipboardCheckIcon/>{busy?"در حال ثبت…":"ثبت کارنامه"}</button><button type="button" onClick={()=>setReviewing(false)}>ویرایش مشخصات</button></section>}
    </form>
  );
}
