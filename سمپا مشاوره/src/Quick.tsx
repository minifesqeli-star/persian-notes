import { useState } from "react";
import { quick } from "../quick";
import { Cell } from "../plan";
export function Quick({
  subjects,
  books,
  fill,
}: {
  subjects: string[];
  books: string[];
  fill: (v: Cell) => void;
}) {
  const [q, set] = useState(""),
    [message, tell] = useState("");
  return (
    <details open>
      <summary>ورود سریع فارسی</summary>
      <input
        aria-label="متن پارت"
        value={q}
        maxLength={400}
        onChange={(e) => set(e.target.value)}
        placeholder="زیست دوازدهم فصل ۲ گفتار ۳ خیلی سبز تست ۱۲۰ تا ۱۵۰ ۹۰ دقیقه"
      />
      <button
        disabled={!q.trim()}
        onClick={() => {
          try {
            fill(quick(q, subjects, books));
            tell("فرم زیر را بررسی کن و سپس ذخیره کن");
          } catch {
            tell("بازه تست و مدت را بررسی کن");
          }
        }}
      >
        تکمیل فرم برای بررسی
      </button>
      <small role="status">{message}</small>
    </details>
  );
}
