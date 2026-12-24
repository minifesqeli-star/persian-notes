import { useEffect, useState } from "react";
import { WalletIcon, LockIcon } from "@solar-icons/react/bold-duotone";
import { api, fa, Form, Field } from "./ui";
import { stageText, type Stage } from "../purchase";
import type { Order } from "./adminData";
import { date } from "./adminData";

/** One explanation and one next step for every account state. */
export function StageCard({
  stage,
  go,
}: {
  stage: Stage;
  go: (page: string) => void;
}) {
  const step = stageText[stage];
  return (
    <section className="feedback panel" role="status">
      <span className="symbol">
        {stage === "choose" || stage === "payment" ? (
          <WalletIcon />
        ) : (
          <LockIcon />
        )}
      </span>
      <div>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
      </div>
      <button className="primary" onClick={() => go(step.page)}>
        {step.action}
      </button>
    </section>
  );
}
export function LockedProfile({ go }: { go: (page: string) => void }) {
  return (
    <div className="stack">
      <StageCard stage="choose" go={go} />
      <section className="panel stack">
        <h3>بعد از خرید چی باز می‌شه؟</h3>
        <ul>
          <li>فرم پایه، هدف و ساعت‌های آزادت</li>
          <li>درخواست مشاور دلخواه از بین مشاورهای دارای ظرفیت</li>
          <li>برنامهٔ هفتگی، گفت‌وگو و گزارش روزانه، بعد از تعیین مشاور</li>
        </ul>
        <a href="/support.html">قبل از خرید سؤال داری؟ به پشتیبانی پیام بده</a>
      </section>
    </div>
  );
}

function download(name: string, content: string, type: string) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([content], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
export function ContractCopy({ order: o }: { order: Order }) {
  if (!o.contract) return null;
  const c = o.contract;
  return (
    <button
      type="button"
      onClick={() =>
        download(
          "Sampa-order-" + o._id + ".txt",
          "\ufeff" +
            [
              "نسخهٔ سفارش سمپا مشاوره",
              "شمارهٔ سفارش: " + o._id,
              "طرح: " + c.plan,
              "خدمات: " + c.features.join("، "),
              "مدت: " + fa(c.days) + " روز",
              "مبلغ: " + fa(c.amount) + " تومان",
              "مبلغ تمدید در زمان خرید: " + fa(c.renewal) + " تومان",
              "خریدار: " +
                (c.buyer === "self"
                  ? "دانش‌آموز، با اعلام ۱۸ سال تمام"
                  : "ولی یا نماینده، " + (c.buyerName || "")),
              "درخواست شروع زودتر از پایان مهلت انصراف: " +
                (c.earlyStart
                  ? "بله، " + date(c.earlyStart.requestedAt)
                  : "خیر"),
              "نسخهٔ شرایط: " + (o.terms?.version || ""),
              "زمان پذیرش: " + (o.terms ? date(o.terms.acceptedAt) : ""),
              "متن شرایط: https://sampastudy.ir/terms.html",
              "پشتیبانی و شکایت: https://sampastudy.ir/support.html",
            ].join("\r\n"),
          "text/plain;charset=utf-8",
        )
      }
    >
      نسخهٔ سفارش
    </button>
  );
}
const refundText = {
  requested: "درخواست انصراف ثبت شد و در حال بررسیه.",
  approved: "انصراف تأیید شد. واریز در حال انجامه.",
  rejected: "درخواست انصراف پذیرفته نشد.",
  paid: "وجه برگشت داده شد.",
};
export function RefundStatus({
  order: o,
  reload,
}: {
  order: Order;
  reload: () => void;
}) {
  const open =
    o.paid && o.amount > 0 && (!o.refund || o.refund.status === "rejected");
  return (
    <>
      {o.refund && (
        <p role="status">
          {refundText[o.refund.status]}{" "}
          {!!o.refund.amount && "مبلغ " + fa(o.refund.amount) + " تومان. "}
          {o.refund.result}
        </p>
      )}
      {open && (
        <details>
          <summary>انصراف و بازگشت وجه</summary>
          <Form
            label="ثبت درخواست انصراف"
            save={async (v) => {
              await api("billing/refund", { order: o._id, reason: v.reason });
              reload();
            }}
          >
            <small>
              نتیجه، مبلغ و دلیل همین‌جا نمایش داده می‌شه. شمارهٔ کارت یا رمز
              ننویس.
            </small>
            <Field name="reason" label="دلیل انصراف" type="area" />
          </Form>
        </details>
      )}
    </>
  );
}
export function RefundDesk({
  order: o,
  save,
}: {
  order: Order;
  save: (v: object) => Promise<void>;
}) {
  if (!o.refund) return null;
  return (
    <section className="stack">
      <b>
        {refundText[o.refund.status]} {o.refund.reason}
      </b>
      {o.refund.status !== "paid" && (
        <Form
          label="ثبت تصمیم بازگشت وجه"
          save={(v) =>
            save({
              order: o._id,
              status: v.status,
              amount: +v.amount || 0,
              result: v.result,
            })
          }
        >
          <label>
            تصمیم
            <select name="status">
              <option value="approved">تأیید، در انتظار واریز</option>
              <option value="paid">واریز انجام شد</option>
              <option value="rejected">رد با دلیل</option>
            </select>
          </label>
          <Field
            name="amount"
            label="مبلغ بازگشت به تومان"
            type="number"
            value={o.refund.amount || o.amount}
          />
          <Field name="result" label="دلیل یا شمارهٔ رسید برای کاربر" />
          <small>
            این فرم پولی جابه‌جا نمی‌کند. با ثبت «واریز انجام شد»، دورهٔ فعال هم
            پایان می‌یابد.
          </small>
        </Form>
      )}
    </section>
  );
}

type Privacy = { marketing: boolean; ai: boolean; external: boolean };
export function PrivacyPanel() {
  const [state, set] = useState<Privacy>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const load = () =>
    api("service/privacy")
      .then(set)
      .catch((e) => fail(e.message));
  useEffect(() => {
    load();
  }, []);
  async function change(body: object) {
    wait(true);
    fail("");
    try {
      await api("service/privacy", body);
      await load();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <details className="panel stack">
      <summary>اطلاعات و حریم خصوصی من</summary>
      {error && <p role="alert">{error}</p>}
      {state && (
        <>
          <label className="row">
            <input
              type="checkbox"
              checked={state.marketing}
              disabled={busy}
              onChange={(e) => change({ marketing: e.target.checked })}
            />
            خبرها و پیشنهادهای سمپا رو برام بفرست
          </label>
          {state.ai ? (
            <button
              type="button"
              disabled={busy}
              onClick={() => change({ ai: false })}
            >
              لغو اجازهٔ دستیار هوشمند
            </button>
          ) : (
            <small>
              اجازهٔ ارسال اطلاعات درسی به دستیار هوشمند داده نشده. مشاوره بدون
              اون هم کامل انجام می‌شه.
            </small>
          )}
        </>
      )}
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          wait(true);
          fail("");
          try {
            download(
              "sampa-my-data.json",
              JSON.stringify(await api("service/export"), null, 2),
              "application/json",
            );
          } catch (e) {
            fail((e as Error).message);
          } finally {
            wait(false);
          }
        }}
      >
        دریافت نسخهٔ اطلاعات من
      </button>
      <small>
        برای اصلاح یا حذف، از «درخواست‌های من» درخواست بده و نتیجه رو همون‌جا
        ببین. <a href="/privacy.html">جدول داده‌ها و دسترسی‌ها</a>
      </small>
    </details>
  );
}

