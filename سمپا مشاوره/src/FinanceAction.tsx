import { useState, useRef } from "react";
import { Modal, api, digits } from "./ui";
import type { Data } from "./Economy";

export type Options = [string, string][];
export type Field = [string, string, (string | Options)?, string?];
export type Action = {
  op: string;
  title: string;
  fields: Field[];
  preset: Data;
  context?: string;
};
export const faNum = (x: unknown) =>
  String(x ?? "—").replace(/\d/g, (c) => "۰۱۲۳۴۵۶۷۸۹"[+c]);
export const money2 = (n: any) =>
  n == null ? "—" : BigInt(n).toLocaleString("fa-IR") + " تومان";
const asFile = (f: File) =>
  new Promise<string>((resolve, reject) => {
    if (!f.size || f.size > 6000000)
      return reject(Error("حجم مجاز تا ۶ مگابایت است."));
    const reader = new FileReader();
    reader.onerror = () => reject(Error("خواندن فایل ممکن نشد."));
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.readAsDataURL(f);
  });
export function FinanceAction({
  a,
  close,
  done,
  mobileReview=false,
}: {
  a: Action;
  close: () => void;
  done: (op: string) => Promise<void>;
  mobileReview?:boolean;
}) {
  const [err, error] = useState(""),
    [busy, set] = useState(false),
    [estimate, show] = useState<Data>(),
    [review, setReview] = useState<{text:string;reason:string}>();
  const request = useRef({ key: "", nonce: "" });
  async function send(form: HTMLFormElement) {
    if (busy) return;
    set(true);
    error("");
    show(undefined);
    try {
      const raw = new FormData(form),
        input: Data = { ...a.preset };
      for (const [key, , type] of a.fields) {
        const entry = raw.get(key),
          v = String(entry ?? "").trim();
        if (key === "previous" && !v) continue;
        if (type === "file") input[key] = await asFile(entry as File);
        else if (type === "date" || type === "optionalDate")
          input[key] = v ? new Date(v + ":00+03:30").toISOString() : null;
        else if (type === "number") input[key] = Number(digits(v));
        else if (type === "digits")
          input[key] = digits(v).replace(/[٬,\s]/g, "");
        else if (type === "bands")
          input[key] = v
            ? v.split("\n").map((line) => {
                const [limit, bps] = digits(line).trim().split(/\s+/);
                return { until: limit === "-" ? null : limit, bps };
              })
            : [];
        else
          input[key] = key === "enabled" || key === "frozen" ? v === "true" : v;
      }
      const reason = String(raw.get("reason") ?? "").trim();
      if (a.op === "estimate") {
        const { sales, cost, compensation, list, base, ...policy } = input;
        show(
          await api("economy/v2/estimate", {
            policy,
            sales,
            cost,
            compensation,
            list,
            base,
          }),
        );
        return;
      }
      const fingerprint = JSON.stringify([input, reason]);
      if (request.current.key !== fingerprint)
        request.current = { key: fingerprint, nonce: crypto.randomUUID() };
      const out = await api(
        "economy/" +
          (a.op === "reconcileBooks"
            ? "reconcile"
            : a.op === "clearAudit"
              ? "reconcile.clear"
              : "f2." + a.op),
        { input, reason, nonce: request.current.nonce },
      );
      await done(
        out.matched === false ? "mismatch" : out.ok === false ? "halt" : a.op,
      );
    } catch (e) {
      error((e as Error).message);
    } finally {
      set(false);
    }
  }
  return (
    <Modal
      title={review?"بررسی درخواست":a.title}
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        className="f2form"
        onSubmit={(e) => {
          e.preventDefault();
          if(mobileReview&&!review){const fields=new FormData(e.currentTarget);setReview({text:String(fields.get("text")??""),reason:String(fields.get("reason")??"")});return;}
          void send(e.currentTarget);
        }}
      >
        {a.context && <p>{a.context}</p>}
        {a.fields.map(([name, label, type = "text", value]) => (
          <label key={name} hidden={!!review}>
            {label}
            {Array.isArray(type) ? (
              <select
                name={name}
                defaultValue={value ?? ""}
                required={name !== "previous"}
              >
                <option value="" disabled={name !== "previous"}>
                  {name === "previous" ? "قرارداد مستقل" : "انتخاب کنید"}
                </option>
                {type.map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            ) : type === "bands" ? (
              <textarea
                name={name}
                rows={3}
                dir="ltr"
                placeholder={"100000000 1500\n- 2000"}
                defaultValue={value}
              />
            ) : type === "file" ? (
              <input
                required
                type="file"
                name={name}
                accept=".png,.jpg,.jpeg,.pdf"
              />
            ) : (
              <input
                name={name}
                dir={type === "text" ? "rtl" : "ltr"}
                inputMode={
                  ["number", "digits"].includes(type) ? "numeric" : undefined
                }
                type={
                  ["date", "optionalDate"].includes(type)
                    ? "datetime-local"
                    : "text"
                }
                defaultValue={value}
                required={type !== "optionalDate"}
              />
            )}
          </label>
        ))}
        {a.op !== "estimate" && (
          <label hidden={!!review}>
            دلیل ثبت یا تأیید
            <textarea
              required
              minLength={3}
              maxLength={240}
              name="reason"
              rows={2}
            />
          </label>
        )}
        {review&&<div className="cfNotice"><p>شرح درخواست: {review.text}</p><p>دلیل ثبت: {review.reason}</p></div>}
        {estimate && (
          <div role="status">
            ارزش افزوده {money2(estimate.sale.vat)} · دریافتی{" "}
            {money2(estimate.sale.total)} · مشمول درآمد{" "}
            {money2(estimate.income.taxable)} · مالیات برآوردی{" "}
            {estimate.income.estimate === null
              ? "طبقات را کامل کنید"
              : money2(estimate.income.estimate)}
          </div>
        )}
        {err && <p role="alert">{err}</p>}
        <button type="submit" className="primary" disabled={busy}>
          {busy
            ? "در حال ثبت…"
            : mobileReview&&!review?"بررسی و ادامه":review?"ثبت درخواست بررسی":a.op === "estimate"
              ? "محاسبه آزمایشی"
              : "تأیید و ثبت"}
        </button>
        {review&&<button type="button" disabled={busy} onClick={()=>setReview(undefined)}>ویرایش دلیل</button>}
      </form>
    </Modal>
  );
}
