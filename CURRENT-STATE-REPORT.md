# SAMPA NOTE — CURRENT DESIGN-SYSTEM STATE

**Verified:** 2026-12-13 on the production server `/opt/persian-notes`
**Deployed:** `persian-notes.service` active, `https://sampanote.ir` health `{"ok":true}`
**Client build:** `EditorPage-6R5vUz7P.js`, `index-BvCIDnst.js`
**Backup:** `/opt/persian-notes/backups/pre-phase21-20261213-101541.tar.gz`

## Shipped

- **Phase 1:** schema v1, catalog, validator, sanitizer.
- **Phase 2:** tokens, families, six presets, typography/colors/spacing, base CSS projection.
- **Phase 3:** block identity, independent element overrides through `NoteDesign.overrides`, local undo/redo, reset, CSS projection, inspector card.
- **Phase 2.1:** selector coverage map, safe preset merge, contrast (WCAG 2.1), lock helpers, server guard on `PATCH /notes/:id`, executor, durable idempotency in the note, lock panel UI, `overridePolicy`.

## Verification

- Client: 37/37 + 43/43 + 46/46.
- Server design: 30/30; durable idempotency 1/1.
- Guard API: 5/5.
- Real-browser UI on the deployed build: 48/48 (selection, independence, persistence, reset, lock panel, contrast, print/PDF, no console errors).
- Production health, SPA and journal: pass.

## Not done / limits

- 7 catalog kinds are renderable but unprojected; 6 are not renderable.
- Note-level contrast report is not shown in the AI studio typography tab.
- Executor is internal only.
- `MongoMemoryServer` tests are blocked by a 403 download; not claimed as passing.
- No Git; rollback is the tar backup.
