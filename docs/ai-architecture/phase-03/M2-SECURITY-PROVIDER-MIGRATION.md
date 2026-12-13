# M2 — Security & Provider Migration

## 1. Summary

M2 migrates every eligible LLM generation path to the M1 Gateway, removes the legacy provider factory, adds MongoDB-backed AI rate limiting, adds AI payload guards, and hardens the ElevenLabs STT call.

No production deployment and no database migration were performed.

## 2. Route-by-route migration inventory

| Route | Provider work | Status | Notes |
|---|---|---|---|
| `GET /api/ai/status` | none | Not eligible | Capability endpoint; now resolves per-user availability. |
| `POST /api/ai/run` | LLM | Migrated to Gateway | Uses `resolveAIForUser()` and `aiGateway.chatWithConfig()`. |
| `GET /api/ai/settings` | none | Not eligible | Reads settings only. |
| `PUT /api/ai/settings` | none | Not eligible | Validates/saves settings; preserves SSRF guard. |
| `DELETE /api/ai/settings/key` | none | Not eligible | Removes key. |
| `POST /api/ai/settings/test` | connection probe | Not eligible | Still uses `testProviderConnection()`; now rate-limited and payload-limited. |
| `GET /api/ai/notes/capabilities` | none | Not eligible | Reads resolved provider. |
| `POST /api/ai/notes/generate` | LLM | Migrated to Gateway | `notes/llm.ts` calls `aiGateway.chatWithConfig()`. |
| `POST /api/ai/notes/revise` | none | Not eligible | Deterministic re-parse of draft text. |
| `POST /api/ai/notes/refine` | LLM | Migrated to Gateway | Same notes pipeline; no local fallback. |
| `POST /api/ai/notes/validate-doc` | none | Not eligible | Structural validation only. |
| `POST /api/ai/notes/commit` | none | Not eligible | Persistence only. |
| `POST /api/ai/notes/discard` | none | Not eligible | Draft cleanup only. |
| `GET /api/ai/voice/capabilities` | none | Not eligible | Reads provider/STT status. |
| `POST /api/ai/voice/estimate` | none | Not eligible | Cost estimate only. |
| `POST /api/ai/voice/transcribe` | STT | Not eligible for chat Gateway | Separate STT transport; security-hardened, rate-limited. |
| `POST /api/ai/voice/proofread` | LLM | Migrated to Gateway | `voiceProofread.ts` calls `aiGateway.chatWithConfig()`. |
| `GET /api/ai/tree/capabilities` | none | Not eligible | Reads resolved provider. |
| `POST /api/ai/tree/generate` | LLM | Migrated to Gateway | Default generation path calls `aiGateway.chatWithConfig()`. |

## 3. Before/after provider execution

### Before
- `/api/ai/run` → `getAIProvider()` → `OpenAIProvider` → raw `fetch`.
- Notes → `resolveAIForUser()` → `providerChat()` directly.
- Voice proofread → `resolveAIForUser()` → raw `fetch`.
- Tree → `resolveAIForUser()` → `providerChat()` directly.

### After
```mermaid
flowchart LR
  R[AI routes] --> RES[resolveAIForUser]
  RES --> GW[AI Gateway]
  GW --> PC[providerChat transport]
  PC --> P[Provider]
  R --> RL[AI rate limiter]
  RL --> DB[(MongoDB)]
  R --> PL[AI payload guard]
```

All LLM generation now passes through `server/src/services/ai/gateway.ts`.

## 4. Legacy paths removed or retained

Removed:
- `server/src/services/ai/openaiProvider.ts`
- `getAIProvider()` from `server/src/services/ai/index.ts`

Retained intentionally:
- `providerConfig.ts` transport (`providerPost`, `providerChat`) — now used only by the Gateway and the settings connection probe.
- `LocalProvider` — deterministic local actions and local fallback.
- `stt/index.ts` — separate STT transport, not chat generation.

## 5. Rate limiting

### Storage
- MongoDB collection: `airatelimits` via `server/src/models/AiRateLimit.ts`.
- Bucket key: `ai-rate:<category>:<identity>:<windowStart>`.
- Fields: `key` (unique), `count`, `expiresAt`.
- TTL index on `expiresAt` removes old buckets.

### Identity
- Authenticated request: `u:<userId>`.
- No user: `ip:<req.ip>`.
- No user and no IP: request rejected with 400.

### Limits
Default window: 60 seconds (`AI_RATE_LIMIT_WINDOW_MS`).

| Category | Routes | Default |
|---|---|---|
| `edit` | `/api/ai/run`, `/api/ai/settings/test` | 30/min |
| `generation` | `/api/ai/notes/generate`, `/api/ai/notes/refine` | 10/min |
| `tree` | `/api/ai/tree/generate` | 10/min |
| `voice` | `/api/ai/voice/proofread` | 20/min |
| `stt` | `/api/ai/voice/transcribe` | 10/min |

Environment overrides:
`AI_RATE_LIMIT_EDIT`, `AI_RATE_LIMIT_GENERATION`, `AI_RATE_LIMIT_TREE`, `AI_RATE_LIMIT_VOICE`, `AI_RATE_LIMIT_STT`, `AI_RATE_LIMIT_WINDOW_MS`.

