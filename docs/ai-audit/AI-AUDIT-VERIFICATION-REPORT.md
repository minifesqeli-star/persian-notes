# AI Audit Verification Report — Sampa Note

## 1. Resolved Unknowns

| Item | Status | Evidence |
|---|---|---|
| Draft storage | Verified | `server/src/services/ai/notes/jobs.ts` (in-memory Map) |
| Draft structure | Verified | `server/src/services/ai/notes/types.ts` (`NoteDraft`) |
| Draft ID | Verified | `randomUUID()` in `jobs.ts` |
| Draft ownership | Verified | `ownerId` checks in `jobs.ts` |
| TTL | Verified | `draftTtlMs = 2h`, `sweep()` |
| Cleanup | Verified | lazy sweep, `_resetDraftStore` |
| Restart persistence | Verified | none (in-memory) |
| Concurrent edit | Verified | last-write-wins, no version field |
| Commit lock | Verified | `withCommitLock` |
| Re-commit | Verified | `committedNoteId` |
| Commit failure | Verified | QA + lock release |
| Resume | Verified | not implemented (partial/progress stored only) |
| Progress | Verified | `progress` on draft |
| Multi-instance | Verified | no shared state |
| Outline generation | Verified | `llmOutline` |
| Chunking | Verified | `chunkSource` |
| Retry | Verified | constant 2; per-chunk skip; tree retry 1 |
| Local generator | Verified | `localGenerator.ts` |
| Fallback | Verified | `allowLocalFallback` |
| Client selection | Partially Verified | `aiInsert.ts` read; DOM selection not server-side |
| Preview/diff | Verified | routes + `validate-doc` |
| Pagination | Verified | `pagination.ts` + client reflow |
| DB schema | Verified | model files |
| PDF import | Partially Verified | client parser, no OCR |
| Word import | Not Implemented | no parser found |
| Test coverage | Verified | test files + execution |
| Security | Verified | routes + providerConfig |
| Cost tracking | Verified | estimator + routes |
| Provider architecture | Verified | providerConfig + index |
| Runtime/deployment | Verified | package.json, env.ts, systemd |

## 2. Still Unknown

- E2E tests and RTL systematic tests: Unknown (not found).
- Real-world PDF reconstruction quality: Partially Verified (synthetic fixtures only).
- Versions service trimming/rollback: Partially Verified.
- Collab restore internals: Partially Verified.
- `openaiProvider.ts` full fetch path: Partially Verified.
- `ensureCanAffordAction` / `recordAndChargeAction`: Partially Verified.
- Resource limits/monitoring: Unknown.

## 3. Reliable components

- Document schema (IR + Zod + validateDoc).
- AI note generation pipeline (source → chunk → LLM/local → QA → TipTap).
- SSRF guard in providerConfig.
- User key encryption.
- Preview/commit idempotency.

## 4. Components to fix before new features

- Draft persistence (move to DB/Redis).
- Legacy `/api/ai/run` (unify with providerConfig).
- Token counting (use provider usage).
- Rate limiting.
- Source intelligence (PDF/Word import, OCR).

## 5. Security priorities (P0)

- Add rate limiting to AI routes.
- Unify `/api/ai/run` with SSRF-safe providerConfig.
- Verify prompt injection mitigation in voice proofread and `/api/ai/run`.

## 6. Suitability for AI Document Editor

- The foundation is suitable for incremental development.
- No full rewrite required, but draft persistence and gateway unification are needed.

## 7. Development order

1. Unify provider gateway.
2. Persist drafts/jobs.
3. Accurate cost tracking.
4. Source intelligence (import).
5. Retry/streaming.
6. Observability.

## 8. Prioritized actions

- P0: rate limiting, provider unification, draft persistence.
- P1: accurate token usage, PDF/Word import baseline.
- P2: streaming, retry/backoff, observability.
- P3: RAG/embeddings, multi-modal, agent tools.

## 9. Management summary

- Unknowns from the first audit were largely resolved through direct code inspection.
- Architecture is strong in schema, generation, and security (providerConfig).
- Main gaps: job persistence, legacy AI path, source intelligence, and billing precision.
- Incremental improvement is sufficient; no full rewrite needed.
Verified by direct source inspection and partial test execution.
