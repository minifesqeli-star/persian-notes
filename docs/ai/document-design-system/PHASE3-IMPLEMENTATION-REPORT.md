# PHASE 3 — IMPLEMENTATION REPORT (element-level customization)

**Date:** 2026-12-13
**Tree:** `sampa-note` (the archive at `sampa-note-main`, no `.git` — nothing was committed or pushed)
**Spec reference:** `DESIGN-SYSTEM-SPEC.md` v3.0/§5–§9 (the v3.1 text was not in this tree)
**Scope actually delivered:** element identity, element override storage, element provenance, L0–L7 resolution, element CSS projection, editor UI, server sanitisation. Phase 2.1 items that assume the Phase 1/Phase 2 modules are **not** delivered — see §9.

---

## 1. What the tree contained before this work

The archive is the base repository. It has `NoteDesign` with `preset`, `border`, `eduBlocks`, `typography` — and nothing else from the design-system work:

- no `designCatalog.ts`, `designResolver.ts`, `designConstraints.ts`, `presetMerge.ts`, `designExecutor.ts`, `designGuard.ts`, `componentSelectors.ts`, `designContrast.ts`;
- no `client/src/test/noteDesignPhase1/2`, no `server/src/test/designPhase1/2`;
- no `constraints`, `overrides`, `designMeta`, `colors`, `components`, `typographyExtra` in the type or the sanitizer.

So the Phase 2 (and Phase 1) modules named in `PHASE1-IMPLEMENTATION-REPORT.md` / `PHASE2-IMPLEMENTATION-REPORT.md` are absent here. This report describes what was built **on top of the base tree**, and marks the rest as not done.

---

## 2. Files changed

| File | Type | Purpose |
| --- | --- | --- |
| `client/src/theme/designCatalog.ts` | new | 33 component kinds, property vocabulary, per-kind supported properties, element-id pattern, override limits, catalog fingerprint |
| `server/src/services/ai/notes/designCatalog.ts` | new | server mirror (identical data; the fingerprint test pins it) |
| `client/src/types/index.ts` | extend | `ColorTokens`, `TypographyExtra`, `ComponentStyle(s)`, `ElementOverride(Map)`, `DesignConstraints`, `ForbiddenStyle`, `DesignMeta`, `DesignHistoryEntry`, `AppliedOperation`; `NoteDesign` gains `designVersion`, `colors`, `components`, `typographyExtra`, `constraints`, `overrides`, `designMeta` (all optional) |
| `client/src/utils/designConstraints.ts` | new | effective constraint (document → component, `CONSTRAINT_SHADOWED`), forbidden-style matcher (`neon-colors`, `tiny-text`, `heavy-decoration`, `low-opacity`), `isPropertyLocked` |
| `client/src/utils/designResolver.ts` | new | L0–L7 `resolveDesignProperty` with `value/level/source/locked/writable/rejected[]/warnings[]`, AI authorization check, `RESOLUTION_CAPABILITIES` |
| `client/src/utils/elementOverrides.ts` | new | `setElementProperty`, `clearElementProperty`, `clearElementOverride`, `overriddenProperties`, `elementOverridesCss` (safe `[data-pn-el="…"]` projection), `ELEMENT_BLOCK_TYPES` |
| `client/src/editor/extensions/ElementId.ts` | new | `elementId` global attribute, `normalizeElementIds` migration, duplicate repair, `newElementId`, `deterministicElementId`, `isValidElementId` |
| `client/src/components/editor/Page.tsx` | extend | `ElementId` added to both extension lists (live editor + `buildEditorExtensions` static schema), `onCreate` migration of a legacy page |
| `client/src/components/editor/ElementDesignCard.tsx` | new | the element design UI (per-property value, source badge, lock, reset, reset all) |
| `client/src/components/editor/RightPanel.tsx` | extend | mounts the card above the AI tools, new props `noteDesign` / `onNoteDesignChange` |
| `client/src/pages/EditorPage.tsx` | extend | `noteDesign` state widened to `NoteDesign`, element CSS `<style id="pn-element-design">` effect, passes the design and a change handler to the panel |
| `client/src/utils/noteDesignCss.ts` | extend | appends the element rules, so editor, studio preview, print preview and PDF build them from one function |
| `client/src/theme/notePresets.ts` | edit | relative imports only (so the pure modules run under `tsx`) |
| `server/src/services/ai/notes/designElements.ts` | new | sanitizers for `overrides`, `designMeta`, `colors`, `typographyExtra`, `components`, `constraints` |
| `server/src/services/ai/notes/design.ts` | extend | calls those sanitizers, sets `designVersion: 2`, `collectElementIds`, `sanitizeContentDesign` (drops orphan overrides), larger ceiling only for payloads that carry element data |
| `server/src/routes/notes.ts` | extend | `PATCH /notes/:id` runs `sanitizeContentDesign` on every saved document |
| `client/src/test/designElements.check.mts` | new | 43 checks (resolver, storage, CSS, catalog, id round-trip) |
| `server/src/test/designPhase3.test.mts` | new | 11 tests (sanitizer, limits, constraints, meta, orphan pruning, fingerprint) |
| `client/package.json`, `server/package.json` | extend | `test:design` scripts |
| `docs/ai/document-design-system/PHASE3-IMPLEMENTATION-REPORT.md` | new | this report |

---

## 3. Data model

```
NoteDesign.overrides = {
  "el-<id>": {
    component: "<catalog kind>",
    styles: { <catalog property>: <validated value> },   // only what the user changed
    source: "manual" | "ai" | "theme",
    authorId?, operationId?, createdAt
  }
}
NoteDesign.designMeta = { history?: ≤100, appliedOperations?: ≤50, lastRevision?: number }
```

