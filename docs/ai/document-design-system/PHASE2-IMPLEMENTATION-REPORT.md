# PHASE 2 — IMPLEMENTATION REPORT

**Spec:** `DESIGN-SYSTEM-SPEC.md` v3.1 (contracts unchanged; Phase 2 evidence added to §4.4, §6.2–§6.5, §10.2, §11.7, §12.4, §14, §15.3, §16.1)
**Scope:** Phase 2 — unified style resolution, three-domain constraints, merge-based presets, internal executor, contrast warnings, lock panel, component selectors. Phases 3–6 are not implemented.
**Status:** implemented and tested in this repository on 2026-12-13; no commit and no push were made.

---

## A. Implementation summary

The Phase 2 work extends the Phase 1 modules rather than adding a second engine.

- **Resolver (§6.1/§6.2).** `client/src/utils/designResolver.ts` implements the L0–L7 chain as a pure function. Every answer is a record: `value`, `level`, `source`, `locked`, `constraintScope`, `writable`, `rejected[]`, `warnings[]`. L5–L7 are live for document and component properties; L2/L4 are live through `components` + `provenance`; L1/L3 stay reachable but gated (`elementOverrides: 'read'`) because no block has a stable id before Phase 3.
- **Constraints (§4.4, §6.5).** A server module and a client mirror validate the three domains (document, component, component property), reject `elements`, reject unknown kinds and properties, and resolve conflicts deterministically: the document lock wins and a differing component lock is reported as `CONSTRAINT_SHADOWED`. `overridePolicy` (`locked` / `manual-only` / `open`) is stored and read, but it never lifts a lock. The hard lock is applied inside `resolveNoteTypography()`, so the CSS path, the editor and print cannot read around it.
- **Forbidden styles (§6.3).** Four declarative rules (`neon-colors`, `tiny-text`, `heavy-decoration`, `low-opacity`), each with a fixed predicate, plus literal `values` narrowing. A matching candidate is rejected with the candidate, level and rule recorded; there is no substitution and no `nearestAllowed`.
- **Preset merge (§10.2).** `client/src/utils/presetMerge.ts` merges instead of assigning: a lock keeps its value, a manual value is preserved, an AI value is preserved without authorization, an equal value is left untouched (so re-applying is idempotent), and every written value gets `provenance: preset`. The design studio now merges, and the "reset to this preset" action uses the same path.
- **eduBlocks provenance.** The target grammar now accepts `document.border.<key>` and `document.eduBlocks.<key>`; without that, a preset could not record what it wrote. Legacy `eduBlocks` (no provenance) are classified by comparison with the preset the note claims: an unchanged value follows the new preset, a value the user changed is preserved, and neither case is silent.
- **Executor (§11).** `server/src/services/ai/notes/designExecutor.ts` validates identity, revision, idempotency, scope, property and value, constraints, forbidden styles and manual protection before it builds anything in memory. Locks and manual values land in `blockedChanges` (limits, not errors); schema, range, forbidden value, scope and revision failures reject the whole operation. Dry-run performs every validation and writes nothing. The executor is internal only — no route, no Luna tool.
- **Idempotency and revision.** `operationId` + payload hash in a bounded process-local ledger (200 records); a replay returns the stored response, a different payload is `DESIGN_IDEMPOTENCY_CONFLICT`, a stale revision is `DESIGN_REVISION_CONFLICT`, and two writers cannot both win.
- **Contrast (§16).** `client/src/utils/designContrast.ts` computes WCAG 2.1 ratios with 4.5:1 (normal) and 3:1 (large) thresholds, returns `available: false` for invalid, translucent or unresolved colours, and never blocks a change.
- **Editor controls (P2-08).** The design studio has a new **قفل‌ها** tab: lock/unlock the 12 document properties and the properties of any catalog kind, see which values are stored, and see contrast warnings in the typography tab. A locked control is disabled, dimmed, marked with 🔒 and explains why it cannot change.
- **Component selectors (P2-09).** `client/src/utils/componentSelectors.ts` emits the rules that consume the Phase 1 `--pn-c-*` variables for the kinds whose markup exists. Editor, print preview and PDF use one projection, so a stored callout background now changes the rendered callout.
- **Hard-lock enforcement on save.** `server/src/services/ai/notes/designGuard.ts` is wired into `PATCH /notes/:id`: a value locked in the stored design cannot change, and "unlock and restyle in one save" is rejected too.

## B. Files changed

