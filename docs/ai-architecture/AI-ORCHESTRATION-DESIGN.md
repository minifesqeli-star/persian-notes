# AI Orchestration Design — Sampa Note

## 1. Purpose

The orchestration layer coordinates multi-step AI operations. It is separate from provider transport, document persistence, frontend UI, and billing.

## 2. Responsibilities

- Request interpretation.
- Task planning.
- Prompt construction.
- Context assembly.
- Source retrieval.
- Chunking.
- Model execution through the gateway.
- Structured output parsing.
- Schema validation.
- Quality assurance.
- Bounded repair.
- Draft creation.
- Preview generation.
- Commit preparation.

## 3. Operation types

### Simple operation
Single request, single model call, direct result.
Examples: proofread selected text, summarize selection.

### Document generation workflow
Multi-stage: source analysis, outline, chunk processing, QA, draft, preview.
Example: `generateNoteDraft` in `server/src/services/ai/notes/pipeline.ts`.

### Long-running background operation
Queue-based, progress reporting, resumable.
Examples: OCR, large source processing, embeddings.

## 4. Boundaries

- Orchestration does not call providers directly; it uses the AI Gateway.
- Orchestration does not persist documents directly; it uses document services.
- Orchestration does not charge users directly; it emits usage events.

## 5. Generation workflow (current basis)

VERIFIED CURRENT pipeline in `server/src/services/ai/notes/pipeline.ts`:
1. `analyzeSource`
2. `buildLocalDraft` or LLM outline + sections
3. `sanitizeSections`
4. `validateDraft` + `repairSections`
5. `saveDraft`

PROPOSED TARGET: keep this pipeline, add job persistence and progress events.

## 6. Editing workflow

PROPOSED TARGET:
1. Resolve selection/document scope.
2. Build context.
3. Call gateway.
4. Parse structured output.
5. Validate against document schema.
6. Create preview/diff.
7. Apply only after user approval.

## 7. Context assembly

Context includes:
- Selected text.
- Surrounding blocks.
- Note title, subject, chapter.
- Source references.
- User instruction.

Context must be bounded by model limits.

## 8. Quality and repair

Reuse current QA:
- `validateDraft` in `server/src/services/ai/notes/validate.ts`.
- `repairSections` in `pipeline.ts`.
- `validateGeneratedDoc` in `server/src/services/ai/notes/validateDoc.ts`.

Repair must remain bounded (one pass).

## 9. Observability

Every orchestration run should have a run ID and emit stage progress.

See `OBSERVABILITY-AND-TEST-STRATEGY.md`.
```

Keep prompt construction server-side only.