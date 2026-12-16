import { useEffect, useState } from "react";
import { api, fa, Form } from "./ui";
import { tiers, Offer, Order, date } from "./adminData";
type Account = { offers: Offer[]; orders: Order[]; level: number; on: boolean };
export function Finance({ coach }: { coach: boolean }) {
  const [account, set] = useState<Account>(),
    [error, fail] = useState("");
  useEffect(() => {
    api("billing")
      .then(set)
      .catch((e) => fail(e.message));
  }, []);
  if (!account) return <p>{error || "دریافت اطلاعات…"}</p>;
  return (
    <div className="stack">
      <h2>{coach ? "درآمد من" : "اشتراک من"}</h2>
      {!coach && (
        <>
          <p>
            {
              ["خدمات پایهٔ مشاوره با تأیید مدیر", "پایه", "هوشمند", "جامع"][
                account.level
              ]
            }
            {!account.on && " • درگاه آنلاین هنوز فعال نشده است."}
          </p>
          {account.offers.map((o) => (
            <div key={o.tier} className="panel row split">
              <b>
                {tiers[o.tier]} • {fa(o.days)} روز • {fa(o.amount)} تومان
              </b>
              {account.on && !account.level && (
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
              )}
            </div>
          ))}
        </>
      )}
      <h3>سوابق</h3>
      {account.orders.map((o) => (
        <article key={o._id} className="panel">
          <b>
            {tiers[o.tier]} • {fa(o.amount)} تومان
          </b>
          <p>
            {o.paid && o.until
              ? "فعال‌سازی تا " + date(o.until)
              : "در انتظار پرداخت"}
          </p>
          {coach && (
            <p>
              سهم {fa(o.payout)} تومان {o.settled ? " • تسویه شده" : ""}
            </p>
          )}
        </article>
      ))}
    </div>
  );
}
