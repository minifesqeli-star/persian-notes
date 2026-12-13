# M1 — Unified AI Gateway

## 1. Summary

M1 adds one application-level AI Gateway around the existing provider configuration. It is additive: no route, provider, wallet, billing, draft, job, or frontend behavior changed.

Files:
- Added: `server/src/services/ai/gateway.ts`
- Added: `server/src/test/ai.gateway.test.mts`
- Added: this document

Untouched:
- `server/src/services/ai/providerConfig.ts`
- `server/src/services/ai/index.ts`
- `server/src/services/ai/openaiProvider.ts`
- all routes under `server/src/routes/`

## 2. Architecture and data flow

```mermaid
flowchart LR
  A[Application caller] --> B[AI Gateway]
  B --> C[resolveAIForUser]
  C --> D[Settings + key vault + SSRF guard]
  B --> E[buildChatBody]
  B --> F[providerChat]
  F --> G[OpenAI-compatible provider]
  G --> F
  F --> B
  B --> H[Normalized response / error]
```

Request flow:
1. Validate the normalized request.
2. Resolve the provider with the existing `resolveAIForUser()`.
3. Apply the resolved model, or an optional application-level model override.
4. Build the provider body with the existing `buildChatBody()`.
5. Execute through the existing `providerChat()`.
6. Normalize content, provider request ID, finish reason and usage.
7. Normalize failures into typed `AIGatewayError` categories.

The Gateway does not own provider settings, key decryption, SSRF checks, or transport. Those remain in `providerConfig.ts`.

## 3. Main interfaces

### Request
`AIGatewayRequest` carries:
- `userId`
- `operation`
- `messages` with `system` / `user` roles
- `temperature`, `maxTokens`, `reasoningEffort`
- optional `model`
- optional `timeoutMs`
- optional `requestId` and `metadata`

### Response
`AIGatewayResponse` carries:
- `content`
- `provider`
- `model`
- `providerRequestId`
- `finishReason`
- `usage`
- `meta` with operation, request ID, resolution source, user-key flag, attempts, latency and timeout

### Usage
`AIGatewayUsage` distinguishes:
- provider-reported input/output/total tokens;
- estimated input/output/total tokens;
- `inputEstimated`, `outputEstimated`, `totalEstimated`;
- `isEstimated`;
- `source`: `provider`, `mixed`, `estimated`, or `unavailable`;
- raw provider usage object.

No character count is presented as an actual token count.

### Errors
`AIGatewayError` categories:
- `configuration_error`
- `authentication_error`
- `invalid_request`
- `rate_limited`
- `provider_unavailable`
- `network_error`
- `timeout`
- `malformed_response`
- `internal_error`

Secrets are redacted from messages and `safeDetail`.

## 4. Provider resolution

`createAIGateway()` accepts an optional resolver. The default is the existing `resolveAIForUser()`.

This preserves:
- user-specific provider settings;
- app-level provider settings;
- AES-256-GCM key decryption;
- `assertSafeBaseUrl()` SSRF checks;
- provider labels and model selection rules.

The Gateway does not introduce a second provider-resolution system.

## 5. Usage extraction

The Gateway reads:
- `usage.prompt_tokens` / `usage.input_tokens`
- `usage.completion_tokens` / `usage.output_tokens`
- `usage.total_tokens`

It also accepts camelCase and numeric-string variants used by some compatible providers.

When usage is absent, it estimates with the existing project convention (`ceil(chars / 3)`) and marks every value as estimated. When only part of the usage is present, the missing values are estimated and `source` is `mixed`.

## 6. Timeout and retry policy

- Timeout is clamped to 5–120 seconds.
- Default maximum retries: 1.
- Retryable: HTTP 429, 500, 502, 503, 504 and network connection failures.
- Not retryable: HTTP 4xx (including 400/401/403/404/422) and timeouts.
- Timeouts are not retried because the provider may already have completed generation.
- Retry decisions are centralized in the Gateway.

## 7. Security

Inherited from existing infrastructure:
- per-user key resolution;
- AES-256-GCM decryption;
- base URL validation and DNS/private-address checks;
- bounded provider response size;
- redirects disabled by the existing transport.

Added:
- API key redaction in Gateway error text;
- normalized error categories;
- no raw provider body returned to callers.

M1 does not add rate limiting. That remains M2 work.

## 8. Tests and results

Command:
`npx tsx --test --test-timeout=120000 src/test/ai.gateway.test.mts`

Result: 21 tests, 21 pass, 0 fail.

Coverage:
1. successful provider resolution
2. user-specific resolution metadata
3. normalized request body
4. application-level model choice
5. normalized response
6. provider-reported usage
7. estimated usage
8. alternate/string usage formats
9. partial usage (`mixed`)
10. timeout behavior
11. retry on 503
12. bounded retry limit
13. no retry for 400
14. authentication and rate-limit errors
15. secret redaction
16. resolver-level SSRF/configuration failure
17. unexpected transport failure
18. malformed provider response
19. missing provider configuration
20. empty request rejection
21. invalid resolution failure

Existing provider regression:
`npx tsx --test --test-timeout=120000 src/test/ai.provider.test.mts`
Result: 24 tests, 24 pass, 0 fail.

Typecheck:
`npm run typecheck` — exit 0.

Build:
`npm run build` — exit 0.

## 9. Known limitations

- No route uses the Gateway yet. This is intentional for M1.
- `structured` output, embeddings, transcription and streaming are not implemented.
- Usage is extracted only from the common `usage` shapes; unknown provider shapes fall back to estimates.
- The Gateway does not persist usage events or charge coins.
- Retry of network failures can still duplicate a request if the provider processed it before the connection failed. This is documented and bounded to one retry.
- No rate limiting or centralized abuse protection yet.

## 10. Remaining risks

- M2 must migrate `/api/ai/run` to remove the legacy security gap.
- M5 must persist usage events; current Gateway usage is response metadata only.
- A future provider with a non-OpenAI usage shape needs an adapter, not a change to application services.

## 11. Rollback

M1 is additive. Rollback:
1. Delete `server/src/services/ai/gateway.ts`.
2. Delete `server/src/test/ai.gateway.test.mts`.
3. Rebuild if desired.

No database migration, route change, or configuration change is required.

## 12. M2 responsibilities left untouched

- Migrating existing AI routes.
- Rewriting `/api/ai/run`.
- Removing the legacy provider path.
- Centralized rate limiting.
- Persistent drafts and jobs.
- Schema versioning.
- Hybrid editing contract.
- Usage ledger persistence.
- Wallet/coin changes.
- PDF processing changes.
- New user-facing AI features.

## 13. Deployment status

No production deployment and no database migration were performed. The server build was run to verify compilation; the running service was not restarted.
