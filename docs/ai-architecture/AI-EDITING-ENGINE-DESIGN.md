# AI Editing Engine Design — Sampa Note

## 1. Purpose

Design a reliable engine for AI operations on existing documents.

## 2. Supported operations

- Proofreading.
- Rewriting.
- Simplification.
- Professionalization.
- Expansion.
- Summarization.
- Structural improvement.
- Adding examples.
- Creating questions.
- Creating tables.
- Reorganizing sections.

## 3. Editing contract

AI should return structured operations or a validated document proposal, not blindly replace the whole document.

Possible operations:
- Replace selected range.
- Insert at position.
- Replace a block.
- Insert after a block.
- Update block attributes.
- Reorder blocks.
- Apply a validated document patch.

## 4. Selection safety

Address:
- Stale selections.
- Document changes during generation.
- Collaboration conflicts.
- Position mapping.
- Undo/redo.
- Preview and diff.
- Accept/reject.
- Rollback.
- Version creation.

## 5. Frontend/backend coordination

- Frontend sends selected text and context.
- Backend generates output through the gateway.
- Frontend previews and applies only after approval.

## 6. Diff and preview

Reuse `AIDiffModal` and `validate-doc` flow (VERIFIED CURRENT).

## 7. Version integration

Create a version snapshot before AI edits (VERIFIED CURRENT: `maybeCreateVersion` in `server/src/routes/ai.ts`).

## 8. Concurrency

PROPOSED TARGET: use revision checks and collaboration restore to avoid stale overwrites.