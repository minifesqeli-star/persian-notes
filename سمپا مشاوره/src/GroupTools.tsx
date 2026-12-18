import { TaskPage } from "./Navigation";
import { useState, useEffect } from "react";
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
}: {
  visible: Student[];
  pulse: Pulse[];
  issue: string;
  setIssue: (s: string) => void;
  load: () => Promise<void>;
}) {
  const [open, toggle] = useState(false),
    [selected, select] = useState<string[]>([]),
    [mode, pick] = useState("message"),
    [options, set] = useState<Option[]>([]),
    [status, say] = useState("");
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
      <div className="row split">
        <small role="status">{status || fa(visible.length) + " پرونده"}</small>
        <div className="row">
          <button
            disabled={!visible.length}
            onClick={() => {
              select([]);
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
      {open && (
        <TaskPage title="عملیات گروهی" close={() => toggle(false)}>
          <Form
            label={"اعمال برای " + fa(selected.length) + " نفر"}
            save={async (v) => {
              if (!selected.length) throw Error("ابتدا دانش‌آموز انتخاب کن");
              const { count } = await api("groups", {
                kind: mode,
                students: selected,
                value: v.value || "",
              });
              say(
                fa(count) +
                  " پرونده به‌روزرسانی شد" +
                  (count < selected.length
                    ? " • پیش‌نویس‌های قبلی حفظ شدند"
                    : ""),
              );
              toggle(false);
              await load();
            }}
          >
            <label>
              نوع عملیات
              <select value={mode} onChange={(e) => pick(e.target.value)}>
                <option value="message">ارسال پیام</option>
                <option value="tag">برچسب خصوصی</option>
                <option value="exam">تخصیص آزمون</option>
                <option value="template">ایجاد پیش‌نویس از قالب</option>
              </select>
            </label>
            {mode === "template" && (
              <small>
                فقط برای پرونده‌های بدون پیش‌نویس، با شروع از امروز. انتشار
                جداگانه است.
              </small>
            )}
            {mode === "exam" && (
              <small>
                آزمون در بخش آزمون‌ها پیشنهاد می‌شود. شرکت به اشتراک جامع نیاز
                دارد.
              </small>
            )}
            {mode === "message" ? (
              <Field key={mode} label="متن پیام" type="area" name="value" />
            ) : mode === "tag" ? (
              <Field
                key={mode}
                label="برچسب جدید (خالی برای حذف)"
                name="value"
                optional
                max={40}
              />
            ) : (
              <select required aria-label="انتخاب مورد" name="value">
                <option value="">انتخاب کن</option>
                {options.map((o) => (
                  <option key={o._id} value={o._id}>
                    {o.title}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() =>
                select(
                  selected.length === visible.length
                    ? []
                    : visible.map((s) => s.student),
                )
              }
            >
              انتخاب یا لغو همه
            </button>
            <div className="recipientList">
              {visible.map((s) => (
                <label key={s.student} className="row">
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
                  {s.name} • {s.grade}
                </label>
              ))}
            </div>
          </Form>
        </TaskPage>
      )}
    </div>
  );
}
