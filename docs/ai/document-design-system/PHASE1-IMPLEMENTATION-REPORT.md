# PHASE 1 — IMPLEMENTATION REPORT

**Spec:** `DESIGN-SYSTEM-SPEC.md` v3.1 — Finalized Implementation Specification\
**Scope:** Phase 1 (NoteDesign foundation) only. Phases 2–6 are not implemented.\
**Status:** implemented and tested in this repository.

---

## 1. Specification changes (v3.0 → v3.1)

| Defect | Fix | Section | Status |
| --- | --- | --- | --- |
| Scope was defined but not bound to the write tools | `scope: DesignOperationScope` is a required member of `OperationContext`; every change is compared to it before any mutation; missing/outside → `DESIGN_SCOPE_VIOLATION` | §11.2, §11.3 | done |
| Component override model had no provenance | Flat `components[kind]` values + bounded `provenance` side map of validated target paths | §4.5, §4.6, §9 | done |
| `hasManualOverride()` had no reliable source | `designValueSource()`: provenance → absent → equals preset → manual; deterministic and backward compatible | §10.2 | done |
| `nearestAllowed()` had no algorithm | removed; a forbidden candidate is rejected, the resolved value is the next allowed layer, and the fallback is reported | §6.3 | done |
| Authorization could be shaped by the model | server-session authorization bound to operation, document, revision, scope and targets; replay and expiry rules | §11.4 | done |
| Element identity covered blocks only | identity table for blocks, marks, table parts, floating objects and pages; scope rules per target type | §8 | done |
| `allowOverrides` semantics were open | replaced by `overridePolicy` (`locked` / `manual-only` / `open`); a hard lock always wins | §6.4 | done |
| Phase 1 dependencies were wrong | catalog is P1-02, sanitizer P1-03, resolver P1-04, projection P1-05, regression P1-06 | §15.2 | done |
| Hex regex rejected no valid length | one pattern for 3/4/6/8 digits, 5 and 7 rejected, shared by server, client and the AI document validator | §5.4 | done |
| Tool contract contradicted itself | one contract for scope, atomicity, partial failure, `blockedChanges`, dryRun, revision, idempotency and dynamic exposure; `allowConstraintEdit` deleted | §11 | done |

No capability is reported as `Existing` without code and a test (§14). `Partial`, `Missing` and `Proposed` entries are unchanged where Phase 1 does not touch them.

## 2. Implementation changes

| File | Type | Purpose | Task |
| --- | --- | --- | --- |
| `client/src/types/index.ts` | extend | `designVersion`, `colors`, `typographyExtra`, `components`, `provenance` types (all optional) | P1-01 |
| `server/src/services/ai/notes/designCatalog.ts` | new | authoritative catalog: 33 kinds, 21 properties, variants, limits, fingerprint | P1-02 |
| `client/src/theme/designCatalog.ts` | new | editor mirror of the catalog + fingerprint | P1-02 |
| `server/src/services/ai/notes/design.ts` | extend | bounded sanitizer for every new field, provenance validation, `sanitizeNoteDesignWithReport()`, `designValueSource()`, 4-digit hex | P1-03 |
| `server/src/services/ai/notes/validateDoc.ts` | fix | same hex rule in the AI document colour validator | P1-03 |
| `client/src/utils/noteDesignTokens.ts` | new | deterministic resolver: colour tokens, typographyExtra precedence, component CSS values/variables | P1-04 |
| `client/src/utils/noteDesignCss.ts` | extend | new rules only when a new field exists; component variables; semantic token variables; unchanged legacy output | P1-05 |
| `client/src/test/fixtures/noteDesignCss.baseline.json` | new | pre-v3.1 CSS for 4 designs × editor/print | P1-06 |
| `client/src/test/noteDesignPhase1.check.mts` | new | regression, precedence, tokens, component projection, injection safety, catalog invariants | P1-06 |
| `server/src/test/designPhase1.test.mts` | new | hex lengths, sanitizer bounds/issues, catalog + mirror equality, provenance classification | P1-03, P1-06 |
| `server/package.json`, `client/package.json` | extend | `test:design` scripts | P1-06 |
| `docs/ai/document-design-system/DESIGN-SYSTEM-SPEC.md` | new | v3.1 specification | — |
| `docs/ai/document-design-system/DESIGN-SYSTEM-AUDIT.md` | new | the supplied audit, now at the path the spec cites | — |

