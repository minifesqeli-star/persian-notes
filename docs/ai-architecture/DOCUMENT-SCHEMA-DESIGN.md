# Document Schema Design — Sampa Note

## 1. Basis

VERIFIED CURRENT: the project uses an IR with 10 block kinds and Zod validation:
- `server/src/services/ai/notes/types.ts` (`Block`, `DraftSection`)
- `server/src/services/ai/notes/schema.ts` (`aiBlockSchema`, `aiSectionsSchema`)
- `server/src/services/ai/notes/tipTap.ts` (`blockToNode`, `sectionsToNoteContent`)

PROPOSED TARGET: retain this IR as the canonical document schema basis and extend it carefully.

## 2. Reuse vs extend

Reuse:
- heading, paragraph, bullets, numbers, keyterm, callout, example, table, question, formula.
- Zod validation and sanitization.
- TipTap projection.

Extend later if needed:
- image/media references.
- page-level metadata.
- source references.
- AI content metadata.

Do not add speculative block types without concrete requirements.

## 3. Semantic vs presentation

- Semantic content: block kind and text.
- Presentation: page breaks, page kind, design settings.
- Keep these separate in schema and validation.

## 4. Versioning

- Schema version field should be added when the first breaking change occurs.
- Current documents remain valid without migration if new fields are optional.

## 5. Migration

- Add optional fields only.
- Keep old block kinds supported.
- Reject unknown kinds in validation, but preserve them during migration if needed.

## 6. Editor compatibility

- Canonical schema must convert to/from TipTap JSON.
- `validateGeneratedDoc` enforces allowed nodes and attrs.
- `cloneGeneratedDoc` strips extra keys.

## 7. Source references

PROPOSED TARGET: allow optional `sourceRef` on sections or blocks in a future phase. Do not implement now.

## 8. AI metadata

Store AI metadata in Note.metadata (VERIFIED CURRENT) rather than in every block.

## 9. Unsupported nodes

- Validation rejects unsupported nodes.
- Migration should preserve unknown nodes as paragraphs or attachments if possible.
```

See `AI-EDITOR-INTEGRATION` audit and `validateDoc.ts`.