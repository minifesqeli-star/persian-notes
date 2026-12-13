# Security Threat Matrix — Sampa Note

| Threat | Component | Impact | Existing protection | Missing protection | Priority |
|---|---|---|---|---|---|
| SSRF via custom base URL | providerConfig / legacy path | High | SSRF guard in providerConfig | Guard in legacy path | P0 |
| API key leakage | Settings / logs | High | Encryption + masking | Consistent redaction | P0 |
| Cost abuse | AI routes | Medium | Entitlements and coins | Rate limiting | P0 |
| Prompt injection | Generation/editing | Medium | Source marked as data in notes | Voice and `/api/ai/run` | P1 |
| Cross-user access | Notes/drafts | High | ownerId/userId checks | Job access checks | P1 |
| Malicious file | Source intelligence | Medium | None yet | Validation and size limits | P2 |
| Resource exhaustion | AI routes | Medium | None | Rate limiting | P0 |

No destructive security tests were performed.