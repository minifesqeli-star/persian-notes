/* ════════════════════════════════════════════════════════════════════════
   DESIGN LOCKS — helpers for the manual lock panel.

   A lock is user data stored in `noteDesign.constraints`. Only this panel
   writes it; the resolver and the server guard read it. Locking captures the
   value the resolver currently returns, so enabling a lock never changes how
   the document looks.
   ════════════════════════════════════════════════════════════════════════ */

import type { ConstraintValue, DesignConstraints, NoteDesign } from '../types';
import { COMPONENT_BY_KIND, PROPERTY_BY_NAME } from '../theme/designCatalog';
import { resolveDesignProperty } from './designResolver';

/** the properties the manual panel can lock at document level */
export const DOCUMENT_LOCK_PROPERTIES = [
  'textColor',
  'backgroundColor',
  'borderColor',
  'fontFamily',
  'fontSize',
  'fontWeight',
  'lineHeight',
  'borderWidth',
  'radius',
  'padding',
  'opacity',
  'alignment',
] as const;

export type DocumentLockProperty = (typeof DOCUMENT_LOCK_PROPERTIES)[number];

const LABELS: Record<string, string> = {
  textColor: 'رنگ متن',
  backgroundColor: 'پس‌زمینه',
  borderColor: 'رنگ حاشیه',
  fontFamily: 'قلم',
  fontSize: 'اندازهٔ قلم',
  fontWeight: 'وزن قلم',
  lineHeight: 'ارتفاع خط',
  borderWidth: 'ضخامت حاشیه',
  radius: 'گردی گوشه',
  padding: 'فاصلهٔ داخلی',
  opacity: 'شفافیت',
  alignment: 'تراز',
};

export function lockLabel(property: string): string {
  return LABELS[property] ?? property;
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function constraintsOf(design: NoteDesign): DesignConstraints {
  return design.constraints ? clone(design.constraints) : { version: 1 };
}

function cleanup(constraints: DesignConstraints): DesignConstraints | undefined {
  delete (constraints as unknown as Record<string, unknown>).elements;
  const hasDocument = constraints.lockedProperties && Object.keys(constraints.lockedProperties).length;
  const hasComponents = constraints.components && Object.keys(constraints.components).length;
  const hasForbidden = constraints.forbiddenStyles && constraints.forbiddenStyles.length;
  if (!hasDocument && !hasComponents && !hasForbidden && !constraints.overridePolicy) return undefined;
  return constraints;
}

/** the value a new document lock should hold */
export function documentLockValue(design: NoteDesign | null | undefined, property: string): string | number | undefined {
  const resolution = resolveDesignProperty({ design, scope: { kind: 'document' }, property });
  return resolution.value;
}

export function componentLockValue(
  design: NoteDesign | null | undefined,
  component: string,
  property: string,
): string | number | undefined {
  const resolution = resolveDesignProperty({ design, scope: { kind: 'component', component }, property });
  return resolution.value;
}

export function isDocumentLocked(design: NoteDesign | null | undefined, property: string): boolean {
  return Boolean(design?.constraints?.lockedProperties?.[property]);
}

export function documentLockRecord(
  design: NoteDesign | null | undefined,
  property: string,
): ConstraintValue | undefined {
  return design?.constraints?.lockedProperties?.[property];
}

export function isComponentLocked(
  design: NoteDesign | null | undefined,
  component: string,
  property: string,
): boolean {
  return Boolean(design?.constraints?.components?.[component]?.lockedProperties?.[property]);
}

/** set or remove a document-level lock (returns a new design) */
export function setDocumentLock(
  design: NoteDesign | null | undefined,
  property: string,
  locked: boolean,
  value?: string | number,
): NoteDesign {
  const spec = PROPERTY_BY_NAME[property];
  const base = clone(design ?? {});
  if (!spec) return base;
  const constraints = constraintsOf(base);
  if (locked) {
    const lockValue = value ?? documentLockValue(base, property);
    if (lockValue === undefined) return base;
    constraints.lockedProperties = {
      ...(constraints.lockedProperties ?? {}),
      [spec.name]: {
        value: lockValue,
        scope: 'document',
        setBy: 'user',
        updatedAt: new Date().toISOString(),
      },
    };
  } else if (constraints.lockedProperties) {
    delete constraints.lockedProperties[spec.name];
    if (!Object.keys(constraints.lockedProperties).length) delete constraints.lockedProperties;
  }
  const cleaned = cleanup(constraints);
  if (cleaned) base.constraints = cleaned;
  else delete base.constraints;
  return base;
}

/** set or remove a component-level lock (returns a new design) */
export function setComponentLock(
  design: NoteDesign | null | undefined,
  component: string,
  property: string,
  locked: boolean,
  value?: string | number,
): NoteDesign {
  const spec = PROPERTY_BY_NAME[property];
  const definition = COMPONENT_BY_KIND[component];
  const base = clone(design ?? {});
  if (!spec || !definition || !definition.properties.includes(spec.key)) return base;
  const constraints = constraintsOf(base);
  const components = { ...(constraints.components ?? {}) };
  const entry = { ...(components[component] ?? {}) };
  const locks = { ...(entry.lockedProperties ?? {}) };
  if (locked) {
    const lockValue = value ?? componentLockValue(base, component, property);
    if (lockValue === undefined) return base;
    locks[spec.name] = {
      value: lockValue,
      scope: 'component',
      setBy: 'user',
      updatedAt: new Date().toISOString(),
    };
  } else {
    delete locks[spec.name];
  }
  if (Object.keys(locks).length) entry.lockedProperties = locks;
  else delete entry.lockedProperties;
  if (entry.lockedProperties || entry.forbiddenStyles?.length) components[component] = entry;
  else delete components[component];
  if (Object.keys(components).length) constraints.components = components;
  else delete constraints.components;
  const cleaned = cleanup(constraints);
  if (cleaned) base.constraints = cleaned;
  else delete base.constraints;
  return base;
}

/** set the override policy (returns a new design) */
export function setOverridePolicy(design: NoteDesign | null | undefined, policy: 'locked' | 'manual-only' | 'open'): NoteDesign {
  const base = clone(design ?? {});
  const constraints = constraintsOf(base);
  constraints.overridePolicy = policy;
  const cleaned = cleanup(constraints);
  if (cleaned) base.constraints = cleaned;
  else delete base.constraints;
  return base;
}
