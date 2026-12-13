# API and Service Contracts — Sampa Note

## 1. Endpoint groups

- AI operations: `/api/ai/*`
- Document generation: `/api/ai/notes/*`
- Document editing: `/api/ai/run`
- Draft preview/validation: `/api/ai/notes/validate-doc`
- Draft commit: `/api/ai/notes/commit`
- Job status: proposed `/api/ai/jobs/:id`
- Source import: proposed `/api/sources/*`
- Usage: `/api/usage/*`
- Provider settings: `/api/ai/settings/*`

## 2. Representative contracts

### Generate draft
Request: text, noteType, purpose, intensity, instruction, title.
Response: draft, draftText, doc, pageCount, provider, webResearch.

### Commit draft
Request: draftId, title, subjectId, doc, noteDesign, noteId, mode.
Response: note, draft, created.

### Job status (proposed)
Response: jobId, status, progress, error, resultRef.

## 3. Error categories

- `validation_error`
- `auth_error`
- `not_found`
- `provider_error`
- `timeout`
- `insufficient_credits`
- `internal_error`

## 4. Service interfaces

- AI Gateway interface.
- Orchestration interface.
- Document service interface.
- Job service interface.