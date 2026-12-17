import { inform } from "./Prompt";
import { useEffect, useState } from "react";
import { api, fa, Form, Field } from "./ui";
import { AdminData, date, orderState } from "./adminData";
import { excel } from "./GroupTools";
type Ticket = {
  _id: string;
  student: string;
  kind: string;
  reason: string;
  result?: string;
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
  if (!info) return error ? <p>{error}</p> : null;
  const student = (id: string) =>
    data.cases.find((c) => c.student === id)?.name || id;
  const months = [
    ...new Set([...info.monthly, ...info.expenses].map((x) => x._id)),
  ]
    .sort()
    .reverse();
  if (tab === 3)
    return (
      <details className="panel stack">
        <summary>سود و زیان، هزینه‌ها و تخفیف‌ها</summary>
        <button
          onClick={() =>
            excel("دفتر مالی", [
              ["تاریخ", "شناسه", "دانش‌آموز", "مبلغ", "سهم", "وضعیت"],
              ...data.orders.map((o) => [
                date(o.at),
                o._id,
                student(o.student),
                o.amount,
                o.payout,
                orderState(o),
              ]),
            ]).catch((e) => inform(e.message))
          }
        >
          اکسل تراکنش‌ها
        </button>
        {months.map((m) => {
          const income = info.monthly.find((x) => x._id === m),
            cost = info.expenses.find((x) => x._id === m)?.cost || 0;
          return (
            <p key={m}>
              <bdi>{m}</bdi> • فروش {fa(income?.income || 0)} • سهم مشاوران{" "}
              {fa(income?.share || 0)} • هزینه {fa(cost)} • خالص{" "}
              {fa((income?.income || 0) - (income?.share || 0) - cost)} تومان
            </p>
          );
        })}
        <div className="pair">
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
        </div>
        {info.coupons.map((c) => (
          <p key={c.code}>
            {c.code} • {fa(c.percent)}٪ تا {date(c.expires)}
          </p>
        ))}
        {info.costs.map((c, i) => (
          <p key={i}>
            {date(c.at)} • {c.title} • {fa(c.amount)} تومان
          </p>
        ))}
      </details>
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
    [voted, mark] = useState(false);
  const load = () => api("service").then(set);
  useEffect(() => {
    load().catch(() => {});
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
          await api("service/request", v);
          f.reset();
          await load();
        }}
      >
        <label>
          نوع درخواست
          <select name="kind">
            <option>تغییر مشاور</option>
            <option>انصراف</option>
            <option>حذف اطلاعات</option>
          </select>
        </label>
        <Field name="reason" label="توضیحات" type="area" />
      </Form>
      {list.map((t) => (
        <p key={t._id}>
          {date(t.at)} • {t.kind} • {t.result || "در حال بررسی"}
        </p>
      ))}
    </details>
  );
}
