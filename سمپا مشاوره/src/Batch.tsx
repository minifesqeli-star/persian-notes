import { useState } from "react";
import { limit, Plan, Cell, cell } from "../plan";
import { advance, shift, splitMerge, lockedChange } from "../editing";
import { fa, Form } from "./ui";
import "./plannerToolInteriors.css";
let stack: Cell[] = [];
export function Batch({
  p,
  keys,
  change,
}: {
  p: Plan;
  keys: string[];
  change: (fn: (x: Plan) => void, unlock?: boolean) => void;
}) {
  const [operation, setOperation] = useState(keys.length ? "update" : "find");
  const first = p.cells[keys[0]];
  const [preview, setPreview] = useState<{ candidate: Plan; changed: string[]; unlock: boolean }>();
  return (
    <section className={"ptool batchEditor" + (keys.length ? " hasSelection" : "")}>
      <div className="ptoolContext"><div><small>خانه‌های انتخاب‌شده</small><b>{fa(keys.length)} خانه</b></div><div><small>محتوای کپی‌شده</small><b>{fa(stack.length)} پارت</b></div></div>
      {!keys.length && <p className="ptoolHint">برای عملیات دیگر خانه‌ها را از جدول انتخاب کن.</p>}
      <div onChange={() => setPreview(undefined)}><Form
        label={operation === "copy" ? "کپی محتوا" : "پیش‌نمایش عملیات"}
        save={async (v) => {
          const selected = keys.length ? keys : Object.keys(p.cells);
          if (!keys.length && v.op !== "find")
            throw Error("ابتدا خانه‌ها را انتخاب کن");
          if (v.op === "copy") {
            stack = keys
              .map((k) => p.cells[k])
              .filter(Boolean)
              .map((c) => ({
                ...c,
                locked: false,
                chain: undefined,
                reviewOf: undefined,
                offsets: undefined,
                noteUrl: "",
                instruction: "",
                exercise: "",
                attachment: "",
              }));
            if (!stack.length) throw Error("خانه‌ها خالی‌اند");
            change(() => {});
            return;
          }
          const candidate = structuredClone(p);
          const edit = (x: Plan) => {
            if (v.op === "insert") {
              if (keys.length !== 1) throw Error("یک خانه برای درج انتخاب کن");
              const [d, j] = keys[0].split("_").map(Number);
              let end = j;
              while (end < limit(p, d) && p.cells[d + "_" + end]) end++;
              if (end === limit(p, d))
                throw Error("بعد از این خانه فضای خالی نیست");
              for (let i = end; i > j; i--)
                x.cells[d + "_" + i] = p.cells[d + "_" + (i - 1)];
              delete x.cells[keys[0]];
              return;
            }
            if (["move", "duplicate"].includes(v.op)) {
              if (keys.length < 2) throw Error("مقصد را آخر انتخاب کن");
              return shift(x, keys.slice(0, -1), keys.at(-1)!, v.op === "move");
            }
            if (v.op === "split" || v.op === "merge")
              return splitMerge(x, keys, v.op === "split");
            if (v.op === "swap") {
              if (keys.length !== 2) throw Error("دو خانه انتخاب کن");
              keys.forEach((k, i) => {
                const a = p.cells[keys[1 - i]];
                if (a) x.cells[k] = a;
                else delete x.cells[k];
              });
              return;
            }
            if (v.op === "paste" && !stack.length) throw Error("ابتدا کپی کن");
            if (v.op === "find" && !v.q) throw Error("عبارت جست‌وجو را بنویس");
            selected.forEach((k, i) => {
              const c = x.cells[k];
              if (["paste", "time", "content"].includes(v.op)) {
                const source = stack[i % stack.length];
                if (!source) throw Error("ابتدا کپی کن");
                const timing = v.op === "content" ? c : source;
                if (v.op === "time" && !c)
                  throw Error("برای انتقال ساعت یک پارت پر انتخاب کن");
                x.cells[k] = {
                  ...(v.op === "time" ? c : source),
                  duration: timing?.duration,
                  fixed: timing?.fixed,
                  floating: timing?.floating,
                };
              }
              if (v.op === "fill" && first && i) x.cells[k] = advance(first, i);
              if (!c) return;
              if (v.op === "lock" || v.op === "unlock")
                x.cells[k] = { ...c, locked: v.op === "lock" };
              if (v.op === "find")
                x.cells[k] = {
                  ...c,
                  topic: c.topic.replaceAll(v.q, v.text),
                  subject: c.subject.replaceAll(v.q, v.text),
                };
              if (v.op === "update")
                x.cells[k] = cell.parse({
                  ...c,
                  ...Object.fromEntries(
                    ["source", "priority", "categoryId", "duration"]
                      .filter((t) => v[t])
                      .map((t) => [t, v[t]]),
                  ),
                });
            });
          };
          edit(candidate);
          if (v.op !== "unlock" && lockedChange(p,candidate)) throw Error("ابتدا قفل پارت را باز کن");
          const changed = [...new Set([...Object.keys(candidate.cells), ...Object.keys(p.cells)])].filter(k => JSON.stringify(candidate.cells[k]) !== JSON.stringify(p.cells[k]));
          if (!changed.length) throw Error("با این تنظیمات هیچ پارتی تغییر نمی‌کند.");
          setPreview({candidate, changed, unlock: v.op === "unlock"});
        }}
      >
        <label>
          عملیات
          <select
            name="op"
            value={operation}
            onChange={(e) => setOperation(e.target.value)}
          >
            {([
              ["محتوا و جست‌وجو", [
                ["update", "تغییر ویژگی‌های پرشده"],
                ["find", "جایگزینی در درس و مبحث"],
                ["fill", "ادامهٔ بازه از خانهٔ اول"],
                ["split", "تقسیم بین خانه‌های متوالی"],
                ["merge", "ادغام مباحث و تعداد تست"],
              ]],
              ["چیدمان پارت‌ها", [
                ["insert", "درج جای خالی قبل از پارت"],
                ["swap", "تعویض دو خانه"],
                ["move", "انتقال به آخرین خانهٔ انتخابی"],
                ["duplicate", "تکثیر در مقصد خالی"],
              ]],
              ["کپی و جایگذاری", [
                ["copy", "کپی محتوا بدون لینک و توصیه"],
                ["paste", "جایگذاری محتوا (" + fa(stack.length) + ")"],
                ["time", "چسباندن فقط ساعت و مدت"],
                ["content", "چسباندن فقط محتوا"],
              ]],
              ["قفل پارت‌ها", [["lock", "قفل"], ["unlock", "باز کردن قفل"]]],
            ] as [string, [string, string][]][]).map(([group, options]) => (
              <optgroup key={group} label={group}>
                {options.map(([value, label]) => <option key={value} value={value} disabled={!keys.length && value !== "find"}>{label}</option>)}
              </optgroup>
            ))}
          </select>
        </label>
        {operation === "find" && (
          <>
            {!keys.length && <p className="ptoolWarning">جایگزینی روی همهٔ پارت‌های برنامه اعمال می‌شود.</p>}
            <div className="ptoolFields">
            <label>
              عبارت فعلی <input name="q" required placeholder="عبارت جست‌وجو" />
            </label>
            <label>
              جایگزین با <input name="text" placeholder="خالی برای حذف عبارت" />
            </label>
            </div>
          </>
        )}
        {["move", "duplicate"].includes(operation) && <p className="ptoolHint">آخرین خانهٔ انتخابی مقصد است.</p>}
        {operation === "update" && (
          <div className="ptoolFields">
            <label>
              فعالیت
              <select name="categoryId">
                <option value="">بدون تغییر</option>
                {p.categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              منبع
              <input name="source" placeholder="بدون تغییر" />
            </label>
            <label>
              اولویت
              <input name="priority" placeholder="بدون تغییر" />
            </label>
            <label>
              مدت به دقیقه
              <input
                type="number"
                min="1"
                max="360"
                name="duration"
                placeholder="دقیقه"
              />
            </label>
          </div>
        )}
      </Form></div>
      {preview && <section className="ptoolPreview" aria-label="پیش‌نمایش عملیات گروهی">
        <div className="ptoolHead"><h3>تغییرات پیشنهادی</h3><small>{fa(preview.changed.length)} خانه</small></div>
        <div className="ptoolRows">{preview.changed.map(k => { const before = p.cells[k], after = preview.candidate.cells[k]; const [d,j] = k.split("_").map(Number); const describe = (v?:Cell) => v ? [v.subject,v.topic,v.duration ? fa(Number(v.duration))+" دقیقه" : "",v.source,v.priority,v.categoryId ? p.categories.find(c=>c.id===v.categoryId)?.label : "",v.locked?"قفل":"",v.fixed,v.pages,v.testCount ? fa(Number(v.testCount))+" تست" : "",v.testsRange].filter(Boolean).join(" · ") : "خالی"; return <div className="ptoolBatchDelta" key={k}><small>روز {fa(d+1)} · پارت {fa(j+1)}</small><del>{describe(before)}</del><b>{describe(after)}</b></div>;})}</div>
        <div className="ptoolActions"><button className="primary" type="button" onClick={() => change(x => { for (const k of preview.changed) { const v=preview.candidate.cells[k]; if (v) x.cells[k]=structuredClone(v); else delete x.cells[k]; } },preview.unlock)}>اعمال عملیات</button><button className="ptoolSecondary" type="button" onClick={() => setPreview(undefined)}>انصراف</button></div>
      </section>}
    </section>
  );
}
