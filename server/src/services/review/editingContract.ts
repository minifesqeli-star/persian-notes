/* ═══════════════════════════════════════════════════════════════════════
   § Hybrid editing contract — explicit mode over the typed operation union.

   The operation set in operations.ts already IS the edit language:
     · selection mode → text.replace / text.insert / text.delete /
                        mark.add / mark.remove (path + quote + occurrence)
     · block mode     → node.setAttrs (path + expected block attributes)

   This module only names the mode and ties it to the operation, so a caller
   cannot label a quote-anchored edit as block-level (or vice versa) and so
   the API can require revision-aware fields for the NEW contract while the
   legacy proposal path keeps working unchanged.
   ═══════════════════════════════════════════════════════════════════════ */
import { z } from 'zod';
import type { ProposalOperation } from './operations.js';

export const EDIT_MODES = ['selection', 'block'] as const;
export type EditMode = (typeof EDIT_MODES)[number];

export const editModeSchema = z.enum(EDIT_MODES);

/** the operation family determines the mode — never a client-only claim */
export function operationEditMode(op: ProposalOperation): EditMode {
  return op.kind === 'node.setAttrs' ? 'block' : 'selection';
}

export function editModeMatchesOperation(mode: EditMode, op: ProposalOperation): boolean {
  return mode === operationEditMode(op);
}

/** Parsed operation + its mode, for the service boundary. */
export interface ParsedEditOperation {
  operation: ProposalOperation;
  editMode: EditMode;
}

export function resolveEditOperation(
  operation: ProposalOperation,
  requestedMode?: EditMode
): ParsedEditOperation {
  const derived = operationEditMode(operation);
  if (requestedMode !== undefined && requestedMode !== derived) {
    throw new Error('edit-mode-mismatch');
  }
  return { operation, editMode: derived };
}

/** New revision-aware proposal requests set contractVersion=1 and MUST carry
 *  baseRevision. Requests without it are the legacy compatibility path. */
export const CONTRACT_VERSION = 1 as const;

export interface RevisionAwareProposalInput {
  contractVersion: typeof CONTRACT_VERSION;
  baseRevision: number;
}
