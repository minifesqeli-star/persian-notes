/* ════════════════════════════════════════════════════════════════════════
   DESIGN EXECUTOR — the internal, server-authoritative transaction for a
   design operation.

   It is NOT exposed to Luna (Phase 6). It exists so the note-save guard and
   future AI writers share one contract: schema → scope → constraint →
   authorization → revision → idempotency → atomic write.

   The store is injected. The production store is `mongoDesignStore`
   (designStore.ts); tests use an in-memory store with the same interface.

   Idempotency is durable because `appliedOperations` is stored inside
   `noteDesign.designMeta`, i.e. in the note itself. A process restart does
   not forget a completed operation.
   ════════════════════════════════════════════════════════════════════════ */

import {
  COMPONENT_BY_KIND,
  ELEMENT_ID_PATTERN,
  ELEMENT_OVERRIDE_LIMITS,
  PROPERTY_BY_NAME,
  isPropertySupported,
} from './designCatalog.js';
import { propertyValueIn } from './designElements.js';
import { effectiveConstraint, matchForbiddenStyle, mayOverride, type DesignConstraintsLike } from './designConstraints.js';

export type DesignErrorCode =
  | 'DESIGN_INVALID_PAYLOAD'
  | 'DESIGN_PROPERTY_NOT_APPLICABLE'
  | 'DESIGN_UNKNOWN_COMPONENT'
  | 'DESIGN_VALUE_OUT_OF_RANGE'
  | 'DESIGN_UNAUTHORIZED_CHANGE'
  | 'DESIGN_SCOPE_VIOLATION'
  | 'DESIGN_REVISION_CONFLICT'
  | 'DESIGN_IDEMPOTENCY_CONFLICT'
  | 'DESIGN_UNSUPPORTED_SCOPE'
  | 'DESIGN_EXECUTION_FAILED';

export type DesignTarget =
  | { kind: 'document' }
  | { kind: 'component'; component: string }
  | { kind: 'element'; component: string; elementId: string };

export interface DesignChange {
  target: DesignTarget;
  property: string;
  value: string | number | null;
}

export interface DesignOperationScope {
  kind: 'document' | 'component' | 'element';
  components?: string[];
  elementIds?: string[];
  properties: string[];
}

export interface DesignAuthorization {
  scope: 'operation' | 'property-set';
  targets: string[];
  grantedBy: 'user';
  grantedAt: string;
  expiresAt?: string;
}

export interface OperationContext {
  operationId: string;
  documentRevision: number;
  /** the declared range of the operation — every change must be inside it */
  scope: DesignOperationScope;
  authorization?: DesignAuthorization | null;
  /** `manual` is the user's own save; `ai`/`theme` are machine writers */
  source?: 'manual' | 'ai' | 'theme';
  dryRun?: boolean;
}

export interface BlockedChange {
  target: DesignTarget;
  property: string;
  reason: string;
  code: DesignErrorCode;
}

export interface OperationWarning {
  code: string;
  message: string;
}

export interface OperationError {
  code: DesignErrorCode;
  message: string;
}

export interface DesignOperationResult {
  ok: boolean;
  operationId: string;
  documentRevision: number;
  changedProperties: string[];
  blockedChanges: BlockedChange[];
  warnings: OperationWarning[];
  errors: OperationError[];
  design?: Record<string, unknown>;
  dryRun?: boolean;
}

export interface DesignStore {
  load(id: string): Promise<{ design: Record<string, unknown> | null; revision: number } | null>;
  commit(
    id: string,
    design: Record<string, unknown>,
    expectedRevision: number,
  ): Promise<{ ok: true; revision: number } | { ok: false; code: DesignErrorCode }>;
}

