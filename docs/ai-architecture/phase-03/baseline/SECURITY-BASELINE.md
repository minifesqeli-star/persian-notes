# Security Baseline

## 1. Confirmed Protections (`CONFIRMED`)
- **Authentication:** `requireAuth` (`server/src/middleware/auth.ts:L35-70`) verifies JWT Bearer tokens and checks user existence; mounted via `router.use(requireAuth)` on all AI routers (`ai.ts`, `aiNotes.ts`, `aiVoice.ts`, `treeDiagram.ts`, `aiSettings.ts`).
- **API Key Encryption & Masking:** `keyVault.ts` uses AES-256-GCM (`v1:iv:tag:ct`) with `scryptSync`; `aiSettings.ts` returns only `keyHint` (last 4 chars). `providerPost()` (`providerConfig.ts:L453`) redacts `config.apiKey` from upstream error bodies.
- **SSRF Guard (`providerConfig.ts:L116-167`):** `assertSafeBaseUrl()` validates `http`/`https`, rejects credentials in URL, blocks private/loopback/link-local IPv4/IPv6 ranges, and resolves DNS via `dns.lookup()` before connecting (unless `AI_ALLOW_PRIVATE_BASE_URL=true`). `providerPost()` sets `redirect: 'error'`.
- **CORS (`app.ts:L63-69`):** Restricted to `CORS_ORIGINS` allowlist (`origin: false` same-origin default).
- **Note/Draft IDOR Hardening:** `resolveNoteAccess()` (`notes.ts:L39-57`) checks ownership/group permissions; `getDraft(id, ownerId)` (`jobs.ts:L48-54`) scopes drafts to `ownerId`.

## 2. Security Findings & Gaps

| ID | Area | Location | Observed Behavior & Impact | Severity | Status |
|---|---|---|---|---|---|
| SEC-01 | SSRF / Legacy Provider Bypass | `server/src/routes/ai.ts:L264`, `openaiProvider.ts:L31` | `/api/ai/run` uses `OpenAIProvider.run()` which calls raw `fetch()` without `providerPost()`, `redirect: 'error'`, or key redaction. | **HIGH** | **CONFIRMED** |
| SEC-02 | Direct `fetch()` in Voice Proofread | `server/src/services/ai/voiceProofread.ts:L76` | Calls raw `fetch()` directly instead of `providerPost()`, missing `redirect: 'error'` and upstream key redaction. | **MEDIUM** | **CONFIRMED** |
| SEC-03 | Missing AI Rate Limiting | `app.ts`, `ai.ts`, `aiNotes.ts`, `aiVoice.ts`, `treeDiagram.ts` | Zero rate limiting (`express-rate-limit` not installed) on any AI endpoint; only `auth.ts` and `proposalService.ts` have limits. Risk of DoS / upstream quota exhaustion. | **HIGH** | **CONFIRMED (BLOCKER M2)** |
| SEC-04 | Unmetered AI Endpoints | `aiNotes.ts:L259` (`/refine`), `treeDiagram.ts:L48`, `ai.ts:L147` (`/run`) | `/refine` and `/tree/generate` perform no quota/coin check or usage logging; `/api/ai/run` logs `coinCost: 0` without deducting coins. | **HIGH** | **CONFIRMED** |
| SEC-05 | Global 20 MB JSON Body Limit | `server/src/app.ts:L70` | `express.json({ limit: '20mb' })` applies globally to all routes, allowing large JSON payloads on endpoints that expect small inputs. | **MEDIUM** | **CONFIRMED** |
| SEC-06 | Prompt Injection Boundaries | `prompts.ts`, `llm.ts`, `ai.ts`, `treeDiagram/ai.ts` | User text and note content are placed in `user` role messages; `validateGeneratedDoc` / `parseAiSections` / `validateTree` enforce structural output constraints, but no explicit delimiter/untrusted-source tagging isolates pasted PDF/web text from user instructions inside the `user` prompt. | **LOW-MEDIUM** | **CONFIRMED** |
| SEC-07 | Temp File & `curl` Subprocess in STT | `server/src/services/ai/stt/index.ts:L69-104` | ElevenLabs STT writes audio to `tmpdir()` and invokes `curl` via `execFileAsync` (safe from shell injection since `execFile` is used, and `finally` unlinks temp file, but `apiKey` is passed as CLI arg `-H xi-api-key: ...`, visible in process table `ps` during execution). | **MEDIUM** | **CONFIRMED** |
