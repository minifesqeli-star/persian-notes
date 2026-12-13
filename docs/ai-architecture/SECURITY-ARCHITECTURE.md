# Security Architecture — Sampa Note

## 1. Current state

VERIFIED CURRENT: `/api/ai/notes/*`, voice, and tree use `providerConfig` with SSRF guard. `/api/ai/run` uses legacy provider without the same guard.

## 2. Threats

- Prompt injection.
- SSRF via custom base URL.
- API key leakage.
- Cost abuse.
- Unauthorized document access.
- File processing abuse.

## 3. Controls

- Authentication and authorization on all AI routes.
- User and document isolation.
- Encrypted user keys.
- SSRF guard in all provider paths.
- Rate limiting.
- Input and output validation.
- Request size limits.
- Provider error redaction.
- Safe file processing.

## 4. Remediation priorities

P0:
- Add rate limiting.
- Unify `/api/ai/run` with `providerConfig`.
- Verify prompt injection mitigation in all paths.

P1:
- File processing security.
- Observability for abuse.

## 5. Persian/RTL

No security impact, but validation must preserve text integrity.