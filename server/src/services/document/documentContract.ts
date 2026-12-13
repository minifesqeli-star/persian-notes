/* ═══════════════════════════════════════════════════════════════════════
   § Document contract — schema version + structural validation in one place.

   The structural check is the EXISTING collab validator (`validateNoteDocument`)
   so M3 does not introduce a second TipTap document format or a parallel
   schema system. This module only adds the version dimension around it.

   Outcomes are deliberately distinct:
     · legacy v0          — readable/editable, no migration required
     · current version    — validated normally
     · unsupported future — rejected (never silently treated as current)
     · malformed version  — rejected
     · malformed document — rejected with the underlying shape reason
   ═══════════════════════════════════════════════════════════════════════ */
import { validateNoteDocument } from '../../collab/validateDoc.js';
import {
  classifyDocumentSchemaVersion,
  resolveDocumentSchemaVersion,
} from './schemaVersion.js';

export type DocumentContractErrorCode =
  | 'unsupported_schema_version'
  | 'malformed_schema_version'
  | 'malformed_document';

export type DocumentValidation =
  | { ok: true; schemaVersion: number; legacy: boolean }
  | { ok: false; code: DocumentContractErrorCode; reason: string; schemaVersion?: number };

export function validateDocument(schemaVersion: unknown, content: unknown): DocumentValidation {
  const state = classifyDocumentSchemaVersion(schemaVersion);
  if (state.kind === 'unsupported') {
    return {
      ok: false,
      code: 'unsupported_schema_version',
      reason: `unsupported-schema-version:${state.version}`,
      schemaVersion: state.version,
    };
  }
  if (state.kind === 'malformed') {
    return { ok: false, code: 'malformed_schema_version', reason: 'malformed-schema-version' };
  }
  const structural = validateNoteDocument(content);
  if (!structural.ok) {
    return {
      ok: false,
      code: 'malformed_document',
      reason: structural.reason,
      schemaVersion: state.version,
    };
  }
  return { ok: true, schemaVersion: state.version, legacy: state.kind === 'legacy' };
}

/** document version of a persisted note (missing field = v0) */
export function documentSchemaVersionOf(note: { schemaVersion?: unknown }): number {
  return resolveDocumentSchemaVersion(note.schemaVersion);
}

/** HTTP status used by route/service boundaries: future schemas are a
 *  compatibility problem (422); malformed payloads are a bad request (400). */
export function documentValidationStatus(code: DocumentContractErrorCode): number {
  return code === 'unsupported_schema_version' ? 422 : 400;
}

export function documentValidationMessage(code: DocumentContractErrorCode): string {
  switch (code) {
    case 'unsupported_schema_version':
      return 'نسخهٔ ساختار این سند از نسخهٔ پشتیبانی‌شدهٔ فعلی جدیدتر است؛ برای جلوگیری از آسیب به سند، ویرایش متوقف شد.';
    case 'malformed_schema_version':
      return 'نسخهٔ ساختار سند نامعتبر است.';
    default:
      return 'ساختار سند معتبر نیست.';
  }
}
