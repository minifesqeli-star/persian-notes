# Technology Decisions — Sampa Note

## 1. Database

- Current: MongoDB.
- Proposed: keep MongoDB.
- Alternative: PostgreSQL.
- Recommendation: keep MongoDB to avoid migration cost.

## 2. Queue

- Current: none.
- Proposed: MongoDB-backed jobs first.
- Alternative: Redis + BullMQ.
- Recommendation: defer Redis until needed.

## 3. Provider abstraction

- Current: `providerConfig` + legacy `getAIProvider`.
- Proposed: unified gateway.
- Recommendation: migrate gradually.

## 4. Schema

- Current: IR + Zod.
- Proposed: extend IR.
- Recommendation: reuse existing IR.

## 5. Parsing

- Current: client-side PDF.
- Proposed: hybrid client/server.
- Recommendation: move heavy processing server-side.

## 6. Vector storage

- Current: none.
- Proposed: defer.
- Recommendation: defer until justified.