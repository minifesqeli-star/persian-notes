import { useEffect, useState } from "react";
import { api, fa, Form, Field } from "./ui";
import { Plan, Cell, parseDate, serial, catchUp, sessions } from "../plan";
import { Report } from "./types";
type Book = {
  source?: string;
  edition?: string;
  pages?: string;
  difficulty?: string;
  prerequisite?: string;
  duration?: string;
  title: string;
  body: string;
  kind: string;
  date: string;
  _id: string;
};
const starter = [
  [
    "زیست‌شناسی | دوازدهم | مولکول‌های اطلاعاتی",
    "نوکلئیک اسیدها\nهمانندسازی دنا\nپروتئین‌ها",
  ],
  [
    "زیست‌شناسی | دوازدهم | جریان اطلاعات در یاخته",
    "رونویسی\nبه سوی پروتئین\nتنظیم بیان ژن",
  ],
  ["ریاضی | دوازدهم | تابع", "توابع چندجمله‌ای\nترکیب توابع\nتابع وارون"],
  [
    "شیمی | دوازدهم | مولکول‌ها در خدمت تندرستی",
    "پاک‌کننده‌ها\nاسیدها و بازها\nمحاسبات pH",
  ],
  [
    "فیزیک | دوازدهم | حرکت بر خط راست",
    "حرکت با سرعت ثابت\nحرکت با شتاب ثابت\nنمودارهای حرکت",
  ],
].map(([title, body]) => ({ title, body, date: "", _id: title, kind: "منبع" }));
export function Bank({
  expanded = false,
  booksForStudent = [],
  plan,
  apply,
  replace,
  rows,
}: {
  expanded?: boolean;
  booksForStudent?: string[];
  plan: Plan;
  apply?: (v: Cell) => void;
  replace?: (p: Plan) => void;
  rows: Report[];
}) {
  const [books, set] = useState<Book[]>(starter),
    [error, fail] = useState(""),
    [q, search] = useState("");
  useEffect(() => {
    api("catalog")
      .then((b: Book[]) =>
        set([...b.filter((r) => r.kind !== "آزمون"), ...starter]),
      )
      .catch((e) => fail(e.message));
  }, []);
  return (
    <details open={expanded} className="panel">
      <summary>
        {apply ? "درج از بانک مباحث" : "چیدن مباحث تا تاریخ آزمون"}
      </summary>
      <input
        type="search"
        aria-label="جست‌وجوی بانک"
        placeholder="درس، پایه، فصل یا مبحث"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      {error && <p role="alert">{error}</p>}
      {books
        .filter((b) => (b.title + b.body + (b.source || "")).includes(q))
        .sort(
          (a, b) =>
            Number(booksForStudent.some((t) => t.includes(b.source || "__"))) -
            Number(booksForStudent.some((t) => t.includes(a.source || "__"))),
        )
        .map((b) => {
          const subject = b.title.split("|")[0].trim(),
            topics = b.body
              .split("\n")
              .map((x) => x.trim())
              .filter(Boolean);
          const [, grade, chapter] = b.title.split("|").map((t) => t.trim());
          const info = {
            subject,
            grade,
            chapter,
            source: [b.source, b.edition].filter(Boolean).join(" "),
            pages: b.pages,
            difficulty: b.difficulty,
            duration: b.duration ? Number(b.duration) : undefined,
          };
          return (
            <details key={b._id}>
              <summary>
                {b.title} {b.date} {info.source}
              </summary>
              {b.prerequisite && <small>پیش‌نیاز · {b.prerequisite}</small>}
              <Form
                label={apply ? "درج در انتخاب فعلی" : "افزودن به پیش‌نویس"}
                save={async (v, f) => {
                  const items = new FormData(f).getAll("topic").map((t) => ({
                    ...info,
                    topic: String(t),
                    categoryId: v.kind,
                    testCount: v.count,
                  }));
                  if (!items.length) throw Error("یک مبحث انتخاب کن.");
                  if (apply) return apply(items[0]);
                  const until =
                    serial(parseDate(v.date)) - serial(plan.startDate);
                  const result = catchUp(plan, items, 0);
                  const added = sessions(result.plan).filter(
                    (t) => !plan.cells[t.key],
                  );
                  if (
                    result.added !== items.length ||
                    added.some((t) => t.day >= until)
                  )
                    throw Error("تا قبل از آزمون ظرفیت خالی کافی نیست.");
                  replace?.(result.plan);
                }}
              >
                {!apply && (
                  <Field
                    name="date"
                    label="تاریخ شمسی آزمون، مانند ۱۴۰۵/۹/۲۸"
                    value={b.date}
                  />
                )}
                {topics.map((topic, i) => (
                  <label
                    className="row"
                    key={i}
                    draggable
                    onDragStart={(e) =>
                      e.dataTransfer.setData(
                        "application/x-sampa-topic",
                        JSON.stringify({ ...info, topic }),
                      )
                    }
                  >
                    <input
                      type={apply ? "radio" : "checkbox"}
                      name="topic"
                      value={topic}
                      disabled={topic.length > 500}
                    />
                    {topic}
                    <small>
                      {fa(
                        rows.filter(
                          (r) =>
                            r.subject === subject &&
                            r.topic === topic &&
                            r.done,
                        ).length,
                      )}{" "}
                      بار انجام شده
                    </small>
                  </label>
                ))}
                <label>
                  نوع فعالیت
                  <select name="kind">
                    {plan.categories
                      .filter((c) => c.id !== "rest")
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.label}
                        </option>
                      ))}
                  </select>
                </label>
                <Field
                  optional
                  type="number"
                  label="تست هر مبحث"
                  name="count"
                />
              </Form>
            </details>
          );
        })}
    </details>
  );
}
