import {db} from "./db";
import {displayedOffers} from "./economy/pricing";
import {firstMonthPrice} from "./launchPricing";

export async function publicOffers() {
  const offers = await db("offers")
    .find({ enabled: true }, { projection: { _id: 0, tier: 1, amount: 1, days: 1 } })
    .toArray();
  return displayedOffers(offers.map((offer) => ({
    ...offer,
    firstMonth: firstMonthPrice({
      tier: String(offer.tier),
      amount: Number(offer.amount),
      days: Number(offer.days),
    }),
  })));
}
