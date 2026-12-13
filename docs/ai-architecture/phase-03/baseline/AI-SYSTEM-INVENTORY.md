# AI System Inventory

## 1. AI Route Inventory (`CONFIRMED`, `server/src/app.ts:L82-86`)
All AI routers require `requireAuth` (`router.use(requireAuth)`):

| Mount Path | File | Endpoints | Provider Mechanism |
|---|---|---|---|
| `/api/ai/settings` | `server/src/routes/aiSettings.ts` | `GET /`, `PUT /`, `DELETE /key`, `POST /test` | `providerConfig.ts` (`assertSafeBaseUrl`, `testProviderConnection`) |
| `/api/ai/voice` | `server/src/routes/aiVoice.ts` | `GET /capabilities`, `POST /estimate`, `POST /transcribe`, `POST /proofread` | STT: `stt/index.ts` (`curl` for ElevenLabs, `fetch` for Whisper); Proofread: `resolveAIForUser()` -> `voiceProofread.ts` (raw `fetch()`) |
| `/api/ai/notes` | `server/src/routes/aiNotes.ts` | `GET /capabilities`, `POST /generate`, `POST /revise`, `POST /refine`, `POST /validate-doc`, `POST /commit`, `POST /discard` | `resolveAIForUser()` -> `pipeline.ts` -> `llm.ts` -> `providerChat()` / `providerPost()` |
| `/api/ai/tree` | `server/src/routes/treeDiagram.ts` | `GET /capabilities`, `POST /generate` | `resolveAIForUser()` -> `treeDiagram/ai.ts` -> `providerChat()` |
| `/api/ai` | `server/src/routes/ai.ts` | `GET /status`, `POST /run` | **LEGACY:** `getAIProvider()` (`services/ai/index.ts`) -> `OpenAIProvider` or `LocalProvider` |

*(Note: `/api/ai/notes` is mounted before `/api/ai` in `app.ts:L84-86` so it is not shadowed.)*

## 2. Provider Abstractions & Direct Calls (`CONFIRMED`)
1. **Modern Shared Transport (`server/src/services/ai/providerConfig.ts`):**
   - `resolveAIForUser(userId)` (`L351-409`): reads `Settings.ai`, decrypts `apiKeyEnc` via `keyVault.decryptSecret()`, validates `baseUrl` via `assertSafeBaseUrl()`, and falls back to `appConfig()` or `local` according to `user.fallback` (`local | app | none`).
   - `providerPost()` (`L429-466`) & `providerChat()` (`L468-479`): enforces `assertSafeBaseUrl()` on every call, `redirect: 'error'`, bounded timeout (`clamp(timeoutMs, 5_000, 120_000)`), secret redaction on error text, response truncation (`200_000` chars). **No retry** in `providerPost()`.
   - `llm.ts` (`L230-248`): retries `429` and `>=500` responses with backoff `700 * (attempt + 1)` ms.
2. **Legacy Split Path (`server/src/services/ai/index.ts` + `openaiProvider.ts`):**
   - `getAIProvider()` (`index.ts:L9-19`) only inspects `env.ai.provider` (`'openai' | 'local'`).
   - `OpenAIProvider.run()` (`openaiProvider.ts:L24-67`) calls `fetch()` directly with `env.ai.openai` — **bypasses** user settings, `assertSafeBaseUrl()`, `redirect: 'error'`, and secret redaction. **BLOCKER for M2.**
3. **Voice Proofread Direct Fetch (`server/src/services/ai/voiceProofread.ts:L59-103`):**
   - `proofreadSingleChunk()` receives `LLMConfig` from `resolveAIForUser()` but calls `fetch(endpoint)` directly instead of `providerPost()`. **GAP.**
4. **STT (`server/src/services/ai/stt/index.ts`):**
   - `callElevenLabsViaCurl()` (`L69-104`) writes audio to `tmpdir()` and shells out to `curl` via `execFileAsync('curl', args)` with `--retry 2`.
   - Whisper path uses `fetch` (beyond L130).
   - Both `sttCache` (`L30`) and `proofreadCache` (`voiceProofread.ts:L18`) are process-local in-memory `Map`s with 30-min TTL.

## 3. API Key Encryption & Streaming (`CONFIRMED`)
- **Encryption (`server/src/services/ai/keyVault.ts:L17-66`):** AES-256-GCM (`v1:<iv>:<tag>:<ciphertext>`), master key derived via `scryptSync(env.ai.keySecret, 'persian-notes-user-ai-key-v1', 32)`. `keyHint()` exposes only last 4 chars.
- **Streaming:** **Not implemented** on any AI route (`CONFIRMED`). All AI endpoints return full JSON responses after completion.
