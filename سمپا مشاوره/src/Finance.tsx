import { PageIntro, Feedback } from "./Experience";
import { WalletIcon, CalendarIcon } from "@solar-icons/react/bold-duotone";
import { Invoice } from "./Invoice";
import { useEffect, useState } from "react";
import { api, fa } from "./ui";
import { Offer, Order, date } from "./adminData";
import { ContractCopy, planName, RefundStatus, StageCard } from "./Purchase";
import {
  orderLabels,
  orderState,
  tracks,
  type Stage,
  type Track,
} from "../purchase";
type Account = {
  offers: Offer[];
  orders: Order[];
  level: number;
  on: boolean;
  assigned: boolean;
  seats: Record<Track, number>;
  terms: string;
  reservationMinutes: number;
  guardian: boolean;
};
export function Finance({
  go,
  stage,
}: {
  go: (page: string) => void;
  stage?: Stage;
}) {
  const [account, set] = useState<Account>(),
    [error, fail] = useState(""),
    [selection, select] = useState<string>(
      () => sessionStorage.getItem("sampa.selectedOffer") || "",
    ),
    [installments, setInstallments] = useState(1),
    [coupon, setCoupon] = useState(""),
    [accepted, setAccepted] = useState(false),
    [field, setField] = useState<Track | "">(
      () => (sessionStorage.getItem("sampa.selectedTrack") as Track) || "",
    ),
    [buyer, setBuyer] = useState<"" | "self" | "guardian">(""),
    [buyerName, setBuyerName] = useState(""),
    [earlyStart, setEarly] = useState(false),
    [checking, check] = useState(""),
    [submitting, setSubmitting] = useState(false),
    [quote, setQuote] = useState<{
      amount: number;
      discount: number;
      days: number;
      firstMonth?: boolean;
      list?: number;
    }>(),
    [quoting, setQuoting] = useState(false),
    [quoteAttempt, retryQuote] = useState(0);
  function refresh() {
    fail("");
    api("billing")
      .then(set)
      .catch((e) => fail(e.message));
  }
  useEffect(refresh, []);
  useEffect(() => {
    setQuote(undefined);
    if (!selection) return;
    let active = true;
    setQuoting(true);
    const timer = window.setTimeout(() => {
      api("billing/quote", { tier: selection, code: coupon, installments })
        .then((q) => {
          if (active) {
            setQuote(q);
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
      window.clearTimeout(timer);
    };
  }, [selection, coupon, installments, quoteAttempt]);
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
  const waiting = account.orders.find((o) => orderState(o) === "waiting");
  const full = !account.assigned && !!field && account.seats[field] < 1;
  const active = account.orders
    .filter((o) => orderState(o) === "active")
    .sort((a, b) => Date.parse(b.until!) - Date.parse(a.until!))[0];
  const missing = !account.on
    ? "درگاه پرداخت آنلاین فعلاً فعال نیست."
    : account.level || waiting
      ? "تا پایان اشتراک فعلی امکان خرید دوباره وجود ندارد."
      : !account.assigned && !field
        ? "رشته‌ات را انتخاب کن."
        : full
          ? "ظرفیت این رشته الان تکمیل است."
          : !buyer
            ? "مشخص کن چه کسی خرید می‌کند."
            : buyer === "guardian" && !account.guardian
              ? "خرید توسط ولی از مسیر پشتیبانی انجام می‌شود."
              : buyer === "guardian" && !buyerName.trim()
                ? "نام ولی یا نماینده را بنویس."
                : !accepted
                  ? "برای ادامه، شرایط خرید را بخوان و بپذیر."
                  : "";
  return (
    <div className="stack moneyPage">
      <PageIntro
        icon={WalletIcon}
        title="اشتراک من"
        hint="اعتبار طرح، پرداخت‌ها و صورتحساب‌ها"
      />
      {stage && ["payment", "profile"].includes(stage) && (
        <StageCard
          stage={stage}
          go={(page) =>
            page === "امور مالی"
              ? document
                  .getElementById("my-orders")
                  ?.scrollIntoView({ block: "start" })
              : go(page)
          }
        />
      )}
      <div className="balance">
        <div>
          <small>طرح فعلی</small>
          <h2>
            {active
              ? planName(active.tier)
              : waiting
                ? planName(waiting.tier) + "، منتظر شروع"
                : account.level
                  ? "دسترسی فعال"
                  : "بدون دورهٔ فعال"}
          </h2>
          {active ? (
            <p>
              <CalendarIcon /> از {date(active.startedAt || active.at)} تا{" "}
              {date(active.until!)}
            </p>
          ) : (
            <p>
              {account.level
                ? "دسترسی از طریق حساب متصل"
                : waiting
                  ? "دوره از روز تعیین مشاور شروع می‌شه."
                  : "طرح و رشته‌ات رو انتخاب کن."}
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
              <b>{planName(o.tier)}</b>
              <br />
              <small>
                {fa(o.days)} روز · {fa(o.amount)} تومان
              </small>
            </span>
            <button
              type="button"
              aria-pressed={selection === o.tier}
              onClick={() => {
                select(o.tier);
                sessionStorage.setItem("sampa.selectedOffer", o.tier);
                setInstallments(1);
                setAccepted(false);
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
                {planName(offer.tier)} · {fa(offer.days)} روز ·{" "}
                {fa(offer.amount)} تومان
              </p>
              <label>
                دورهٔ پرداخت{" "}
                <select
                  value={installments}
                  onChange={(e) => setInstallments(+e.target.value)}
                >
                  {[1, 2, 3]
                    .filter((n) => offer.days % n === 0 && offer.amount >= n)
                    .map((n) => (
                      <option key={n} value={n}>
                        {n === 1 ? "پرداخت کامل" : "پرداخت مرحله‌ای"} ·{" "}
                        {fa(offer.days / n)} روز ·{" "}
                        {fa(Math.ceil(offer.amount / n))} تومان
                      </option>
                    ))}
                </select>
              </label>
              <small>
                هر پرداخت فقط همان دوره را فعال می‌کند. تخفیف در زمان ثبت سفارش
                بررسی می‌شود.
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
              {!account.assigned && (
                <label>
                  رشته
                  <select
                    required
                    value={field}
                    onChange={(e) => {
                      setField(e.target.value as Track);
                      sessionStorage.setItem(
                        "sampa.selectedTrack",
                        e.target.value,
                      );
                    }}
                  >
                    <option value="" disabled>
                      انتخاب کن
                    </option>
                    {tracks.map((t) => (
                      <option key={t} value={t}>
                        {t} ·{" "}
                        {account.seats[t]
                          ? fa(account.seats[t]) + " جای خالی"
                          : "ظرفیت تکمیل"}
                      </option>
                    ))}
                  </select>
                  <small>
                    با رفتن به درگاه، جای تو {fa(account.reservationMinutes)}{" "}
                    دقیقه نگه داشته می‌شه.
                  </small>
                </label>
              )}
              {full && (
                <p role="status">
                  برای خبر گرفتن از باز شدن ظرفیت، به{" "}
                  <a href="/support.html">پشتیبانی</a> پیام بده.
                </p>
              )}
              <fieldset>
                <legend>چه کسی خرید می‌کند؟</legend>
                <label className="row">
                  <input
                    type="radio"
                    name="buyer"
                    checked={buyer === "self"}
                    onChange={() => setBuyer("self")}
                  />
                  خودم، ۱۸ سالم تموم شده
                </label>
                <label className="row">
                  <input
                    type="radio"
                    name="buyer"
                    checked={buyer === "guardian"}
                    onChange={() => setBuyer("guardian")}
                  />
                  ولی یا نمایندهٔ قانونی
                </label>
                {buyer === "guardian" &&
                  (account.guardian ? (
                    <label>
                      نام و نام خانوادگی ولی یا نماینده
                      <input
                        value={buyerName}
                        maxLength={140}
                        autoComplete="name"
                        onChange={(e) => setBuyerName(e.target.value)}
                      />
                    </label>
                  ) : (
                    <p role="status">
                      برای این حالت، احراز نمایندگی لازمه. از{" "}
                      <a href="/support.html">پشتیبانی</a> درخواست بده.
                    </p>
                  ))}
              </fieldset>
              <label className="row">
                <input
                  type="checkbox"
                  checked={earlyStart}
                  onChange={(e) => setEarly(e.target.checked)}
                />
                <span>
                  درخواست می‌کنم خدمت قبل از پایان مهلت قانونی انصراف شروع بشه.
                  (اختیاری، حق انصراف قانونی رو از بین نمی‌بره)
                </span>
              </label>
              <label className="row">
                <input
                  type="checkbox"
                  checked={accepted}
                  onChange={(e) => setAccepted(e.target.checked)}
                />{" "}
                <span>
                  <a href="/terms.html" target="_blank" rel="noreferrer">
                    شرایط خرید و انصراف
                  </a>{" "}
                  (نسخهٔ <bdi dir="ltr">{account.terms}</bdi>) را خوانده‌ام و
                  می‌پذیرم.
                </span>
              </label>
              {missing && <p role="status">{missing}</p>}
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
                disabled={!!missing || submitting || !quote || quoting}
                onClick={async () => {
                  setSubmitting(true);
                  fail("");
                  try {
                    const result = await api("billing/order", {
                      tier: offer.tier,
                      expectedAmount: quote!.amount,
                      code: coupon,
                      installments,
                      acceptTerms: true,
                      termsVersion: account.terms,
                      buyer,
                      ...(buyer === "guardian" ? { buyerName } : {}),
                      earlyStart,
                      ...(account.assigned ? {} : { field }),
                    });
                    sessionStorage.removeItem("sampa.selectedOffer");
                    location.assign(result.url);
                  } catch (e) {
                    fail((e as Error).message);
                    setQuote(undefined);
                    setSubmitting(false);
                  }
                }}
              >
                {submitting ? "در حال انتقال…" : "تأیید و پرداخت"}
              </button>
            </section>
          );
        })()}
      <h3 id="my-orders">سفارش‌های من</h3>
      {!account.orders.length && (
        <Feedback
          title="هنوز سفارشی ثبت نشده"
          body="پرداخت‌ها و وضعیت آن‌ها اینجا نمایش داده می‌شوند."
        />
      )}
      {account.orders.map((o) => {
        const state = o.state || orderState(o);
        return (
          <article key={o._id} className="panel stack">
            <div className="row split">
              <div>
                <small>
                  {date(o.paidAt || o.at)} · سفارش <bdi dir="ltr">{o._id}</bdi>
                </small>
                <br />
                <b>
                  {planName(o.tier)}
                  {o.field ? " · " + o.field : ""} · {fa(o.amount)} تومان
                </b>
                <p>
                  {orderLabels[state]}
                  {o.until &&
                    ["active", "ended"].includes(state) &&
                    " · از " +
                      date(o.startedAt || o.at) +
                      " تا " +
                      date(o.until)}
                </p>
              </div>
              <div className="row">
                <ContractCopy order={o} />
                {o.paid && <Invoice order={o} />}
              </div>
            </div>
            {!o.paid && (
              <div className="row">
                <button
                  type="button"
                  disabled={!!checking}
                  onClick={async () => {
                    check(o._id);
                    fail("");
                    try {
                      const r = await api("billing/recheck", { order: o._id });
                      if (r.state !== state) location.reload();
                      else if (r.state === "pending")
                        fail(
                          "هنوز پاسخی از درگاه نرسیده. کمی بعد دوباره بررسی کن.",
                        );
                    } catch (e) {
                      fail((e as Error).message);
                    } finally {
                      check("");
                    }
                  }}
                >
                  {checking === o._id ? "در حال بررسی…" : "بررسی دوبارهٔ پرداخت"}
                </button>
                <a href="/support.html">مبلغ کم شده ولی تأیید نشده؟</a>
              </div>
            )}
            <RefundStatus order={o} reload={refresh} />
          </article>
        );
      })}
      {!selection && error && <p role="alert">{error}</p>}
    </div>
  );
}
