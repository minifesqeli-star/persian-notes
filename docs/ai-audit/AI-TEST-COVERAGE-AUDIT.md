# AI Test Coverage Audit — Sampa Note

## Test files

Server (`server/src/test`):
- `ainotes.test.mts`, `ainotes.api.test.mts`, `ainotes.smart.test.mts`, `ainotes.layout.test.mts`, `ainotes.continue.test.mts`, `ainotes.engine.test.mts`
- `ai.prompts.test.mts`, `ai.provider.test.mts`
- `treeDiagram.test.mts`
- `pdfimport.test.mts`
- `billing.test.mts`

Client:
- `client/src/test/smartNoteInsert.check.mts`
- `client/src/test/proposalBlocks.check.mts`

## Coverage assessment

| Capability | Test exists | Notes |
|---|---|---|
| AI note generation (local) | Yes | `ainotes.test.mts` |
| AI note API (auth, draft, commit) | Yes | `ainotes.api.test.mts` |
| Smart refine | Yes | `ainotes.smart.test.mts` |
| Layout/pagination | Yes | `ainotes.layout.test.mts` |
| Continue | Yes | `ainotes.continue.test.mts` |
| Engine | Yes | `ainotes.engine.test.mts` |
| Prompts | Yes | `ai.prompts.test.mts` |
| Provider | Yes | `ai.provider.test.mts` |
| Tree diagram | Yes | `treeDiagram.test.mts` |
| PDF import | Yes | `pdfimport.test.mts` (synthetic fixtures) |
| Voice STT/proofread | No | Not found |
| AI actions (`/api/ai/run`) | Partial | Covered indirectly |
| RTL/Persian rendering | Partial | Not systematic |
| Concurrency | Partial | Draft privacy tested |
| E2E | No | Not found |

## Test execution

- `ai.prompts.test.mts` + `ai.provider.test.mts`: passed (37 tests).
- `test:ainotes`: failed to start because MongoMemoryServer could not download MongoDB 7.0.24 (network blocked). 67 tests, 50 passed before cancellation, 16 cancelled.
- `treeDiagram.test.mts` and `pdfimport.test.mts`: not run (require MongoMemoryServer download).

## Assessment

Test coverage is good for core note generation and provider config. Voice, E2E, and concurrency coverage are missing. Test execution is blocked by network access to MongoDB memory server binaries.

Verified: test files listed; execution results above.
Unknown: exact pass/fail for DB-dependent tests in this environment.