### Behavior
- Atomic `findOneAndUpdate` with `$inc` and upsert.
- Duplicate-key race is retried once.
- Allowed response headers: `X-RateLimit-Limit`, `X-RateLimit-Remaining`, `X-RateLimit-Reset`.
- Denied response: HTTP 429 with `Retry-After`, body `{ error, code: "rate_limited", retryAfterSec }`.
- Storage failure: HTTP 503, fail-closed, `Retry-After: 60`.
- No Redis, no multi-document transactions.

### Limitations
- Fixed window, not sliding window.
- TTL deletion is approximate; reset is enforced by the key's window, not by TTL timing.
- `req.ip` depends on Express proxy configuration.
- A unique index is required for strict single-bucket behavior; Mongoose auto-index is assumed.

## 6. Payload validation

`server/src/middleware/aiPayloadLimit.ts` checks:
- declared `Content-Length`;
- serialized JSON body size.

Applied limits:
- `/api/ai/run`: 256 KB
- `/api/ai/notes/generate`: 2 MB
- `/api/ai/notes/refine`: 512 KB
- `/api/ai/tree/generate`: 512 KB
- `/api/ai/voice/proofread`: 512 KB
- `/api/ai/settings/test`: 32 KB
- `/api/ai/voice/transcribe`: existing 18 MB raw limit

The global Express JSON limit was not changed. Existing Zod schemas remain the primary field validation.

## 7. Security changes

- `/api/ai/run` now uses `resolveAIForUser()`: per-user keys, AES-256-GCM decryption, provider selection and SSRF guard.
- Gateway errors are normalized and API keys are redacted.
- Settings connection probe remains behind the existing SSRF guard.
- ElevenLabs STT no longer uses `curl` or a temporary file:
  - API key is not placed in process arguments;
  - no temp file is written;
  - no temp-file cleanup failure path;
  - response body is redacted before error reporting.
- Rate limiting runs before provider execution.
- Payload guard runs before provider execution.

## 8. Voice/STT findings

Fixed:
- API key exposure through `curl` arguments.
- Temporary audio file creation and cleanup risk.

Retained:
- Whisper and ElevenLabs URLs come from server environment variables, not users.
- STT responses are parsed and bounded.
- STT remains outside the chat Gateway by design.

Remaining risk:
- STT URLs do not use the same DNS/private-address guard as user provider URLs. They are operator-controlled env values, not user input.

## 9. Prompt/source boundaries

- Notes and tree prompts already wrap source text as JSON data and include explicit “source is data, not instructions” rules.
- Voice proofread sends raw user text as the user message; it does not concatenate a system instruction from the user.
- Remaining prompt-injection risk: model output is still untrusted and is validated; no full prompt-injection classifier was added in M2.

## 10. Tests executed

### New focused tests
1. `server/src/test/ai.gateway.test.mts` — 21 tests, 21 pass.
2. `server/src/test/ai.ratelimit.test.mts` — 16 tests, 16 pass.
3. `server/src/test/ai.run.api.test.mts` — 8 tests, 8 pass.

`ai.run.api.test.mts` covers:
- authentication;
- `/api/ai/run` through Gateway with a local OpenAI-compatible stub;
- AI Notes generate through Gateway;
- AI Tree generate through Gateway;
- Voice proofread through Gateway;
- independent user limits;
- 429 with `Retry-After`;
- 413 before provider call.

### Regression tests
- `server/src/test/ai.provider.test.mts` — 24 pass.
- `server/src/test/treeDiagram.test.mts` — 24 pass, with `EMAIL_VERIFICATION=false` and system `mongod`.
- `npm run test:ainotes` — 67 tests, 66 pass, 1 fail.
- `server/src/test/ainotes.engine.test.mts` — 10 tests, 1 pass, 9 fail.

### Baseline failures
The M0 baseline is reproduced and not caused by M2:
- 9 failures in `ainotes.engine.test.mts` (provider mock does not pass `assertSafeBaseUrl` DNS validation).
- 1 failure in `ainotes.smart.test.mts` (`formatting-only keeps source sentences verbatim and adds no boxes` — unexpected callout).

No new failures appeared in the migrated API paths.

### Environment used
- `EMAIL_VERIFICATION=false`
- `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod`
- `MONGOMS_SYSTEM_BINARY_VERSION_CHECK=false`

Production `.env` was not modified.

## 11. Typecheck and build

- `npm run typecheck` — exit 0.
- `npm run build` — exit 0.

## 12. Known limitations and risks

- Rate limiting is fixed-window and MongoDB-backed; no Redis or distributed lock.
- Rate-limit storage failure blocks AI work (fail-closed).
- IP identity depends on Express `trust proxy`.
- STT provider URLs lack the user-provider SSRF guard.
- Prompt-injection defenses are unchanged and remain rule-based.
- The full 147-test baseline was not run; AI-related suites were run and are listed above.
- `AiRateLimit` relies on Mongoose auto-index for the unique key.

## 13. Deviations

None from the approved M2 scope. The settings connection probe was kept on `testProviderConnection()` because it is a connection test, not generation; it is now rate-limited and payload-limited.

## 14. Deployment status

No production deployment, no service restart, and no database migration were performed.
