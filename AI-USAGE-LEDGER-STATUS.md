# AI Usage Ledger Status — Sampa Note

Read-only. Paths relative to `/opt/persian-notes/server/src`.

## 1. ApiUsage model

- File: `models/ApiUsage.ts` (lines 8-45).
- Fields: userId, action, aiModel, promptTokens, completionTokens, totalTokens, coinCost, ip, createdAt (timestamps).
- No fields for: cachedInputTokens, reasoningTokens, audioDuration, searchUnits, providerCost, isEstimated, usageSource, operationId, requestId, providerRequestId, status, retryCount.
- Indexes: {userId, createdAt desc}, {userId, createdAt asc}.

## 2. How usage is recorded

- `routes/apiUsage.ts` `trackApiUsage()` (lines 163-178): creates one row per call with prompt/completion/total tokens and coinCost.
- Called from:
  - `routes/ai.ts` (line 175) for ai.run cloud actions.
  - `services/ai/costEstimator.ts` `recordAndChargeAction()` (line 287) for notes.generate, voice.transcribe, voice.proofread.
- Not called for: notes.refine, tree.generate, ai.settings/test, Serper, local actions.

## 3. How credits are calculated

- `costEstimator.ts`:
  - TOKENS_PER_COIN = 1200.
  - estimateSttUnits: tokens = startedMin*450, coins = startedMin.
  - estimateProofreadUnits: tokens = prompt+completion (char/3), coins = ceil(tokens/1200).
  - estimateGenerateUnits: tokens = prompt+completion with multipliers, coins = ceil(tokens/1200).
- USD constants hardcoded with 20% margin (LUNA input/output, whisper, elevenlabs). These are estimates, not provider invoices.

## 4. When credits are deducted

- `recordAndChargeAction()`:
  - If useCoins && coinCost>0: `spendCoins()` (atomic conditional).
  - Then `trackApiUsage()` with charged coinCost.
- useCoins determined by `ensureCanAffordAction()`: if monthlyRemaining>0 → useCoins false (no coin spend); else require coins.
- So within monthly quota, no coins spent; ApiUsage.coinCost 0.

## 5. Provider call failure handling

- Gateway throws AIGatewayError; route catches and returns error. No coin spend occurs because recordAndChargeAction is called only after successful provider response (notes.generate charges after draft produced; voice after transcription). VERIFIED IN DEPLOYED CODE.
- Exception: ai.run charges after successful response too. Good.
- No refund path invoked.

## 6. Retries and duplicate charges

- Gateway retries retryable HTTP once (maxRetries default 1) within same request; counts as one ApiUsage row (charged once). OK.
- Application-level retries (user clicks again) create new rows and can spend again (no idempotency). VERIFIED IN DEPLOYED CODE.
- Tree generate repair call is within same request; not charged at all.

## 7. Concurrency

- spendCoins atomic conditional prevents negative balance. VERIFIED IN DEPLOYED CODE.
- Monthly quota check not atomic; concurrent overspend possible. INFERRED.
- No transaction across wallet + ledger + usage.

## 8. Refunds

- `refundCoins()` exists but not wired to AI failures. VERIFIED IN DEPLOYED CODE.

## 9. Reconciliation with provider billing

- LLM: estimated tokens only (char/3 or gateway estimate). Provider usage ignored. Cannot reconcile.
- STT: duration from provider response used for tokens/coins. Better but still estimated units.
- Serper: not tracked.

## 10. Actual usage extraction (gateway)

- `extractGatewayUsage()` in `gateway.ts` (lines 108-150) reads:
  - input: `usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokens ?? usage.inputTokens`
  - output: `usage.completion_tokens ?? usage.output_tokens ?? usage.completionTokens ?? usage.outputTokens`
  - total: `usage.total_tokens ?? usage.totalTokens`
- If none present → estimated tokens (char/3) with `source: 'estimated'`, `isEstimated: true`.
- Does NOT read: cached input tokens, reasoning tokens, audio duration, search units, provider cost, finish reason usage.
- Raw usage object preserved in `AIGatewayUsage.raw` but not persisted (gateway response metadata only). VERIFIED IN DEPLOYED CODE.
- Cached tokens: UNKNOWN if provider returns them; not extracted.
- Reasoning tokens: UNKNOWN; not extracted.
- Does it reach DB? No for LLM (ApiUsage uses estimated values passed by routes, not gateway usage except ai.run uses response.usage but still estimated? Actually ai.run sets promptTokens = response.usage.inputTokens ?? promptTokens; if provider returns usage, uses it. But not persisted with source flag. So partial.)
- Unique operation ID: no. ApiUsage has no operationId/requestId. Gateway has requestId but not persisted. VERIFIED IN DEPLOYED CODE.

## 11. M5 status

- M5 Auditable Usage Ledger: NOT implemented/tested. No model, no migration, no tests. (VERIFIED IN DEPLOYED CODE). Only M1 gateway and M2 security/provider migration docs exist.
- Tests: `ai.gateway.test.mts` tests extractGatewayUsage estimation; no DB ledger tests for M5. `billing.test.mts` may test wallet; not M5. (VERIFIED IN DEPLOYED CODE by file presence; content not fully audited.)
