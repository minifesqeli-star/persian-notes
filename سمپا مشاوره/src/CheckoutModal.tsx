import { useEffect, useRef, useState } from "react";
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  CloseCircleIcon,
  BoltIcon,
} from "@solar-icons/react/bold-duotone";
import { fa } from "./ui";
import { plans } from "./publicContent";
import type { OfferTier, PublicOffer } from "./publicOfferState";
import { previewPublicPlan, publicPlanTiers } from "./publicPlanPreview";

type AuthMode = "signup" | "login";

interface CheckoutModalProps {
  initialTier: OfferTier;
  purchaseFirst?: boolean;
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
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const previous = document.activeElement;
    const dialog = dialogRef.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>(".sp-co-close")?.focus({ preventScroll: true });
    return () => {
      if (dialog.open) dialog.close();
      if (previous instanceof HTMLElement && previous.isConnected &&
          !document.querySelector("dialog:modal") &&
          (document.activeElement === document.body || dialog.contains(document.activeElement))) {
        previous.focus({ preventScroll: true });
      }
    };
  }, []);

  const dismiss = () => {
    const dialog = dialogRef.current;
    if (!dialog?.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      onClose();
      return;
    }
    if (dialog.dataset.closing) return;
    dialog.dataset.closing = "true";
    const exit = dialog.animate(
      [{ opacity: 1 }, { opacity: 0, transform: "translateY(6px)" }],
      { duration: 150, easing: "ease-in", fill: "forwards" },
    );
    exit.onfinish = () => { if (dialog.open) onClose(); };
  };
  const plan = plans[publicPlanTiers.indexOf(tier)];
  const price = previewPublicPlan(offers, tier);
  const continueToAccount = (mode: AuthMode) => {
    if (price && !dialogRef.current?.dataset.closing) onContinue(tier, mode);
  };

  return (
    <dialog
      ref={dialogRef}
      className="sp-co-backdrop"
      aria-label="بررسی طرح"
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
      aria-modal="true"
      aria-labelledby="sp-co-title"
      aria-describedby="sp-co-note"
      onClick={(e) => {
        if (e.target === e.currentTarget) dismiss();
      }}
    >
      <div className="sp-co-sheet sp-co-review">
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
            onClick={dismiss}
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

          <div key={tier} className="sp-co-field">
            <span>{plan.name} — {plan.desc}</span>
            <ul className="sp-co-preview-features">
              {plan.features.map((feature) => (
                <li key={feature}><CheckCircleIcon aria-hidden="true" />{feature}</li>
              ))}
            </ul>
          </div>

          <div className="sp-co-summary" id="sp-co-note" aria-live="polite">
            <div>
              <strong>{price?.introductory ? "قیمت معرفی ماه اول" : "تعرفهٔ اعلام‌شده"}</strong>
              {price && (
                <small>
                  {fa(price.days)} روز
                  {price.introductory && <> · حساب‌های واجد شرایط · تمدید {fa(price.renewalAmount)} تومان</>}
                </small>
              )}
            </div>
            <b className="sp-co-total">
              {price ? fa(price.advertisedAmount) + " تومان" : "—"}
            </b>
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
            <nav className="sp-co-note" aria-label="راهنمای خرید">
              <a href="/plans.html" target="_blank" rel="noopener">جزئیات طرح‌ها</a>
              <a href="/terms.html" target="_blank" rel="noopener" aria-label="شرایط استفاده و پرداخت">شرایط خرید</a>
              <a href="/privacy.html" target="_blank" rel="noopener">حریم خصوصی</a>
              <a href="/about.html#direct-support" target="_blank" rel="noopener" aria-label="راهنمای پشتیبانی">پشتیبانی</a>
            </nav>
          </div>
        </div>
      </div>
    </dialog>
  );
}
