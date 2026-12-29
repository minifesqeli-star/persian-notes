import { inform } from "./Prompt";
import { useEffect, useState } from "react";
import { api, fa, Form, Field } from "./ui";
import { AdminData, date, tiers } from "./adminData";
import { settlementState } from "./financeModel";
import { excel } from "./GroupTools";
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
  const [complimentary,setComplimentary]=useState<{code:string;expiresAt:number}>();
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
          <details>
            <summary>کد یک‌بارمصرف ۱۰۰٪</summary>
            <Form label="ساخت کد رایگان" save={async(v,f)=>{
              const r=await api("admin/purchase-v2/complimentary",{studentId:v.studentId,tier:v.tier,hours:+v.hours,confirmed:v.confirm==="on"});
              if(typeof r?.code!=="string"||!Number.isSafeInteger(r.expiresAt))throw Error("ساخت کد تأیید نشد.");
              setComplimentary(r);f.reset();
            }}>
              <label>حساب دریافت‌کننده<select name="studentId" required defaultValue=""><option value="" disabled>انتخاب حساب</option>{Array.from(new Map([...(data.registeredAccounts||[]).filter(a=>!a.blocked).map(a=>[a.student,a.name] as const),...data.cases.filter(a=>!a.accountBlocked).map(a=>[a.student,a.name] as const)]).entries()).map(([id,name])=><option key={id} value={id}>{name} · {id.slice(-6)}</option>)}</select></label>
              <label>طرح<select name="tier" required>{Object.entries(tiers).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label>
              <label>اعتبار (ساعت، ۱ تا ۷۲)<input name="hours" type="number" min={1} max={72} defaultValue={24} required/></label>
              <label><input type="checkbox" name="confirm" required/> ثبت اشتراک رایگان یک‌بارمصرف برای همین حساب را تأیید می‌کنم.</label>
            </Form>
            {complimentary&&<div role="status"><p>کد فقط همین‌جا نمایش داده می‌شود. آن را خصوصی به صاحب حساب بده.</p><input readOnly dir="ltr" aria-label="کد یک‌بارمصرف" value={complimentary.code} onFocus={e=>e.target.select()}/><small>پایان اعتبار: {new Date(complimentary.expiresAt).toLocaleString("fa-IR",{timeZone:"Asia/Tehran"})}</small><button type="button" onClick={()=>setComplimentary(undefined)}>پنهان کردن</button></div>}
          </details>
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
      <details className="panel adminCoachPerformance">
        <summary>عملکرد ۳۰ روزه و رضایت</summary>
        {data.coaches.map(c=>{
          const r=info.reviews.find(x=>x._id===c.uid),t=info.times[c.uid];
          return <div key={c.uid} className="adminCoachPerformanceRow">
            <strong>{c.name}</strong>
            <dl><div><dt>برنامه</dt><dd>{fa(info.plans.find(x=>x._id===c.uid)?.count||0)}</dd></div><div><dt>پاسخ اولیه</dt><dd>{t&&t.n>0?fa(Math.round(t.sum/t.n/60000))+" دقیقه":"—"}</dd></div><div><dt>رضایت</dt><dd>{r&&r.votes>0?fa(Math.round(r.rating*10)/10)+" از ۵":"بدون رأی"}</dd>{r&&r.votes>0&&<small>{fa(r.votes)} رأی</small>}</div></dl>
          </div>;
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
