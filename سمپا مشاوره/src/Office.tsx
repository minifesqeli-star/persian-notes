import { inform } from "./Prompt";
import { useEffect, useState } from "react";
import { api, fa, Form, Field } from "./ui";
import { AdminData, date } from "./adminData";
import { settlementState } from "./financeModel";
import { excel } from "./GroupTools";
import { recordedTicketStatus, ticketReference } from "./ticketStatus";
type Ticket = {
  _id: string;
  student: string;
  kind: string;
  reason: string;
  result?: string;
  closed?: string;
  at: string;
};
type Info = {
  health?: { count: number; errors: number; slow: number; meanMs: number };
  costs: { title: string; amount: number; at: string }[];
  coupons: { code: string; percent: number; expires: string }[];
  logs: {
    actor: string;
    target?: string;
    status: number;
    path: string;
    at: string;
  }[];
  tickets: Ticket[];
  plans: { _id: string; count: number }[];
  reviews: { _id: string; rating: number; votes: number }[];
  times: Record<string, { sum: number; n: number }>;
  monthly: { _id: string; income: number; share: number }[];
  expenses: { _id: string; cost: number }[];
};
export function Office({ data, tab }: { data: AdminData; tab: number }) {
  const [info, set] = useState<Info>(),
    [error, fail] = useState("");
  const load = () => api("admin/office").then(set);
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, [data]);
  const save = async (path: string, b: object) => {
    await api("admin/office/" + path, b);
    await load();
  };
  if (!info)
    return error ? (
      <p role="alert">{error}</p>
    ) : tab === 3 ? (
      <p role="status">دریافت گزارش ماهانه…</p>
    ) : null;
  const student = (id: string) =>
    data.cases.find((c) => c.student === id)?.name || data.registeredAccounts?.find((account) => account.student === id)?.name || id;
  const months = [
    ...new Set([...info.monthly, ...info.expenses].map((x) => x._id)),
  ]
    .sort()
    .reverse();
  if (tab === 3)
    return (
      <div className="finOffice">
        <div className="finTitle">
          <h3>گردش ماهانهٔ اشتراک‌ها</h3>
          <button
            onClick={() =>
              excel("دفتر مالی", [
                ["تاریخ", "شناسه", "دانش‌آموز", "مبلغ", "سهم", "وضعیت"],
                ...data.orders.map((o) => [
                  date(o.at),
                  o._id,
                  student(o.student),
                  o.amount,
                  o.paid ? o.payout : 0,
                  settlementState(o),
                ]),
              ]).catch((e) => inform(e.message))
            }
          >
            اکسل تراکنش‌ها
          </button>
        </div>
        <p>
          گزارش فروش و هزینه‌های ثبت‌شده در دفتر اشتراک‌ها، پیش از محاسبهٔ حقوق
          دوره.
        </p>
        {!months.length && (
          <p className="finEmpty">
            هنوز فروش یا هزینه‌ای برای گزارش وجود ندارد.
          </p>
        )}
        {months.map((m) => {
          const income = info.monthly.find((x) => x._id === m),
            cost = info.expenses.find((x) => x._id === m)?.cost || 0;
          const net = (income?.income || 0) - (income?.share || 0) - cost;
          return (
            <details key={m}>
              <summary>
                <bdi>{m}</bdi> · {net < 0 ? "کسری" : "مانده"}{" "}
                {fa(Math.abs(net))} تومان
              </summary>
              <div className="finBreak">
                <div>
                  <span>فروش</span>
                  <b>{fa(income?.income || 0)} تومان</b>
                </div>
                <div>
                  <span>سهم مشاوران</span>
                  <b>{fa(income?.share || 0)} تومان</b>
                </div>
                <div>
                  <span>هزینه‌ها</span>
                  <b>{fa(cost)} تومان</b>
                </div>
              </div>
            </details>
          );
        })}
        <details>
          <summary>ثبت هزینه و مشاهدهٔ سوابق</summary>
          <Form
            label="ثبت هزینه"
            save={async (v, f) => {
              await save("cost", { ...v, amount: +v.amount });
              f.reset();
            }}
          >
            <Field name="title" label="شرح" />
            <Field name="amount" label="تومان" type="number" />
          </Form>
          {info.costs.map((c, i) => (
            <p key={i}>
              {date(c.at)} • {c.title} • {fa(c.amount)} تومان
            </p>
          ))}
        </details>
        <details>
          <summary>کدهای تخفیف</summary>
          <Form
            label="ثبت یا تغییر تخفیف"
            save={async (v, f) => {
              await save("coupon", {
                ...v,
                days: +v.days,
                percent: +v.percent,
              });
              f.reset();
            }}
          >
            <Field name="code" label="کد لاتین، حداقل ۳ کاراکتر" />
            <Field name="percent" label="درصد تا ۹۵" type="number" />
            <Field
              name="days"
              label="اعتبار به روز، صفر برای لغو"
              type="number"
            />
          </Form>
          {info.coupons.map((c) => (
            <p key={c.code}>
              {c.code} • {fa(c.percent)}٪ تا {date(c.expires)}
            </p>
          ))}
        </details>
      </div>
    );
  if (tab === 2)
    return (
      <details className="panel">
        <summary>عملکرد مشاوران در ۳۰ روز و رضایت کلی</summary>
        {data.coaches.map((c) => {
          const r = info.reviews.find((x) => x._id === c.uid),
            t = info.times[c.uid];
          return (
            <p key={c.uid}>
              {c.name} •{" "}
              {fa(info.plans.find((x) => x._id === c.uid)?.count || 0)} برنامه •
              پاسخ اولیه{" "}
              {t ? fa(Math.round(t.sum / t.n / 60000)) + " دقیقه" : "—"} •{" "}
              {r
                ? fa(Math.round(r.rating * 10) / 10) +
                  " از ۵ با " +
                  fa(r.votes) +
                  " رأی"
                : "بدون رأی"}
            </p>
          );
        })}
      </details>
    );
  if (tab !== 0 && tab !== 1) return null;
  return (
    <>
      <details className="panel">
        <summary>درخواست‌های باز • {fa(info.tickets.length)}</summary>
        {info.tickets.map((t) => (
          <Form
            key={t._id}
            label="ثبت نتیجه و بستن درخواست"
            save={(v) => save("resolve", { key: t._id, ...v })}
          >
            <b>
              {student(t.student)} • {t.kind}
            </b>
            <p>{t.reason}</p>
            <small>
              اقدام لازم را در پرونده انجام بده. بستن درخواست فقط نتیجه را ثبت
              می‌کند.
            </small>
            <Field name="result" label="نتیجه برای دانش‌آموز" />
          </Form>
        ))}
      </details>
      {tab === 0 && (
        <details className="panel">
          <summary>تاریخچهٔ ۱۰۰ عملیات اخیر مدیران</summary>
          {info.health && (
            <p>
              از شروع سرویس • {fa(info.health.count)} درخواست •{" "}
              {fa(info.health.errors)} خطای سرور • {fa(info.health.slow)} کند •
              میانگین {fa(info.health.meanMs)} میلی‌ثانیه
            </p>
          )}
          {info.logs.map((l, i) => (
            <p key={i}>
              {date(l.at)} • {l.actor} • {l.path} • {l.status} {l.target}
            </p>
          ))}
        </details>
      )}
    </>
  );
}
export function Requests() {
  const [list, set] = useState<Ticket[]>([]),
    [voted, mark] = useState(false),
    [loading, setLoading] = useState(true),
    [error, fail] = useState(""),
    [receipt, setReceipt] = useState("");
  const load = async () => {
    setLoading(true);
    fail("");
    try { set(await api("service")); }
    catch (e) { fail((e as Error).message); }
    finally { setLoading(false); }
  };
  useEffect(() => {
    void load();
  }, []);
  return (
    <details className="panel stack">
      <summary>رضایت، تغییر مشاور و درخواست‌های من</summary>
      <Form
        label={voted ? "امتیاز ثبت شد" : "ثبت نظر"}
        save={async (v) => {
          await api("service/rating", { rating: +v.rating });
          mark(true);
        }}
      >
        <label>
          رضایت از مشاور
          <select name="rating">
            {[5, 4, 3, 2, 1].map((n) => (
              <option key={n} value={n}>
                {fa(n)} از ۵
              </option>
            ))}
          </select>
        </label>
      </Form>
      <Form
        label="ارسال به مدیر"
        save={async (v, f) => {
          const saved = await api("service/request", v);
          const reference = ticketReference(saved?.reference);
          setReceipt(reference ? "درخواست ثبت شد. شماره پیگیری: " + reference : "درخواست ثبت شد.");
          f.reset();
          await load();
        }}
      >
        <label>
          نوع درخواست
          <select name="kind">
            <option>تغییر مشاور</option>
            <option>انصراف</option>
            <option>اصلاح اطلاعات حساب</option>
            <option>حذف اطلاعات</option>
          </select>
        </label>
        <Field name="reason" label="توضیحات" type="area" />
      </Form>
      {receipt && <p role="status">{receipt}</p>}
      <div className="row split"><h3>سوابق درخواست‌ها</h3><button type="button" onClick={load} disabled={loading}>به‌روزرسانی</button></div>
      {loading && <p role="status">دریافت درخواست‌ها…</p>}
      {error && <p role="alert">{error} <button type="button" onClick={load}>تلاش مجدد</button></p>}
      {!loading && !error && !list.length && <p>هنوز درخواستی ثبت نشده است.</p>}
      {list.map((t) => (
        <section className="panel stack" key={t._id}>
          <b>{t.kind} • {recordedTicketStatus(t)}</b>
          <small>{date(t.at)}{t.closed ? " · بسته‌شده در " + date(t.closed) : ""}</small>
          {!!ticketReference(t._id) && <small>شماره پیگیری: <bdi dir="ltr">{t._id}</bdi></small>}
          {t.result && <p>{t.result}</p>}
        </section>
      ))}
      <small>ثبت یا بستن درخواست به معنی تکمیل استرداد، حذف اطلاعات یا تغییر مشاور نیست؛ نتیجه عملی را از مسیر پشتیبانی پیگیری کن.</small>
      <a href="/about.html#direct-support">ارتباط مستقل با پشتیبانی</a>
    </details>
  );
}
