# Phase 02 Executive Summary — Sampa Note

## Current position

The system has a strong document schema, generation pipeline, and provider configuration, but drafts are in-memory and provider paths are split.

## Target architecture

A document-first AI editor with a unified AI Gateway, orchestration layer, persistent jobs, and incremental migration.

## Key decisions

- Keep MongoDB.
- Reuse existing IR.
- Unify provider paths.
- Persist drafts.
- Defer RAG and heavy source intelligence.

## What must be preserved

- Existing notes and IR.
- Existing provider SSRF guard.
- Existing preview/commit flow.

## What must change

- Legacy `/api/ai/run` path.
- In-memory drafts.
- Approximate token tracking.

## What should be postponed

- RAG and embeddings.
- OCR and DOCX import.
- Streaming.

## Implementation order

A → B → C → D → E → F.

## Major risks

- Draft loss on restart.
- Security parity gap.
- Billing approximation.

## Decisions requiring approval

- Whether to introduce Redis/queue now.
- Whether to move PDF processing server-side.
- Whether to add schema versioning now.