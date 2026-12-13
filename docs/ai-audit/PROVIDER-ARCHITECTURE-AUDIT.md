# Provider Architecture Audit — Sampa Note

## Providers

- `getAIProvider()` (`server/src/services/ai/index.ts`): returns `local` or `openai` based on `AI_PROVIDER`.
- `providerConfig.ts`: supports OpenAI, OpenRouter, Groq, custom (OpenAI-compatible).

## Resolution priority

- `resolveAIForUser(userId)`:
  - If user has own key and `useOwnKey`, use user config.
  - Else if app key available, use app config.
  - Else if fallback allows local, use local.
  - Else no provider.

## Fallback

- User settings: `fallback` = `app` | `local` | `none`.
- `allowLocalFallback` in generation controls silent fallback.

## Gateway

- There is no single gateway used by all AI features.
- `/api/ai/run` uses legacy `getAIProvider` + `openaiProvider`.
- Notes/voice/tree use `providerConfig`.

## Model capabilities

- JSON output is requested via prompts; no native JSON mode or tool calling.
- Reasoning effort is sent only for reasoning models.
- Context window limits are not enforced per model.

## Streaming

- Not implemented.

## Independence from provider

- Partial. Notes pipeline is provider-agnostic via `LLMConfig`.
- `/api/ai/run` is tied to legacy provider.
- Voice proofread uses direct fetch with `providerConfig`.

## Assessment

Provider abstraction is strong in `providerConfig.ts` but not unified across all routes. A single gateway should be adopted for `/api/ai/run` and voice proofread.

Verified: `index.ts`, `providerConfig.ts`, `openaiProvider.ts`, `localProvider.ts`.
Unknown: exact `isReasoningModel` and `buildChatBody` logic (partially read).
