import { publicSnapshot } from "./publicSnapshot";
import { LinkArrow } from "./LinkArrow";
import { useEffect, useState } from "react";
import {
  AltArrowDownIcon,
  CheckCircleIcon,
  Book2Icon,
  GraphUpIcon,
  DiplomaIcon,
} from "@solar-icons/react/bold-duotone";
import { plans } from "./publicContent";
import { CheckoutModal } from "./CheckoutModal";
import { api, fa } from "./ui";
import { publicPlanTiers } from "./publicPlanPreview";
import {
  beginPublicOffers,
  failPublicOffers,
  finishPublicOffers,
  initialPublicOfferState,
  publicOfferAt,
  type OfferTier,
} from "./publicOfferState";

const planIcons = [Book2Icon, GraphUpIcon, DiplomaIcon];

export function LandingPlans({
  purchaseFirst,
  showAuth,
}: {
  purchaseFirst: boolean;
  showAuth: (mode: "login" | "signup", intent?: "checkout") => void;
}) {
  const [offerState, setOfferState] = useState(() => {
    const offers = publicSnapshot("offers");
    if (offers.length) {
      try {
        return beginPublicOffers(finishPublicOffers(offers, Date.now()));
      } catch {
        // A missing or malformed snapshot cannot enable selection.
      }
    }
    return initialPublicOfferState;
  });
  const [offerAttempt, retryOffer] = useState(0);
  const [checkoutTier, setCheckoutTier] = useState<OfferTier | null>(null);
  const [choice, expand] = useState<OfferTier | null>();
  // Keep the first purchasable plan open if the full catalogue is not active.
  const defaultTier = offerState.offers.some((row) => row.tier === "smart")
    ? "smart"
    : (offerState.offers[0]?.tier ?? "smart");
  const expanded = choice === undefined ? defaultTier : choice;
  useEffect(() => {
    const controller = new AbortController();
    let active = true;
    const timeout = window.setTimeout(() => {
      if (active) {
        active = false;
        controller.abort();
        setOfferState(failPublicOffers);
      }
    }, 15000);
    setOfferState(beginPublicOffers);
    api("offers", undefined, controller.signal)
      .then((rows) => {
        if (!active) return;
        setOfferState(finishPublicOffers(rows, Date.now()));
      })
      .catch(() => {
        if (active) setOfferState(failPublicOffers);
      })
      .finally(() => window.clearTimeout(timeout));
    return () => {
      active = false;
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [offerAttempt]);

  const refreshOffers = () => {
    setOfferState(beginPublicOffers);
    retryOffer((n) => n + 1);
  };
  const snapshotTime = (at: number) =>
    new Date(at).toLocaleString("fa-IR", {
      dateStyle: "short",
      timeStyle: "short",
    });

  return (
    <>
      <section
        className="sp-container sp-catalog"
        id="plans"
        aria-labelledby="plans-heading"
      >
        <div className="sp-catalog-head">
          <h2 id="plans-heading" className="sp-home-heading">
            طرح‌های مشاوره
          </h2>
          <a className="sp-home-link" href="/plans.html">
            مقایسهٔ کامل طرح‌ها <LinkArrow />
          </a>
        </div>
        {offerState.status === "error" ||
        (offerState.status === "ready" && !offerState.offers.length) ? (
          <div className="sp-catalog-alert" role="status">
            <p>
              {offerState.status === "error"
                ? "دریافت تعرفه‌ها موقتاً ممکن نشد."
                : "در حال حاضر تعرفهٔ فعالی ثبت نشده است."}
              {offerState.checkedAt !== null && (
                <>
                  {" "}
                  آخرین دریافت {snapshotTime(offerState.checkedAt)}. قیمت‌های
                  قبلی صرفاً برای اطلاع‌اند.
                </>
              )}
            </p>
            <button
              type="button"
              className="sp-btn sp-btn-secondary sp-btn-sm"
              onClick={refreshOffers}
            >
              تلاش مجدد
            </button>
          </div>
        ) : null}
        <div className="sp-plans">
          {plans.map((plan, i) => {
            const tier = publicPlanTiers[i];
            const { offer, canSelect, stale } = publicOfferAt(offerState, tier);
            const featured = tier === "smart";
            const Icon = planIcons[i];
            const open = expanded === tier;
            return (
              <article
                key={tier}
                className={"sp-plan" + (featured ? " is-featured" : "")}
                data-open={open}
                aria-labelledby={"name-" + tier}
              >
                {featured && <span className="sp-peek" aria-hidden="true" />}
                <div className="sp-plan-head">
                  <div className="sp-plan-title">
                    <Icon aria-hidden="true" />
                    <h3 id={"name-" + tier}>{plan.name}</h3>
                    {featured &&
                      (canSelect || offerState.status === "loading") && (
                        <span className="sp-plan-badge">پیشنهاد سمپا</span>
                      )}
                  </div>
                  <p className="sp-plan-desc">{plan.summary}</p>
                  <div className="sp-plan-price" aria-live="polite">
                    {stale && <small>آخرین قیمت دریافتی</small>}
                    {offer ? (
                      <>
                        <div className="sp-first-price">
                          <strong>
                            {fa(offer.firstMonth ?? offer.amount)}
                          </strong>
                          <span>تومان</span>
                          <small>
                            {offer.firstMonth
                              ? "ماه اول"
                              : fa(offer.days) + " روز"}
                          </small>
                        </div>
                        {offer.firstMonth && (
                          <small className="sp-renew">
                            تمدید {fa(offer.days)} روزه · {fa(offer.amount)}{" "}
                            تومان
                          </small>
                        )}
                      </>
                    ) : (
                      <span className="sp-no-price" data-price-tier={tier}>
                        {offerState.status === "loading"
                          ? <a href="/plans.html">تعرفه و شرایط دوره</a>
                          : offerState.status === "error"
                            ? "قیمت در دسترس نیست"
                            : "تعرفهٔ فعال ندارد"}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    className="sp-plan-toggle"
                    aria-label={"جزئیات " + plan.name}
                    aria-expanded={open}
                    aria-controls={"info-" + tier}
                    onClick={(event) => {
                      const card = event.currentTarget.closest("article");
                      expand(open ? null : tier);
                      if (!open)
                        requestAnimationFrame(() => {
                          card?.scrollIntoView({ block: "nearest" });
                        });
                    }}
                  >
                    <AltArrowDownIcon aria-hidden="true" />
                  </button>
                </div>
                <div id={"info-" + tier} className="sp-plan-info">
                  <ul>
                    {plan.highlights.map((f) => (
                      <li key={f}>
                        <CheckCircleIcon aria-hidden="true" />
                        {f}
                      </li>
                    ))}
                  </ul>
                  <div className="sp-plan-actions">
                    {canSelect ? (
                      <button
                        type="button"
                        className={
                          "sp-btn " +
                          (featured ? "sp-btn-lime" : "sp-btn-secondary")
                        }
                        aria-describedby={"name-" + tier}
                        onClick={() => {
                          sessionStorage.removeItem("sampa.checkoutDraft");
                          setCheckoutTier(tier);
                        }}
                      >
                        انتخاب طرح <LinkArrow />
                      </button>
                    ) : (
                      <a className="sp-btn sp-btn-secondary" href="/plans.html">
                        جزئیات طرح
                      </a>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
        <div className="sp-compare">
          <a href="/student-panel.html">
            مشاهدهٔ نمونه پنل <LinkArrow />
          </a>
        </div>
      </section>
      {checkoutTier && offerState.status === "ready" && (
        <CheckoutModal
          purchaseFirst={purchaseFirst}
          initialTier={checkoutTier}
          offers={offerState.offers}
          onClose={() => setCheckoutTier(null)}
          onContinue={(tier, mode) => {
            sessionStorage.setItem("sampa.selectedOffer", tier);
            setCheckoutTier(null);
            showAuth(mode, "checkout");
          }}
        />
      )}
    </>
  );
}