## 3. Phase 1 checklist

| ID | Task | Status |
| --- | --- | --- |
| P1-01 | Types for the new fields and provenance | done |
| P1-02 | Component catalog (server registry + client mirror + fingerprint test) | done |
| P1-03 | Bounded sanitizer for colours, numbers, enums, catalog, typography tokens, component styles, provenance, legacy data | done |
| P1-04 | Typography mapping with the exact v3.1 precedence | done |
| P1-05 | CSS projection of tokens, extras and component styles | done (components as variables; level rules only when the level exists) |
| P1-06 | Regression and compatibility tests | done |

## 4. Test results

| Check | Command | Result |
| --- | --- | --- |
| Typecheck (server + client) | `npm run typecheck` | pass |
| Phase 1 server tests | `npm run test:design -w server` | 17/17 pass |
| Phase 1 client checks | `npm run test:design -w client` | pass |
| Existing design/AI layout suite | `tsx --test src/test/ainotes.layout.test.mts` | 17/17 pass |
| Existing AI API suite (`ainotes.api.test.mts`) | `npm run test:ainotes -w server` | fails in this environment — see §6.1 |
| Client build | `npm run build` | pass (Vite, 12.3 s) |
| Lint | — | no lint script exists in this repository |

## 5. Backward compatibility

- Every new field is optional. A legacy payload is sanitized exactly as before; the test asserts the result has only `preset`, `border`, `eduBlocks`, `typography`.
- The client generator is compared byte for byte against a fixture captured **before** any v3.1 edit, for 4 designs (none, empty, border-only, full legacy typography) in both editor and print scopes. All 8 comparisons pass.
- `typography` still wins over preset, and an absent `typographyExtra` value falls through to `typography`, so existing notes keep their look.
- New CSS is emitted only when a new field exists: component variables (`--pn-c-*`), semantic tokens (`--pn-color-*`), and extra declarations. A legacy note gets none of them.
- The six presets still write the same `NoteDesign`; the new fields are untouched by them.
- `CURRENT_DOCUMENT_SCHEMA_VERSION` stays 1: the stored shape only gained optional keys.

## 6. Known issues and blockers

### 6.1 Test-environment blocker (not a design-system defect)

`ainotes.api.test.mts` starts a `MongoMemoryReplSet` in its `before` hook. In this environment that hook times out, so `app` stays `null` and all 12 API tests fail with `TypeError: Cannot read properties of null (reading 'port')` (supertest). The failure happens before any design code runs, and the design modules touch no database code. The pure suites (`ainotes.layout`, `designPhase1`) pass unchanged. Re-run the API suite on a machine where the in-memory replica set starts; it is not blocked by Phase 1.

1. Component styles are stored and projected as CSS custom properties, but no selector consumes them yet. That is Phase 2 work (resolved rules). A stored component style therefore has no visible effect today — by design, and stated in §17.1.
2. `eduBlocks` values have no provenance target in v3.1. The preset merge in Phase 2 must extend the target grammar (recommended) or treat all `eduBlocks` values as manual.
3. `designValueSource()` is the classification primitive for Phase 2; nothing in Phase 1 writes the provenance map yet (no design write path exists in Phase 1).
4. There is no lint or formatter script in the repository, so “lint” is reported as not applicable rather than as passing.
5. The specification was written fresh at the requested path because `docs/ai/document-design-system/` did not exist in the repository.

## 7. Next phase readiness

Phase 1 gives Phase 2 everything it needs for resolution and merging:

- the data shape (`colors`, `typographyExtra`, `components`, `provenance`),
- the catalog as the single source of kinds, properties, variants and limits,
- a bounded sanitizer that cannot be used to store arbitrary CSS,
- a deterministic `designValueSource()` for “manual vs preset vs default”,
- a CSS projection point (`noteDesignCss`) and a resolver (`noteDesignTokens`) to extend.

Phase 2 can start. It must add: `constraints` (three domains), `resolveStyle()` L0–L7 on top of the L5–L7 resolver, forbidden-style rejection, merge-based `applyPreset`, contrast warnings and the internal executor.
