import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  CloseCircleIcon,
  ShieldCheckIcon,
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
  onCompleteSignup: (
    tier: string,
    coachUid: string,
    mode: "signup" | "login",
  ) => void;
}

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
  const dialog = useRef<HTMLDialogElement>(null);
  const [tier, setTier] = useState<"base" | "smart" | "all">(initialTier);
  const [coachUid, setCoachUid] = useState(
    () => sessionStorage.getItem("preferred") || "",
  );
  const [fullName, setFullName] = useState("");
  const [phone, setPhone] = useState("");
  const [grade, setGrade] = useState<(typeof grades)[number]>("دوازدهم");
  const [field, setField] = useState<(typeof fields)[number]>("تجربی");
  const [error, setError] = useState("");
  useEffect(() => {
    const node = dialog.current!;
    node.showModal();
    return () => node.close();
  }, []);
  const tierIndex = tiers.indexOf(tier);
  const plan = plans[tierIndex >= 0 ? tierIndex : 1];
  const offer = offers.find((o) => o.tier === tier);
  const payable = offer ? (offer.firstMonth ?? offer.amount) : null;
  function proceed(mode: "signup" | "login") {
    const digits = toLatinDigits(phone);
    if (mode === "signup" && fullName && fullName.trim().length < 2)
      return setError("نام را کامل بنویس.");
    if (mode === "signup" && phone && !/^09\d{9}$/.test(digits))
      return setError("شماره موبایل را با ۰۹ و ۱۱ رقم وارد کن.");
    if (!offer) return;
    if (dialog.current?.querySelector("details[open]"))
      sessionStorage.setItem("sampa.grade", grade + " " + field);
    else sessionStorage.removeItem("sampa.grade");
    sessionStorage.removeItem("sampa.checkoutDraft");
    if (mode === "signup") {
      sessionStorage.setItem("sampa.signupName", fullName.trim());
      sessionStorage.setItem("sampa.signupPhone", digits);
    }
    onCompleteSignup(tier, coachUid, mode);
  }
  return (
    <dialog
      ref={dialog}
      className="sp-co-backdrop"
      aria-labelledby="sp-co-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sp-co-sheet">
        <div className="sp-co-head">
          <div>
            <small className="sp-co-kicker">
              <BoltIcon />
              سبد خرید
            </small>
            <h2 id="sp-co-title">انتخاب طرح مشاوره</h2>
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

        <ol className="sp-co-steps" aria-label="مراحل خرید">
          {["طرح", "حساب", "پرداخت"].map((label, i) => (
            <li
              key={label}
              aria-current={i === 0 ? "step" : undefined}
              className={i === 0 ? "is-active" : ""}
            >
              <span>{fa(i + 1)}</span>
              {label}
            </li>
          ))}
        </ol>
        <form
          className="sp-co-body"
          onSubmit={(e) => {
            e.preventDefault();
            proceed("signup");
          }}
          noValidate
        >
          <div className="sp-co-tiers" role="group" aria-label="انتخاب طرح">
            {plans.map((p, i) => {
              const t = tiers[i];
              const o = offers.find((x) => x.tier === t);
              const price = o ? (o.firstMonth ?? o.amount) : null;
              const active = tier === t;
              return (
                <button
                  key={t}
                  type="button"
                  disabled={!o}
                  aria-pressed={active}
                  className={"sp-co-tier" + (active ? " is-active" : "")}
                  onClick={() => setTier(t)}
                >
                  <strong>{p.name}</strong>
                  <small>{price ? `${fa(price)} تومان` : "غیرفعال"}</small>
                </button>
              );
            })}
          </div>

          <details className="sp-co-more">
            <summary>تکمیل سریع مشخصات (اختیاری)</summary>
            <div className="sp-co-row2">
              <label className="sp-co-field">
                <span>نام و نام خانوادگی</span>
                <input
                  type="text"
                  autoComplete="name"
                  placeholder="مثلاً سارا رضایی"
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
                  dir="rtl"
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
                      aria-pressed={grade === g}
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
                      aria-pressed={field === f}
                      className={field === f ? "is-active" : ""}
                      onClick={() => setField(f)}
                    >
                      {f}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </details>
          <label className="sp-co-field">
            <span>مشاور مورد نظر (اختیاری)</span>
            <div className="sp-co-selectwrap">
              <UserIcon aria-hidden="true" />
              <select
                value={coachUid}
                onChange={(e) => setCoachUid(e.target.value)}
              >
                <option value="">انتخاب مشاور توسط سمپا</option>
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

          {error && (
            <p className="sp-co-error" role="alert">
              {error}
            </p>
          )}

          <p className="sp-co-note">
            <ShieldCheckIcon aria-hidden="true" />
            بعد از تکمیل پرونده و تخصیص مشاور، مبلغ نهایی را می‌بینی و پرداخت
            می‌کنی.
          </p>
          <button
            type="submit"
            className="sp-btn sp-btn-primary sp-co-submit"
            disabled={!offer}
          >
            ثبت‌نام و ادامه <ArrowLeftIcon />
          </button>
          <button
            type="button"
            className="sp-btn sp-btn-secondary sp-co-submit"
            disabled={!offer}
            onClick={() => proceed("login")}
          >
            حساب دارم، ورود
          </button>
        </form>
      </div>
    </dialog>
  );
}
