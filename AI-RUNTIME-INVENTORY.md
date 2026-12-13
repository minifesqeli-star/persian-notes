# AI Runtime Inventory — Sampa Note

Audit scope: deployed production application at `/opt/persian-notes` (server 85.9.106.122), service `persian-notes.service`, Node `/usr/bin/node server/dist/index.js`, PORT 4000, domain `sampanote.ir`. Read-only. No code, DB, env, or config changed.

Classification legend:
- **VERIFIED IN DEPLOYED CODE** — read from source in `/opt/persian-notes/server/src`.
- **VERIFIED IN RUNTIME CONFIGURATION** — read from production `.env` (values redacted where secret).
- **VERIFIED THROUGH A PRODUCTION TEST** — checked against live service.
- **INFERRED** — derived from code, not directly observed.
- **UNKNOWN** — not found in code/config.

## 1. Application-level AI provider

- `AI_PROVIDER=openai` (VERIFIED IN RUNTIME CONFIGURATION, `.env`).
- `env.ai.provider` parsed in `server/src/config/env.ts` (lines 60-62) as `'local' | 'openai'`.
- Application config builder: `appConfig()` in `server/src/services/ai/providerConfig.ts` (lines 285-297). Returns `null` unless `env.ai.provider === 'openai'` and `env.ai.openai.apiKey` is set.
- Deployed app key is set (non-empty), so `appConfig()` returns a config (VERIFIED IN RUNTIME CONFIGURATION via `appProviderAvailable()` path; health/capabilities not probed for key).

Provider type: OpenAI-compatible chat-completions transport, `server/src/services/ai/providerConfig.ts` `providerPost()` / `providerChat()` (lines 429-480). One adapter speaks the OpenAI-compatible contract; provider choice only changes default base URL/model label (comment, lines 1-10).

Provider base URL (runtime): `https://api.gapgpt.app/v1` (VERIFIED IN RUNTIME CONFIGURATION, `.env` `OPENAI_BASE_URL`). Provider type: OpenAI-compatible (gapgpt.app gateway).

Application model (runtime): `gpt-6-luna` (VERIFIED IN RUNTIME CONFIGURATION, `.env` `OPENAI_MODEL`). Label stored as `app:gpt-6-luna`.

Timeout: `OPENAI_TIMEOUT_MS=60000` (VERIFIED IN RUNTIME CONFIGURATION). Clamped in gateway to 5000-120000 ms (`gateway.ts` lines 233-236, 330-332).

Optional completion budget `OPENAI_MAX_TOKENS` not set in `.env` (env.ts lines 63-69); `maxTokens` undefined → provider default. Reasoning effort `OPENAI_REASONING_EFFORT` not set; `defaultReasoningEffort()` applies for GPT-6 family (providerConfig.ts lines 193-207, 273-284).

SSRF guard: `assertSafeBaseUrl()` (providerConfig.ts lines 124-168) validates https, no credentials, no private host, DNS resolution. `ALLOW_PRIVATE_BASE_URL` defaults false (env.ts). Redirects disabled (`redirect: 'error'`, providerPost line ~445).

## 2. User-configurable providers and models

User settings stored in `Settings` model (per account), encrypted API key via `keyVault` (aiSettings.ts). Supported provider ids: `openai`, `openrouter`, `groq`, `custom` (`providerConfig.ts` `AIProviderId`, line 36; `PROVIDER_DEFAULTS`, lines 70-75).

Defaults:
- openai: `https://api.openai.com/v1`, model `gpt-4o-mini`
- openrouter: `https://openrouter.ai/api/v1`, model `openai/gpt-4o-mini`
- groq: `https://api.groq.com/openai/v1`, model `llama-3.3-70b-versatile`
- custom: empty base URL/model (user must supply)

User can set: provider, baseUrl, model, apiKey (write-only, encrypted), fallback (`app`/`local`/`none`), maxTokens, reasoningEffort. Routes: `server/src/routes/aiSettings.ts` (GET `/`, PUT `/`, DELETE `/key`, POST `/test`).

