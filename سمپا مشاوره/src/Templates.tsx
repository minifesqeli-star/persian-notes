import { useState } from "react";
import { Plan, cell, schema, sessions } from "../plan";
import { distribute } from "../scheduling";
import { Form, api } from "./ui";
import { StudioProps } from "./Distribution";
import { Changes } from "./Revisions";
import { RecordData } from "./types";
export function Templates({
  p,
  day,
  capacity,
  apply,
  keys,
  base,
  data,
  reload,
}: {
  keys: string[];
  base: string;
  data: RecordData;
  reload: () => Promise<void>;
} & StudioProps) {
  const [candidate, set] = useState<Plan>(),
    [msg, tell] = useState("");
  return (
    <details open>
      <summary>کتابخانه قالب‌های شخصی و مجموعه</summary>
      <Form
        label="ذخیره در کتابخانه"
        save={async (v) => {
          const draft = structuredClone(p);
          const items = sessions(p).filter((t) =>
            v.kind === "انتخاب"
              ? keys.includes(t.key)
              : v.kind === "روز"
                ? t.day === day
                : v.kind === "هفته"
                  ? Math.floor(t.day / 7) === Math.floor(day / 7)
                  : true,
          );
          draft.goals = {};
          const firstDay =
            v.kind === "روز"
              ? day
              : v.kind === "هفته"
                ? Math.floor(day / 7) * 7
                : 0;
          for (const [d, goals] of Object.entries(p.goals || {})) {
            if (
              v.kind === "انتخاب" ||
              (v.kind === "روز" && +d !== day) ||
              (v.kind === "هفته" && Math.floor(+d / 7) !== Math.floor(day / 7))
            )
              continue;
            if (goals.some((g) => g.text.trim()))
              draft.goals[+d - firstDay] = goals;
          }
          if (!items.length && !Object.keys(draft.goals).length)
            throw Error("برای قالب انتخابی پارت‌ها را در جدول تیک بزن");
          draft.meta = {
            student: "",
            grade: p.meta.grade,
            counselor: "",
            title: v.kind + " · " + v.title,
            notes: "",
          };
          draft.cells = {};
          draft.days = {};
          draft.blocked = [];
          draft.busy = [];
          const first =
            v.kind === "روز"
              ? day
              : v.kind === "هفته"
                ? Math.floor(day / 7) * 7
                : 0;
          for (const t of items)
            draft.cells[t.day - first + "_" + t.part] = cell.parse({
              ...t,
              noteUrl: "",
              instruction: "",
              exercise: "",
              locked: false,
              reviewOf: undefined,
              chain: undefined,
              offsets: undefined,
            });
          await api(base + "/plan", { mode: "template", plan: draft, rev: 0 });
          await reload();
          tell("قالب ذخیره شد");
        }}
      >
        <label>
          نوع قالب
          <select name="kind" defaultValue={keys.length ? "انتخاب" : "هفته"}>
            {["انتخاب", "روز", "هفته", "آزمون", "دوره", "شرایط خاص"].map(
              (k) => (
                <option key={k}>{k}</option>
              ),
            )}
          </select>
        </label>
        <label>
          نام قالب
          <input name="title" maxLength={120} required />
        </label>
        <small>
          برای یک پارت یا یک زنجیره، گزینهٔ انتخاب را بزن. نام، توصیه، پیوند و
          محدودیت دانش‌آموز حذف می‌شوند. متن مبحث را برای اطلاعات شخصی بررسی کن.
        </small>
      </Form>
      {!!data.templates.length && (
        <Form
          label="پیش‌نمایش قالب"
          save={async (v) => {
            const source = schema.parse(await api(base + "/template/" + v.id));
            if (v.mode === "full") {
              set({
                ...source,
                meta: {
                  ...source.meta,
                  student: p.meta.student,
                  grade: p.meta.grade,
                  counselor: p.meta.counselor,
                },
                startDate: p.startDate,
                busy: p.busy,
              });
              return;
            }
            const items = sessions(source).map((t) =>
              cell.parse({ ...t, fixed: "", duration: t.duration }),
            );
            const result = distribute(
              p,
              items,
              day,
              p.weeksCount * 7,
              capacity,
              "early",
            );
            if (result.missing)
              throw Error("ظرفیت کافی نیست. تعداد پارت‌های خالی را بررسی کن.");
            for (const [d, goals] of Object.entries(source.goals || {})) {
              const dest = day + +d;
              if (dest >= p.weeksCount * 7 || p.blocked.includes(dest))
                throw Error("برای هدف‌های قالب روز کافی نیست");
              result.p.goals ??= {};
              result.p.goals[dest] = [
                ...(result.p.goals[dest] || []),
                ...goals.map((g) => ({ ...g, id: crypto.randomUUID() })),
              ];
            }
            set(schema.parse(result.p));
          }}
        >
          <label>
            قالب
            <select name="id">
              {data.templates.map((t) => (
                <option key={t._id} value={t._id}>
                  {t.title}
                </option>
              ))}
            </select>
          </label>
          <label>
            روش درج
            <select name="mode">
              <option value="add">در خانه‌های آزاد از روز انتخابی</option>
              <option value="full">جایگزینی کامل با حفظ تاریخ و کلاس‌ها</option>
            </select>
          </label>
        </Form>
      )}
      <small role="status">{msg}</small>
      {candidate && (
        <>
          <Changes before={p} after={candidate} />
          <button onClick={() => apply(candidate)}>اعمال قالب</button>
          <button onClick={() => set(undefined)}>انصراف</button>
        </>
      )}
    </details>
  );
}
