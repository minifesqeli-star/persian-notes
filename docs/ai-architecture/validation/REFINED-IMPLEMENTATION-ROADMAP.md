# Refined Implementation Roadmap — Sampa Note

## Milestone 0: Baseline tests
- Acceptance: provider and prompt tests pass; DB tests run locally.

## Milestone 1: Gateway unification
- Acceptance: `/api/ai/run` uses providerConfig; no direct provider fetch in routes.

## Milestone 2: Persistent drafts
- Acceptance: drafts survive restart; owner isolation verified.

## Milestone 3: Job progress and idempotency
- Acceptance: progress updates; duplicate commit returns same note.

## Milestone 4: Structured editing contract
- Acceptance: selection-safe replace with revision precondition.

## Milestone 5: Usage ledger
- Acceptance: actual provider usage recorded when available.

## Milestone 6: Source intelligence baseline
- Acceptance: improved PDF reconstruction and backend validation.

RAG remains deferred until source intelligence is stable.