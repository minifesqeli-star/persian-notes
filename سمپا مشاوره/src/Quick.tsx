import { useEffect, useRef, useState } from "react";
import { quick } from "../quick";
import { Cell } from "../plan";
type Speech = {
  lang: string;
  start: () => void;
  abort: () => void;
  onresult: (e: { results: { transcript: string }[][] }) => void;
  onerror: () => void;
  onend: () => void;
};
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
    [message, tell] = useState(""),
    mic = useRef<Speech | null>(null);
  const w = window as Window & {
      SpeechRecognition?: new () => Speech;
      webkitSpeechRecognition?: new () => Speech;
    },
    Voice = w.SpeechRecognition || w.webkitSpeechRecognition;
  useEffect(
    () => () => {
      mic.current?.abort();
    },
    [],
  );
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
      {Voice && (
        <>
          <small>
            تشخیص گفتار ممکن است صدا را به سرویس مرورگر بفرستد. نام دانش‌آموز را
            نگو.
          </small>
          <button
            onClick={() => {
              if (mic.current) {
                mic.current.abort();
                return;
              }
              const r = (mic.current = new Voice());
              r.lang = "fa-IR";
              r.onresult = (e) => {
                set(e.results[0][0].transcript);
                tell("");
              };
              r.onerror = () => tell("تشخیص صدا ممکن نشد");
              r.onend = () => {
                mic.current = null;
              };
              tell("در حال شنیدن…");
              r.start();
            }}
          >
            شروع یا توقف گفتار
          </button>
        </>
      )}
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
