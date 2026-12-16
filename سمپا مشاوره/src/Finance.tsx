import { useEffect, useState } from "react";
import { api, fa, Field, Form } from "./ui";
import { Coach, Student } from "./types";
export const tiers = { base: "پایه", smart: "هوشمند", all: "جامع" };
type Tier = keyof typeof tiers;
type Offer = {
  tier: Tier;
  amount: number;
  share: number;
  days: number;
  enabled: boolean;
};
type Order = Offer & {
  _id: string;
  coach: string;
  payout: number;
  paid: boolean;
  until?: string;
  settled?: string;
};
type Account = { offers: Offer[]; orders: Order[]; level: number; on: boolean };
function Plans() {
  return (
    <label>
      طرح
      <select name="tier">
        {Object.entries(tiers).map(([v, t]) => (
          <option key={v} value={v}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
}
export function Finance({
  coach = false,
  admin,
}: {
  coach?: boolean;
  admin?: { cases: Student[]; coaches: Coach[] };
}) {
  const [account, set] = useState<Account>(),
    [error, fail] = useState(""),
    [note, msg] = useState("");
  const path = admin ? "admin/finance" : "billing";
  const load = async () => {
    set(await api(path));
    fail("");
  };
  useEffect(() => {
    load().catch((e) => fail(e.message));
  }, []);
  async function update(url: string, v: object) {
    await api(path + "/" + url, v);
    await load();
    msg("تغییر ثبت شد.");
  }
  if (!account) return <p>{error || "دریافت اطلاعات…"}</p>;
  return (
    <div className="stack">
      <h2>{admin ? "تعرفه و تسویه" : coach ? "درآمد من" : "اشتراک من"}</h2>
      {note && <p role="status">{note}</p>}
      {admin ? (
        <>
          <details className="panel">
            <summary>تعریف یا تغییر تعرفه</summary>
            <Form
              save={async (v) =>
                update("offer", {
                  tier: v.tier,
                  days: +v.days,
                  share: +v.share,
                  amount: +v.amount,
                  enabled: !!v.enabled,
                })
              }
            >
              <Plans />
              <Field type="number" label="مبلغ به تومان" name="amount" />
              <Field type="number" label="درصد سهم مشاور" name="share" />
              <Field type="number" label="تعداد روز" name="days" />
              <label className="row">
                <input type="checkbox" name="enabled" />
                فعال برای خرید
              </label>
            </Form>
          </details>
          <details className="panel">
            <summary>اعطای دسترسی رایگان</summary>
            <Form
              label="فعال‌سازی"
              save={(v) => update("grant", { ...v, days: +v.days })}
            >
              <label>
                دانش‌آموز
                <select name="student">
                  {admin.cases
                    .filter((s) => s.coach)
                    .map((s) => (
                      <option key={s.student} value={s.student}>
                        {s.name} • {s.grade}
                      </option>
                    ))}
                </select>
              </label>
              <Plans />
              <Field type="number" label="روز" name="days" value={30} />
            </Form>
          </details>
        </>
      ) : (
        !coach && (
          <p>
            {
              ["خدمات پایهٔ مشاوره با تأیید مدیر", "پایه", "هوشمند", "جامع"][
                account.level
              ]
            }
            {!account.on && " • درگاه آنلاین هنوز فعال نشده است."}
          </p>
        )
      )}
      {!coach &&
        account.offers.map((o) => (
          <div key={o.tier} className="panel row split">
            <b>
              {tiers[o.tier]} • {fa(o.days)} روز • {fa(o.amount)} تومان
            </b>
            {admin ? (
              <small>
                سهم {fa(o.share)}٪ • {o.enabled ? "فعال" : "غیرفعال"}
              </small>
            ) : (
              account.on &&
              !account.level && (
                <Form
                  label="رفتن به درگاه"
                  save={async () => {
                    location.assign(
                      (await api("billing/order", { tier: o.tier })).url,
                    );
                  }}
                >
                  {null}
                </Form>
              )
            )}
          </div>
        ))}
      <h3>سوابق</h3>
      {account.orders.map((o) => (
        <article key={o._id} className="panel">
          <b>
            {tiers[o.tier]} • {fa(o.amount)} تومان
          </b>
          <p>
            {o.paid
              ? "فعال‌سازی تا " + new Date(o.until!).toLocaleDateString("fa-IR")
              : "در انتظار پرداخت"}
          </p>
          {(coach || admin) && (
            <p>
              {admin?.coaches.find((c) => c.uid === o.coach)?.name} • سهم{" "}
              {fa(o.payout)} تومان {o.settled ? " • تسویه شده" : ""}
            </p>
          )}
          {admin && o.payout > 0 && !o.settled && (
            <Form
              label="ثبت تسویه انجام‌شده"
              save={(v) => update("settle", { ...v, order: o._id })}
            >
              <Field label="شماره رسید پرداخت" name="receipt" />
            </Form>
          )}
        </article>
      ))}
    </div>
  );
}