const DOCUMENT_PROPERTIES = new Set([
  'textColor', 'backgroundColor', 'borderColor', 'fontFamily', 'fontSize',
  'fontWeight', 'lineHeight', 'borderWidth', 'radius', 'padding',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(',')}]`;
  if (isRecord(value)) {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** stable payload identity — the same operation body gives the same hash */
export function payloadHashOf(context: OperationContext, changes: DesignChange[]): string {
  const shape = stableStringify({ scope: context.scope, changes });
  let hash = 0x811c9dc5;
  for (let i = 0; i < shape.length; i += 1) {
    hash ^= shape.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return `ph-${hash.toString(36)}-${shape.length.toString(36)}`;
}

function authorizedFor(auth: DesignAuthorization | null | undefined, target: DesignTarget, property: string, now: number): boolean {
  if (!auth || auth.grantedBy !== 'user') return false;
  if (auth.expiresAt && Date.parse(auth.expiresAt) <= now) return false;
  const component = target.kind === 'document' ? '*' : target.component;
  const element = target.kind === 'element' ? target.elementId : '*';
  const exact = `${component}:${element}:${property}`;
  const wildcard = `${component}:*:${property}`;
  return auth.targets.includes(exact) || auth.targets.includes(wildcard);
}

function validateTarget(target: DesignTarget): DesignErrorCode | null {
  if (target.kind === 'document') return null;
  if (target.kind === 'component') {
    return COMPONENT_BY_KIND[target.component] ? null : 'DESIGN_UNKNOWN_COMPONENT';
  }
  if (target.kind === 'element') {
    if (!COMPONENT_BY_KIND[target.component]) return 'DESIGN_UNKNOWN_COMPONENT';
    if (!ELEMENT_ID_PATTERN.test(target.elementId)) return 'DESIGN_INVALID_PAYLOAD';
    return null;
  }
  return 'DESIGN_UNSUPPORTED_SCOPE';
}

function inScope(context: DesignOperationScope, change: DesignChange): DesignErrorCode | null {
  if (change.target.kind !== context.kind) return 'DESIGN_SCOPE_VIOLATION';
  if (!context.properties.includes(change.property)) return 'DESIGN_SCOPE_VIOLATION';
  if (change.target.kind === 'component' && context.components && !context.components.includes(change.target.component)) {
    return 'DESIGN_SCOPE_VIOLATION';
  }
  if (change.target.kind === 'element' && context.elementIds && !context.elementIds.includes(change.target.elementId)) {
    return 'DESIGN_SCOPE_VIOLATION';
  }
  return null;
}

/** the path a document property is stored at */
function documentPath(property: string): string {
  switch (property) {
    case 'textColor': return 'colors.text';
    case 'backgroundColor': return 'colors.background';
    case 'borderColor': return 'colors.border';
    case 'fontFamily': return 'typographyExtra.fontFamily';
    case 'fontSize': return 'typographyExtra.bodySize';
    case 'fontWeight': return 'typographyExtra.bodyWeight';
    case 'lineHeight': return 'typographyExtra.lineHeight';
    case 'borderWidth': return 'eduBlocks.borderWidth';
    case 'radius': return 'eduBlocks.radius';
    case 'padding': return 'eduBlocks.padding';
    default: return '';
  }
}

function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const parts = path.split('.');
  let cursor = target;
  for (let i = 0; i < parts.length - 1; i += 1) {
    const part = parts[i];
    if (!isRecord(cursor[part])) cursor[part] = {};
    cursor = cursor[part] as Record<string, unknown>;
  }
  cursor[parts[parts.length - 1]] = value;
}

function getPath(target: Record<string, unknown>, path: string): unknown {
  let cursor: unknown = target;
  for (const part of path.split('.')) {
    if (!isRecord(cursor)) return undefined;
    cursor = cursor[part];
  }
  return cursor;
}

function applyChange(design: Record<string, unknown>, change: DesignChange, source: 'manual' | 'ai' | 'theme'): void {
  if (change.target.kind === 'document') {
    setPath(design, documentPath(change.property), change.value);
    return;
  }
  if (change.target.kind === 'component') {
    const components = isRecord(design.components) ? { ...design.components } : {};
    const style = isRecord(components[change.target.component]) ? { ...(components[change.target.component] as Record<string, unknown>) } : {};
    style[change.property] = change.value;
    components[change.target.component] = style;
    design.components = components;
    return;
  }
  const overrides = isRecord(design.overrides) ? { ...design.overrides } : {};
  const existing = isRecord(overrides[change.target.elementId]) ? (overrides[change.target.elementId] as Record<string, unknown>) : {};
  const styles = isRecord(existing.styles) ? { ...(existing.styles as Record<string, unknown>) } : {};
  styles[change.property] = change.value;
  overrides[change.target.elementId] = {
    component: change.target.component,
    styles,
    /* an authorized AI change to an existing manual value keeps the manual
       provenance so the resolved value stays visible without a live grant */
    source: typeof existing.source === 'string' ? existing.source : source,
    createdAt: typeof existing.createdAt === 'string' ? existing.createdAt : new Date().toISOString(),
    ...(typeof existing.authorId === 'string' ? { authorId: existing.authorId } : {}),
  };
  design.overrides = overrides;
}

function existingValue(design: Record<string, unknown>, change: DesignChange): unknown {
  if (change.target.kind === 'document') return getPath(design, documentPath(change.property));
  if (change.target.kind === 'component') {
    if (!isRecord(design.components)) return undefined;
    const style = design.components[change.target.component];
    return isRecord(style) ? style[change.property] : undefined;
  }
  if (!isRecord(design.overrides)) return undefined;
  const entry = design.overrides[change.target.elementId];
  if (!isRecord(entry) || !isRecord(entry.styles)) return undefined;
  return entry.styles[change.property];
}

/** any two primitives that differ between `before` and `after` (ignoring designMeta) */
function changedPaths(before: unknown, after: unknown, prefix = ''): string[] {
  if (before === after) return [];
  const beforeRecord = isRecord(before);
  const afterRecord = isRecord(after);
  if (beforeRecord || afterRecord) {
    const left = beforeRecord ? before : {};
    const right = afterRecord ? after : {};
    const keys = new Set([...Object.keys(left), ...Object.keys(right)]);
    const out: string[] = [];
    for (const key of keys) {
      if (key === 'designMeta') continue;
      const path = prefix ? `${prefix}.${key}` : key;
      out.push(...changedPaths(left[key], right[key], path));
    }
    return out;
  }
  return [prefix];
}

function readAppliedOperations(design: Record<string, unknown>): Array<Record<string, unknown>> {
  if (!isRecord(design.designMeta) || !Array.isArray(design.designMeta.appliedOperations)) return [];
  return design.designMeta.appliedOperations.filter(isRecord);
}

function readHistory(design: Record<string, unknown>): Array<Record<string, unknown>> {
  if (!isRecord(design.designMeta) || !Array.isArray(design.designMeta.history)) return [];
  return design.designMeta.history.filter(isRecord);
}

export async function executeDesignOperation(
  designId: string,
  context: OperationContext,
  changes: DesignChange[],
  store: DesignStore,
): Promise<DesignOperationResult> {
  const base: DesignOperationResult = {
    ok: false,
    operationId: context?.operationId ?? '',
    documentRevision: context?.documentRevision ?? 0,
    changedProperties: [],
    blockedChanges: [],
    warnings: [],
    errors: [],
    dryRun: Boolean(context?.dryRun),
  };

  if (!context || typeof context.operationId !== 'string' || !context.operationId.trim()) {
    return { ...base, errors: [{ code: 'DESIGN_INVALID_PAYLOAD', message: 'operationId لازم است.' }] };
  }
  if (!Number.isInteger(context.documentRevision) || context.documentRevision < 0) {
    return { ...base, errors: [{ code: 'DESIGN_INVALID_PAYLOAD', message: 'documentRevision نامعتبر است.' }] };
  }
  if (!context.scope || !Array.isArray(context.scope.properties) || !Array.isArray(changes)) {
    return { ...base, errors: [{ code: 'DESIGN_INVALID_PAYLOAD', message: 'scope یا changes نامعتبر است.' }] };
  }

  const source = context.source ?? 'manual';
  const now = Date.now();
  const payloadHash = payloadHashOf(context, changes);
  const loaded = await store.load(designId);
  if (!loaded) {
    return { ...base, errors: [{ code: 'DESIGN_INVALID_PAYLOAD', message: 'یادداشت یافت نشد.' }] };
  }
  if (loaded.revision !== context.documentRevision) {
    return { ...base, documentRevision: loaded.revision, errors: [{ code: 'DESIGN_REVISION_CONFLICT', message: 'نسخهٔ سند قدیمی است.' }] };
  }

  const design = loaded.design ? clone(loaded.design) : {};
  const applied = readAppliedOperations(design);
  const previous = applied.find((entry) => entry.operationId === context.operationId);
  if (previous) {
    const samePayload = previous.payloadHash === payloadHash;
    if (!samePayload) {
      return { ...base, errors: [{ code: 'DESIGN_IDEMPOTENCY_CONFLICT', message: 'همین operationId با payload دیگری ثبت شده است.' }] };
    }
    return {
      ...base,
      ok: true,
      documentRevision: typeof previous.resultRevision === 'number' ? previous.resultRevision : loaded.revision,
      changedProperties: [],
      warnings: [{ code: 'IDEMPOTENT_REPLAY', message: 'این عملیات قبلاً اعمال شده است؛ دوباره نوشته نشد.' }],
      design,
    };
  }

  const before = clone(design);
  const changedProperties: string[] = [];

  for (const change of changes) {
    const targetError = validateTarget(change.target);
    if (targetError) {
      return { ...base, errors: [{ code: targetError, message: `target نامعتبر: ${change.target.kind}` }] };
    }
    const scopeError = inScope(context.scope, change);
    if (scopeError) {
      return { ...base, errors: [{ code: scopeError, message: `«${change.property}» خارج از محدودهٔ عملیات است.` }] };
    }
    const spec = PROPERTY_BY_NAME[change.property];
    if (!spec) {
      return { ...base, errors: [{ code: 'DESIGN_PROPERTY_NOT_APPLICABLE', message: `property ناشناخته: ${change.property}` }] };
    }
    if (change.target.kind === 'document') {
      if (!DOCUMENT_PROPERTIES.has(spec.name)) {
        return { ...base, errors: [{ code: 'DESIGN_PROPERTY_NOT_APPLICABLE', message: `«${change.property}» در سطح سند مجاز نیست.` }] };
      }
    } else if (!isPropertySupported(change.target.component, spec.name)) {
      return { ...base, errors: [{ code: 'DESIGN_PROPERTY_NOT_APPLICABLE', message: `«${change.target.component}» از «${change.property}» پشتیبانی نمی‌کند.` }] };
    }

    if (change.value === null) {
      /* null = remove the stored value and fall back to the next layer */
      const current = existingValue(design, change);
      if (current === undefined) continue;
      if (change.target.kind === 'element' && isRecord(design.overrides)) {
        const entry = design.overrides[change.target.elementId];
        if (isRecord(entry) && isRecord(entry.styles)) {
          delete entry.styles[change.property];
          if (!Object.keys(entry.styles).length) delete design.overrides[change.target.elementId];
        }
      } else if (change.target.kind === 'component' && isRecord(design.components)) {
        const style = design.components[change.target.component];
        if (isRecord(style)) {
          delete style[change.property];
          if (!Object.keys(style).length) delete design.components[change.target.component];
        }
      }
      changedProperties.push(change.property);
      continue;
    }

    const value = propertyValueIn(spec, change.value);
    if (value === undefined) {
      return { ...base, errors: [{ code: 'DESIGN_VALUE_OUT_OF_RANGE', message: `مقدار «${String(change.value)}» برای «${change.property}» نامعتبر است.` }] };
    }

    const scope = change.target.kind === 'document' ? 'document' : change.target.kind;
    const component = change.target.kind === 'document' ? undefined : change.target.component;
    const constraint = effectiveConstraint(design as unknown as { constraints?: DesignConstraintsLike }, scope, component, spec.name);
    if (constraint.locked) {
      if (constraint.value !== value) {
        base.blockedChanges.push({
          target: change.target,
          property: change.property,
          reason: 'این مقدار قفل است.',
          code: 'DESIGN_UNAUTHORIZED_CHANGE',
        });
      }
      continue;
    }

    const forbidden = matchForbiddenStyle(spec, value, constraint.forbidden);
    if (forbidden) {
      return { ...base, errors: [{ code: 'DESIGN_VALUE_OUT_OF_RANGE', message: `مقدار با قاعدهٔ ممنوع «${forbidden.rule.style}» رد شد.` }] };
    }

    const manual = existingValue(before, change) !== undefined;
    const authorized = authorizedFor(context.authorization, change.target, spec.name, now);
    if (!mayOverride({ design: design as unknown as { constraints?: DesignConstraintsLike }, scope, component, property: spec.name, source, manual, authorized })) {
      base.blockedChanges.push({
        target: change.target,
        property: change.property,
        reason: source === 'ai' ? 'مقدار دستی بدون مجوز قابل تغییر نیست.' : 'مقدار دستی محافظت شده است.',
        code: 'DESIGN_UNAUTHORIZED_CHANGE',
      });
      continue;
    }

    applyChange(design, change, source);
    changedProperties.push(change.property);
  }

  if (base.errors.length) return base;
  if (!changedProperties.length) {
    return { ...base, ok: true, documentRevision: loaded.revision, design };
  }

  /* scope integrity: nothing outside the declared scope may move */
  const allowed = new Set<string>();
  for (const change of changes) {
    if (!changedProperties.includes(change.property)) continue;
    if (change.target.kind === 'document') {
      allowed.add(documentPath(change.property));
    } else if (change.target.kind === 'component') {
      allowed.add(`components.${change.target.component}.${change.property}`);
    } else {
      const id = change.target.elementId;
      allowed.add(`overrides.${id}.styles.${change.property}`);
      /* provenance fields the executor writes for a new override */
      allowed.add(`overrides.${id}.source`);
      allowed.add(`overrides.${id}.component`);
      allowed.add(`overrides.${id}.createdAt`);
    }
  }
  const outside = changedPaths(before, design).filter((path) => !allowed.has(path) && !path.startsWith('designMeta'));
  if (outside.length) {
    return { ...base, errors: [{ code: 'DESIGN_SCOPE_VIOLATION', message: `تغییر خارج از محدوده: ${outside.slice(0, 4).join(', ')}` }] };
  }

  if (context.dryRun) {
    return { ...base, ok: true, documentRevision: loaded.revision, changedProperties, design };
  }

  const nextRevision = loaded.revision + 1;
  const designMeta = isRecord(design.designMeta) ? { ...design.designMeta } : {};
  const history = [
    ...readHistory(design),
    {
      operationId: context.operationId,
      source,
      timestamp: new Date().toISOString(),
      changedProperties: [...new Set(changedProperties)],
      documentRevision: loaded.revision,
    },
  ].slice(-ELEMENT_OVERRIDE_LIMITS.maxHistory);
  const appliedOps = [
    ...applied,
    {
      operationId: context.operationId,
      payloadHash,
      resultRevision: nextRevision,
      timestamp: new Date().toISOString(),
    },
  ].slice(-ELEMENT_OVERRIDE_LIMITS.maxAppliedOperations);
  designMeta.history = history;
  designMeta.appliedOperations = appliedOps;
  designMeta.lastRevision = nextRevision;
  design.designMeta = designMeta;

  const committed = await store.commit(designId, design, loaded.revision);
  if (!committed.ok) {
    return { ...base, errors: [{ code: committed.code, message: 'نوشتن طراحی ناموفق بود.' }] };
  }
  return {
    ...base,
    ok: true,
    documentRevision: committed.revision,
    changedProperties: [...new Set(changedProperties)],
    design,
  };
}