| File | Type | Purpose |
| --- | --- | --- |
| `client/src/types/index.ts` | extend | `DesignConstraints`, `ConstraintValue`, `ForbiddenStyle`, `ComponentConstraints`, `OverridePolicy`, `NoteDesign.constraints` |
| `client/src/utils/designConstraints.ts` | new | client constraint sanitizer, vocabulary, forbidden registry, conflict resolution, `withLock` |
| `client/src/utils/designResolver.ts` | new | L0–L7 resolver with structured metadata, component resolution, digest |
| `client/src/utils/presetMerge.ts` | new | safe merge, deterministic value classification, legacy eduBlocks rule |
| `client/src/utils/designContrast.ts` | new | WCAG parsing, ratio, thresholds, note report |
| `client/src/utils/componentSelectors.ts` | new | kind → real selector map, property → declaration map |
| `client/src/utils/noteDesignTokens.ts` | extend | `resolveNoteTypographyBase`, `applyDocumentLocks`, `colorTokenCssValue`; component variables honor locks |
| `client/src/utils/noteDesignCss.ts` | extend | emits the component selector block after the variables |
| `client/src/pages/AiNotesPage.tsx` | extend | merge-based preset apply, lock tab, disabled locked controls, contrast warnings, lock-respecting `patchTypography` |
| `server/src/services/ai/notes/designConstraints.ts` | new | authoritative constraint model, sanitizer, forbidden matcher |
| `server/src/services/ai/notes/designExecutor.ts` | new | internal executor: scope, atomicity, dry-run, idempotency, revision |
| `server/src/services/ai/notes/designGuard.ts` | new | hard-lock enforcement for the note-save path |
| `server/src/services/ai/notes/design.ts` | extend | sanitizes `constraints`; provenance grammar now covers border and eduBlocks; exports `isKnownTarget` |
| `server/src/routes/notes.ts` | extend | `PATCH /notes/:id` rejects a change to a locked design value (403) |
| `client/src/test/noteDesignPhase2.check.mts` | new | resolver, constraints, merge, contrast, selector checks |
| `server/src/test/designPhase2.test.mts` | new | constraints, forbidden styles, executor, guard |
| `client/package.json`, `server/package.json` | extend | `test:design` runs the Phase 1 and Phase 2 suites |
| `docs/ai/document-design-system/DESIGN-SYSTEM-SPEC.md` | update | Phase 2 evidence in §4.4, §6.2–§6.5, §10.2, §11.7, §12.1, §12.4, §13, §14, §15.3, §16.1 |
| `docs/ai/document-design-system/PHASE2-IMPLEMENTATION-REPORT.md` | new | this report |

## C. Phase 2 checklist

| ID | Task | Status |
| --- | --- | --- |
| P2-01 | Style resolver L0–L7 with structured metadata | done (L0/L2/L4/L5/L6/L7 live; L1/L3 gated by design, not persisted) |
| P2-02 | Three-domain constraints model + sanitizer | done |
| P2-03 | Constraint conflict handling, stable codes | done |
| P2-04 | Preset application as a safe merge + eduBlocks provenance | done |
| P2-05 | Internal design operation executor | done (module + note-save guard; no Luna exposure) |
| P2-06 | Idempotency and revision safety | done (process-local ledger; see H) |
| P2-07 | Contrast validation as warnings | done |
| P2-08 | Visible lock controls in the editor | done (new lock tab; contrast warnings) |
| P2-09 | Unified editor/print resolution + component selectors | done for 17 projected kinds; 16 kinds stored but not projected (see H) |

## D. Visible product changes

In the AI design studio (`/ai-notes` → استودیوی طراحی):

1. A new **قفل‌ها** tab. Each of the 12 document properties has a lock button. A locked property is disabled in the typography tab, dimmed, marked 🔒, and shows the reason. Unlocking keeps the value; it just frees it.
2. A component section: choose a kind, see its properties and the stored value, and lock or unlock any of them.
3. Choosing a preset now merges. A toast reports how many manual or locked values stayed (`… مقدار دستی یا قفل‌شده دست‌نخورده ماند`), and "بازنشانی به مقادیر این پریست" uses the same merge.
4. Low contrast is reported in the typography tab with the measured ratio and the threshold (`نسبت 3.1:۱ کمتر از 4.5:۱ است`).
5. A stored component style now reaches the document: a callout background, table border or quote colour changes the rendered preview and print, not only a variable.

## E. Test results

Latest run: 2026-12-13, in this working tree.

| Check | Command | Result |
| --- | --- | --- |
| Typecheck, client | `npm run typecheck -w client` | pass (exit 0) |
| Typecheck, server | `npm run typecheck -w server` | pass (exit 0) |
| Phase 1 + Phase 2 server suites | `npm run test:design -w server` | 43 / 43 pass, 9 suites, 0 fail (exit 0) |
| Phase 1 client checks | `npm run test:design -w client` | pass — "legacy CSS unchanged, precedence, tokens, components, injection-safe values" |
| Phase 2 client checks | (same command) | pass — "resolver, constraints, preset merge, contrast, selectors" |
| Production build | `npm run build` | pass (Vite, 14.05 s, exit 0) |
| Existing AI note suites | `npm run test:ainotes -w server` | see H.1 — environment failure, not a design-system failure |
| Lint | — | no lint script exists in this repository |

