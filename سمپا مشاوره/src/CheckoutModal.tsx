import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CloseCircleIcon,
  ShieldCheckIcon,
  BoltIcon,
} from "@solar-icons/react/bold-duotone";
import { fa } from "./ui";
import { plans } from "./publicContent";
import type { OfferTier, PublicOffer } from "./publicOfferState";
import { previewPublicPlan, publicPlanTiers } from "./publicPlanPreview";

type AuthMode = "signup" | "login";

interface CheckoutModalProps {
  initialTier: OfferTier;
  offers: PublicOffer[];
  onClose: () => void;
  onContinue: (tier: OfferTier, mode: AuthMode) => void;
}

// This public dialog compares advertised prices only. A verified order can be
// created solely in the authenticated billing flow, never in this dialog.
export function CheckoutModal({
  initialTier,
  offers,
  onClose,
  onContinue,
}: CheckoutModalProps) {
  const [tier, setTier] = useState<OfferTier>(initialTier);
  const sheet = useRef<HTMLDivElement>(null);
  const close = useRef(onClose);

  useEffect(() => {
    close.current = onClose;
  }, [onClose]);

  useEffect(() => {
    const previous = document.activeElement;
    const prevOverflow = document.body.style.overflow;
    const dialog = sheet.current;
    document.body.style.overflow = "hidden";
    dialog?.querySelector<HTMLElement>(".sp-co-close")?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close.current();
        return;
      }
      if (e.key !== "Tab" || !dialog) return;
      const focusable = Array.from(
        dialog.querySelectorAll<HTMLElement>(
          'button:not([disabled]), a[href], [tabindex="0"]',
        ),
      );
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (!first || !last) return;
      if (!dialog.contains(document.activeElement)) {
        e.preventDefault();
        (e.shiftKey ? last : first).focus();
      } else if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKey);
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);

  const plan = plans[publicPlanTiers.indexOf(tier)];
  const price = previewPublicPlan(offers, tier);
  const continueToAccount = (mode: AuthMode) => {
    if (price) onContinue(tier, mode);
  };

  return (
    <div
      className="sp-co-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sp-co-title"
      aria-describedby="sp-co-note"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="sp-co-sheet sp-co-review" ref={sheet}>
        <div className="sp-co-head">
          <div>
            <small className="sp-co-kicker">
              <BoltIcon />
              مقایسه طرح‌های مشاوره
            </small>
            <h2 id="sp-co-title">بررسی طرح پیش از ثبت‌نام</h2>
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

        <div className="sp-co-body">
          <div className="sp-co-tiers" role="group" aria-label="مقایسه طرح‌ها">
            {plans.map((p, i) => {
              const t = publicPlanTiers[i];
              const quote = previewPublicPlan(offers, t);
              return (
                <button
                  key={t}
                  type="button"
                  aria-pressed={tier === t}
                  disabled={!quote}
                  className={"sp-co-tier" + (tier === t ? " is-active" : "")}
                  onClick={() => setTier(t)}
                >
                  <strong>{p.name}</strong>
                  <small>{quote ? fa(quote.advertisedAmount) + " تومان" : "تعرفهٔ فعال ندارد"}</small>
                </button>
              );
            })}
          </div>

          <div className="sp-co-field">
            <span>{plan.name} — {plan.desc}</span>
            <ul className="sp-co-preview-features">
              {plan.features.map((feature) => (
                <li key={feature}><CheckCircleIcon aria-hidden="true" />{feature}</li>
              ))}
            </ul>
          </div>

          <div className="sp-co-summary" aria-live="polite">
            <div>
              <strong>{price?.introductory ? "قیمت معرفی ماه اول" : "تعرفهٔ اعلام‌شده"}</strong>
              {price && (
                <small>
                  {fa(price.days)} روز
                  {price.introductory && <> · تمدید {fa(price.renewalAmount)} تومان</>}
                </small>
              )}
            </div>
            <b className="sp-co-total">
              {price ? fa(price.advertisedAmount) + " تومان" : "—"}
            </b>
          </div>
          {price?.introductory && (
            <p className="sp-co-note">قیمت معرفی برای حساب‌های واجد شرایط است؛ مبلغ قطعی در پنل بررسی می‌شود.</p>
          )}

          <div className="sp-co-preview-info" id="sp-co-note">
            <ShieldCheckIcon aria-hidden="true" />
            <span>
              این صفحه فقط برای بررسی طرح است؛ هیچ سفارشی ثبت نمی‌شود و وجهی دریافت نمی‌شود.
              حساب بساز یا وارد شو. پس از تکمیل پرونده و تخصیص مشاور، در صورت فعال بودن درگاه و طرح، خرید معتبر از بخش مالی پنل انجام می‌شود.
            </span>
          </div>
          {!price && <p className="sp-co-error" role="status">برای این طرح تعرفهٔ فعالی در دسترس نیست.</p>}
          <div className="sp-co-actions">
            <button
              type="button"
              className="sp-btn sp-btn-primary sp-co-submit"
              disabled={!price}
              onClick={() => continueToAccount("signup")}
            >
              ساخت حساب و ادامه
              <ArrowLeftIcon />
            </button>
            <button
              type="button"
              className="sp-btn sp-btn-secondary sp-co-submit"
              disabled={!price}
              onClick={() => continueToAccount("login")}
            >
              حساب دارم؛ وارد شو
            </button>
            <p className="sp-co-note">
              <a href="/plans.html" target="_blank" rel="noopener">جزئیات طرح‌ها</a>
              {" · "}
              <a href="/terms.html" target="_blank" rel="noopener">شرایط استفاده و پرداخت</a>
              {" · "}
              <a href="/privacy.html" target="_blank" rel="noopener">حریم خصوصی</a>
              {" · "}
              <a href="/about.html#direct-support" target="_blank" rel="noopener">راهنمای پشتیبانی</a>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
