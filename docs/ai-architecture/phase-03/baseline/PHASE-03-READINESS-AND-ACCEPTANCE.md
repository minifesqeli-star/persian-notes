# Phase 03 Readiness and Acceptance Criteria

## Milestone Gate Matrix

### M1 — Unified AI Gateway
- **Dependencies:** M0 Audit complete.
- **Preconditions:** Preserve `providerConfig.ts` SSRF guard (`assertSafeBaseUrl`) and `keyVault.ts` AES-256-GCM.
- **Known Blockers:** None for introducing the additive Gateway wrapper; `OpenAIProvider` and `voiceProofread` currently bypass `providerPost()`.
- **Acceptance Criteria:**
  1. Single Gateway interface normalizes requests, timeouts, bounded retries, error mapping, and extracts actual provider `usage` tokens when returned.
  2. Zero changes to existing API response contracts during wrapper introduction.
- **Test Requirements:** `ai.provider.test.mts`, `ai.prompts.test.mts`, plus new Gateway unit tests (token extraction, timeout, error normalization).
- **Rollback:** Feature/adapter toggle back to direct `providerChat` / `getAIProvider()`.

### M2 — Security & Provider Migration
- **Dependencies:** M1.
- **Preconditions:** Gateway deployed; rate-limiting strategy approved.
- **Known Blockers:** `SEC-01` (`/api/ai/run` legacy `getAIProvider()`), `SEC-02` (`voiceProofread.ts` raw `fetch`), `SEC-03` (no rate limiter on AI routes).
- **Acceptance Criteria:**
  1. All routes (`/api/ai/run`, `/api/ai/notes/*`, `/api/ai/voice/*`, `/api/ai/tree/*`) route through M1 Gateway + `resolveAIForUser()` + `assertSafeBaseUrl()`.
  2. Centralized per-user/per-IP rate limiting active on all AI routes (`429` with Persian message).
  3. Route-appropriate payload size limits (not only global 20 MB).
- **Test Requirements:** SSRF regression tests, rate-limit `429` tests, `ai.provider.test.mts`, `treeDiagram.test.mts`.
- **Rollback:** Route-level fallback to previous handler without touching DB schema.

### M3 — Document Schema Versioning & Hybrid Editing Contract
- **Dependencies:** M1, M2.
- **Preconditions:** Preserve existing TipTap JSON `{ type: 'doc', content: [...] }` readability for all legacy `Note` documents (`schemaVersion` absent = v0/legacy).
- **Known Blockers:** `NoteSchema` lacks `schemaVersion`; `/api/ai/run` lacks `baseRevision` and structured selection/block anchor contract; 10 pre-existing failures in `ainotes.engine.test.mts` & `ainotes.smart.test.mts` must be triaged/resolved.
- **Acceptance Criteria:**
  1. Explicit `schemaVersion` supported on new/migrated document payloads while legacy notes load untouched.
  2. Selection-based and block-based AI operations require `baseRevision` precondition (`409 revision_conflict` on stale base) and use preview -> commit flow.
- **Test Requirements:** `proposals.ops.test.mts`, `test:insert`, `test:review`, `ainotes*.test.mts`, legacy-note backward-compatibility tests.
- **Rollback:** Ignore/strip `schemaVersion` on read fallback; keep `baseRevision` optional only for legacy clients if explicitly configured.

### M4 — Persistent Drafts & MongoDB-Backed Jobs
- **Dependencies:** M1, M3.
- **Preconditions:** MongoDB models `AiDraft` and `AiJob` designed with TTL indexes and `ownerId` scoping.
- **Known Blockers:** `jobs.ts` in-memory `Map`s (`drafts`, `sources`, `inFlight`) lose state on restart and fail across multiple instances.
- **Acceptance Criteria:**
  1. Drafts, source models, and async job state stored in MongoDB with `ownerId` authorization and TTL cleanup.
  2. Atomic DB claim/lock prevents duplicate execution and guarantees commit idempotency across restarts/instances.
  3. Interrupted jobs transition cleanly to `failed` or recoverable state on startup.
- **Test Requirements:** `ainotes.api.test.mts`, `ainotes.continue.test.mts`, plus restart-recovery and concurrent-commit idempotency tests.
- **Rollback:** Feature flag to `jobs.ts` memory store only in single-instance emergency.

### M5 — Auditable Usage Ledger
- **Dependencies:** M1, M4.
- **Preconditions:** **Product/Infra decision required:** enable MongoDB Replica Set on `mongod` if multi-document ACID transactions are required, OR implement Saga/compensating-entry pattern on standalone `mongod`.
- **Known Blockers:** Standalone `mongod` (`#replication:` disabled in `/etc/mongod.conf`); `/api/ai/run`, `/refine`, `/tree/generate` unbilled/unmetered; no `isEstimated` distinction.
- **Acceptance Criteria:**
  1. Append-only `UsageEvent` ledger records `providerTokens` (actual vs `isEstimated`), `coinCost`, `idempotencyKey`, and `jobId`/`action`.
  2. Duplicate/retried AI calls cannot double-charge coins.
  3. Failed AI operations before completion trigger automatic coin refund or never finalize charge.
- **Test Requirements:** `billing.test.mts` + concurrency & idempotency ledger tests (with isolated test env `EMAIL_VERIFICATION=false`).
- **Rollback:** Dual-write to `ApiUsage` during rollout so existing usage views remain intact.

### M6 — Integration & Regression
- **Dependencies:** M1–M5.
- **Acceptance Criteria:** 100% pass on `npm run typecheck`, `test:insert`, `test:review`, and all server test suites (with test-harness `.env` isolation so `EMAIL_VERIFICATION=true` does not break suite setup), plus `npm run smoke` verification.
