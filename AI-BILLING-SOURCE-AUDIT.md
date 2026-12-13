# AI Billing Source Audit — Sampa Note

Read-only. Paths relative to `/opt/persian-notes/server/src`.

## 1. Billing source resolution per operation

| Operation | Route | Billing source | Coin deduction | ApiUsage row | Notes |
|---|---|---|---|---|---|
| ai.run (LLM) | /api/ai/run | App key or user key | No (coinCost 0) | Yes if cloud | Monthly token gate only for app key; no coin enforcement |
| ai.run (local) | /api/ai/run | Local engine | No | No | No usage row |
| notes.generate | /api/ai/notes/generate | App key or user key | Yes (app key only, estimated coins) | Yes via recordAndChargeAction | Serper not charged |
| notes.refine | /api/ai/notes/refine | App key (required) | No | No | No ensureCanAfford/recordAndCharge (baseline) |
| tree.generate | /api/ai/tree/generate | App key (required) | No | No | No billing at all |
| voice.transcribe | /api/ai/voice/transcribe | STT provider (app key) | Yes (started minutes) | Yes via recordAndChargeAction | Cached requests skip |
| voice.proofread | /api/ai/voice/proofread | App key or user key | Yes (app key only, estimated) | Yes via recordAndChargeAction | Cached requests skip |
| ai.settings/test | /api/ai/settings/test | User or app key (test call) | No | No | 1 tiny completion, untracked |
| STT/ElevenLabs | same as transcribe | App key | same | same | — |

## 2. User-owned API keys vs Sampa credits

- Resolution: `resolveAIForUser()` (providerConfig.ts). `usingUserKey` true only when user key present and safe.
- Billing gate in routes checks `ai.config && !ai.usingUserKey` before charging coins (aiNotes.ts line 198; aiVoice.ts lines 126, 163; ai.ts checks `usesAppKey` for monthly gate only).
- When user key used: no coin deduction, no monthly token gate. VERIFIED IN DEPLOYED CODE. Good.
- Risk: `ai.run` uses app key? It checks monthly token limit but does not enforce coins; if monthly exceeded and no coins, throws 403 (lines 84-92). But if coins exist, it does not spend them (coinCost 0). So app-key ai.run effectively free beyond monthly token check; no coin spend. INFERRED gap.

## 3. Operations that can execute without billing/usage record

- `/api/ai/run` local: no ApiUsage row (by design, no cost).
- `/api/ai/notes/refine`: no ApiUsage row and no coin charge despite LLM calls (VERIFIED IN DEPLOYED CODE).
- `/api/ai/tree/generate`: no ApiUsage row and no coin charge (VERIFIED IN DEPLOYED CODE).
- `/api/ai/settings/test`: 1 completion untracked.
- Serper web search in notes.generate: no usage/coin record.
- `/api/ai/notes/commit`, validate-doc, revise (deterministic parse): no AI call, no billing (expected).
- Cached STT/proofread: skip billing (intended, cached result).

## 4. Concurrency / overspend

- Wallet: `spendCoins` uses atomic conditional update `balance: { $gte: cost }` (wallet.ts lines 53-58). Prevents negative balance under concurrency. VERIFIED IN DEPLOYED CODE.
- However `ensureCanAffordAction` (costEstimator.ts lines 232-248) reads snapshot then route calls recordAndChargeAction later; TOCTOU between check and spend. But spendCoins atomic guard prevents overdraft at spend time. VERIFIED IN DEPLOYED CODE.
- Monthly token limit check in ai.run reads aggregate before call; no reservation; concurrent requests can all pass then all record usage. Potential overspend of monthly quota. INFERRED.
- No MongoDB multi-doc transactions (standalone mongod). Split writes possible: wallet update and CoinTransaction create separate; ApiUsage create separate. If second fails, ledger inconsistency. Baseline confirmed.

## 5. Duplicate charges on retry

- `recordAndChargeAction` calls `spendCoins(..., refId undefined)` (costEstimator.ts line 281). No idempotency key. Retried generate/transcribe/proofread can double-charge. VERIFIED IN DEPLOYED CODE.
- ApiUsage.create has no idempotency; retries create duplicate rows.
- CoinTransaction idempotency only when refId supplied (wallet.ts earnCoins). Not used for AI spends.

## 6. Refunds

- `refundCoins()` exists (wallet.ts lines 117-125) but not wired to AI failure paths. Baseline confirmed. No refund on failed provider call after coin spend? recordAndChargeAction spends coins then trackApiUsage; if provider call succeeded but charge happens after. If trackApiUsage fails, coins spent without row. Refund not triggered.

## 7. Cached input / reasoning tokens etc.

- Gateway extracts only prompt_tokens/input_tokens and completion_tokens/output_tokens and total_tokens. No cached input, reasoning, audio, search units, provider cost (gateway.ts extractGatewayUsage lines 108-150). VERIFIED IN DEPLOYED CODE.
- If provider returns cached tokens under other fields, ignored.

## 8. User usage reconciliation with provider billing

- Not possible reliably: app uses estimated tokens (char/3) for most operations; provider usage not persisted. Only STT uses provider duration (from response). LLM usage is estimated. UNKNOWN provider-side reconciliation.

## 9. M5 Auditable Usage Ledger

- NOT implemented. No `UsageEvent`/`AIUsageEvent` model. Only `ApiUsage` + `CoinWallet` + `CoinTransaction`. M1 doc explicitly: "M5 must persist usage events; current Gateway usage is response metadata only." (M1-AI-GATEWAY.md line 192). VERIFIED IN DEPLOYED CODE.