type Ticket = {
  _id: string;
  ref: string;
  category: string;
  body: string;
  contact: string;
  status: string;
  priority: string;
  owner: string;
  at: string;
  due?: string;
  history: { at: string; status: string; text: string; from?: string }[];
  notes: { at: string; by: string; text: string }[];
};
export function SupportDesk() {
  const [data, set] = useState<{
      tickets: Ticket[];
      statuses: string[];
      hidden: number;
    }>(),
    [error, fail] = useState("");
  const load = () => api("admin/support").then(set);
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, []);
  if (!data) return error ? <p role="alert">{error}</p> : null;
  const open = data.tickets.filter((t) => t.status !== "حل‌شده");
  const late = (t: Ticket) =>
    t.status !== "حل‌شده" && !!t.due && Date.parse(t.due) < Date.now();
  return (
    <details className="panel">
      <summary>
        پشتیبانی عمومی • {fa(open.length)} باز
        {open.some(late) && " • " + fa(open.filter(late).length) + " دیرکرد"}
      </summary>
      {data.hidden > 0 && (
        <p role="status">
          {fa(data.hidden)} گزارش محرمانه باز است. فقط مسئول تعیین‌شده آن را
          می‌بیند.
        </p>
      )}
      {!data.tickets.length && <p>درخواستی ثبت نشده.</p>}
      {data.tickets.map((t) => (
        <details key={t._id}>
          <summary>
            {t.ref} • {t.category} • {t.status} • {t.owner || "بدون مسئول"}
            {late(t) && " • گذشته از موعد"}
          </summary>
          <p>{t.body}</p>
          <small>
            راه پاسخ <bdi dir="ltr">{t.contact}</bdi> • {date(t.at)}
          </small>
          {t.history
            .filter((h) => h.text)
            .map((h, i) => (
              <p key={i}>
                {date(h.at)} • {h.from ? "کاربر" : "پاسخ"} • {h.text}
              </p>
            ))}
          {t.notes.map((n, i) => (
            <small key={i}>
              یادداشت داخلی {n.by} • {n.text}
            </small>
          ))}
          <Form
            label="ثبت اقدام"
            save={async (v) => {
              await api("admin/support", { ...v, key: t._id });
              await load();
            }}
          >
            <Field name="owner" label="مسئول پیگیری" value={t.owner} />
            <label>
              وضعیت
              <select name="status" defaultValue={t.status}>
                {data.statuses.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              اولویت
              <select name="priority" defaultValue={t.priority}>
                {["عادی", "مهم", "فوری"].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <Field name="reply" label="پاسخ برای کاربر" type="area" optional />
            <Field name="note" label="یادداشت داخلی" type="area" optional />
          </Form>
        </details>
      ))}
    </details>
  );
}
export const planName = (tier: Order["tier"]) =>
  "همراه " + { base: "پایه", smart: "آزمون", all: "نزدیک" }[tier];
