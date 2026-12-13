# Source Intelligence Design — Sampa Note

## 1. Current state

VERIFIED CURRENT: client-side PDF parsing in `client/src/pnote/pdf/`. No DOCX parser. No OCR. No server upload route.

## 2. Responsibilities

- File validation.
- Text extraction.
- OCR.
- Table extraction.
- Image extraction.
- Structure reconstruction.
- Metadata extraction.
- Page references.
- Chunking.
- Source provenance.
- Language detection.
- Persian text normalization.

## 3. Client vs server

PROPOSED TARGET:
- Keep basic client PDF text extraction for immediate preview.
- Move validation, OCR, DOCX, and large processing to backend.
- Store source documents and chunks for provenance.

## 4. Roadmap

1. Basic PDF text extraction (current).
2. Improved PDF reconstruction.
3. DOCX import.
4. OCR.
5. Tables and image extraction.
6. Source metadata.
7. Retrieval and indexing.

## 5. Security

- Validate MIME and size.
- Limit pages and processing time.
- Store files safely.
- Clean temporary files.

## 6. Persian support

- Preserve RTL and Persian digits.
- Maintain page references.
- Normalize Persian text.