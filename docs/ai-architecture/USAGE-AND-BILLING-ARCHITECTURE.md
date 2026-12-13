# Usage and Billing Architecture — Sampa Note

## 1. Current state

VERIFIED CURRENT: `ApiUsage`, `CoinWallet`, `Subscription`, `Plan` models. Token estimation uses `length/3`. Affordability check and charging are separate calls.

## 2. Target design

Separate:
1. Subscription entitlements.
2. AI usage.
3. Provider cost.
4. User-facing coin consumption.
5. Payment transactions.

## 3. Usage event lifecycle

Request → estimate → check affordability → execute → record usage event → charge coins → reconcile.

## 4. Improvements

- Use actual provider token usage when available.
- Model-specific pricing.
- Atomic balance updates.
- Idempotent charging.
- Track failed and retried requests.
- Track search and STT costs.

## 5. Compatibility

Retain existing models and extend `ApiUsage` with actual usage fields.

## 6. Race conditions

PROPOSED TARGET: use atomic MongoDB updates or transactions for balance changes.