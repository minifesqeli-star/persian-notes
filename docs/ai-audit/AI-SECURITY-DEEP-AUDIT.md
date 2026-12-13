# AI Security Deep Audit — Sampa Note

## Routes

- `/api/ai/status`, `/api/ai/run` (`server/src/routes/ai.ts`)
- `/api/ai/notes/*` (`server/src/routes/aiNotes.ts`)
- `/api/ai/voice/*` (`server/src/routes/aiVoice.ts`)
- `/api/ai/tree/*` (`server/src/routes/treeDiagram.ts`)
- `/api/ai/settings/*` (`server/src/routes/aiSettings.ts`)

## Authentication

- All AI routes use `requireAuth`.
- JWT-based.

## Authorization / user isolation

- Note access checks `userId` in queries.
- Draft access checks `ownerId`.
- Subject checks `userId`.

## Prompt injection

- Notes pipeline marks source text as untrusted data in prompts.
- `/api/ai/run` and voice proofread: mitigation not fully verified.

## SSRF

- `providerConfig.ts` has strong SSRF guard: HTTPS only (unless env opt-in), no credentials, private host rejection, DNS resolve before request, redirects disabled, timeout and size limits.
- Legacy `openaiProvider.ts` uses env URL directly and does not apply the same guard.

## API key exposure

- User keys encrypted with AES-256-GCM (`keyVault.ts`).
- GET returns only hint, never full key.
- App key stays server-side.

## File upload security

- No server-side upload endpoints for PDF/Word.
- Client-side parsing only.

## Rate limiting

- No rate limiting or helmet found in server source.
- Only Serper has internal serialization.

## Request validation

- Zod schemas on all AI routes.
- Body size limits via schema (text max 20k/60k).

## Output validation

- Notes: `sanitizeSections`, `validateDraft`, `validateGeneratedDoc`.
- Tree: parse and cycle/depth checks.

## Data leakage

- Drafts are owner-scoped.
- Provider errors are redacted for keys.

## Log security

- Some `console.error` logs may include messages; key redaction is attempted.

## Cost abuse

- Entitlements and monthly token limits for `/api/ai/run`.
- Coin checks for notes/voice/tree (app provider).
- No rate limiting; repeated requests can incur cost.

## Security parity

- `/api/ai/notes/*`, voice, tree use `providerConfig` (SSRF guard).
- `/api/ai/run` uses legacy `getAIProvider` and `openaiProvider`, which bypass per-user keys and SSRF guard.

Verified: route files, `providerConfig.ts`, `openaiProvider.ts`, `keyVault.ts`.
Unknown: exact `openaiProvider.ts` fetch implementation (partially read).
Assessment: security is strong for notes/voice/tree; legacy `/api/ai/run` has a weaker path.
