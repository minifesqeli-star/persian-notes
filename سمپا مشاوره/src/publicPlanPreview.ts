import type { OfferTier, PublicOffer } from "./publicOfferState";

export const publicPlanTiers = ["base", "smart", "all"] as const;

export function previewPublicPlan(offers: PublicOffer[], tier: OfferTier) {
  const offer = offers.find((item) => item.tier === tier);
  if (!offer) return null;
  return {
    tier,
    days: offer.days,
    advertisedAmount: offer.firstMonth ?? offer.amount,
    introductory: offer.firstMonth != null,
    renewalAmount: offer.amount,
  };
}
