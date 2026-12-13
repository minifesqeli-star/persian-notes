# Source and PDF Processing Baseline

## 1. Current Architecture (`CONFIRMED`)
- **PDF parsing runs 100% on the client** (`client/src/pnote/pdf/`):
  - `parsePdf.ts`: Dependency-free, hand-rolled PDF parser (`972` lines) using browser `DecompressionStream` (`deflate` / `deflate-raw`) for `FlateDecode` and `/ObjStm` object streams.
  - `importPdf.ts`: Orchestrates `parsePdfText` -> `reconstructDocument` -> `pnoteValidateDocument`.
  - `reconstruct.ts`: Rebuilds TipTap `{ type: 'doc', content: [...] }` with `pageBreak` nodes.

## 2. Capabilities & Boundaries (`CONFIRMED`, `client/src/pnote/pdf/parsePdf.ts`)
- **Libraries:** Zero external PDF libraries (`pdfjs-dist` is deliberately not used).
- **Page Boundaries:** Preserved via per-page content-stream assembly (`PdfPageText` per page, `parsePdf.ts:L18,L65-75`).
- **Layout & Reading Order:** Approximated from `Tf`/`Tm`/`Td`/`TD` text coordinates (`x`, `y`, `size` in `PdfTextRun`, `L54-64`) and `reconstruct.ts`. Complex multi-column/vector layouts are not guaranteed (`L20`).
- **Tables & Images:** Vector graphics and embedded image extraction are **not implemented** (`L18-24`). Pages with image XObjects and no text are flagged `imageOnly: true`.
- **OCR:** **Does not exist** (`L23-26`). Scanned PDFs report `imageOnly` / `'no-text'` with an explicit Persian error.
- **Client Limits (`PDF_LIMITS`, `L33-44`):** `fileBytes: 100 MB`, `maxPages: 1000`, `maxRunsPerPage: 200,000`, `maxPageStreamBytes: 2 MB`, `maxPageTextChars: 4 MB`.
- **Server-Side Source Validation (`server/src/services/ai/notes/source.ts`, `pipeline.ts`):**
  - `pipeline.ts:L128` enforces `NOTE_GEN_LIMITS.maxInputChars` on extracted text sent to `/api/ai/notes/generate`.
  - However, there is **no server-side PDF upload, PDF validation, or source-isolation envelope** today; the server only receives plain extracted text (`POST /api/ai/notes/generate`) or client-built TipTap JSON (`POST /api/notes`).

## 3. Alignment with Phase 03 Hybrid PDF Decision
- Client lightweight parsing/preview aligns with the current `client/src/pnote/pdf/` pipeline.
- **Missing for Hybrid PDF:** Server-side source validation/sanitization endpoint, structured source model persistence (`SourceModel` currently only lives in `jobs.ts` RAM), and untrusted-source prompt isolation.
