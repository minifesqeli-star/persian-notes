import "./coachFlow.css";
import {
  CalendarIcon,
  ChatSquareIcon,
  ClipboardCheckIcon,
  WidgetIcon,
} from "@solar-icons/react/bold-duotone";
const actions = [
  {
    id: "template",
    title: "ساخت پیش‌نویس",
    hint: "فقط برای پرونده‌های بدون پیش‌نویس. انتشار جداگانه است.",
    Icon: CalendarIcon,
  },
  {
    id: "message",
    title: "ارسال پیام",
    hint: "پیام جداگانه در گفت‌وگوی هر دانش‌آموز ثبت می‌شود.",
    Icon: ChatSquareIcon,
  },
  {
    id: "exam",
    title: "تخصیص آزمون",
    hint: "شرکت در آزمون به اشتراک جامع نیاز دارد.",
    Icon: ClipboardCheckIcon,
  },
  {
    id: "tag",
    title: "تغییر برچسب",
    hint: "فقط مشاور می‌بیند. برچسب قبلی جایگزین می‌شود.",
    Icon: WidgetIcon,
  },
];
import { TaskPage } from "./Navigation";
import { useState, useEffect, type ReactNode } from "react";
import type { Pulse } from "./Insights";
import type { Student } from "./types";
import { api, fa, Form, Field } from "./ui";
const labels = [
  "پیام بی‌پاسخ",
  "۲ روز بدون گزارش",
  "افت نمره",
  "منتظر تحلیل",
  "جلسه امروز",
];
export function issues(p?: Pulse) {
  if (!p) return [];
  const day = (n: number) =>
    new Date(n).toLocaleDateString("fa-IR", { timeZone: "Asia/Tehran" });
  return labels.filter(
    (_, i) =>
      [
        p.unanswered,
        p.pending &&
          Date.now() - Date.parse(p.latest || p.published || "") >= 172800000,
        p.drop,
        p.review,
        p.meeting && day(Date.parse(p.meeting)) === day(Date.now()),
      ][i],
  );
}
export async function excel(name: string, rows: (string | number)[][]) {
  const write = (await import("write-excel-file/browser")).default;
  await write(
    rows.map((r, i) =>
      r.map((value) => ({
        value,
        fontWeight: i ? undefined : ("bold" as const),
      })),
    ),
    {
      columns: rows[0].map(() => ({ width: 24 })),
      stickyRowsCount: 1,
    },
  ).toFile(name + ".xlsx");
}
type Option = { _id: string; title: string; kind: string };
export function GroupTools({
  visible,
  pulse,
  issue,
  setIssue,
  load,
  toolbar,
}: {
  visible: Student[];
  pulse: Pulse[];
  issue: string;
  setIssue: (s: string) => void;
  load: () => Promise<void>;
  toolbar?: ReactNode;
}) {
  const [open, toggle] = useState(false),
    [selected, select] = useState<string[]>([]),
    [mode, pick] = useState("template"),
    [options, set] = useState<Option[]>([]),
    [status, say] = useState("");
  const [step, stage] = useState(0),
    [query, search] = useState(""),
    [value, write] = useState(""),
    [pending, busy] = useState(false);
  const action = actions.find((a) => a.id === mode)!;
  const lookup = (s: Student) => pulse.find((p) => p.student === s.student);
  const rank = (s: Student) => {
    const p = lookup(s);
    return (
      (mode === "template" && (p?.remaining === null || (p?.remaining ?? 9) < 3)
        ? 20
        : 0) +
      (mode === "message" && p?.unanswered ? 20 : 0) +
      issues(p).length
    );
  };
  const matches = visible
    .filter((s) =>
      [s.name, s.grade, lookup(s)?.tag].join(" ").includes(query.trim()),
    )
    .sort((a, b) => rank(b) - rank(a) || a.name.localeCompare(b.name, "fa"));
  useEffect(() => {
    if (!open) return;
    let live = true;
    set([]);
    if (["template", "exam"].includes(mode))
      api(mode === "template" ? "groups" : "catalog")
        .then((r: Option[]) => {
          if (live)
            set(r.filter((v) => mode === "template" || v.kind === "آزمون"));
        })
        .catch((e) => say(e.message));
    return () => {
      live = false;
    };
  }, [mode, open]);
  return (
    <div className="stack toolsGroup">
      <div className="row split rosterBar">
        <h2>دانش‌آموزان من</h2>
        <div className="row rosterBarTools">
          {toolbar}
          <button
            disabled={!visible.length}
            onClick={() => {
              select([]);
              stage(0);
              pick("template");
              write("");
              search("");
              toggle(true);
              say("");
            }}
          >
            عملیات گروهی
          </button>
          <button
            disabled={!visible.length}
            onClick={() =>
              excel("دانش‌آموزان", [
                ["نام", "پایه", "هدف", "برچسب", "پارت باز", "پیگیری"],
                ...visible.map((s) => {
                  const p = pulse.find((x) => x.student === s.student);
                  return [
                    s.name,
                    s.grade,
                    s.goal,
                    p?.tag || "",
                    p?.pending ?? "",
                    issues(p).join("، "),
                  ];
                }),
              ]).catch((e) => say(e.message))
            }
          >
            اکسل
          </button>
        </div>
      </div>
      <div className="row">
        {labels
          .filter(
            (l) => issue === l || pulse.some((p) => issues(p).includes(l)),
          )
          .map((l) => (
            <button
              key={l}
              className={issue === l ? "active" : ""}
              aria-pressed={issue === l}
              onClick={() => setIssue(issue === l ? "" : l)}
            >
              {l} • {fa(pulse.filter((p) => issues(p).includes(l)).length)}
            </button>
          ))}
      </div>
      <small role="status" className="rosterCount">
        {status || fa(visible.length) + " پرونده"}
      </small>
      {open && (
        <TaskPage title="عملیات گروهی" close={() => toggle(false)}>
          <div className="coachFlow">
            <div className="flowNav">
              {["انتخاب کار", "دانش‌آموزان", "جزئیات", "بازبینی"].map(
                (t, i) => (
                  <button
                    key={t}
                    disabled={i > step}
                    aria-current={i === step ? "step" : undefined}
                    onClick={() => stage(i)}
                  >
                    {fa(i + 1)} · {t}
                  </button>
                ),
              )}
            </div>
            <div className="flowBody">
              {step === 0 && (
                <>
                  <h3>چه کاری می‌خوای انجام بدی؟</h3>
                  <div className="flowChoices">
                    {actions.map(({ id, title, hint, Icon }) => (
                      <button
                        key={id}
                        className="flowChoice"
                        aria-pressed={mode === id}
                        onClick={() => {
                          if (mode !== id) {
                            pick(id);
                            write("");
                            select([]);
                          }
                          stage(1);
                          say("");
                        }}
                      >
                        <Icon />
                        <span>
                          <b>{title}</b>
                          <small>{hint}</small>
                        </span>
                      </button>
                    ))}
                  </div>
                  <small>
                    {fa(visible.length)} پرونده مطابق فیلترهای میز کار در دسترس
                    است.
                  </small>
                </>
              )}
              {step === 1 && (
                <>
                  <b>
                    {action.title} · {fa(selected.length)} نفر انتخاب شده
                  </b>
                  <input
                    type="search"
                    aria-label="جست‌وجوی گیرنده"
                    placeholder="نام، پایه یا برچسب"
                    value={query}
                    onChange={(e) => search(e.target.value)}
                  />
                  <div className="row split">
                    <button
                      disabled={!matches.length || matches.length > 500}
                      onClick={() =>
                        select(
                          Array.from(
                            new Set([
                              ...selected,
                              ...matches.map((s) => s.student),
                            ]),
                          ),
                        )
                      }
                    >
                      انتخاب نتایج ({fa(matches.length)})
                    </button>
                    <button onClick={() => select([])}>لغو انتخاب‌ها</button>
                  </div>
                  <div className="flowPeople">
                    {!matches.length && <p>پرونده‌ای پیدا نشد.</p>}
                    {matches.map((s) => {
                      const entry = lookup(s);
                      return (
                        <label className="flowLine" key={s.student}>
                          <input
                            type="checkbox"
                            checked={selected.includes(s.student)}
                            onChange={(e) =>
                              select(
                                e.target.checked
                                  ? [...selected, s.student]
                                  : selected.filter((id) => id !== s.student),
                              )
                            }
                          />
                          <span>
                            <b>{s.name}</b>
                            <small>
                              {s.grade} · {s.goal}
                            </small>
                          </span>
                          <small>
                            {entry?.remaining === null
                              ? "بدون برنامه"
                              : issues(entry).join("، ") || entry?.tag}
                          </small>
                        </label>
                      );
                    })}
                  </div>
                </>
              )}
              {step === 2 && (
                <>
                  <h3>{action.title}</h3>
                  <small>{action.hint}</small>
                  {mode === "message" ? (
                    <label>
                      متن پیام
                      <textarea
                        rows={5}
                        value={value}
                        onChange={(e) => write(e.target.value)}
                        maxLength={2000}
                      />
                      <small>{fa(value.length)} از ۲٬۰۰۰</small>
                    </label>
                  ) : mode === "tag" ? (
                    <label>
                      برچسب خصوصی
                      <input
                        value={value}
                        maxLength={40}
                        onChange={(e) => write(e.target.value)}
                      />
                      <small>خالی گذاشتن، برچسب قبلی را حذف می‌کند.</small>
                    </label>
                  ) : (
                    <label>
                      {mode === "template" ? "قالب برنامه" : "آزمون"}
                      <select
                        value={value}
                        onChange={(e) => write(e.target.value)}
                      >
                        <option value="">انتخاب کن</option>
                        {options.map((t) => (
                          <option key={t._id} value={t._id}>
                            {t.title}
                          </option>
                        ))}
                      </select>
                      {!options.length && (
                        <small>گزینه‌ای برای انتخاب موجود نیست.</small>
                      )}
                    </label>
                  )}
                </>
              )}
              {step === 3 && (
                <>
                  <h3>
                    {action.title} برای {fa(selected.length)} نفر
                  </h3>
                  <p className="flowReview">
                    {options.find((o) => o._id === value)?.title ||
                      value.trim() ||
                      "حذف برچسب خصوصی"}
                  </p>
                  <small>{action.hint}</small>
                  <div className="flowPeople">
                    {visible
                      .filter((s) => selected.includes(s.student))
                      .map((s) => (
                        <div key={s.student} className="flowLine">
                          {s.name}
                          <small>{s.grade}</small>
                        </div>
                      ))}
                  </div>
                </>
              )}
              {status && <p role="status">{status}</p>}
            </div>
            {step > 0 && (
              <div className="flowActions">
                <button disabled={pending} onClick={() => stage(step - 1)}>
                  مرحله قبل
                </button>
                <button
                  className="primary"
                  disabled={
                    pending ||
                    !selected.length ||
                    selected.length > 500 ||
                    (step >= 2 && mode !== "tag" && !value.trim())
                  }
                  onClick={async () => {
                    if (step < 3) {
                      stage(step + 1);
                      return;
                    }
                    if (
                      selected.some(
                        (id) => !visible.some((s) => s.student === id),
                      )
                    ) {
                      say("فهرست تغییر کرده، گیرنده‌ها را دوباره انتخاب کن");
                      select([]);
                      stage(1);
                      return;
                    }
                    busy(true);
                    try {
                      const { count } = await api("groups", {
                        kind: mode,
                        students: selected,
                        value: value.trim(),
                      });
                      say(
                        fa(count) +
                          " پرونده به‌روزرسانی شد" +
                          (count < selected.length
                            ? " · " +
                              fa(selected.length - count) +
                              " پیش‌نویس قبلی حفظ شد"
                            : ""),
                      );
                      toggle(false);
                      await load();
                    } catch (e) {
                      say((e as Error).message);
                    } finally {
                      busy(false);
                    }
                  }}
                >
                  {pending
                    ? "در حال ثبت…"
                    : step === 3
                      ? "تأیید و " + action.title
                      : "ادامه"}
                </button>
              </div>
            )}
          </div>
        </TaskPage>
      )}
    </div>
  );
}
