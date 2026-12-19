import { useState } from "react";
import { Suggestion, proposals, propose } from "../suggestions";
import { Plan, when, sessions } from "../plan";
import { Form, api, fa } from "./ui";
import { Changes } from "./Revisions";
export function Assistant({
  p,
  student,
  capacity,
  apply,
}: {
  p: Plan;
  student: string;
  capacity: number;
  apply: (v: Plan) => void;
}) {
  const [items, set] = useState<Suggestion[]>([]),
    [chosen, pick] = useState<number[]>([]);
  const label = (k: string) => {
    const [d, i] = k.split("_").map(Number);
    return when(p.startDate, d).caption + " · پارت " + fa(i + 1);
  };
  const total = (x: Plan) =>
    sessions(x)
      .filter((t) => t.categoryId !== "rest")
      .reduce((n, t) => n + t.duration, 0);
  let candidate: Plan | undefined,
    error = "";
  if (chosen.length)
    try {
      candidate = propose(
        p,
        items.filter((_, i) => chosen.includes(i)),
        capacity,
      );
    } catch (e) {
      error = (e as Error).message;
    }
  return (
    <details open>
      <summary>دستیار برنامه‌ساز · پیشنهاد و بازبینی</summary>
      <p>
        با رضایت دانش‌آموز، درس، مبحث، زمان‌ها و عملکرد درسی برای تحلیل ارسال
        می‌شود. در متن نام و اطلاعات شخصی ننویس.
      </p>
      <Form
        label="دریافت پیشنهاد"
        save={async (v) => {
          set([]);
          pick([]);
          const r = await api("advisor/" + student, {
            operation: "revise",
            plan: p,
            prompt: v.prompt,
          });
          const list = proposals.parse(r.items);
          set(list);
          pick(list.map((_, i) => i));
        }}
      >
        <label>
          درخواست
          <textarea
            required
            name="prompt"
            placeholder="چهارشنبه را سبک‌تر کن و برای فیزیک وقت بیشتری بگذار"
          />
        </label>
      </Form>
      {items.map((t, i) => (
        <label key={i}>
          <input
            type="checkbox"
            checked={chosen.includes(i)}
            onChange={() =>
              pick(
                chosen.includes(i)
                  ? chosen.filter((j) => j !== i)
                  : [...chosen, i],
              )
            }
          />
          {label(t.key)} ·{" "}
          {t.op === "add"
            ? "افزودن " +
              t.subject +
              " " +
              t.topic +
              " · " +
              fa(t.tests) +
              " تست"
            : p.cells[t.key]?.subject}{" "}
          ·{" "}
          {t.op === "move"
            ? "انتقال به " + label(t.to)
            : fa(t.duration) + " دقیقه"}
        </label>
      ))}
      {error && <p role="alert">{error}</p>}
      {candidate && (
        <>
          <Changes before={p} after={candidate} />
          <p>
            مطالعه از {fa(total(p))} به {fa(total(candidate))} دقیقه می‌رسد
          </p>
          <button onClick={() => candidate && apply(candidate)}>
            اعمال {fa(chosen.length)} پیشنهاد
          </button>
        </>
      )}
      {!!items.length && (
        <button
          onClick={() => {
            set([]);
            pick([]);
          }}
        >
          رد همه
        </button>
      )}
    </details>
  );
}
