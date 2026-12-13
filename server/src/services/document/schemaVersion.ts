/* ═══════════════════════════════════════════════════════════════════════
   § Document schema version — ONE source of truth.

   The document schema version describes the SHAPE of the persisted TipTap
   JSON. It is deliberately independent from:
     · Note.revision      — monotonic write counter (optimistic concurrency)
     · Version snapshots  — content history entries (rollback)
     · roomGeneration     — collaborative persistence generation

   Legacy documents created before schema versioning have NO field and are
   interpreted as v0. A document explicitly carrying 0 is also v0. New
   documents are stamped with CURRENT_DOCUMENT_SCHEMA_VERSION exactly once
   (Note model pre-validate), never on ordinary content edits.
   ═══════════════════════════════════════════════════════════════════════ */

export const CURRENT_DOCUMENT_SCHEMA_VERSION = 1 as const;
export const LEGACY_DOCUMENT_SCHEMA_VERSION = 0 as const;

export type DocumentSchemaVersion =
  | typeof LEGACY_DOCUMENT_SCHEMA_VERSION
  | typeof CURRENT_DOCUMENT_SCHEMA_VERSION;

export type SchemaVersionClassification =
  | { kind: 'legacy'; version: 0 }
  | { kind: 'current'; version: 1 }
  | { kind: 'unsupported'; version: number }
  | { kind: 'malformed'; version: -1 };

/** missing/null ⇒ 0 (legacy). Non-numeric values return NaN so callers can
 *  distinguish “absent” from “corrupt” without treating either as current. */
export function resolveDocumentSchemaVersion(value: unknown): number {
  if (value === undefined || value === null) return LEGACY_DOCUMENT_SCHEMA_VERSION;
  if (typeof value !== 'number') return Number.NaN;
  return value;
}

export function classifyDocumentSchemaVersion(value: unknown): SchemaVersionClassification {
  if (value === undefined || value === null) return { kind: 'legacy', version: 0 };
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return { kind: 'malformed', version: -1 };
  }
  if (value === LEGACY_DOCUMENT_SCHEMA_VERSION) return { kind: 'legacy', version: 0 };
  if (value === CURRENT_DOCUMENT_SCHEMA_VERSION) return { kind: 'current', version: 1 };
  return { kind: 'unsupported', version: value };
}

export function isSupportedDocumentSchemaVersion(value: unknown): boolean {
  const state = classifyDocumentSchemaVersion(value);
  return state.kind === 'legacy' || state.kind === 'current';
}
