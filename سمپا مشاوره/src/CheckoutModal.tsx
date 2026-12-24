import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CloseCircleIcon,
  ShieldCheckIcon,
  DangerCircleIcon,
  RefreshIcon,
  UserIcon,
  BoltIcon,
} from "@solar-icons/react/bold-duotone";
import { fa } from "./ui";
import { plans } from "./publicContent";

export interface OfferItem {
  tier: string;
  amount: number;
  days: number;
  firstMonth?: number | null;
}

export interface CoachItem {
  uid: string;
  name: string;
  bio: string;
}

interface CheckoutModalProps {
  initialTier: "base" | "smart" | "all";
  offers: OfferItem[];
  coaches: CoachItem[];
  onClose: () => void;
  onCompleteSignup: (tier: string, coachUid: string) => void;
}

type Step = "details" | "gateway" | "success" | "failed";

const tiers: Array<"base" | "smart" | "all"> = ["base", "smart", "all"];
const grades = ["دهم", "یازدهم", "دوازدهم"] as const;
const fields = ["تجربی", "ریاضی", "انسانی"] as const;

const toLatinDigits = (val: string) =>
  val
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 1776))
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 1632))
    .replace(/\D/g, "");

export function CheckoutModal({
  initialTier,
  offers,
  coaches,
  onClose,
  onCompleteSignup,
}: CheckoutModalProps) {
  const [step, setStep] = useState<Step>("details");
  const [tier, setTier] = useState<"base" | "smart" | "all">(initialTier);
  const [coachUid, setCoachUid] = useState("");
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [grade, setGrade] = useState<(typeof grades)[number]>("دوازدهم");
  const [field, setField] = useState<(typeof fields)[number]>("تجربی");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [orderCode] = useState(() => {
    const n = Math.floor(100000 + Math.random() * 899999);
    return `SM-${n}`;
  });

  useEffect(() => {
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const tierIndex = tiers.indexOf(tier);
  const plan = plans[tierIndex >= 0 ? tierIndex : 1];
  const offer = offers.find((o) => o.tier === tier);
  const payable = offer ? (offer.firstMonth ?? offer.amount) : null;
  const selectedCoachName = useMemo(() => {
    if (!coachUid) return "انتخاب هوشمند مشاور";
    return coaches.find((c) => c.uid === coachUid)?.name || "انتخاب هوشمند مشاور";
  }, [coachUid, coaches]);

  const handleToGateway = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = fullName.trim();
    const digits = toLatinDigits(phone);
    if (trimmed.length < 2) {
      setError("لطفاً نام و نام خانوادگی‌ات را وارد کن.");
      return;
    }
    if (!/^09\d{9}$/.test(digits)) {
      setError("شماره موبایل معتبر با ۰۹ وارد کن (۱۱ رقم).");
      return;
    }
    setError("");
    sessionStorage.setItem("sampa.selectedOffer", tier);
    if (coachUid) sessionStorage.setItem("preferred", coachUid);
    else sessionStorage.removeItem("preferred");
    sessionStorage.setItem(
      "sampa.checkoutDraft",
      JSON.stringify({ fullName: trimmed, phone: digits, grade, field, tier, coachUid, orderCode }),
    );
    setStep("gateway");
  };

  const simulatePayment = (ok: boolean) => {
    setBusy(true);
    window.setTimeout(() => {
      setBusy(false);
      setStep(ok ? "success" : "failed");
    }, 650);
  };

  const stepIndex = step === "details" ? 0 : step === "gateway" || step === "failed" ? 1 : 2;

  return (
    <div
      className="sp-co-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sp-co-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sp-co-sheet">
        <div className="sp-co-head">
          <div>
            <small className="sp-co-kicker">
              <BoltIcon />
              ثبت سریع طرح
            </small>
            <h2 id="sp-co-title">
              {step === "details"
                ? "بررسی طرح و اطلاعات پایه"
                : step === "gateway"
                  ? "پرداخت آنلاین (پیش‌نمایش)"
                  : step === "success"
                    ? "سفارش آزمایشی ثبت شد"
                    : "پرداخت انجام نشد"}
            </h2>
          </div>
          <button
            type="button"
            className="sp-co-close"
            aria-label="بستن پنجره"
            onClick={onClose}
          >
            <CloseCircleIcon />
          </button>
        </div>

        <ol className="sp-co-steps" aria-label="مراحل ثبت طرح">
          {["اطلاعات", "پرداخت", "تأیید"].map((label, i) => (
            <li
              key={label}
              className={
                i < stepIndex ? "is-done" : i === stepIndex ? "is-active" : ""
              }
            >
              <span>{i < stepIndex ? "✓" : fa(i + 1)}</span>
              {label}
            </li>
          ))}
        </ol>

        {step === "details" && (
          <form className="sp-co-body" onSubmit={handleToGateway} noValidate>
            <div className="sp-co-tiers" role="radiogroup" aria-label="انتخاب طرح">
              {plans.map((p, i) => {
                const t = tiers[i];
                const o = offers.find((x) => x.tier === t);
                const price = o ? (o.firstMonth ?? o.amount) : null;
                const active = tier === t;
                return (
                  <button
                    key={t}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    className={"sp-co-tier" + (active ? " is-active" : "")}
                    onClick={() => setTier(t)}
                  >
                    <strong>{p.name}</strong>
                    <small>{price ? `${fa(price)} تومان` : "نامشخص"}</small>
                  </button>
                );
              })}
            </div>

            <div className="sp-co-row2">
              <label className="sp-co-field">
                <span>نام و نام خانوادگی</span>
                <input
                  type="text"
                  autoComplete="name"
                  placeholder="مثلاً: سارا رضایی"
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (error) setError("");
                  }}
                />
              </label>
              <label className="sp-co-field">
                <span>شماره موبایل</span>
                <input
                  type="tel"
                  inputMode="numeric"
                  dir="ltr"
                  placeholder="09123456789"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value);
                    if (error) setError("");
                  }}
                />
              </label>
            </div>

            <div className="sp-co-row2">
              <div className="sp-co-field">
                <span>پایه تحصیلی</span>
                <div className="sp-co-pills">
                  {grades.map((g) => (
                    <button
                      key={g}
                      type="button"
                      className={grade === g ? "is-active" : ""}
                      onClick={() => setGrade(g)}
                    >
                      {g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="sp-co-field">
                <span>رشته</span>
                <div className="sp-co-pills">
                  {fields.map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={field === f ? "is-active" : ""}
                      onClick={() => setField(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="sp-co-field">
              <span>مشاور مورد نظر (اختیاری)</span>
              <div className="sp-co-selectwrap">
                <UserIcon aria-hidden="true" />
                <select value={coachUid} onChange={(e) => setCoachUid(e.target.value)}>
                  <option value="">انتخاب هوشمند مشاور توسط سمپا</option>
                  {coaches.map((c) => (
                    <option key={c.uid} value={c.uid}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </label>

            <div className="sp-co-summary">
              <div>
                <strong>{plan.name}</strong>
                <small>
                  {offer?.firstMonth
                    ? `ماه اول · تمدید ماهانه ${fa(offer.amount)} تومان`
                    : "اشتراک ماهانه"}
                </small>
              </div>
              <b className="sp-co-total">
                {payable ? `${fa(payable)} تومان` : "—"}
              </b>
            </div>

            {error && <p className="sp-co-error" role="alert">{error}</p>}

            <button
              type="submit"
              className="sp-btn sp-btn-primary sp-co-submit"
              disabled={!offer}
            >
              ادامه به پرداخت
              <ArrowLeftIcon />
            </button>
            <p className="sp-co-note">
              <ShieldCheckIcon aria-hidden="true" />
              در این مرحله فعلاً وجهی کسر نمی‌شود؛ درگاه پرداخت در حالت پیش‌نمایش است.
            </p>
          </form>
        )}

        {step === "gateway" && (
          <div className="sp-co-body">
            <div className="sp-co-sandbox">
              <ShieldCheckIcon aria-hidden="true" />
              <span>
                حالت شبیه‌سازی درگاه پرداخت — تا زمان اتصال API درگاه بانکی، هیچ
                تراکنش واقعی انجام نمی‌شود.
              </span>
            </div>

            <dl className="sp-co-receipt">
              <div>
                <dt>کد سفارش</dt>
                <dd dir="ltr">{orderCode}</dd>
              </div>
              <div>
                <dt>دانش‌آموز</dt>
                <dd>
                  {fullName.trim()} · {grade} {field}
                </dd>
              </div>
              <div>
                <dt>شماره موبایل</dt>
                <dd dir="ltr">{toLatinDigits(phone)}</dd>
              </div>
              <div>
                <dt>طرح انتخابی</dt>
                <dd>{plan.name}</dd>
              </div>
              <div>
                <dt>مشاور</dt>
                <dd dir="auto">{selectedCoachName}</dd>
              </div>
              <div className="is-total">
                <dt>مبلغ قابل پرداخت</dt>
                <dd>{payable ? `${fa(payable)} تومان` : "—"}</dd>
              </div>
            </dl>

            <div className="sp-co-actions">
              <button
                type="button"
                className="sp-btn sp-btn-primary sp-co-submit"
                disabled={busy}
                onClick={() => simulatePayment(true)}
              >
                {busy ? "در حال بررسی…" : "شبیه‌سازی پرداخت موفق"}
                {!busy && <ArrowLeftIcon />}
              </button>
              <div className="sp-co-subactions">
                <button
                  type="button"
                  className="sp-btn sp-btn-secondary sp-btn-sm"
                  disabled={busy}
                  onClick={() => simulatePayment(false)}
                >
                  تست پرداخت ناموفق
                </button>
                <button
                  type="button"
                  className="sp-btn sp-btn-secondary sp-btn-sm"
                  disabled={busy}
                  onClick={() => setStep("details")}
                >
                  ویرایش اطلاعات
                </button>
              </div>
            </div>
          </div>
        )}

        {step === "success" && (
          <div className="sp-co-body sp-co-result">
            <span className="sp-co-result-ico is-ok">
              <CheckCircleIcon />
            </span>
            <h3>سفارش آزمایشی با موفقیت ثبت شد</h3>
            <p>
              طرح <strong>{plan.name}</strong> با کد پیگیری{" "}
              <code dir="ltr">{orderCode}</code> آمادهٔ فعال‌سازی است. اطلاعاتت
              ذخیره شد؛ حالا فقط حساب کاربری‌ات را تکمیل کن.
            </p>
            <div className="sp-co-result-meta">
              <span>{fullName.trim()}</span>
              <span>{grade} {field}</span>
              <span dir="auto">{selectedCoachName}</span>
            </div>
            <button
              type="button"
              className="sp-btn sp-btn-primary sp-co-submit"
              onClick={() => onCompleteSignup(tier, coachUid)}
            >
              تکمیل حساب و ورود به پنل
              <ArrowLeftIcon />
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-secondary sp-btn-sm sp-co-submit"
              onClick={onClose}
            >
              بازگشت به صفحهٔ اصلی
            </button>
          </div>
        )}

        {step === "failed" && (
          <div className="sp-co-body sp-co-result">
            <span className="sp-co-result-ico is-err">
              <DangerCircleIcon />
            </span>
            <h3>پرداخت شبیه‌سازی‌شده ناموفق بود</h3>
            <p>
              این یک تست برای مسیر خطاست؛ هیچ مبلغی کسر نشده و اطلاعاتت سر جایش
              مانده است.
            </p>
            <button
              type="button"
              className="sp-btn sp-btn-primary sp-co-submit"
              onClick={() => setStep("gateway")}
            >
              <RefreshIcon />
              تلاش دوباره در درگاه
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-secondary sp-btn-sm sp-co-submit"
              onClick={() => setStep("details")}
            >
              تغییر طرح یا اطلاعات
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
