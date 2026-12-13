# Target Architecture — Sampa Note

Status labels used in this document:
- VERIFIED CURRENT: confirmed in current source code.
- AUDIT FINDING: reported by a previous audit, not independently reverified.
- PROPOSED TARGET: recommended future architecture.
- ASSUMPTION: not yet confirmed.
- UNKNOWN: requires additional investigation.
- DEFERRED: intentionally postponed.

## 1. Product position

Sampa Note is an AI Document Editor. Its core workspace lets users create, develop, and design professional documents. AI must operate on the document itself, not only return chat text.

Core capabilities:
- CREATE: build documents from instructions, text, existing documents, PDF, web research, and templates.
- DEVELOP: expand, rewrite, proofread, summarize, restructure, and enrich existing documents.
- DESIGN: layout, typography, RTL/Persian typography, tables, pagination, and export.

## 2. Architectural principles

1. Document-first: the document is the source of truth; AI proposes changes.
2. Provider independence: no feature depends on one AI provider.
3. Incremental modernization: reuse reliable modules and migrate gradually.
4. Persian and RTL are first-class requirements.
5. Security and isolation apply to every AI operation.
6. Clear separation between AI reasoning, document schema, editor representation, layout, persistence, and export.

## 3. System boundaries

### Frontend Document Workspace (VERIFIED CURRENT)
- React client (`client/src`).
- TipTap/ProseMirror editor.
- AI components: `client/src/components/ai/AIDiffModal.tsx`, `SmartNoteModal.tsx`, `VoiceToNoteStudio.tsx`.
- AI insertion: `client/src/editor/aiInsert.ts`.
- PDF import: `client/src/pnote/pdf/`.
- Layout/reflow: `client/src/utils/aiNoteLayout.ts`, `client/src/utils/aiNoteReflow.ts`.

### Backend API and services (VERIFIED CURRENT)
- Express routes: `server/src/routes/ai.ts`, `aiNotes.ts`, `aiVoice.ts`, `treeDiagram.ts`, `aiSettings.ts`.
- AI services: `server/src/services/ai/`.
- Note generation: `server/src/services/ai/notes/`.
- Provider config: `server/src/services/ai/providerConfig.ts`.
- Legacy provider: `server/src/services/ai/index.ts`, `openaiProvider.ts`.

### Persistence (VERIFIED CURRENT)
- MongoDB models: `server/src/models/Note.ts`, `Version.ts`, `Settings.ts`, `ApiUsage.ts`, `CoinWallet.ts`, `Subscription.ts`, `Plan.ts`, `User.ts`.

## 4. Target high-level architecture

```mermaid
flowchart TD
  UI[Frontend Document Workspace] --> API[Backend API Layer]
  API --> AUTH[Auth and Authorization]
  AUTH --> GW[AI Model Gateway]
  GW --> ORCH[AI Orchestration Layer]
  ORCH --> CREATE[Creation Engine]
  ORCH --> EDIT[Editing Engine]
  ORCH --> SOURCE[Source Intelligence]
  ORCH --> JOBS[Job and Draft System]
  JOBS --> WORKERS[Workers]
  CREATE --> SCHEMA[Canonical Document Schema]
  EDIT --> SCHEMA
  SCHEMA --> PERSIST[Document Persistence]
  PERSIST --> DB[(MongoDB)]
  PERSIST --> VERSIONS[Version Storage]
  GW --> PROVIDERS[(AI Providers)]
  SOURCE --> STORAGE[Source Storage]
  API --> BILLING[Usage and Billing]
  BILLING --> DB
  UI --> COLLAB[Collaboration Hub]
  COLLAB --> PERSIST
  UI --> EXPORT[Export and Rendering]
```

## 5. Synchronous vs asynchronous flow

- Synchronous: status, settings, validation, small AI actions, preview requests.
- Asynchronous: long generation, multi-source processing, OCR, embeddings, large document operations.

## 6. Target subsystems

1. Document Workspace
2. Canonical Document Schema
3. AI Model Gateway
4. AI Orchestration
5. Creation Engine
6. Editing Engine
7. Job and Draft System
8. Source Intelligence
9. Embeddings and RAG (future)
10. Usage and Billing
11. Security
12. Observability and Testing

Each subsystem is detailed in its own document under `docs/ai-architecture/`.

## 7. Core decisions

- Keep MongoDB as the primary database (PROPOSED TARGET).
- Introduce a unified AI Gateway as the only provider boundary (PROPOSED TARGET).
- Keep the existing IR as the basis of the canonical schema (PROPOSED TARGET).
- Move drafts from in-memory Maps to persistent storage (PROPOSED TARGET).
- Use incremental migration for `/api/ai/run` (PROPOSED TARGET).
- Defer embeddings and vector storage until justified (DEFERRED).
- Defer OCR and DOCX import until source intelligence foundation exists (DEFERRED).

## 8. What must be preserved

- Existing notes and TipTap documents (VERIFIED CURRENT).
- Existing IR block types and Zod validation (VERIFIED CURRENT).
- Existing provider configuration and SSRF guard (VERIFIED CURRENT).
- Existing draft preview/commit flow (VERIFIED CURRENT).
- Existing usage and billing models where possible (VERIFIED CURRENT).

## 9. What must change

- Legacy and new provider paths must be unified (PROPOSED TARGET).
- Drafts must become persistent (PROPOSED TARGET).
- AI editing must move toward structured operations (PROPOSED TARGET).
- Usage tracking must use actual provider usage when available (PROPOSED TARGET).
- Security controls must be consistent across all AI routes (PROPOSED TARGET).

## 10. Migration strategy summary

Migrate by subsystem, behind stable interfaces, with backward compatibility and rollback. Do not rewrite the whole application.

See `IMPLEMENTATION-ROADMAP.md` for the phased plan.
See `CURRENT-TO-TARGET-MAPPING.md` for component mapping.
See `ARCHITECTURE-DECISION-RECORDS.md` for decisions and statuses.
