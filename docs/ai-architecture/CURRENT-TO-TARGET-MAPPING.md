# Current-to-Target Mapping — Sampa Note

## Frontend

| Current component | Current responsibility | Target responsibility | Action |
|---|---|---|---|
| `client/src/components/ai/AIDiffModal.tsx` | Preview/diff UI | Keep as preview layer | Reuse |
| `client/src/components/ai/SmartNoteModal.tsx` | Generate/revise/refine UI | Keep, call new contracts | Reuse |
| `client/src/components/ai/VoiceToNoteStudio.tsx` | Voice pipeline UI | Keep | Reuse |
| `client/src/editor/aiInsert.ts` | Convert AI text to nodes | Move to structured operation insertion | Refactor |
| `client/src/utils/aiNoteLayout.ts` | Layout packing | Keep as rendering concern | Reuse |
| `client/src/utils/aiNoteReflow.ts` | Client reflow | Keep as rendering concern | Reuse |
| `client/src/pnote/pdf/*` | Client PDF parsing | Decide client vs server ownership | Evaluate |
| TipTap editor | Document editing | Remains editor of record | Preserve |

## Backend AI

| Current component | Current responsibility | Target responsibility | Action |
|---|---|---|---|
| `server/src/services/ai/index.ts` (`getAIProvider`) | Legacy provider factory | Remove after migration | Replace gradually |
| `server/src/services/ai/openaiProvider.ts` | Legacy OpenAI adapter | Migrate to gateway adapter | Replace |
| `server/src/services/ai/providerConfig.ts` | Provider resolution + SSRF | Core of AI Gateway | Reuse/extend |
| `server/src/services/ai/localProvider.ts` | Local deterministic actions | Local fallback adapter | Reuse |
| `server/src/services/ai/notes/pipeline.ts` | Generation orchestration | Creation Engine | Reuse/extend |
| `server/src/services/ai/notes/jobs.ts` | In-memory drafts | Persistent job/draft system | Replace storage |
| `server/src/services/ai/notes/validate.ts` | QA | Quality layer | Reuse |
| `server/src/services/ai/notes/schema.ts` | Zod IR contract | Canonical schema basis | Reuse/extend |
| `server/src/services/ai/notes/tipTap.ts` | IR to TipTap | Schema projection | Reuse |
| `server/src/services/ai/costEstimator.ts` | Cost estimate | Billing input | Reuse/extend |
| `server/src/services/ai/stt/index.ts` | STT | Source/AI service | Reuse |
| `server/src/services/ai/voiceProofread.ts` | Voice proofread | Editing engine | Reuse |
| `server/src/services/treeDiagram/ai.ts` | Tree generation | Creation engine variant | Reuse |
| `server/src/services/search/serper.ts` | Web research | Source intelligence | Reuse |

## Routes

| Current route | Target |
|---|---|
| `/api/ai/status` | Gateway status |
| `/api/ai/run` | Editing engine via gateway |
| `/api/ai/notes/*` | Creation engine via gateway + jobs |
| `/api/ai/voice/*` | Voice services via gateway |
| `/api/ai/tree/*` | Tree creation via gateway |
| `/api/ai/settings/*` | Provider settings via gateway |

## Persistence

| Current model | Target |
|---|---|
| `Note` | Retain; extend metadata and source references as needed |
| `Version` | Retain; keep snapshots |
| `Settings` | Retain; keep provider settings |
| `ApiUsage` | Extend with actual usage and events |
| `CoinWallet` | Retain; improve atomic updates |
| `Subscription` | Retain |
| `Plan` | Retain |
| `User` | Retain |

## New target entities (candidates)

- `AIJob`
- `AIDraft`
- `AIUsageEvent`
- `SourceDocument`
- `SourceChunk`
- `DocumentBlockSourceReference`

These are candidates, not mandatory immediate additions.
See `DATA-MODEL-AND-MIGRATION.md`.