The new lock controls were checked by code and tests only. No browser session was used to look at them.

## F. Compatibility

- Legacy CSS is still byte-identical: the Phase 1 fixture test runs unchanged, and every new rule is emitted only when the note stores the field that produces it. A note without `components` gets no component selector.
- A note without `constraints` keeps saving through `PATCH /notes/:id` exactly as before; the guard returns `ok` before it reads anything else.
- The six presets are unchanged as data. Merge preserves a hand-authored value and still applies the rest.
- `resolveNoteTypography()` now applies document locks at the end. With no `constraints` the value is identical (the Phase 1 tests pass unchanged).
- `CURRENT_DOCUMENT_SCHEMA_VERSION` stays 1: `constraints` and the wider provenance grammar are optional additions.

## G. Security and data integrity

- **Trust boundary.** The executor never reads `grantedBy` from the payload as proof: an authorization must carry `grantedBy: 'user'`, must not be expired, and must list the exact `<scope>:<key>:<property>` target. A model-supplied author is ignored (`grantedBy: 'model'` test).
- **Scope.** Every change must appear in `scope.properties`; a document operation cannot target a component; a component operation cannot target another kind; element scope fails with `DESIGN_UNSUPPORTED_SCOPE`. A change outside the scope rejects the whole request.
- **Atomicity.** All changes are validated before the first write; the new design is built in memory and the input object is never mutated (asserted by reference).
- **Idempotency.** Same `operationId` + same payload returns the stored response and does not write a second time; a different payload is `DESIGN_IDEMPOTENCY_CONFLICT`.
- **Revision.** A stale `documentRevision` is `DESIGN_REVISION_CONFLICT`; a successful write advances the revision by one.
- **Hard locks.** Enforced in four places: the resolver (L0), the CSS/typography projection, the preset merge, the executor, and the note-save guard. The guard also blocks removing a lock and changing its value in the same request.
- **No arbitrary CSS.** Component values still pass `componentCssValue()`; `decoration` stays an identifier, and no stored string reaches the stylesheet unvalidated.

## H. Known issues

### H.1 API test suite

`npm run test:ainotes -w server` fails in this environment. All 12 tests of `ainotes.api.test.mts` report failure (1.5 s) while the other suites in the same command pass. The failure reproduces with the API file alone: the suite's `before` hook starts a `MongoMemoryReplSet`, and the run never finishes — no summary was written after five minutes, so the hook is stalling, not failing fast. The 12 tests fail because the app they need was never created, before any design code runs. This matches the Phase 1 report. The design modules touch no database code and the design suites are database-free, so this is an infrastructure failure of this machine, not a design-system regression. It was stopped after five minutes; run it where the in-memory replica set starts.

### H.2 Recorded gaps (not scope creep)

1. **Element ids.** L1/L3 are implemented and tested but no editor block carries a stable id, so the UI cannot create an element override and the sanitizer still drops `overrides` (Phase 3).
2. **Idempotency ledger.** Process-local and bounded. `designMeta` is still a Phase 3 shape, so a restart forgets it. The store is injectable, so a durable store needs no executor change.
3. **Component selector coverage.** 17 kinds are projected. The other 16 (`page`, `cover`, `chapter`, `pageHeader/Footer/Number`, `definition`, `important`, `warning`, `example`, `summary`, `exercise`, `takeaway`, `icon`, `shape`, `tree`) store styles but have no stable markup hook; `unprojectedKinds()` lists them and a test pins the split. `callout` maps to the shared `.edu-block` surface because the editor has no per-family class yet.
4. **Provenance for studio edits.** The design-studio controls write the payload directly, so their values are classified by preset comparison, not by a provenance entry. The executor and the merge do write entries.
5. **Executor is not on the AI path.** It is a module plus the note-save guard. No route calls it yet; Luna gets it in Phase 6 by contract.
6. **`overridePolicy: 'locked'`.** Stored and validated, but it does not block *all* manual changes — the spec defines it as "no override below document tokens", which the locks already enforce. A wider reading needs a contract decision.
7. **No lint script** in the repository, so lint is reported as not applicable.

## I. Phase 3 readiness

Phase 2 gives Phase 3 what it needs: a resolver that already has the L1/L3 slots (`resolveDesignProperty` accepts an element id, an override map and an authorizer), a stable `overrides` shape frozen in §9, the constraint model that element overrides must respect, and a projection point that can accept an element-scoped selector.

Prerequisites for Phase 3:

1. Stable `elementId` on every block (P3-01) and a migration for existing notes.
2. The sanitizer must start accepting `overrides` and `designMeta` (both are currently dropped), which also moves the idempotency ledger out of process memory.
3. Element overrides must write `provenance` targets (`element:<id>.<property>`), a grammar addition.
4. The element layer must be switched on in the UI only after (1)–(3), and the CSS projection needs a per-element selector or attribute contract.

No existing contract has to change to start that work.
