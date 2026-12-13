# AI Pricing Readiness Report — Sampa Note

Read-only. No prices invented. All costs are estimates from code constants.

## 1. Can we calculate reliable cost per operation?

Partially. STT has provider duration; LLM uses estimated tokens; Serper untracked; refine/tree untracked. Need provider usage persistence and idempotency before reliable pricing.

## 2. Per-operation readiness

| Operation | Provider/model | Input usage | Output usage | Additional units | # calls | Tracking | Billing source | Missing |
|---|---|---|---|---|---|---|---|---|
| ai.run (LLM) | app: gpt-6-luna or user model | estimated char/3 or provider usage | estimated char/3 | none | 1 | ApiUsage row (coinCost 0) | app/user key | coin deduction; provider usage persistence |
| ai.run (local) | local-rules | n/a | n/a | none | 0 | none | local | n/a (no cost) |
| notes.generate | app/user LLM | source chars | draft chars | Serper requests (if topic) | 1 outline + N sections | ApiUsage via recordAndChargeAction (estimated coins) | app key only charged | Serper cost; actual provider tokens; idempotency |
| notes.refine | app LLM (required) | draft text | refined draft | none | 1 outline + N sections | none | app key (no charge) | billing entirely missing |
| tree.generate | app LLM (required) | source chars (max 40k) | tree JSON | none | 1-4 + repairs | none | app key (no charge) | billing entirely missing |
| voice.transcribe | STT (gapgpt whisper-1 or elevenlabs scribe_v1) | audio duration (provider) | text chars | none | 1 | ApiUsage + coins (started minutes) | app key | cached input tokens n/a |
| voice.proofread | app/user LLM | text chars | edited text | none | N chunks (5500) | ApiUsage + coins (estimated) | app key only charged | actual provider tokens |
| ai.settings/test | user/app LLM | tiny | tiny | none | 1 | none | caller key | untracked test call |
| web research (Serper) | Serper Google Search | query | snippets | search requests | 1 | none | app key (SERPER_API_KEY) | usage tracking |

## 3. Pricing inputs available

- Plan monthlyApiTokens and coin balance (Subscription/Plan/CoinWallet).
- Hardcoded USD constants in costEstimator.ts (with 20% margin). Not provider invoices.
- No provider-reported cost field extracted.

## 4. Missing information required for subscription/AI-credit pricing

1. Actual provider token usage persistence (input/output/cached/reasoning) instead of char/3 estimates.
2. Usage source flag (actual vs estimated) in ApiUsage.
3. Unique operation/request ID linking ApiUsage to provider response.
4. Billing for refine and tree operations.
5. Serper usage tracking/charging.
6. Idempotency keys for AI operations to prevent duplicate charges.
7. Atomic multi-doc transactions or outbox pattern (requires replica set).
8. Refund wiring on failure.
9. Monthly quota atomic reservation.
10. M5 Auditable Usage Ledger implementation.
11. Provider-reported cost if available (not currently extracted).
12. Cached STT/proofread handling (skip billing) documented/verified.

## 5. Classification summary

- Provider/model resolution: VERIFIED IN DEPLOYED CODE + VERIFIED IN RUNTIME CONFIGURATION.
- Operation mapping: VERIFIED IN DEPLOYED CODE.
- Billing sources: VERIFIED IN DEPLOYED CODE.
- Usage extraction limits: VERIFIED IN DEPLOYED CODE.
- Ledger gaps: VERIFIED IN DEPLOYED CODE.
- Production health: VERIFIED THROUGH A PRODUCTION TEST.
- Cost numbers: INFERRED (from code constants), not provider invoices.
- Unknowns: cached/reasoning token support by provider (UNKNOWN).
