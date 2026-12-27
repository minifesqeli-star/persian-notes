import { useState } from "react";
import {
  Book2Icon,
  CalendarDateIcon,
  AltArrowDownIcon,
} from "@solar-icons/react/bold-duotone";
import { fa } from "./ui";
import { normalize } from "../saie/library";
import {
  schoolBooks,
  asciiDigits,
  examBooks,
  providers,
  schoolYear,
  type LocalExam,
  type Provider,
  type ResourcePick,
} from "../saie/studyPack";
import type { SaieGrade, SaieField } from "../saieIntegrationProfile";

export function StudySources({
  grade,
  field,
  provider,
  changeProvider,
  exams,
  exam,
  missingDate,
  onCalendar,
  analysis,
  changeAnalysis,
  select,
  confirmed,
  confirm,
  attendance,
  confirmAttendance,
  analysisStart,
  changeAnalysisStart,
  picks,
  setPicks,
  restricted,
  restrict,
}: {
  grade: SaieGrade | "";
  field: SaieField | "";
  provider: Provider | "";
  changeProvider: (p: Provider | "") => void;
  exams: LocalExam[];
  exam?: LocalExam;
  missingDate: boolean;
  onCalendar: boolean;
  analysis: boolean;
  changeAnalysis: (v: boolean) => void;
  select: (id: string) => void;
  confirmed: boolean;
  confirm: (value: boolean) => void;
  attendance: boolean;
  confirmAttendance: (value: boolean) => void;
  analysisStart: string;
  changeAnalysisStart: (value: string) => void;
  picks: ResourcePick[];
  setPicks: (value: ResourcePick[]) => void;
  restricted: boolean;
  restrict: (value: boolean) => void;
}) {
  const [query, search] = useState(""),
    [tab, setTab] = useState("school");
  const books = schoolBooks(grade, field),
    refs = examBooks(grade, field);
  const visible = books.filter((b) =>
    normalize(b.title + b.units.join(" ")).includes(
      normalize(asciiDigits(query)),
    ),
  );
  const matches = refs.filter((b) =>
    normalize(b.title + b.bookCode).includes(normalize(asciiDigits(query))),
  );
  const toggle = (pick: ResourcePick) => {
    const found = picks.find(
      (x) => x.bookId === pick.bookId && x.unit === pick.unit,
    );
    setPicks(found ? picks.filter((x) => x !== found) : [...picks, pick]);
  };
  const count = picks.length + (confirmed && exam ? exam.references.length : 0);
  return (
    <div className="studySources">
      <details className="studyFold studyExam">
        <summary>
          <CalendarDateIcon />
          <span>آزمون هدف</span>
          <strong>
            {provider
              ? attendance && exam ? providers[provider] + " · " + exam.label : "اختیاری · " + providers[provider]
              : "بدون آزمون"}
          </strong>
          <AltArrowDownIcon />
        </summary>
        <div className="studyPad">
          <div role="group" aria-label="برگزارکننده" className="studyToggle">
            {(["", "maz", "kanoon"] as const).map((x) => (
              <button
                type="button"
                aria-pressed={x === provider}
                onClick={() => changeProvider(x)}
                key={x}
              >
                {x ? providers[x] : "بدون آزمون"}
              </button>
            ))}
          </div>
          {provider &&
            (exams.length ? (
              <>
                <label>
                  تاریخ آزمون
                  <select
                    aria-label="تاریخ آزمون"
                    value={exam?.id ?? ""}
                    onChange={(e) => select(e.target.value)}
                  >
                    {missingDate && <option value="">بدون تاریخ منطبق</option>}
                    {exams.map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.label}
                        {e.references.length ? " · دارای محدوده" : ""}
                      </option>
                    ))}
                  </select>
                </label>
                {exam && <label className="saieCheck">
                  <input type="checkbox" checked={attendance} onChange={(e) => confirmAttendance(e.target.checked)} />
                  دانش‌آموز در این آزمون شرکت می‌کند؛ تاریخ در برنامه اعمال شود
                </label>}
                {attendance && onCalendar && (
                  <>
                    <label className="saieCheck">
                      <input type="checkbox" checked={analysis} onChange={(e) => changeAnalysis(e.target.checked)} />
                      تحلیل آزمون (حداقل ۳ ساعت)
                    </label>
                    {analysis && <label>پایان قطعی آزمون
                      <input aria-label="پایان قطعی آزمون" type="time" value={analysisStart} onChange={(e) => changeAnalysisStart(e.target.value)} />
                    </label>}
                  </>
                )}
                {!exam ? (
                  <small>برای درخواستت تاریخ منطبقی پیدا نشد.</small>
                ) : exam.references.length > 0 ? (
                  <>
                    <ul className="studyRanges">
                      {exam.references.map((r, i) => (
                        <li key={i}>
                          {r.subject} · {r.unit}
                        </li>
                      ))}
                    </ul>
                    <label className="saieCheck">
                      <input
                        type="checkbox"
                        checked={confirmed}
                        onChange={(e) => confirm(e.target.checked)}
                      />
                      محدوده را با چاپ کتاب تطبیق دادم؛ به برنامه اضافه شود
                    </label>
                  </>
                ) : (
                  <small>
                    فقط تاریخ در دسترس است. مباحث را از فهرست کتاب‌ها انتخاب کن
                    یا انتخاب را به دستیار بسپار.
                  </small>
                )}
                {exam?.href && (
                  <a href={exam.href} target="_blank" rel="noopener noreferrer">
                    برنامهٔ {providers[provider]} ↗
                  </a>
                )}
              </>
            ) : (
              <small role="status">
                {grade === "graduate"
                  ? "برای فارغ‌التحصیلان تقویم مستقلی ثبت نشده است."
                  : !grade || !field
                    ? "ابتدا پایه و رشته را انتخاب کن."
                    : "برای این بازه آزمون آینده‌ای در بسته ثبت نشده است."}{" "}
                برنامه بدون مهلت آزمون ساخته می‌شود.
              </small>
            ))}
        </div>
      </details>
      <details className="studyFold studyBooks">
        <summary>
          <Book2Icon />
          <span>کتاب‌ها و مباحث</span>
          <strong>{count ? fa(count) + " انتخاب" : "انتخاب خودکار"}</strong>
          <AltArrowDownIcon />
        </summary>
        <div className="studyPad">
          {!grade || !field ? (
            <small>برای نمایش کتاب‌های مرتبط، پایه و رشته را انتخاب کن.</small>
          ) : (
            <>
              <div className="studyToggle">
                <button
                  type="button"
                  aria-pressed={tab === "school"}
                  onClick={() => setTab("school")}
                >
                  مباحث درسی
                </button>
                <button
                  type="button"
                  aria-pressed={tab === "konkur"}
                  onClick={() => setTab("konkur")}
                >
                  منابع کنکور ۱۴۰۶
                </button>
              </div>
              <input
                type="search"
                value={query}
                aria-label="جست‌وجوی کتاب یا مبحث"
                placeholder={
                  tab === "school" ? "نام درس یا مبحث" : "نام یا کد کتاب"
                }
                onChange={(e) => search(e.target.value)}
              />
              {tab === "school" ? (
                <>
                  <small>
                    فهرست تمرینی{" "}
                    {schoolYear.replace(/\d/g, (x) => "۰۱۲۳۴۵۶۷۸۹"[+x])} · مباحث
                    پیشنهادی را با نسخهٔ دانش‌آموز بررسی کن.
                  </small>
                  <div className="studyShelf">
                    {visible.map((b) => (
                      <details key={b.id}>
                        <summary>
                          {b.subject} · پایه {fa(b.grade)}{" "}
                          <small>{fa(b.units.length)} مبحث</small>
                        </summary>
                        {b.units.map((unit) => (
                          <label key={unit} className="saieCheck">
                            <input
                              type="checkbox"
                              checked={picks.some(
                                (x) => x.bookId === b.id && x.unit === unit,
                              )}
                              onChange={() =>
                                toggle({
                                  bookId: b.id,
                                  unit,
                                  subject: b.subject,
                                  origin: "انتخاب مشاور · پایه " + fa(b.grade),
                                })
                              }
                            />
                            {unit}
                          </label>
                        ))}
                      </details>
                    ))}
                    {!visible.length && <small>موردی پیدا نشد.</small>}
                  </div>
                </>
              ) : (
                <>
                  <small>
                    فهرست مرجع کنکور؛ سال چاپ را با کتاب مدرسه تطبیق بده.
                  </small>
                  <div className="studyShelf">
                    {matches.map((b) => (
                      <p key={b.id}>
                        {b.title}
                        <small>
                          کد {b.bookCode} · چاپ{" "}
                          {String(b.editionYear).replace(
                            /\d/g,
                            (x) => "۰۱۲۳۴۵۶۷۸۹"[+x],
                          )}
                        </small>
                      </p>
                    ))}
                    {!matches.length && <small>موردی پیدا نشد.</small>}
                  </div>
                </>
              )}
              {!!picks.length && (
                <div className="studyTags">
                  {picks.map((x, i) => (
                    <button
                      type="button"
                      key={i}
                      aria-label={"حذف " + x.unit}
                      onClick={() => toggle(x)}
                    >
                      {x.unit} ×
                    </button>
                  ))}
                </div>
              )}
              {!!count && (
                <label className="saieCheck">
                  <input
                    type="checkbox"
                    checked={restricted}
                    onChange={(e) => restrict(e.target.checked)}
                  />
                  فقط مباحث انتخابی
                </label>
              )}
            </>
          )}
        </div>
      </details>
    </div>
  );
}
