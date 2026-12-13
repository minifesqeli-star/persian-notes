# Architecture Decision Records — Sampa Note

## ADR-01: Unified AI Gateway
- Status: Proposed
- Decision: Introduce a single AI Gateway as the only provider boundary.
- Rationale: providerConfig and legacy paths are split.

## ADR-02: Canonical Document Schema
- Status: Proposed
- Decision: Reuse existing IR as canonical schema.
- Rationale: already validated and editor-compatible.

## ADR-03: AI Orchestration Boundaries
- Status: Proposed
- Decision: Separate orchestration from transport and persistence.

## ADR-04: Persistent Draft and Job Architecture
- Status: Proposed
- Decision: Move drafts from memory to persistent storage.

## ADR-05: Queue and Worker Strategy
- Status: Proposed
- Decision: Start with MongoDB-backed jobs; defer Redis.

## ADR-06: AI Editing Operation Contract
- Status: Proposed
- Decision: Use structured operations/patches, not blind replacement.

## ADR-07: Usage and Billing Architecture
- Status: Proposed
- Decision: Track actual usage and atomic charging.

## ADR-08: Source Intelligence Architecture
- Status: Proposed
- Decision: Hybrid client/server with backend for heavy processing.

## ADR-09: Embedding and Vector Storage Strategy
- Status: Deferred
- Decision: Defer vector storage.

## ADR-10: Security and Rate Limiting
- Status: Proposed
- Decision: Apply consistent security across all AI routes.

## ADR-11: Observability
- Status: Proposed
- Decision: Add structured logs and metrics.

## ADR-12: Database Strategy
- Status: Proposed
- Decision: Keep MongoDB as primary database.