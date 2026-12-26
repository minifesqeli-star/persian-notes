import { Feedback } from "./Experience";
import {
  WalletIcon,
  CalendarIcon,
  CheckCircleIcon,
  RefreshIcon,
  ShieldCheckIcon,
  ClockCircleIcon,
  AltArrowLeftIcon,
} from "@solar-icons/react/bold-duotone";
import { Invoice } from "./Invoice";
import { useEffect, useRef, useState } from "react";
import { api, fa } from "./ui";
import {
  Offer,
  Order,
  date,
  Tier,
  orderState,
  tiers,
  paymentReferences,
} from "./adminData";

import "./checkout.css";

type Pending = {
  id: string;
  tier: Tier;
  amount: number;
  days: number;
  state: string;
  canCheck: boolean;
  canResume: boolean;
};
type Account = {
  offers: (Offer & { firstMonth?: number | null })[];
  orders: Order[];
  level: number;
  on: boolean;
  provider: "zibal" | "signed" | null;
  eligibility: "ready" | "profile" | "coach" | "closed";
  pending?: Pending | null;
};
type Quote = {
  amount: number;
  days: number;
  firstMonth: boolean;
  list: number;
  discount: number;
  key: string;
};
const key = "sampa.selectedOffer";
const draftKey = "sampa.paymentDraft";

function readDraft(owner: string) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(draftKey) || "null");
    if (
      saved?.owner === owner &&
      saved.tier === sessionStorage.getItem(key) &&
      [1, 2, 3].includes(saved.installments) &&
      typeof saved.coupon === "string"
    )
      return {
        installments: Number(saved.installments),
        coupon: saved.coupon.slice(0, 30) as string,
      };
  } catch {
    sessionStorage.removeItem(draftKey);
  }
  return { installments: 1, coupon: "" };
}

