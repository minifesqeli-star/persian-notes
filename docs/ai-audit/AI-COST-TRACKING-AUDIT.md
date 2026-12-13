# AI Cost Tracking Audit — Sampa Note

## Flow

1. Request arrives at route.
2. Estimate units (coins/tokens/USD) via `costEstimator.ts`.
3. Check affordability (`ensureCanAffordAction`).
4. Run AI.
5. Record usage (`recordAndChargeAction` / `trackApiUsage`).
6. Charge coins if applicable.

## Token estimation

- Input tokens: `Math.ceil(text.length / 3)` (or length/2.7 for generation completion).
- Output tokens: `Math.ceil(output.length / 3)`.
- No tiktoken or provider usage parsing.

## Provider usage

- Provider response usage is not read in `providerChat` or notes pipeline.
- `ApiUsage` stores estimated tokens only.

## Model-specific pricing

- Cost estimator uses fixed constants for "gpt-6-luna" and Whisper/ElevenLabs.
- Does not vary by selected model.

## STT cost

- Separate: `estimateSttUnits` (450 tokens/min, 1 coin/min).
- Cached results are not charged again.

## Search cost

- Serper cost is not tracked in `ApiUsage` or coins.

## Failed requests

- `/api/ai/run` records usage only on success (inside try after provider.run).
- Notes generate records usage only on success.
- Voice records only if not cached.

## Retries

- Generation retries are not separately charged? Each request is charged once on success.
- Failed chunks do not trigger separate charges.

## User-level extraction

- `ApiUsage` aggregates by user and month.
- Coin wallet tracks balance.

## Billing consistency

- `ensureCanAffordAction` and `recordAndChargeAction` are separate calls.
- Race conditions possible between check and charge.
- `CoinWallet` unique per user; no transaction locking observed.

## Missing data for precise billing

- Actual provider token usage.
- Per-model pricing.
- Search cost.
- Failed/retry cost.
- Cached result accounting.

Verified: `costEstimator.ts`, `routes/ai.ts`, `routes/aiNotes.ts`, `routes/aiVoice.ts`, `models/ApiUsage.ts`, `models/CoinWallet.ts`.
Unknown: `ensureCanAffordAction` and `recordAndChargeAction` implementations (in `routes/coins.ts` / `routes/apiUsage.ts`, not fully read).
Assessment: billing is functional but approximate.