Resolution order: `resolveAIForUser(userId)` in providerConfig.ts (lines 351-427):
1. Load `Settings` doc for user.
2. If `useOwnKey`:
   a. If apiKey present and baseUrl safe → use user config (source `user`, `usingUserKey: true`).
   b. On failure/missing key, apply stored fallback:
      - `app` + app available → app config (source `app`)
      - `local` → no config, source `local` (deterministic engine)
      - `none` → no config, source `local`, providerLabel "بدون سرویس"
3. If not useOwnKey → app config if available (source `app`), else local.

Fallback never silently changes model except app→local switches provider to deterministic engine (no LLM). User-key failure with fallback `app` changes model to app model (`gpt-6-luna`). This is explicit user choice.

## 3. Local deterministic fallback

- `LocalProvider` (`server/src/services/ai/localProvider.ts`) + `localActions.ts`. Handles all AI actions except `continue` (localProvider.ts lines 118-135).
- Used when no LLM config resolved (source `local`).
- No network calls; extractive/normalization only. No token cost.
- `ai.ts` `/run`: if `!ai.config`, runs local; `completionTokens` estimated; `trackApiUsage` only if `isCloudAction` (cloud=false → no usage row). So local actions do not create ApiUsage records (VERIFIED IN DEPLOYED CODE, ai.ts lines 141-186).

## 4. Different models per feature

- Application LLM: single model `gpt-6-luna` for all LLM features (ai.run, notes.generate/outline/sections, refine, tree.generate, voice.proofread). No per-feature model config (VERIFIED IN DEPLOYED CODE).
- STT: separate model `gapgpt/whisper-1` via `STT_API_URL=https://api.gapgpt.ir/v1` (runtime) or ElevenLabs `scribe_v1` via `ELEVENLABS_STT_MODEL` (runtime `ELEVENLABS_API_URL=https://frosty-breeze-ac51.minifesqeli.workers.dev/`). User can choose provider per request (`provider: 'whisper'|'elevenlabs'`).
- Web search: Serper (Google Search API), not an LLM. No model.

## 5. External services (cost-generating)

| Service | Config source | Model/endpoint | Billing unit | Usage tracked? |
|---|---|---|---|---|
| LLM (gapgpt.app) | `OPENAI_*` env | gpt-6-luna, OpenAI-compatible | tokens (input/output) | Partially (ApiUsage estimates; no provider usage) |
| STT Whisper-compatible | `STT_*` env | gapgpt/whisper-1 | minutes (started) | Yes via recordAndChargeAction (estimateSttUnits) |
| ElevenLabs Scribe | `ELEVENLABS_*` env | scribe_v1 | minutes | Yes via recordAndChargeAction |
| Serper web search | `SERPER_*` env | Google Search API | search requests | No (no ApiUsage/coin record) |
| Local engine | none | n/a | none | No |

VERIFIED IN RUNTIME CONFIGURATION for URLs/models; VERIFIED IN DEPLOYED CODE for tracking.

## 6. Runtime verification

- Health: `GET http://127.0.0.1:4000/api/health` → `{"ok":true,...}` (VERIFIED THROUGH A PRODUCTION TEST, 2026-12-11).
- Service active: `persian-notes.service` active (VERIFIED THROUGH A PRODUCTION TEST).
- Node process `/usr/bin/node server/dist/index.js` (VERIFIED THROUGH A PRODUCTION TEST).

## 7. Missing/unknown

- No OCR, vision, image generation, embedding, reranking service found (UNKNOWN if used elsewhere; not in server/src). VERIFIED IN DEPLOYED CODE: no such routes/models.
- Provider-reported cached input tokens, reasoning tokens, audio duration from LLM, search request units: see AI-USAGE-LEDGER-STATUS / AI-OPERATION-COST-MAP.
- Exact provider pricing not in code except costEstimator constants (INFERRED/hardcoded).
