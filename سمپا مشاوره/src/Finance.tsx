import { PageIntro, Feedback } from "./Experience";
import { WalletIcon, CalendarIcon } from "@solar-icons/react/bold-duotone";
import { Invoice } from "./Invoice";
import { useEffect, useState } from "react";
import { api, fa, Form, Field } from "./ui";
import { tiers, Offer, Order, date } from "./adminData";
type Account = { offers: Offer[]; orders: Order[]; level: number; on: boolean };
export function Finance({ coach }: { coach: boolean }) {
  const [account, set] = useState<Account>(),
    [error, fail] = useState("");
  function refresh() {
    fail("");
    api("billing")
      .then(set)
      .catch((e) => fail(e.message));
  }
  useEffect(refresh, []);
  if (!account)
    return error ? (
      <Feedback
        title="اطلاعات مالی در دسترس نیست"
        body={error}
        onClick={refresh}
      />
    ) : (
      <p role="status">دریافت اطلاعات…</p>
    );
  const paid = account.orders.filter((o) => o.paid);
  const active = paid
    .filter((o) => o.until && Date.parse(o.until) > Date.now())
    .sort((a, b) => Date.parse(b.until!) - Date.parse(a.until!))[0];
  const outstanding = paid
    .filter((o) => !o.settled)
    .reduce((a, o) => a + o.payout, 0);

  return (
    <div className="stack moneyPage">
      <PageIntro
        icon={WalletIcon}
        title={coach ? "درآمد من" : "اشتراک من"}
        hint={
          coach
            ? "درآمد، سهم قابل تسویه و درخواست‌های پرداخت"
            : "اعتبار طرح، پرداخت‌ها و صورتحساب‌ها"
        }
      />
      <div className="balance">
        <div>
          <small>{coach ? "سهم تسویه‌نشده در سوابق اخیر" : "طرح فعلی"}</small>
          <h2>
            {coach
              ? fa(outstanding) + " تومان"
              : ["مشاوره با تأیید مدیر", "پایه", "هوشمند", "جامع"][
                  account.level
                ]}
          </h2>
          {coach ? (
            <p>{fa(paid.length)} پرداخت تأییدشده در سوابق اخیر</p>
          ) : active ? (
            <p>
              <CalendarIcon /> اعتبار تا {date(active.until!)}
            </p>
          ) : (
            <p>
              {account.level
                ? "دسترسی از طریق حساب متصل"
                : "پس از تخصیص مشاور می‌توانی طرح بگیری."}
            </p>
          )}
        </div>
        <WalletIcon />
      </div>
      {!coach && (
        <>
          {!account.on && <small>درگاه پرداخت آنلاین فعلاً فعال نیست.</small>}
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
      <h3>سوابق مالی</h3>
      {!account.orders.length && (
        <Feedback
          title="هنوز تراکنشی ثبت نشده"
          body="پرداخت‌ها و وضعیت آن‌ها اینجا نمایش داده می‌شوند."
        />
      )}
      {account.orders.map((o) => (
        <article key={o._id} className="panel receipt">
          <div>
            <small>{date(o.at)}</small>
            <b>
              {tiers[o.tier]} • {fa(o.amount)} تومان
            </b>
            <p>
              {o.paid && o.until
                ? "فعال‌سازی تا " + date(o.until)
                : "در انتظار پرداخت"}
            </p>
          </div>
          {o.paid && !coach && <Invoice order={o} />}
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
