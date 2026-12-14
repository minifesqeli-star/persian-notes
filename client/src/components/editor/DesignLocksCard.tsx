import { Dropdown } from '@/components/Dropdown';
/* ════════════════════════════════════════════════════════════════════════
   DESIGN LOCKS CARD — the manual panel that creates and removes hard locks.

   Locks are user data (`noteDesign.constraints`). A locked property is
   disabled in the element card and enforced again on the server, so a
   payload that tries to change it is rejected rather than silently applied.
   ════════════════════════════════════════════════════════════════════════ */

import { useMemo, useState } from 'react';
import type { NoteDesign } from '@/types';
import { COMPONENTS, COMPONENT_BY_KIND, PROPERTY_BY_NAME, isPropertySupported } from '@/theme/designCatalog';
import {
  DOCUMENT_LOCK_PROPERTIES,
  componentLockValue,
  documentLockValue,
  isComponentLocked,
  isDocumentLocked,
  lockLabel,
  setComponentLock,
  setDocumentLock,
  setOverridePolicy,
} from '@/utils/designLocks';
import { overridePolicyOf } from '@/utils/designConstraints';

interface Props {
  noteDesign: NoteDesign | null;
  onChange: (design: NoteDesign) => void;
  readOnly?: boolean;
}

const POLICY_OPTIONS = [
  { id: 'locked', label: 'فقط کاربر' },
  { id: 'manual-only', label: 'حفظ مقدار دستی' },
  { id: 'open', label: 'آزاد برای تم' },
] as const;

export function DesignLocksCard({ noteDesign, onChange, readOnly }: Props) {
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState('heading');
  const definition = COMPONENT_BY_KIND[kind];
  const policy = overridePolicyOf(noteDesign);

  const componentProperties = useMemo(
    () =>
      definition
        ? Object.values(PROPERTY_BY_NAME)
            .filter((spec) => isPropertySupported(kind, spec.name))
            .map((spec) => spec.name)
        : [],
    [definition, kind],
  );

  return (
    <div className="rounded-xl border border-ink-200/70 bg-surface-2/60 p-2.5 dark:border-ink-700 dark:bg-surface-2/40" aria-label="قفل‌های طراحی">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="flex w-full items-center justify-between gap-2 text-[0.6875rem] font-bold text-ink-700 dark:text-ink-200"
      >
        <span>قفل‌های طراحی</span>
        <span className="text-[0.6rem] font-medium text-ink-400">{open ? 'بستن' : 'باز کردن'}</span>
      </button>

      {open && (
        <div className="mt-2 space-y-2.5">
          <p className="text-[0.6rem] leading-4 text-ink-400 dark:text-ink-500">
            هر قفل مقدار فعلی را ثابت می‌کند. سرور هم همان قفل را بررسی می‌کند.
          </p>

          <label className="flex items-center justify-between gap-2 text-[0.65rem] text-ink-600 dark:text-ink-300">
            <span>سیاست بازنویسی</span>
            <Dropdown
              value={policy}
              disabled={readOnly}
              onChange={(e) => onChange(setOverridePolicy(noteDesign, e.target.value as typeof POLICY_OPTIONS[number]['id']))}
              className="h-6 rounded border border-ink-200 bg-surface-1 px-1 text-[0.65rem] text-ink-700 disabled:opacity-50 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-200"
            >
              {POLICY_OPTIONS.map((option) => (
                <option key={option.id} value={option.id}>{option.label}</option>
              ))}
            </Dropdown>
          </label>

          <div>
            <div className="mb-1 text-[0.62rem] font-semibold text-ink-400">سطح سند</div>
            <div className="grid grid-cols-2 gap-1">
              {DOCUMENT_LOCK_PROPERTIES.map((property) => {
                const locked = isDocumentLocked(noteDesign, property);
                const value = locked
                  ? noteDesign?.constraints?.lockedProperties?.[property]?.value
                  : documentLockValue(noteDesign, property);
                return (
                  <button
                    key={property}
                    type="button"
                    disabled={readOnly}
                    aria-pressed={locked}
                    onClick={() => onChange(setDocumentLock(noteDesign, property, !locked))}
                    title={locked ? 'برداشتن قفل' : 'قفل کردن با مقدار فعلی'}
                    className={`flex min-w-0 items-center justify-between gap-1 rounded-md border px-1.5 py-1 text-[0.6rem] transition-colors ${
                      locked
                        ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300'
                        : 'border-ink-200/70 bg-surface-1 text-ink-600 hover:border-accent-400 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-300'
                    } disabled:opacity-50`}
                  >
                    <span className="truncate">{lockLabel(property)}</span>
                    <span className="shrink-0 font-mono text-[0.55rem] opacity-70">
                      {locked ? `🔒 ${String(value ?? '')}` : 'قفل'}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between gap-1">
              <span className="text-[0.62rem] font-semibold text-ink-400">سطح کامپوننت</span>
              <Dropdown
                value={kind}
                disabled={readOnly}
                onChange={(e) => setKind(e.target.value)}
                className="h-6 rounded border border-ink-200 bg-surface-1 px-1 text-[0.62rem] text-ink-700 disabled:opacity-50 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-200"
              >
                {COMPONENTS.filter((c) => c.renderable).map((c) => (
                  <option key={c.kind} value={c.kind}>{c.label}</option>
                ))}
              </Dropdown>
            </div>
            {definition && componentProperties.length > 0 ? (
              <div className="grid grid-cols-2 gap-1">
                {componentProperties.map((property) => {
                  const locked = isComponentLocked(noteDesign, kind, property);
                  const value = locked
                    ? noteDesign?.constraints?.components?.[kind]?.lockedProperties?.[property]?.value
                    : componentLockValue(noteDesign, kind, property);
                  return (
                    <button
                      key={property}
                      type="button"
                      disabled={readOnly}
                      aria-pressed={locked}
                      onClick={() => onChange(setComponentLock(noteDesign, kind, property, !locked))}
                      title={locked ? 'برداشتن قفل' : 'قفل کردن با مقدار فعلی'}
                      className={`flex min-w-0 items-center justify-between gap-1 rounded-md border px-1.5 py-1 text-[0.6rem] transition-colors ${
                        locked
                          ? 'border-red-300 bg-red-50 text-red-700 dark:border-red-500/40 dark:bg-red-500/10 dark:text-red-300'
                          : 'border-ink-200/70 bg-surface-1 text-ink-600 hover:border-accent-400 dark:border-ink-700 dark:bg-surface-2 dark:text-ink-300'
                      } disabled:opacity-50`}
                    >
                      <span className="truncate">{lockLabel(property)}</span>
                      <span className="shrink-0 font-mono text-[0.55rem] opacity-70">
                        {locked ? '🔒' : 'قفل'}
                      </span>
                    </button>
                  );
                })}
              </div>
            ) : (
              <p className="text-[0.6rem] text-ink-400">این کامپوننت property قابل قفل ندارد.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
