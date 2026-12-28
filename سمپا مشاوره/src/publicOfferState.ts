export type OfferTier = "base" | "smart" | "all";

export type PublicOffer = {
  tier: OfferTier;
  amount: number;
  days: number;
  firstMonth?: number | null;
};

export type PublicOfferState = {
  status: "loading" | "ready" | "error";
  offers: PublicOffer[];
  checkedAt: number | null;
};

export const initialPublicOfferState: PublicOfferState = {
  status: "loading",
  offers: [],
  checkedAt: null,
};

const tiers = new Set<string>(["base", "smart", "all"]);
const positiveInt = (value: unknown, max: number): value is number =>
  typeof value === "number" && Number.isSafeInteger(value) && value > 0 && value <= max;

// A successful [] is a real empty catalogue, not an unavailable catalogue.
// Malformed data is an error; never show a made-up or ambiguous price.
export function readPublicOffers(raw: unknown): PublicOffer[] {
  if (!Array.isArray(raw)) throw new Error("Invalid offers response");
  const seen = new Set<string>();
  return raw.map((row: unknown) => {
    if (!row || typeof row !== "object") throw new Error("Invalid offer");
    const { tier, amount, days, firstMonth } = row as Record<string, unknown>;
    if (
      typeof tier !== "string" ||
      !tiers.has(tier) ||
      seen.has(tier) ||
      !positiveInt(amount, 1_000_000_000) ||
      !positiveInt(days, 366) ||
      (firstMonth != null &&
        (!positiveInt(firstMonth, amount)))
    ) {
      throw new Error("Invalid offer");
    }
    seen.add(tier);
    return {
      tier: tier as OfferTier,
      amount,
      days,
      firstMonth: firstMonth as number | null | undefined,
    };
  });
}

export function beginPublicOffers(state: PublicOfferState): PublicOfferState {
  return { ...state, status: "loading" };
}

export function finishPublicOffers(
  raw: unknown,
  checkedAt: number,
): PublicOfferState {
  return { status: "ready", offers: readPublicOffers(raw), checkedAt };
}

export function failPublicOffers(state: PublicOfferState): PublicOfferState {
  return { ...state, status: "error" };
}

export function publicOfferAt(state: PublicOfferState, tier: OfferTier) {
  const offer = state.offers.find((item) => item.tier === tier);
  return {
    offer,
    canSelect: state.status === "ready" && !!offer,
    stale: state.status !== "ready" && !!offer,
  };
}
