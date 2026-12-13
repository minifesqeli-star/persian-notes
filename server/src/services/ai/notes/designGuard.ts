/* ════════════════════════════════════════════════════════════════════════
   DESIGN GUARD — hard-lock enforcement for the normal note-save path.

   A client can submit any payload through `PATCH /notes/:id`. This guard
   compares the stored design with the incoming one and refuses a change that
   would move a locked value. The server therefore enforces the lock even if
   the editor UI never sent a lock update.

   Two cases are blocked explicitly:
     1. changing the value of an existing lock;
     2. removing a lock and changing the underlying value in the same save.
   Removing a lock without changing the value is allowed (a plain unlock).
   ════════════════════════════════════════════════════════════════════════ */

import {
  componentValue,
  documentValue,
  type DesignConstraintsLike,
} from './designConstraints.js';

export interface GuardBlock {
  property: string;
  scope: 'document' | 'component';
  component?: string;
  reason: 'LOCK_VALUE_CHANGED' | 'LOCKED_VALUE_CHANGED' | 'UNLOCK_AND_CHANGE' | 'DESIGN_REMOVED';
}

export interface GuardResult {
  ok: boolean;
  blocked: GuardBlock[];
}

interface DesignLike {
  constraints?: DesignConstraintsLike;
  [key: string]: unknown;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function asDesign(value: unknown): DesignLike | null {
  return isRecord(value) ? (value as DesignLike) : null;
}

function locksOf(design: DesignLike | null): DesignConstraintsLike | null {
  if (!design || !isRecord(design.constraints)) return null;
  return design.constraints;
}

/**
 * `previous` = the design already stored on the note.
 * `next`     = the design in the incoming payload (already sanitized).
 */
export function guardLockedDesignChange(previous: unknown, next: unknown): GuardResult {
  const before = asDesign(previous);
  const after = asDesign(next);
  const beforeConstraints = locksOf(before);
  if (!beforeConstraints) return { ok: true, blocked: [] };

  const blocked: GuardBlock[] = [];
  const afterConstraints = locksOf(after);

  const documentLocks = beforeConstraints.lockedProperties ?? {};
  for (const [property, lock] of Object.entries(documentLocks)) {
    if (!after) {
      blocked.push({ property, scope: 'document', reason: 'DESIGN_REMOVED' });
      continue;
    }
    const nextLock = afterConstraints?.lockedProperties?.[property];
    if (!nextLock) {
      /* unlock only — allowed if the visible value does not move */
      if (documentValue(before, property) !== documentValue(after, property)) {
        blocked.push({ property, scope: 'document', reason: 'UNLOCK_AND_CHANGE' });
      }
      continue;
    }
    if (nextLock.value !== lock.value) {
      blocked.push({ property, scope: 'document', reason: 'LOCK_VALUE_CHANGED' });
      continue;
    }
    const nextValue = documentValue(after, property);
    if (nextValue !== undefined && nextValue !== lock.value) {
      blocked.push({ property, scope: 'document', reason: 'LOCKED_VALUE_CHANGED' });
    }
  }

  const beforeComponents = beforeConstraints.components ?? {};
  for (const [component, entry] of Object.entries(beforeComponents)) {
    for (const [property, lock] of Object.entries(entry.lockedProperties ?? {})) {
      if (!after) {
        blocked.push({ property, scope: 'component', component, reason: 'DESIGN_REMOVED' });
        continue;
      }
      const nextLock = afterConstraints?.components?.[component]?.lockedProperties?.[property];
      if (!nextLock) {
        if (componentValue(before, component, property) !== componentValue(after, component, property)) {
          blocked.push({ property, scope: 'component', component, reason: 'UNLOCK_AND_CHANGE' });
        }
        continue;
      }
      if (nextLock.value !== lock.value) {
        blocked.push({ property, scope: 'component', component, reason: 'LOCK_VALUE_CHANGED' });
        continue;
      }
      const nextValue = componentValue(after, component, property);
      if (nextValue !== undefined && nextValue !== lock.value) {
        blocked.push({ property, scope: 'component', component, reason: 'LOCKED_VALUE_CHANGED' });
      }
    }
  }

  return { ok: blocked.length === 0, blocked };
}
