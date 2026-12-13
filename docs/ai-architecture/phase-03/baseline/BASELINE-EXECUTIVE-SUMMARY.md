# Phase 03 — Milestone 0: Baseline Executive Summary

**Audit Scope:** Read-only technical baseline and safety audit of `/opt/persian-notes` prior to Phase 03 implementation.
**Status:** No source code, configuration, dependencies, or database records were modified.

## 1. Documentation Verification
- `AI-ARCHITECTURE-AUDIT.md`: **CONFIRMED** (exists at repo root).
- `docs/ai-audit/AI-AUDIT-DEEP-COMPLETE.md`: **CONFIRMED** (exists under `docs/ai-audit/`).
- `docs/ai-architecture/` (18 core design docs + 9 validation docs): **CONFIRMED**.
- `AI-AUDIT-COMPLETE.md`, root `AI-AUDIT-DEEP-COMPLETE.md`, `PHASE-02-COMPLETE.md`, `PHASE-02.5-COMPLETE.md`: **CONFIRMED MISSING** at those exact paths (historical summaries are instead located in `docs/ai-audit/` and `docs/ai-architecture/validation/`).

## 2. Current Architecture Overview
- **Frontend (`client/`):** React 18.3.1, Vite 5.4.0, TypeScript 5.5.4, TipTap 2.6.6 (`@tiptap/extension-collaboration`), Yjs 13.6.18 / `y-prosemirror` 1.3.7, KaTeX 0.16.11 (`CONFIRMED`, `client/package.json`).
- **Backend (`server/`):** Node.js `v20.20.2`, Express 4.19.2, Mongoose 8.5.2, Zod 3.23.8, `ws` 8.18.0 + Yjs collaboration hub (`CONFIRMED`, `server/package.json`, `server/src/app.ts`).
- **Database & Deployment:** MongoDB `v7.0.15` standalone (`#replication:` commented out in `/etc/mongod.conf`, `CONFIRMED`). Production runs via systemd `persian-notes.service` (`ExecStart=/usr/bin/node server/dist/index.js`, `PORT=4000`, `NODE_ENV=production`, `CONFIRMED`).

## 3. Existing Capabilities
- **AI Provider Resolution:** `resolveAIForUser()` + `providerPost()` + AES-256-GCM `keyVault` + SSRF guard `assertSafeBaseUrl()` exist in `server/src/services/ai/providerConfig.ts` and `keyVault.ts` (`CONFIRMED`).
- **AI Routes:** `/api/ai/run`, `/api/ai/notes/*`, `/api/ai/voice/*`, `/api/ai/tree/*`, `/api/ai/settings/*` (`CONFIRMED`, `server/src/app.ts:L82-86`).
- **Document & Collab:** TipTap JSON stored in `Note.content` with `revision` optimistic concurrency (`Note.ts:L25`, `notes.ts:L93-104`) and `roomGeneration` stale-snapshot guard (`Note.ts:L32`, `roomDoc.ts:L55-63`), plus `Version` history (`MAX_VERSIONS_PER_NOTE = 50`, `Version.ts:L32`).
- **Billing & Wallet:** Atomic conditional `CoinWallet.findOneAndUpdate({ userId, balance: { $gte: cost } })` and `CoinTransaction` ledger (`server/src/services/billing/wallet.ts:L53-72`).
- **PDF Ingestion:** Dependency-free client-side `parsePdf.ts` + `importPdf.ts` + `reconstruct.ts` (`CONFIRMED`).

## 4. Critical Risks & Main Blockers for Phase 03
1. **BLOCKER — Fragmented AI Provider Path (`/api/ai/run` & `voiceProofread.ts`):** `/api/ai/run` (`server/src/routes/ai.ts:L239,L264`) uses legacy `getAIProvider()` -> `OpenAIProvider.run()` (`openaiProvider.ts:L31`), bypassing `resolveAIForUser()`, `providerPost()`, SSRF checks, user keys, and coin charging (`coinCost: 0`, `ai.ts:L147`). `voiceProofread.ts:L76` also calls raw `fetch()` instead of `providerPost()`.
2. **BLOCKER — In-Memory Draft Store (`jobs.ts`):** `drafts`, `sources`, and `inFlight` in `server/src/services/ai/notes/jobs.ts:L19-24` are process-local `Map`s. Process restarts lose all uncommitted drafts and multi-instance deployments cannot share drafts or commit locks.
3. **BLOCKER — Standalone MongoDB (No Transactions):** `/etc/mongod.conf` has `#replication:` commented out (`CONFIRMED`). Multi-document ACID transactions (`session.withTransaction()`) cannot run on standalone `mongod` without replica-set initialization.
4. **BLOCKER — No Centralized Rate Limiting on AI/Costly Endpoints:** Only `auth.ts` and `proposalService.ts` have rate/cap checks; `/api/ai/*`, `/api/ai/notes/*`, `/api/ai/voice/*`, `/api/ai/tree/*`, and `/api/notes` have no rate limiter (`CONFIRMED`).
5. **BLOCKER — Baseline Test Failures & Env Coupling:** 10/157 non-DB unit tests fail (`ainotes.engine.test.mts`: 9, `ainotes.smart.test.mts`: 1), and DB-backed API suites (`billing.test.mts`, `treeDiagram.test.mts` suite 5) fail in `before()` because host `.env` sets `EMAIL_VERIFICATION=true` (`CONFIRMED`).
6. **CONFIRMED GAP — Estimated-Only Token Accounting:** No AI route extracts `usage` from provider JSON responses; all `ApiUsage` records use `Math.ceil(chars / 3)` estimates (`ai.ts:L137-138`, `aiNotes.ts:L191-192`, `aiVoice.ts:L127-128,L162-163`).

## 5. Readiness Verdict for Phase 03 (M1)
**CONDITIONAL GO FOR M1 (Unified AI Gateway):** M1 can begin safely ONLY as an additive, backward-compatible Gateway layer around `providerConfig.ts` while preserving existing route contracts. However, **M2–M5** have concrete blockers (standalone MongoDB for transactions, in-memory `jobs.ts`, missing rate limiter, and 10 failing AI note tests) that must be addressed per the milestone gates in `PHASE-03-READINESS-AND-ACCEPTANCE.md`.
