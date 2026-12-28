import { useState, useRef } from "react";
import { Plan, cell, schema, sessions } from "../plan";
import { distribute } from "../scheduling";
import { Form, api, fa } from "./ui";
import "./plannerToolInteriors.css";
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
  const request = useRef(0);
  const invalidate = () => { request.current++; set(undefined); };
  return (
    <section className="ptool templateTool">
      <section className="ptoolGroup" aria-label="ذخیره قالب">
        <div className="ptoolHead"><h3>ذخیرهٔ قالب</h3><small>{keys.length ? fa(keys.length) + " پارت انتخاب‌شده" : "برنامهٔ جاری"}</small></div>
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
        <div className="ptoolFields">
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
          <input name="title" maxLength={120} required placeholder="نام قالب" />
        </label>
        </div>
        <small className="ptoolHint">نام، توصیه و پیوندهای دانش‌آموز حذف می‌شوند؛ متن مبحث را برای اطلاعات شخصی بررسی کن.</small>
      </Form>
      <small role="status" className="ptoolStatus">{msg}</small>
      </section>
      <section className="ptoolGroup" aria-label="قالب‌های موجود">
        <div className="ptoolHead"><h3>قالب‌های موجود</h3><small>{fa(data.templates.length)} قالب</small></div>
      {data.templates.length ? (
        <div onChange={invalidate}><Form
          label="پیش‌نمایش قالب"
          save={async (v) => {
            const ticket = ++request.current;
            set(undefined);
            const source = schema.parse(await api(base + "/template/" + v.id));
            if (ticket !== request.current) return;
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
          <div className="ptoolFields">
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
          </div>
        </Form></div>
      ) : <p className="ptoolEmpty" role="status">هنوز قالبی ذخیره نشده است.</p>}
      </section>
      {candidate && (
        <section className="ptoolPreview" aria-label="پیش‌نمایش تغییرات قالب">
          <div className="ptoolHead"><h3>پیش‌نمایش تغییرات</h3><small>پیش از اعمال</small></div>
          <Changes before={p} after={candidate} />
          <p className="ptoolHint">پیش‌نمایش روی برنامهٔ جاری اعمال نشده است.</p>
          <div className="ptoolActions"><button className="primary" type="button" onClick={() => apply(candidate)}>اعمال قالب</button><button className="ptoolSecondary" type="button" onClick={invalidate}>انصراف</button></div>
        </section>
      )}
    </section>
  );
}
