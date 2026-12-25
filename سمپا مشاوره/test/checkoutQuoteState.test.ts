import { test } from "node:test";
import assert from "node:assert/strict";
import { checkoutKey, currentCheckoutQuote, decodeCheckoutQuote } from "../src/checkoutQuoteState";
const input = { tier: "base", code: "", installments: 1, attempt: 0 };
const raw = { tier: "base", installments: 1, amount: 1190000, days: 30, discount: 0, firstMonth: true, list: 1990000 };
test("accepted amount is only visible for the exact cart generation", () => {
  const key = checkoutKey(input);
  const snapshot = { key, quote: decodeCheckoutQuote(raw, input) };
  assert.equal(currentCheckoutQuote(snapshot, key)?.amount, raw.amount);
  for (const changed of [{...input, code:"another"}, {...input, installments:2}, {...input, tier:"smart"}, {...input, attempt:1}])
    assert.equal(currentCheckoutQuote(snapshot, checkoutKey(changed)), undefined);
});
test("invalid/mismatched server quotes are not shown as payable", () => {
  for (const bad of [{...raw, tier:"smart"}, {...raw, installments:2}, {...raw, amount:NaN}, {...raw, amount:-1}, {...raw, days:0}, {...raw, list:undefined}])
    assert.throws(() => decodeCheckoutQuote(bad, input));
});
