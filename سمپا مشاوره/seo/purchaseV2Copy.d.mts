type Section = readonly [heading:string, text:string];
type CheckoutCopy = Readonly<Record<
  "review"|"confirmedQuote"|"guardian"|"unavailable"|"pending"|"paidProfile"|"paidUnassigned"|"noAssignment"|"refundRequested"|"activated"|"expired",
  string
>>;
export const purchaseV2Copy: Readonly<{
  faq: readonly [heading:string, text:string];
  steps: readonly Section[];
  checkout: CheckoutCopy;
  consulting: Readonly<{lead:string;sections:readonly Section[]}>;
  plans: Readonly<{sections:readonly Section[]}>;
  terms: Readonly<{title:string;lead:string;sections:readonly Section[]}>;
}>;
