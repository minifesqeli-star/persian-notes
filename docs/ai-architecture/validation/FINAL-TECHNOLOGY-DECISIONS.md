# Final Technology Decisions — Sampa Note

## 1. Database
- Decision: Keep MongoDB.
- Status: ACCEPTED.
- Rationale: Existing models and deployment already use MongoDB.

## 2. Job queue
- Decision: MongoDB-backed jobs first; defer Redis.
- Status: ACCEPTED WITH CONDITIONS.
- Condition: Re-evaluate if load or multi-instance requirements grow.

## 3. Provider abstraction
- Decision: Unified gateway around `providerConfig.ts`.
- Status: ACCEPTED.

## 4. Document schema
- Decision: Reuse existing IR and add optional fields.
- Status: ACCEPTED.

## 5. Vector storage
- Decision: Defer.
- Status: DEFERRED.

## 6. Source processing
- Decision: Hybrid client/server, backend for heavy tasks.
- Status: ACCEPTED WITH CONDITIONS.

## 7. Observability
- Decision: Structured logs and request/job IDs first.
- Status: ACCEPTED.