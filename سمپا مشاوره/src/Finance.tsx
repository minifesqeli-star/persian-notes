import { useEffect, useState } from "react";
import { api, fa, Form, Field } from "./ui";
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
                  save={async (v) => {
                    location.assign(
                      (
                        await api("billing/order", {
                          tier: o.tier,
                          code: v.code,
                          installments: +v.installments,
                        })
                      ).url,
                    );
                  }}
                >
                  <Field name="code" optional label="کد تخفیف" />
                  <label>
                    دوره پرداخت
                    <select name="installments">
                      {[1, 2, 3]
                        .filter((n) => o.days % n === 0 && o.amount >= n)
                        .map((n) => (
                          <option key={n} value={n}>
                            {n === 1 ? "کامل" : "پرداخت مرحله‌ای"} •{" "}
                            {fa(o.days / n)} روز، {fa(Math.ceil(o.amount / n))}{" "}
                            تومان
                          </option>
                        ))}
                    </select>
                  </label>
                  <small>
                    هر پرداخت فقط همان دوره را فعال می‌کند. تمدید دستی با تعرفه
                    روز است.
                  </small>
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
          {o.paid && (
            <button
              onClick={() => {
                const el = document.createElement("a");
                el.href = URL.createObjectURL(
                  new Blob(
                    [
                      "سمپا مشاوره • رسید پرداخت\n" +
                        o._id +
                        "\n" +
                        tiers[o.tier] +
                        " • " +
                        date(o.at) +
                        " • " +
                        fa(o.amount) +
                        " تومان",
                    ],
                    { type: "text/plain;charset=utf-8" },
                  ),
                );
                el.download = "invoice-" + o._id + ".txt";
                el.click();
                setTimeout(() => URL.revokeObjectURL(el.href), 5000);
              }}
            >
              دریافت رسید
            </button>
          )}
          {coach &&
            o.paid &&
            o.payout > 0 &&
            !o.settled &&
            (o.requested ? (
              <small>درخواست تسویه ثبت شد</small>
            ) : (
              <Form
                label="درخواست تسویه"
                save={async () => {
                  await api("service/settlement", { order: o._id });
                  set(await api("billing"));
                }}
              >
                {null}
              </Form>
            ))}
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
