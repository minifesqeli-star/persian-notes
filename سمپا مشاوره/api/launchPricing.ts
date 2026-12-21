/** Published monthly prices in toman. The live offer must match these values. */
export const launchPrices = {
  base: { first: 1190000, regular: 1990000 },
  smart: { first: 1790000, regular: 2490000 },
  all: { first: 2690000, regular: 3490000 },
} as const;

/** A published first-month price is valid only for the corresponding 30-day offer. */
export function firstMonthPrice(offer: {
  tier: string;
  amount: number;
  days: number;
}) {
  const price = launchPrices[offer.tier as keyof typeof launchPrices];
  return price && offer.days === 30 && offer.amount === price.regular
    ? price.first
    : null;
}
