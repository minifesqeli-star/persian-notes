import { PageIntro, Feedback } from "./Experience";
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
        hint="اعتبار طرح، پرداخت‌ها و صورتحساب‌ها"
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
        <WalletIcon />
      </div>

      <section className="panel stack" aria-label="انتخاب طرح">
        <h3>طرح‌های مشاوره</h3>
        {!account.offers.length && <p>در حال حاضر طرح فعالی وجود ندارد.</p>}
        {account.offers.map((o) => (
          <div key={o.tier} className="row split">
            <span>
              <b>
                {tiers[o.tier]}
              </b>
              <br />
              <small>
                {fa(o.days)} روز · تعرفه عادی {fa(o.amount)} تومان
              </small>
            </span>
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
              {selection === o.tier ? "انتخاب شد" : "افزودن به سبد"}
            </button>
          </div>
        ))}
      </section>
      {selection &&
        (() => {
          const offer = account.offers.find((o) => o.tier === selection);
          if (!offer) return null;
          return (
            <section className="panel stack" aria-label="سبد خرید">
              <div className="row split">
                <h3>سبد خرید</h3>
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
              <p>
                {tiers[offer.tier]}{" "}
                · {fa(offer.days)} روز · {fa(offer.amount)} تومان
              </p>
              <small>
                هزینهٔ کامل دوره به‌صورت یکجا پرداخت می‌شود. مبلغ نهایی و تخفیف
                در زمان ثبت سفارش بررسی می‌شوند.
              </small>
              <label>
                کد تخفیف (اختیاری)
                <input
                  value={coupon}
                  onChange={(e) => setCoupon(e.target.value)}
                />
              </label>
              <div aria-live="polite">
                {quoting ? (
                  "در حال محاسبه…"
                ) : quote ? (
                  <>
                    <b>مبلغ قابل پرداخت {fa(quote.amount)} تومان</b>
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
              <label className="row">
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
          {o.paid && <Invoice order={o} />}
        </article>
      ))}
    </div>
  );
}
