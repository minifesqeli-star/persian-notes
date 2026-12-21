import { useState, useRef } from "react";
import { AltArrowLeftIcon } from "@solar-icons/react/bold-duotone";
import {
  type Rate,
  decimalSCM,
  parseSCM,
  toman,
  displayRate,
} from "./marketModel";
import { api, fa } from "./ui";
import { fixed, money, type Data } from "./Economy";
import type { LiveMarket } from "./SCMMarket";
import { PlannerDrawer } from "./PlannerDrawer";

type Props = { d: Data; live: LiveMarket; reload: () => Promise<void> };
type Review = {
  tokens: string;
  amount: string;
  quote: string;
  nonce: string;
  price: Rate;
};
export function SCMSettlement({ d, live, reload }: Props) {
  const [raw, input] = useState(""),
    [review, check] = useState<Review>(),
    [busy, wait] = useState(false),
    [error, fail] = useState(""),
    [notice, notify] = useState("");
  const ref = useRef(false);
  const s = d.scm,
    w = s.wallet,
    rate = s.price;
  const balance = BigInt(w.active),
    tokens = parseSCM(raw);
  const amount =
    rate && tokens != null && tokens > 0n ? toman(tokens, rate) : null;
  const issue = !raw.trim()
    ? ""
    : tokens == null
      ? "تعداد را با حداکثر شش رقم اعشار وارد کن."
      : tokens === 0n
        ? "مقدار باید بیشتر از صفر باشد."
        : tokens > balance
          ? "مقدار از موجودی آزاد بیشتر است."
          : amount === 0n
            ? "مبلغ تسویه کمتر از یک تومان است."
            : "";
  const paused = d.halt
    ? "تا پایان بررسی مغایرت، تسویه متوقف است."
    : live.stale
      ? "نرخ زنده در دسترس نیست. پس از اتصال دوباره تلاش کن."
      : !rate
        ? "نرخ بازخرید هنوز مشخص نشده است."
        : !s.configured || !d.flags.redemption
          ? "ثبت بازخرید فعلاً فعال نیست."
          : "";
  const changed =
    review &&
    (review.price.numerator !== rate?.numerator ||
      review.price.denominator !== rate?.denominator ||
      review.amount !== String(amount) ||
      tokens !== BigInt(review.tokens));
  const blocked = !!(issue || paused || !amount || !tokens || changed);
  function update(v: string) {
    input(v);
    fail("");
    notify("");
  }
  async function preview() {
    if (blocked || !tokens || ref.current) return;
    ref.current = true;
    wait(true);
    fail("");
    try {
      const q = await api("economy/quote/redemption", {
        tokens: String(tokens),
        consent: true,
      });
      if (
        q.tokens !== String(tokens) ||
        q.amount !== String(amount) ||
        q.price?.numerator !== rate.numerator ||
        q.price?.denominator !== rate.denominator
      ) {
        await reload();
        fail("نرخ تغییر کرد. مبلغ تازه را دوباره بررسی کن.");
        return;
      }
      check({ ...q, nonce: crypto.randomUUID() });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      ref.current = false;
      wait(false);
    }
  }
  async function submit(reason: string) {
    if (!review || blocked || ref.current) return;
    ref.current = true;
    wait(true);
    fail("");
    try {
      await api("economy/scm.redemption", {
        input: { tokens: review.tokens, quote: review.quote, consent: true },
        reason: reason.trim(),
        nonce: review.nonce,
      });
      check(undefined);
      input("");
      notify(
        "درخواست بازخرید ثبت شد. سکه‌ها تا تعیین تکلیف درخواست قفل می‌مانند.",
      );
      await reload();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      ref.current = false;
      wait(false);
    }
  }
  return (
    <section className="finBlock scmSettle" aria-label="تسویهٔ سمپا کوین">
      <div className="finTitle">
        <h3>تسویهٔ سمپا کوین</h3>
        <span>
          موجودی آزاد <bdi>{fixed(w.active)} SCM</bdi>
        </span>
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void preview();
        }}
      >
        <div className="scmInputs">
          <label>
            مقدار تبدیل
            <span className="scmInput">
              <input
                dir="ltr"
                type="text"
                inputMode="decimal"
                autoComplete="off"
                maxLength={14}
                placeholder="۰"
                value={raw}
                aria-label="تعداد سمپا کوین برای تبدیل به تومان"
                aria-invalid={!!issue}
                aria-describedby="scmHelp"
                disabled={busy}
                onChange={(e) => update(e.target.value)}
              />
              <bdi>SCM</bdi>
            </span>
          </label>
          <div
            className="scmFraction"
            role="group"
            aria-label="سهم از موجودی آزاد"
          >
            {[25, 50, 75, 100].map((n) => (
              <button
                type="button"
                key={n}
                disabled={busy || balance * BigInt(n) < 100n}
                onClick={() => update(decimalSCM((balance * BigInt(n)) / 100n))}
              >
                {n === 100 ? "همه" : fa(n) + "٪"}
              </button>
            ))}
          </div>
        </div>
        <div className="scmResult">
          <span>معادل تومانی</span>
          <output aria-live="polite" dir="rtl">
            {amount === null ? "—" : money(amount)} <small>تومان</small>
          </output>
          <small>
            {rate
              ? "هر SCM معادل " + displayRate(rate) + " تومان"
              : "هنوز قیمتی تعیین نشده"}
          </small>
        </div>
        <div className="scmProceed">
          <span
            id="scmHelp"
            aria-live="polite"
            className={issue || paused ? "scmWarn" : ""}
          >
            {issue ||
              paused ||
              "مبلغ نهایی با نرخ تأییدشدهٔ خزانه و به تومان کامل محاسبه می‌شود."}
          </span>
          <button type="submit" className="primary" disabled={busy || blocked}>
            {busy ? "در حال بررسی…" : "بررسی تسویه"} <AltArrowLeftIcon />
          </button>
        </div>
      </form>
      {notice && <p role="status">{notice}</p>}
      {error && !review && <p role="alert">{error}</p>}
      {review && (
        <PlannerDrawer
          title="تأیید بازخرید"
          subtitle="تسویهٔ سمپا کوین"
          pending={busy}
          compact
          close={() => {
            check(undefined);
            fail("");
          }}
        >
          <div className="ecoForm scmConfirm">
            <div className="finBreak">
              <div>
                <span>تعداد</span>
                <bdi>{fixed(review.tokens)} SCM</bdi>
              </div>
              <div>
                <span>قیمت هر SCM</span>
                <b>{displayRate(review.price)} تومان</b>
              </div>
              <div>
                <span>معادل تومانی</span>
                <b>{money(review.amount)} تومان</b>
              </div>
            </div>
            {changed || paused ? (
              <>
                <p role="alert">
                  {paused ||
                    issue ||
                    "نرخ تغییر کرد. معادل جدید " +
                      money(amount) +
                      " تومان است. مبلغ تازه را دوباره بررسی کن."}
                </p>
                <button
                  className="primary"
                  onClick={() => {
                    check(undefined);
                    fail("");
                  }}
                >
                  بازگشت به محاسبه
                </button>
              </>
            ) : (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submit(
                    String(new FormData(e.currentTarget).get("reason") || ""),
                  );
                }}
              >
                <p>
                  با ثبت درخواست، این مقدار از موجودی‌ات قفل می‌شود. پرداخت پس
                  از بررسی انجام می‌شود و در صورت تغییر نرخ ممکن است به درخواست
                  تازه نیاز باشد.
                </p>
                <label>
                  دلیل ثبت
                  <input
                    name="reason"
                    required
                    minLength={3}
                    maxLength={240}
                    defaultValue="بازخرید سمپا کوین به تومان"
                  />
                </label>
                <label className="scmConsent">
                  <input type="checkbox" required />
                  تعداد سکه و مبلغ درخواست را تأیید می‌کنم.
                </label>
                {error && <p role="alert">{error}</p>}
                <button
                  className="primary"
                  type="submit"
                  disabled={busy || blocked}
                >
                  {busy ? "در حال ثبت…" : "ثبت درخواست بازخرید"}
                </button>
              </form>
            )}
          </div>
        </PlannerDrawer>
      )}
    </section>
  );
}
