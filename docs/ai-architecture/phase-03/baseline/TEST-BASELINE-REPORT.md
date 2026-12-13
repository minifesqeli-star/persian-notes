# Test Baseline Report

**Execution Date:** 2026-12-11 (Read-only; no test fixtures, snapshots, or `.env` modified; no binaries downloaded.)

## 1. Summary Table

| Command | Scope | Result | Passed | Failed | Skipped / Cancelled | Notes |
|---|---|---|---|---|---|---|
| `npm run typecheck` | Server + Client `tsc --noEmit` | **PASS** | — | 0 | 0 | Clean compile on both workspaces |
| `npm run test:insert -w client` | `src/test/smartNoteInsert.check.mts` | **PASS** | 1 suite | 0 | 0 | `smartNoteInsert: all checks passed` |
| `npm run test:review -w client` | `src/test/proposalBlocks.check.mts` | **PASS** | 1 suite | 0 | 0 | `proposalBlocks: all checks passed` |
| `npx tsx --test --test-timeout=60000 src/test/ai.provider.test.mts src/test/ai.prompts.test.mts src/test/ainotes.test.mts src/test/ainotes.smart.test.mts src/test/ainotes.layout.test.mts src/test/ainotes.engine.test.mts src/test/pdfimport.test.mts src/test/pnote.test.mts src/test/proposals.ops.test.mts` | Non-DB server unit tests (`43` suites) | **PARTIAL FAIL** | **147** | **10** | 0 | 9 failures in `ainotes.engine.test.mts`, 1 failure in `ainotes.smart.test.mts` |
| `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod npx tsx --test --test-timeout=60000 src/test/treeDiagram.test.mts src/test/billing.test.mts` | Tree diagram & Billing (`5` suites) | **PARTIAL / ENV BLOCKED** | **20** | 0 | **18 cancelled** | `treeDiagram` unit/AI suites (20 tests) passed; DB API suites failed in `before()` hook due to `EMAIL_VERIFICATION=true` in `.env` (`400 !== 201` on `/api/auth/register`) |

## 2. Observed Test Failures (`CONFIRMED`)
1. `server/src/test/ainotes.engine.test.mts` (**9 subtest failures** across suites 11, 12, 13):
   - Suite 11 (`AI engine boundary — the model authors the document`): 3 subtests failed (`the AI title, headings and paragraph text reach the preview document`, `the internal structurer is not used after a valid AI response`, `supported blocks and heading levels survive validation and TipTap conversion`).
   - Suite 12 (`AI engine boundary — failures are reported, never faked`): 4 subtests failed (`Missing expected rejection` on 3 subtests + 1 repair failure).
   - Suite 13 (`AI engine boundary — fidelity and long input`): 2 subtests failed (`missing source numbers are surfaced as a warning...`, `the long source was split into several provider calls`).
2. `server/src/test/ainotes.smart.test.mts` (**1 subtest failure** in suite 21):
   - `formatting-only keeps source sentences verbatim and adds no boxes` -> `error: 'unexpected keyterm'`.

## 3. Environmental Limitations (`CONFIRMED`)
- **No cached `mongodb-memory-server` binary** in `/root/.cache/mongodb-binaries` or `/opt/persian-notes/node_modules/.cache/mongodb-memory-server`; DB tests require `MONGOMS_SYSTEM_BINARY=/usr/bin/mongod` (using installed `mongod v7.0.15`) to avoid downloading binaries.
- **Host `.env` leakage into API tests:** Production `.env` sets `EMAIL_VERIFICATION=true`, causing `before()` hooks that call `POST /api/auth/register` expecting HTTP `201` (`billing.test.mts`, `treeDiagram.test.mts` suite 5, and similarly `ainotes.api.test.mts`, `ainotes.continue.test.mts`, `proposals.api.test.mts`, `groups.test.mts`, `admin.test.mts`) to fail with HTTP `400` (`ابتدا ایمیل را تأیید کنید.`).
