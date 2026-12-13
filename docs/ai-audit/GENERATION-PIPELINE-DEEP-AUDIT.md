# Generation Pipeline Deep Audit — Sampa Note

## 1. Stages

1. Request validation (`generateSchema` in `server/src/routes/aiNotes.ts`).
2. Provider resolution (`resolveAIForUser`).
3. Optional web research (`researchIfTopic`, Serper).
4. Source analysis (`analyzeSource` in `server/src/services/ai/notes/source.ts`).
5. Chunking (`chunkSource`).
6. LLM outline (`llmOutline`) and section generation (`llmSections`), or local structurer (`buildLocalDraft`).
7. Sanitization (`sanitizeSections`).
8. QA (`validateDraft`) + one bounded repair (`repairSections`).
9. Draft creation (`saveDraft` + `saveSourceModel`).
10. TipTap projection (`sectionsToNoteContent`).
11. Commit validation (`validateGeneratedDoc`, `bodyTextOf`).

## 2. Outline generation

- `llmOutline` asks the model for JSON `{ title, sections }`.
- Up to `maxSections` (60).
- Level jumps are clamped (`level - previous > 1`).

## 3. Section generation order

- Chunks are processed sequentially in `generateNoteDraft` (`for (let i = 0; i < chunks.length; i += 1)`).
- Each chunk calls `llmSections` with the global outline and `fromSection` count.
- Failed chunks are skipped; `partial = true`.

## 4. Context preservation

- The outline is passed to every chunk.
- Section IDs are renumbered after merge.
- Source span is attached per chunk.

## 5. Independent section generation

- Not supported as a separate endpoint.
- Refine regenerates the whole draft from its own text.

## 6. Intermediate persistence

- No per-stage persistence.
- Only final draft is stored in memory.

## 7. Chunking

- `chunkSource(paragraphs, maxChars)` with default `chunkChars = 9000`.
- A heading level 1 starts a new chunk.
- Order preserved.
- No overlap between chunks.

## 8. Topic boundary detection

- `splitParagraphs` marks heading level 1/2 using `looksLikeHeading`.
- Chunking breaks on heading level 1 or size overflow.

## 9. Input/output limits

- `maxInputChars`: 60,000.
- `chunkChars`: 9,000.
- `maxSections`: 60.
- `maxBlocksPerSection`: 80.
- `maxInstructionChars`: 600.
- `maxPages` (validateDoc): defined in `validateDoc.ts` (not fully read; value unknown).

## 10. Retry

- `maxProviderRetries = 2` constant exists.
- In pipeline, per-chunk catch skips chunk; no retry loop per chunk.
- Outline failure falls back to local engine (unless `allowLocalFallback === false`).
- Tree diagram uses one retry (`requestOneTree`).

## 11. Recovery

- QA errors trigger one `repairSections` pass.
- If still failing and provider is OpenAI-compatible, falls back to local engine unless `allowLocalFallback === false`.
- If no repair, throws 422.

## 12. Duplicate cost risk

- Refine calls `generateNoteDraft` again and charges again.
- Retry of whole request regenerates and re-charges.
- No idempotency key for generation (only commit).

## 13. Local generator

- File: `server/src/services/ai/notes/localGenerator.ts`.
- Used when no provider or provider failure.
- Deterministic, verbatim sentences.
- Does not support free-text instruction, reasoning, or web research synthesis beyond source text.

## 14. Fallback behavior

- `allowLocalFallback` controls whether provider failure is surfaced.
- Refine sets `allowLocalFallback: false`.
- Generate defaults to fallback allowed.

## 15. Deduplication

- `dedupeAcrossSections` removes exact duplicate blocks when intensity is `comprehensive`.

## 16. Partial / progress

- `partial` true if failed chunks > 0.
- `progress` stored and returned.

Verified: `pipeline.ts`, `source.ts`, `llm.ts`, `localGenerator.ts`, `validate.ts`, `schema.ts`, `tipTap.ts`, `format.ts`, `options.ts`.
Unknown: exact `maxPages` and `maxTableRows` values in `validateDoc.ts` (not fully read).
