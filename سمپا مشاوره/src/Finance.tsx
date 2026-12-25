import { PageIntro, Feedback } from "./Experience";
import "./financeStudent.css";
import { WalletIcon, CalendarIcon } from "@solar-icons/react/bold-duotone";
import { Invoice } from "./Invoice";
import { useEffect, useRef, useState } from "react";
import { api, fa } from "./ui";
import { tiers, Offer, Order, date } from "./adminData";
import { planNameForLevel, orderMatchingLevel } from "../planIdentity";
import { checkoutKey, currentCheckoutQuote, decodeCheckoutQuote, type QuoteSnapshot } from "./checkoutQuoteState";
type Account = { offers: Offer[]; orders: Order[]; level: number; on: boolean };
export function Finance() {
  const [account, set] = useState<Account>(),
    [error, fail] = useState(""),
    [selection, select] = useState<string>(
      () => sessionStorage.getItem("sampa.selectedOffer") || "",
    ),
    [coupon, setCoupon] = useState(""),
    [acceptedKey, setAcceptedKey] = useState<string>(),
    [submitting, setSubmitting] = useState(false),
    [snapshot, setSnapshot] = useState<QuoteSnapshot>(),
    [quoting, setQuoting] = useState(false),
    [quoteAttempt, retryQuote] = useState(0);
  const inFlight = useRef(false);
  const input = { tier: selection, code: coupon, attempt: quoteAttempt };
  const key = checkoutKey(input);
  const quote = currentCheckoutQuote(snapshot, key);
  const accepted = !!quote && acceptedKey === key;
  function refresh() {
    fail("");
    api("billing")
      .then(set)
      .catch((e) => fail(e.message));
  }
  useEffect(refresh, []);
  useEffect(() => {
    setSnapshot(undefined);
    setAcceptedKey(undefined);
    if (!selection) { setQuoting(false); return; }
    let active = true;
    const controller = new AbortController();
    setQuoting(true);
    const timer = window.setTimeout(() => {
      api("billing/quote", { tier: selection, code: coupon }, controller.signal)
        .then((q) => {
          if (active) {
            setSnapshot({ key, quote: decodeCheckoutQuote(q, input) });
            fail("");
          }
        })
        .catch((e) => {
          if (active) fail(e.message);
        })
        .finally(() => {
          if (active) setQuoting(false);
        });
    }, 350);
    return () => {
      active = false;
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [selection, coupon, quoteAttempt]);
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
  const active = orderMatchingLevel(account.orders,account.level,Date.now());
  return (
    <div className="stack moneyPage">
      <PageIntro
        icon={WalletIcon}
        title="اشتراک من"
        hint=""
      />
      <div className="balance">
        <div>
          <small>طرح فعلی</small>
          <h2>
            {planNameForLevel(account.level)}
          </h2>
          {active ? (
            <p>
              <CalendarIcon /> اعتبار تا {date(active.until!)}
            </p>
          ) : (
            <p>
              {account.level
                ? "سطح دسترسی فعال است؛ اعتبار سفارش متناظر مشخص نیست."
                : "پس از تخصیص مشاور می‌توانی طرح بگیری."}
            </p>
          )}
        </div>
        <span className="financeBalanceIcon"><WalletIcon aria-hidden="true"/></span>
      </div>

      <section className="panel financePlans" aria-label="انتخاب طرح">
        <h3>طرح‌های مشاوره</h3>
        {!account.offers.length && <p>در حال حاضر طرح فعالی وجود ندارد.</p>}
        <div className="financeOfferList">{account.offers.map((o) => (
          <div key={o.tier} className="financeOffer" data-selected={selection===o.tier}>
            <div className="financeOfferMain">
              <b>{tiers[o.tier]}</b>
              <small>{fa(o.days)} روز · تعرفه عادی</small>
              <span className="financeOfferPrice"><strong>{fa(o.amount)}</strong> <small>تومان</small></span>
            </div>
            <button
              type="button"
              aria-pressed={selection === o.tier}
              onClick={() => {
                select(o.tier);
                sessionStorage.setItem("sampa.selectedOffer", o.tier);
                setAcceptedKey(undefined);
                fail("");
              }}
            >
              {" "}
              {selection === o.tier ? "انتخاب شد" : "انتخاب طرح"}
            </button>
          </div>
        ))}</div>
      </section>
      {selection &&
        (() => {
          const offer = account.offers.find((o) => o.tier === selection);
          if (!offer) return null;
          return (
            <section className="panel financeCart" aria-label="سبد خرید">
              <div className="row split">
                <h3>خلاصه خرید</h3>
                <button
                  type="button"
                  onClick={() => {
                    select("");
                    sessionStorage.removeItem("sampa.selectedOffer");
                  }}
                >
                  حذف طرح
                </button>
              </div>
              <div className="financeCartOffer"><b>{tiers[offer.tier]}</b><span>{fa(offer.days)} روز</span><small>تعرفه عادی {fa(offer.amount)} تومان</small></div>
              <small>
                هزینهٔ کامل دوره به‌صورت یکجا پرداخت می‌شود. مبلغ نهایی و تخفیف
                در زمان ثبت سفارش بررسی می‌شوند.
              </small>
              <label>
                کد تخفیف (اختیاری)
                <input
                  value={coupon}
                  dir="ltr"
                  placeholder="کد تخفیف"
                  onChange={(e) => setCoupon(e.target.value)}
                />
              </label>
              <div className="financeQuote" aria-live="polite">
                {quoting ? (
                  "در حال محاسبه…"
                ) : quote ? (
                  <>
                    <b>مبلغ قابل پرداخت <span>{fa(quote.amount)} تومان</span></b>
                    {quote.firstMonth && (
                      <small>
                        {" "}
                        · قیمت ماه اول · تمدید {fa(quote.list!)} تومان
                      </small>
                    )}
                    <small>
                      {" "}
                      · {fa(quote.days)} روز
                      {quote.discount
                        ? " · تخفیف " + fa(quote.discount) + "٪"
                        : ""}
                    </small>
                  </>
                ) : (
                  "مبلغ را بررسی کن"
                )}
              </div>
              <label className="financeTerms">
                <input
                  type="checkbox"
                  checked={accepted}
                  disabled={!quote || quoting || submitting}
                  onChange={(e) => setAcceptedKey(e.target.checked ? key : undefined)}
                />{" "}
                <span>
                  <a href="/terms.html" target="_blank" rel="noreferrer">
                    شرایط استفاده و انصراف
                  </a>{" "}
                  را خوانده‌ام و می‌پذیرم.
                </span>
              </label>
              {!account.on && (
                <p role="status">درگاه پرداخت آنلاین فعلاً فعال نیست.</p>
              )}
              {account.level > 0 && (
                <p role="status">
                  تا پایان اشتراک فعلی امکان خرید دوباره وجود ندارد.
                </p>
              )}
              {error && (
                <p role="alert">
                  {error}{" "}
                  <button
                    type="button"
                    onClick={() => retryQuote((n) => n + 1)}
                  >
                    محاسبه دوباره
                  </button>
                </p>
              )}
              <button
                type="button"
                className="primary"
                disabled={
                  !accepted ||
                  !account.on ||
                  !!account.level ||
                  submitting ||
                  !quote ||
                  quoting
                }
                onClick={async () => {
                  if (inFlight.current || !quote || !accepted || quoting || !account.on || account.level) return;
                  inFlight.current = true;
                  setSubmitting(true);
                  fail("");
                  try {
                    const result = await api("billing/order", {
                      tier: offer.tier,
                      expectedAmount: quote!.amount,
                      code: coupon,
                      acceptTerms: true,
                      termsVersion: "2026-12-21-v2",
                    });
                    location.assign(result.url);
                  } catch (e) {
                    fail((e as Error).message);
                    setSnapshot(undefined);
                    setAcceptedKey(undefined);
                    inFlight.current = false;
                    setSubmitting(false);
                  }
                }}
              >
                {submitting ? "در حال انتقال…" : "تأیید و پرداخت کامل"}
              </button>
            </section>
          );
        })()}
      <section className="panel financeHistory" aria-label="سوابق مالی">
        <h3>سوابق مالی</h3>
        {!account.orders.length&&<div className="financeEmpty"><WalletIcon aria-hidden="true"/><p>هنوز تراکنشی ثبت نشده.</p></div>}
        {account.orders.map(o=>(
          <article key={o._id} className="financeReceipt">
            <div className="financeReceiptInfo">
              <small>{date(o.at)}</small>
              <b>{tiers[o.tier]}</b>
              <strong>{fa(o.amount)} تومان</strong>
              <p>{o.paid?(o.until?"فعال‌سازی تا "+date(o.until):"تاریخ اعتبار مشخص نیست."):"در انتظار پرداخت"}</p>
            </div>
            <div className="financeReceiptActions">
              {o.paid&&<span className="financePaid">پرداخت‌شده</span>}
              {o.paid&&<Invoice order={o}/>}
            </div>
          </article>
        ))}
      </section>
    </div>
  );
}
