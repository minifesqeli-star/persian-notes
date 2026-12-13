# File Import Audit — Sampa Note

## Scope

PDF/Word import is implemented on the client side, not as a server route.

Files:
- `client/src/pnote/pdf/parsePdf.ts`
- `client/src/pnote/pdf/reconstruct.ts`
- `client/src/pnote/pdf/importPdf.ts`
- `client/src/test`? (pdfimport test in server tests)

## PDF

- Parsing is hand-rolled in `parsePdf.ts` (text extraction from content streams).
- Supports ToUnicode CMap and CID fonts (Persian).
- Reconstructs document blocks in `reconstruct.ts`.
- Stats: pages, textPages, imageOnlyPages, chars.
- Image-only pages are detected but no OCR is implemented.
- No server-side import route or upload endpoint.

## Word (DOCX)

- No DOCX parser found in server or client source.
- `importPnote.ts` exists for pnote format, not Word.
- Word import is not implemented.

## Security and limits

- No upload endpoint, so no server-side file size/page/MIME validation.
- Client-side parsing only; malformed PDF handling depends on parser.
- Temporary files are not used (in-memory).

## Assessment

The system can extract text from PDFs client-side, including Persian text, but does not support OCR, images, or tables extraction beyond text runs. Word import is not implemented. This is Partially Verified for PDF and Not Implemented for Word.

Verified: `client/src/pnote/pdf/*`, `server/src/test/pdfimport.test.mts`.
Unknown: exact reconstruction quality on real-world PDFs (tests use synthetic fixtures).
