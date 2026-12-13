# Usage, Billing, and Credits Baseline

## 1. Existing Models (`CONFIRMED`)
- `ApiUsage` (`server/src/models/ApiUsage.ts:L8-45`): `{ userId, action, aiModel, promptTokens, completionTokens, totalTokens, coinCost, ip, createdAt }`. Indexed by `{ userId, createdAt }`.
- `CoinWallet` (`server/src/models/CoinWallet.ts:L7-29`): `{ userId (unique), balance (>=0), totalEarned (>=0), totalSpent (>=0) }`.
- `CoinTransaction` (`server/src/models/CoinTransaction.ts:L9-38`): `{ userId, type ('earn'|'spend'|'refund'|'admin_grant'|'subscription_bonus'), amount, balanceAfter, description, refModel, refId }`.
- `Subscription` (`server/src/models/Subscription.ts:L9-69`): `{ userId, planId, status, startDate, endDate, autoRenew, paymentRef, groupId, paidAmount, couponCode, lastOrderId }`.
- `Plan` (`server/src/models/Plan.ts:L11-61`): defines plan limits including monthly API token quotas.

## 2. Token Accounting & Cost Estimation (`CONFIRMED`)
- **Provider token usage NOT captured:** Neither `OpenAIProvider`, `providerChat()`, `llm.ts`, `voiceProofread.ts`, nor `treeDiagram/ai.ts` reads `data.usage.{prompt_tokens,completion_tokens,total_tokens}` from upstream provider responses.
- **Estimated vs Actual:** All recorded `ApiUsage` entries use character-based estimates (`Math.ceil(len / 3)` in `ai.ts:L137-138`, `aiNotes.ts:L191-192`, `aiVoice.ts:L127-128,L162-163`). There is no `isEstimated` flag or `usageSource` field on `ApiUsage`.
- **Unmetered AI Routes:**
  - `/api/ai/run` (`ai.ts:L141-149`): calls `trackApiUsage(..., coinCost: 0)` — **never deducts coins** even though `spendCoins` is imported on `L14`, and does not enforce `ensureCanAffordAction()`.
  - `/api/ai/notes/refine` (`aiNotes.ts:L259-306`) and `/api/ai/tree/generate` (`treeDiagram.ts:L48-87`): **do not call `ensureCanAffordAction()` or `recordAndChargeAction()` at all** (`CONFIRMED`).

## 3. Concurrency, Idempotency & Transactions (`CONFIRMED`)
- **Wallet Concurrency (`server/src/services/billing/wallet.ts:L53-72`):** `spendCoins()` uses atomic `CoinWallet.findOneAndUpdate({ userId, balance: { $gte: cost } }, { $inc: { balance: -cost, totalSpent: cost } })`, preventing negative balances under concurrency.
- **Split-Write Risk:** `CoinWallet.findOneAndUpdate()` and `CoinTransaction.create()` (`wallet.ts:L53,L64`), as well as `spendCoins()` and `trackApiUsage()` (`costEstimator.ts:L276,L287`), are **separate non-transactional writes**. If `trackApiUsage` fails (`L296-298`), coins remain spent without an `ApiUsage` row; if `CoinTransaction.create` fails, wallet balance changed without a ledger entry.
- **Duplicate Request Risk:** AI billing calls pass `refId: undefined` (`costEstimator.ts:L281`), so duplicate/retried AI requests can double-charge coins (`CONFIRMED`).
- **MongoDB Transactions (`BLOCKER`):** `/etc/mongod.conf` has `#replication:` commented out (`mongod v7.0.15` standalone). MongoDB multi-document transactions **cannot execute** on the current production database until `mongod` is converted to a single-node (or multi-node) replica set.
- **Refunds:** `refundCoins()` exists (`wallet.ts:L117-125`), wrapping `earnCoins(..., 'refund')`, but is not wired to AI failure rollback paths.
