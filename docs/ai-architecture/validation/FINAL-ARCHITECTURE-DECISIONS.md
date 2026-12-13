# Final Architecture Decisions — Sampa Note

## Decision 1: Unified gateway
- Status: ACCEPTED.
- Rationale: eliminates split provider paths.

## Decision 2: Persistent drafts
- Status: ACCEPTED.
- Rationale: required for reliability.

## Decision 3: MongoDB-backed jobs first
- Status: ACCEPTED WITH CONDITIONS.
- Condition: revisit if multi-instance load grows.

## Decision 4: Reuse IR
- Status: ACCEPTED.
- Rationale: already validated and editor-compatible.

## Decision 5: Defer RAG
- Status: DEFERRED.
- Rationale: not required for document editor MVP.

## Decision 6: Rate limiting
- Status: ACCEPTED.
- Rationale: needed for cost abuse prevention.

## Decision 7: Structured editing preconditions
- Status: NEEDS PRODUCT OWNER APPROVAL.
- Open question: minimum safe contract for first release.