// AbortController is supported on older iPhones without AbortSignal.timeout.
async function paymentApi(path: string, data?: object, ms = 15000) {
  const request = new AbortController();
  const timer = window.setTimeout(() => request.abort(), ms);
  try {
    return await api(path, data, request.signal);
  } finally {
    window.clearTimeout(timer);
  }
}
const names: Tier[] = ["base", "smart", "all"];
const name = (tier: Tier) => tiers[tier];
const price = (amount: number) => fa(amount) + " تومان";
const blockers = {
  profile: "اول پرونده‌ات را تکمیل کن تا مشاور برایت تعیین شود.",
  closed: "پرونده بایگانی شده است. برای فعال‌سازی با پشتیبانی تماس بگیر.",
  coach: "درخواستت ثبت شده است. بعد از تخصیص مشاور می‌توانی پرداخت کنی.",
  ready: "",
};
export function Finance({
  openProfile,
  owner,
}: {
  openProfile?: () => void;
  owner: string;
}) {
  const [draft] = useState(() => readDraft(owner));
  const [account, set] = useState<Account>(),
    [error, fail] = useState(""),
    [selection, select] = useState(() => sessionStorage.getItem(key) || ""),
    [installments, period] = useState(draft.installments),
    [coupon, code] = useState(draft.coupon),
    [accepted, agree] = useState(""),
    [busy, wait] = useState(false),
    [quote, setQuote] = useState<Quote>(),
    [quoteError, quoteFail] = useState(""),
    [attempt, retry] = useState(0),
    [returned, setReturn] = useState(() =>
      new URLSearchParams(location.search).get("payment"),
    );
  const requestId = useRef(0),
    locked = useRef(false);
  const pending = account?.pending;
  const offer = account?.offers.find((o) => o.tier === selection);
  const quoteKey = JSON.stringify([
    selection,
    coupon.trim(),
    installments,
    attempt,
  ]);
  const current = quote?.key === quoteKey ? quote : undefined;
  const consent = current
    ? JSON.stringify([quoteKey, current.amount, current.days])
    : "";
  const cart = !!(offer && !account?.level && !pending);
  const allowed =
    account?.eligibility === "ready" && account.on && !account.level;
  async function refresh() {
    const id = ++requestId.current;
    try {
      const data: Account = await paymentApi("billing");
      if (id !== requestId.current) return;
      set(data);
      const plan = data.offers.find((o) => o.tier === selection);
      if (
        plan &&
        (plan.days % installments !== 0 || plan.amount < installments)
      )
        period(1);
      if (
        data.level ||
        (selection && !data.offers.some((o) => o.tier === selection))
      ) {
        select("");
        sessionStorage.removeItem(key);
        sessionStorage.removeItem(draftKey);
        code("");
        period(1);
      }
    } catch (e) {
      if (id === requestId.current) fail((e as Error).message);
    }
  }
  useEffect(() => {
    if (returned) history.replaceState(history.state, "", "/");
    void refresh();
    const back = (e: PageTransitionEvent) => {
      if (e.persisted) {
        locked.current = false;
        wait(false);
        agree("");
        retry((n) => n + 1);
        void refresh();
      }
    };
    window.addEventListener("pageshow", back);
    return () => {
      requestId.current++;
      window.removeEventListener("pageshow", back);
    };
  }, []);
  useEffect(() => {
    if (!pending) return;
    let count = 0;
    const timer = setInterval(() => {
      if (++count >= 12) clearInterval(timer);
      if (!document.hidden && !locked.current) void refresh();
    }, 5000);
    return () => clearInterval(timer);
  }, [pending?.id]);
  useEffect(() => {
    if (selection && cart)
      sessionStorage.setItem(
        draftKey,
        JSON.stringify({ owner, tier: selection, installments, coupon }),
      );
  }, [cart, selection, owner, installments, coupon]);
  useEffect(() => {
    agree("");
    quoteFail("");
    setQuote(undefined);
    if (!cart) return;
    let active = true;
    const timer = window.setTimeout(
      () => {
        paymentApi(
          "billing/quote",
          { tier: selection, code: coupon.trim(), installments },
          12000,
        )
          .then((q) => {
            if (active) setQuote({ ...q, key: quoteKey });
          })
          .catch((e) => {
            if (active) quoteFail(e.message);
          });
      },
      coupon ? 350 : 0,
    );
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [cart, quoteKey]);
  function choose(tier: string) {
    if (tier) sessionStorage.setItem(key, tier);
    else {
      sessionStorage.removeItem(key);
      sessionStorage.removeItem(draftKey);
      code("");
    }
    select(tier);
    period(1);
    agree("");
    fail("");
    setReturn(null);
  }
  async function submit(action: "order" | "resume" | "recheck" | "refresh") {
    if (locked.current) return;
    locked.current = true;
    wait(true);
    fail("");
    let leaving = false;
    try {
      if (action === "refresh") {
        retry((n) => n + 1);
        await refresh();
        return;
      }
      if (
        action === "order" &&
        (!allowed || !current || !consent || accepted !== consent)
      )
        return;
      const result = await paymentApi(
        "billing/" + action,
        action === "order"
          ? {
              tier: selection,
              expectedAmount: current!.amount,
              expectedDays: current!.days,
              code: coupon.trim(),
              installments,
              acceptTerms: true,
              termsVersion: "2026-12-21-v2",
            }
          : { id: pending!.id, expectedAmount: pending!.amount },
        32000,
      );
      if (action === "recheck") {
        setReturn(result.status);
        await refresh();
        return;
      }
      if (
        typeof result.url !== "string" ||
        new URL(result.url).protocol !== "https:"
      )
        throw Error("لینک پرداخت معتبر نیست. وضعیت سفارش را بررسی کن.");
      // Send only the merchant origin for the bank's domain check. Other
      // external links retain the site's default no-referrer policy.
      const link = document.createElement("a");
      link.href = result.url;
      if (account?.provider === "zibal") {
        if (
          link.origin !== "https://gateway.zibal.ir" ||
          !/^\/start\/[1-9]\d*$/.test(link.pathname)
        )
          throw Error("لینک پرداخت زیبال معتبر نیست. وضعیت سفارش را بررسی کن.");
        link.referrerPolicy = "strict-origin";
      }
      link.click();
      leaving = true;
    } catch (e) {
      fail((e as Error).message);
      agree("");
      retry((n) => n + 1);
      await refresh();
    } finally {
      if (!leaving) {
        locked.current = false;
        wait(false);
      }
    }
  }
  if (!account)
    return error ? (
      <Feedback
        title="اطلاعات مالی در دسترس نیست"
        body={error}
        onClick={() => submit("refresh")}
      />
    ) : (
      <p role="status">دریافت اطلاعات…</p>
    );
  const active = account.orders
    .filter((o) => o.paid && o.until && Date.parse(o.until) > Date.now())
    .sort((a, b) => Date.parse(b.until!) - Date.parse(a.until!))[0];
  const blocker =
    blockers[account.eligibility] ||
    (!account.on
      ? "پرداخت آنلاین فعلاً در دسترس نیست. سبد خریدت محفوظ است."
      : "");
  return (
    <section className="moneyPage" aria-label="اشتراک من" aria-busy={busy}>
      <div className="balance">
        <div>
          <small>اشتراک من</small>
          <h2>
            {active
              ? name(active.tier)
              : account.level
                ? "اشتراک حساب متصل"
                : pending
                  ? "پیگیری پرداخت"
                  : "انتخاب طرح مشاوره"}
          </h2>
          {active ? (
            <p>
              <CalendarIcon /> اعتبار تا {date(active.until!)}
            </p>
          ) : (
            !account.level && (
              <p>
                {pending
                  ? "قبل از پرداخت دوباره، وضعیت همین سفارش را بررسی کن."
                  : "طرح، دوره و مبلغ نهایی را اینجا بررسی کن."}
              </p>
            )
          )}
        </div>
        <WalletIcon aria-hidden="true" />
      </div>
      <div className="purchaseBody">
        {error && (
          <div className="payNotice" role="alert">
            {error}{" "}
            <button disabled={busy} onClick={() => submit("refresh")}>
              بررسی دوباره
            </button>
          </div>
        )}
        {pending ? (
          <section className="payPending" aria-live="polite">
            <h3>
              <ClockCircleIcon />
              {pending.state === "starting"
                ? "در حال آماده‌سازی پرداخت"
                : ["checking", "verifying"].includes(pending.state)
                  ? "در انتظار تأیید بانک"
                  : "سفارش باز"}
            </h3>
            <div className="row split">
              <b>
                {name(pending.tier)} · {fa(pending.days)} روز
              </b>
              <strong>{price(pending.amount)}</strong>
            </div>
            <small>
              شناسهٔ پیگیری <bdi>{pending.id}</bdi>
            </small>
            {!pending.canCheck &&
              !pending.canResume &&
              pending.state !== "starting" && (
                <p>برای بررسی سفارش قبلی، شناسهٔ پیگیری را به پشتیبانی بده.</p>
              )}
            {returned === "pending" && (
              <p>هنوز پاسخ قطعی دریافت نشده است. همین صفحه به‌روز می‌شود.</p>
            )}
            <div className="row">
              {pending.canResume && (
                <button
                  className="primary"
                  disabled={busy}
                  onClick={() => submit("resume")}
                >
                  ادامهٔ پرداخت <AltArrowLeftIcon />
                </button>
              )}
              <button
                disabled={busy}
                onClick={() => submit(pending.canCheck ? "recheck" : "refresh")}
              >
                <RefreshIcon />
                {busy
                  ? "در حال بررسی…"
                  : pending.canCheck
                    ? "استعلام از بانک"
                    : "به‌روزرسانی"}
              </button>
            </div>
          </section>
        ) : account.level ? (
          <p className="payNotice" role="status">
            <CheckCircleIcon />
            <span>اشتراک فعال است. پس از پایان اعتبار می‌توانی تمدید کنی.</span>
          </p>
        ) : (
          <>
            {returned && (
              <p className="payNotice" role="status">
                {returned === "cancelled"
                  ? "پرداخت لغو شد. برای تلاش دوباره، مبلغ نهایی را بررسی کن."
                  : "پرداخت تأییدشده‌ای برای اشتراک فعال پیدا نشد. اگر وجه کسر شده، پیش از تلاش دوباره سوابق مالی را بررسی کن."}
              </p>
            )}
            {blocker && (
              <div className="payNotice" role="status">
                <span>{blocker}</span>
                {account.eligibility === "profile" && openProfile ? (
                  <button onClick={openProfile}>تکمیل پرونده</button>
                ) : (
                  <button disabled={busy} onClick={() => submit("refresh")}>
                    <RefreshIcon />
                    بررسی وضعیت
                  </button>
                )}
              </div>
            )}
            <div className="payOffers" role="group" aria-label="انتخاب طرح">
              {names.map((t) => {
                const o = account.offers.find((x) => x.tier === t);
                return (
                  o && (
                    <button
                      key={t}
                      aria-pressed={t === selection}
                      disabled={busy}
                      onClick={() => choose(t)}
                    >
                      <b>
                        {name(t)}
                        {t === selection && <CheckCircleIcon />}
                      </b>
                      <strong>{price(o.firstMonth ?? o.amount)}</strong>
                      <small>
                        {o.firstMonth
                          ? "ماه اول · تمدید " + price(o.amount)
                          : fa(o.days) + " روز"}
                      </small>
                    </button>
                  )
                );
              })}
            </div>
            {!account.offers.length && <p>در حال حاضر طرح فعالی وجود ندارد.</p>}
            {offer && (
              <section className="payCart" aria-label="سبد خرید">
                <div className="row split">
                  <h3>سبد خرید · {name(offer.tier)}</h3>
                  <button
                    className="ghost"
                    disabled={busy}
                    onClick={() => choose("")}
                  >
                    حذف طرح
                  </button>
                </div>
                <div className="payFields">
                  <label>
                    دورهٔ پرداخت
                    <select
                      value={installments}
                      disabled={busy}
                      onChange={(e) => {
                        period(+e.target.value);
                        fail("");
                      }}
                    >
                      {[1, 2, 3]
                        .filter(
                          (n) => offer.days % n === 0 && offer.amount >= n,
                        )
                        .map((n) => (
                          <option key={n} value={n}>
                            {n === 1 ? "کامل" : "مرحله‌ای"} ·{" "}
                            {fa(offer.days / n)} روز ·{" "}
                            {price(
                              n === 1
                                ? (offer.firstMonth ?? offer.amount)
                                : Math.ceil(offer.amount / n),
                            )}
                          </option>
                        ))}
                    </select>
                  </label>
                  <label>
                    کد تخفیف (اختیاری)
                    <input
                      placeholder="کد را وارد کن"
                      value={coupon}
                      maxLength={30}
                      disabled={busy}
                      onChange={(e) => {
                        code(e.target.value);
                        fail("");
                      }}
                    />
                  </label>
                </div>
                <small>
                  هر پرداخت فقط دورهٔ انتخابی را فعال می‌کند. قیمت ماه اول برای
                  پرداخت کامل است.
                </small>
                <div className="payTotal" aria-live="polite">
                  {current ? (
                    <>
                      <span>
                        مبلغ قابل پرداخت · {fa(current.days)} روز
                        {current.discount > 0 &&
                          " · " + fa(current.discount) + "٪ تخفیف"}
                      </span>
                      <strong>{price(current.amount)}</strong>
                    </>
                  ) : quoteError ? (
                    <>
                      <span role="alert">{quoteError}</span>
                      <button onClick={() => retry((n) => n + 1)}>
                        محاسبه دوباره
                      </button>
                    </>
                  ) : (
                    "در حال محاسبه…"
                  )}
                </div>
                <div className="payConfirm">
                  <label>
                    <input
                      type="checkbox"
                      checked={!!consent && accepted === consent}
                      disabled={!current || busy}
                      onChange={(e) => agree(e.target.checked ? consent : "")}
                    />
                    <span>
                      <a
                        href="/terms.html"
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        شرایط استفاده و انصراف
                      </a>{" "}
                      را خوانده‌ام و می‌پذیرم.
                    </span>
                  </label>
                  <button
                    type="button"
                    className="primary"
                    disabled={
                      !allowed ||
                      busy ||
                      !current ||
                      !consent ||
                      accepted !== consent
                    }
                    onClick={() => submit("order")}
                  >
                    <ShieldCheckIcon />
                    {busy
                      ? "در حال انتقال…"
                      : account.provider === "zibal"
                        ? "پرداخت با زیبال"
                        : "تأیید و پرداخت"}
                  </button>
                </div>
              </section>
            )}
          </>
        )}
        <h3>سوابق مالی</h3>
        {!account.orders.length && <p>هنوز تراکنشی ثبت نشده است.</p>}
        {account.orders.map((o) => (
          <article key={o._id} className="receipt">
            <div>
              <small>{date(o.at)}</small>
              <b>
                {name(o.tier)} · {price(o.amount)}
              </b>
              <p>
                {o.paid && o.until
                  ? "اعتبار تا " + date(o.until)
                  : orderState(o)}
              </p>
              {paymentReferences(o).map(([label, value]) => (
                <small key={label}>
                  {label} <bdi>{value}</bdi>
                </small>
              ))}
            </div>
            {o.paid && <Invoice order={o} />}
          </article>
        ))}
      </div>
    </section>
  );
}
