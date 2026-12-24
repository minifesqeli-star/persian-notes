import { PlannerDrawer } from "./PlannerDrawer";
import { TaskPage } from "./Navigation";
import { askUser } from "./Prompt";
import {
  Book2Icon,
  StarsIcon,
  ClipboardCheckIcon,
  DocumentTextIcon,
} from "@solar-icons/react/bold-duotone";
import { useEffect, useState } from "react";
import { api, fa, Field, Form, digits, token } from "./ui";
import { Context } from "./types";
import { Question, Result, sheet } from "../academic";
type Resource = {
  title: string;
  kind: string;
  body: string;
  date: string;
  _id: string;
};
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
    [mode, pick] = useState("منبع");
  const load = async () => set(await api("catalog"));
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, []);
  return (
    <details className="panel">
      <summary>
        <Book2Icon />
        منابع، بودجه‌بندی و بانک آزمون
      </summary>
      {admin && (
        <Form
          label="انتشار"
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
          <Field name="title" label="عنوان" />
          <label>
            حقوق محتوا
            <select name="rights" required defaultValue="">
              <option value="" disabled>
                انتخاب کن
              </option>
              <option>تألیفی سمپا</option>
              <option>دارای مجوز یا قرارداد</option>
              {mode !== "آزمون" && <option>فقط ارجاع</option>}
            </select>
          </label>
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
          <Field name="date" label="تاریخ شمسی" optional max={40} />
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
      {error && <p>{error}</p>}
      {!entries.length && <p>هنوز محتوایی منتشر نشده.</p>}
      {entries.map((r) => (
        <details key={r._id}>
          <summary>
            {r.kind} • {r.title} {r.date}
          </summary>
          <p>{r.body}</p>
          {admin ? (
            <button
              onClick={async () => {
                try {
                  await api("admin/library/archive", { key: r._id });
                  await load();
                } catch (e) {
                  fail(String(e));
                }
              }}
            >
              بایگانی
            </button>
          ) : (
            start &&
            r.kind === "آزمون" && (
              <button onClick={() => start(r)}>شروع آزمون جامع</button>
            )
          )}
        </details>
      ))}
    </details>
  );
}
export function Exams({ ctx }: { ctx: Context }) {
  const { s, coach, base, reload, notify } = ctx,
    path = "exams/" + s.student,
    advisor = "advisor/" + s.student;
  const [data, set] = useState<Scores>(),
    [error, fail] = useState(""),
    [ai, answer] = useState(""),
    [allowed, allow] = useState(!!s.ai),
    [paper, test] = useState<{
      title: string;
      key: string;
      items: Question[];
    }>(),
    [review, show] = useState<Review>();
  const load = async () => set(await api(path));
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, []);
  if (!data) return <p>{error || "دریافت آزمون‌ها…"}</p>;
  async function start(r: Resource) {
    try {
      test({ ...(await api(path + "/test/" + r._id)), key: r._id });
    } catch (e) {
      notify(String(e));
    }
  }
  return (
    <>
      <div className="examStats">
        <div>
          <small>آزمون‌های اخیر</small>
          <b>{fa(data.results.length)}</b>
        </div>
        <div>
          <small>آخرین درصد</small>
          <b>{data.results.length ? fa(data.results[0].percent) + "٪" : "—"}</b>
        </div>
        <div>
          <small>کارنامه‌ها</small>
          <b>{fa(data.files.length)}</b>
        </div>
      </div>
      <Library start={coach ? undefined : start} />
      {!coach &&
        ctx.data.events
          .filter(
            (e) => e.paper && !data.results.some((r) => r.paper === e.paper),
          )
          .map((e) => (
            <button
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
      {paper && (
        <TaskPage title={paper.title} close={() => test(undefined)}>
          <Form
            label="ثبت نهایی پاسخ‌ها"
            save={async (v) => {
              await api(path + "/submit", {
                paper: paper.key,
                answers: paper.items.map((_, i) => +v[i]),
              });
              test(undefined);
              await load();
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
                        defaultChecked={value === 0}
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
      <details className="panel">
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
            await api(path + "/external", {
              ...v,
              scaled: v.scaled || undefined,
              rank: v.rank || undefined,
              answers: digits(v.answers).replace(/\s/g, ""),
              key: digits(v.key).replace(/\s/g, ""),
            });
            f.reset();
            await load();
          }}
        >
          <Field name="title" label="نام آزمون و تاریخ" />
          <div className="pair">
            <Field
              type="number"
              optional
              label="تراز اعلام‌شده"
              name="scaled"
            />
            <Field type="number" optional label="رتبه" name="rank" />
          </div>
          <div className="pair">
            <Field name="subject" label="درس" />
            <Field name="topic" label="مبحث" />
          </div>
          <label>
            سطح اعلام‌شده برای مجموعه
            <select name="difficulty">
              <option>آسان</option>
              <option>متوسط</option>
              <option>سخت</option>
            </select>
          </label>
          <Field name="answers" label="گزینه‌های انتخابی" max={200} />
          <Field name="key" label="کلید صحیح" max={200} />
        </Form>
      </details>
      <details className="panel">
        <summary>
          <DocumentTextIcon />
          فایل کارنامه • {fa(data.files.length)}
        </summary>
        <p>
          فایل برای بررسی مشاور نگهداری می‌شود. برای تحلیل عددی، پاسخ‌ها را هم
          ثبت کن.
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
            <input
              type="file"
              name="file"
              required
              accept="image/jpeg,image/png,application/pdf"
            />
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
      {!!data.results.length && (
        <div className="panel stack">
          <h3>روند آزمون‌ها • جدیدترین ابتدا</h3>
          {data.results.slice(0, 8).map((r) => (
            <div key={r._id}>
              <b>
                {r.title} • {fa(r.percent)}٪
              </b>
              <progress
                aria-label={r.title}
                max={100}
                value={Math.max(0, r.percent)}
              />
              <small>
                {r.scaled != null ? "تراز " + fa(r.scaled) : ""}{" "}
                {r.rank ? " رتبه " + fa(r.rank) : ""}
              </small>
            </div>
          ))}
        </div>
      )}
      {data.results.map((r) => (
        <details className="panel" key={r._id}>
          <summary>
            {r.title} • {fa(r.percent)}٪
          </summary>
          <p>
            {fa(r.correct)} درست • {fa(r.wrong)} غلط • {fa(r.blank)} نزده
          </p>
          {r.rows.map((row) => (
            <p key={row.number}>
              {fa(row.number)} • {row.subject}، {row.topic} • {row.difficulty} •{" "}
              {row.status}
            </p>
          ))}
          {r.paper && (
            <button
              aria-haspopup="dialog"
              className="reviewTrigger"
              onClick={async () => {
                try {
                  show(await api(path + "/review/" + r._id));
                } catch (e) {
                  notify(String(e));
                }
              }}
            >
              پاسخ تشریحی
            </button>
          )}
        </details>
      ))}
      <details className="panel examAnalysis">
        <summary>
          <StarsIcon />
          دستیار تحصیلی سمپا
        </summary>
        {!coach && (
          <>
            <p>
              با اجازهٔ تو، پایه، هدف هفتگی، خلاصه گزارش‌ها، تمرکز و تسلط، مباحث،
              نتیجهٔ سؤال‌ها و متن درخواست برای ارائه‌دهندهٔ هوش مصنوعی ارسال
              می‌شود. اطلاعات شخصی را در متن وارد نکن.
            </p>
            <button
              onClick={async () => {
                try {
                  await api(advisor + "/consent", { allow: !allowed });
                  allow(!allowed);
                } catch (e) {
                  notify(String(e));
                }
              }}
            >
              {allowed ? "لغو اجازه" : "اجازهٔ تحلیل داده‌های درسی"}
            </button>
          </>
        )}
        {data.level < 2 ? (
          <p>این قابلیت با طرح هوشمند یا جامع فعال می‌شود.</p>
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
                  <option value="analysis">تحلیل آزمون</option>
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
    </>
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