- Only changed properties are stored. An absent property still resolves through L5–L7.
- `designVersion` becomes `2` once any v3 field is present. `CURRENT_DOCUMENT_SCHEMA_VERSION` stays `1` (every new field is optional), so old clients keep reading old notes.

## 4. Element identity and migration

- The `elementId` attribute is declared once by the `ElementId` extension, which is part of the shared extension factory. The editor, the static HTML serializer and print HTML therefore all carry `data-pn-el`.
- Migration runs on page mount (`onCreate`): a block without an id gets `deterministicElementId(pageId, offset)` — the same document produces the same ids, and the ids then ride the normal save path. Nothing else in the document changes, and the transaction is excluded from undo.
- A paste, a duplicate or a split that produces a duplicate id is repaired in `appendTransaction` (`addToHistory: false`): the first occurrence keeps the id, the later ones get fresh ids.
- `createdAt` and `source` are stored with each override, so a reset restores inheritance instead of copying a value.

## 5. Resolution

| Level | Source | Status |
| --- | --- | --- |
| L0 | user constraint (document, then component) | live; `CONSTRAINT_SHADOWED` reported |
| L1 | manual element override | live |
| L2 | component style (`components[kind]`) | live (read path) |
| L3 | AI element override + `DesignAuthorization` | live in the resolver; no AI writer exists yet |
| L4 | AI component override | read path only |
| L5 | document tokens (`colors`, `typography`, `typographyExtra`, border) | live |
| L6 | preset default | live |
| L7 | editor default | live |

`RESOLUTION_CAPABILITIES.elementOverridesPersisted` is `true` because the sanitizer now keeps overrides and the save path persists them.

## 6. CSS projection

`elementOverridesCss()` emits one rule per element with an id that passes `ELEMENT_ID_PATTERN`:

```
.ProseMirror [data-pn-el="el-abcdef123456"] { background-color: #ffecd1; border-radius: 8px; }
```

- The selector is built from a validated id only; a stored string is never interpolated into a selector.
- Each declaration comes from the catalog property map, is range-checked, and a value that fails (for example `url(javascript:…)`) is dropped.
- The same function feeds `noteDesignCss`, which the print preview and PDF already consume, so editor and print agree.

## 7. Visible behaviour in the editor

`/notes/:id` → right panel → the card **«استایل همین بلوک»**:

1. Put the caret in a block. The card shows the block's catalog kind.
2. Change a property (colour, border, radius, padding, size, weight, alignment, opacity — only the ones that kind supports).
3. The change appears immediately and the note becomes dirty → the normal autosave persists it in `content.noteDesign.overrides`.
4. Each row shows a badge: **ارثی** (no stored value), **دستی** (stored override), **قفل** (a constraint owns the value; the control is disabled).
5. `↺` deletes that one property; «حذف همهٔ استایل‌ها» deletes the element entry; the block returns to the inherited value.

## 8. Checks (this run)

| Check | Command | Result |
| --- | --- | --- |
| Server typecheck | `npx tsc --noEmit -p server` | exit 0 |
| Client typecheck | `npx tsc --noEmit -p client` | exit 0 |
| Element design checks | `npm run test:design -w client` | 43 / 43 pass |
| Phase 3 server tests | `npm run test:design -w server` | 11 / 11 pass |
| Existing AI-note layout suite (regression) | `tsx --test server/src/test/ainotes.layout.test.mts` | 17 / 17 pass |
| Production build | `npm run build` | pass (`✓ built in 29.04s`) |
| AI note API suite | `npm run test:ainotes -w server` | not run — it needs a `MongoMemoryReplSet`; see §9 |

One regression was found and fixed during this work: raising the design-payload ceiling unconditionally broke the existing rule that a payload over 32 000 characters is rejected. The ceiling now grows only for payloads that carry `overrides`/`designMeta`, and the layout suite passes again.

**Browser:** not checked. The element card, the badge states and the `data-pn-el` markup were verified by code, by typecheck, by the schema round-trip test and by the build — not by a real session at `/notes/:id`. That is the first thing to look at.

## 9. Known gaps

1. **Phase 1/2 modules do not exist in this tree.** No preset merge, no executor, no durable idempotency ledger, no contrast warnings, no lock panel, no 33-kind component selector coverage, no `designMeta` write path. `PHASE2.1-CLOSURE-REPORT.md` records the exact status.
2. **Only constraints the user can create today** are those already stored in `noteDesign.constraints`. There is no UI to create a lock; the resolver honours one if it exists.
3. **No AI writer.** L3/L4 are implemented and tested with a synthetic authorization, but no route or executor produces them.
4. **Elements beyond top-level blocks** (inline marks, table cells, floating objects) are outside the model. Only the top-level block kinds in `ELEMENT_BLOCK_TYPES` carry ids.
5. **The editor does not apply the note's typography CSS** (only border + eduBlocks); that predates this work. Element overrides do apply, through the dedicated style element.
6. **Collab:** deterministic migration makes concurrent first-mounts converge, but a duplicate id repaired on two clients at once is not coordinated beyond last-writer-wins.
7. **No performance measurement** at the 1000-override ceiling; only the limit itself is tested.

## 10. Readiness for Phase 4

Not ready. Phase 4 (page layout) is independent of element overrides, but the Phase 2.1 closure items listed above are still open, and the UI has not been seen in a browser.
