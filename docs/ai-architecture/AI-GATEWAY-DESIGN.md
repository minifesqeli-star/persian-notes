# AI Gateway Design — Sampa Note

## 1. Purpose

The AI Gateway is the only approved integration boundary between product services and AI providers.

PROPOSED TARGET: all AI features use this gateway instead of calling providers directly.

## 2. Current state

VERIFIED CURRENT:
- `server/src/services/ai/providerConfig.ts` provides OpenAI-compatible transport, SSRF guard, provider resolution, and connection testing.
- `server/src/services/ai/index.ts` provides legacy `getAIProvider()` with only `local` and `openai`.
- `server/src/services/ai/openaiProvider.ts` is the legacy OpenAI adapter used by `/api/ai/run`.

AUDIT FINDING: the legacy path bypasses per-user keys and the SSRF guard.

## 3. Gateway responsibilities

- Provider selection.
- Model selection.
- User key resolution.
- App key resolution.
- Request normalization.
- Capability detection.
- Context-window validation.
- Structured output requests.
- Streaming support.
- Timeout handling.
- Retry and backoff.
- Error normalization.
- Fallback policy.
- Usage extraction.
- Cost metadata.
- Logging and observability.
- SSRF protection.

## 4. Interface shape

Use capability-specific methods sharing a common transport layer:

```ts
interface AIGateway {
  resolveConfig(userId: string): Promise<ResolvedProviderConfig | null>;
  chat(request: ChatRequest): Promise<ChatResult>;
  structured(request: StructuredRequest): Promise<StructuredResult>;
  embed(request: EmbedRequest): Promise<EmbedResult>; // future
  transcribe(request: TranscribeRequest): Promise<TranscribeResult>;
}
```

Do not couple all operations to one generic function if it weakens type safety.

## 5. Provider adapters

Each provider implements the same adapter contract:
- OpenAI
- OpenRouter
- Groq
- Custom OpenAI-compatible
- Local deterministic fallback

Adapter responsibilities:
- Build request body.
- Parse response.
- Extract usage.
- Map errors.
- Apply timeout.

## 6. SSRF and security

Reuse the existing guard in `providerConfig.ts`:
- HTTPS only unless explicitly allowed.
- No credentials in URL.
- Reject private hosts.
- DNS resolution before request.
- Disable redirects.
- Bounded timeout and response size.

The legacy path must be migrated to use the same guard.

## 7. Migration plan

1. Introduce gateway interface around `providerConfig.ts`.
2. Move `aiNotes.ts`, `aiVoice.ts`, and `treeDiagram.ts` to the gateway.
3. Move `voiceProofread.ts` to the gateway.
4. Migrate `/api/ai/run` and `openaiProvider.ts` to the gateway.
5. Remove legacy `getAIProvider` only after verification.

Compatibility: keep response shapes unchanged during migration.

## 8. Streaming

PROPOSED TARGET: add streaming as a gateway capability, not in every route. Start with text generation, then structured generation if feasible.

## 9. Usage extraction

Gateway must return provider usage when available. If usage is missing, fall back to estimated tokens and mark the result as estimated.

## 10. Error categories

- `provider_unavailable`
- `auth_failed`
- `rate_limited`
- `timeout`
- `invalid_request`
- `invalid_output`
- `ssrf_blocked`
- `internal_error`

## 11. Observability

Log request ID, user ID, provider, model, latency, token usage, retry count, and error category. Never log API keys or document content.
```

See `SECURITY-ARCHITECTURE.md` and `AI-ORCHESTRATION-DESIGN.md`.