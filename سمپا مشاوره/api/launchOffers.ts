import mongoose from "mongoose";
import { launchPrices } from "./launchPricing";

// Deliberately preserves the commission and publication status chosen by the owner.
// A replica-set transaction prevents an incomplete update of the three plans.
export async function applyLaunchOffers() {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const offers = mongoose.connection.collection("consult_offers");
      for (const [tier, price] of Object.entries(launchPrices)) {
        const existing = await offers.findOne({ tier }, { session });
        if (
          !existing ||
          !Number.isInteger(existing.share) ||
          existing.share < 0 ||
          existing.share > 100
        )
          throw new Error("طرح یا سهم معتبر برای " + tier + " وجود ندارد.");
        const result = await offers.updateOne(
          { _id: existing._id },
          { $set: { amount: price.regular, days: 30 } },
          { session },
        );
        if (result.matchedCount !== 1)
          throw new Error("تغییر هم‌زمان طرح " + tier);
      }
    });
  } finally {
    await session.endSession();
  }
}
