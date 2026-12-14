/* Phase 2.1 client checks — run: npx tsx src/test/designPhase21.check.mts
   Covers selector coverage, preset merge, contrast, lock helpers and policy. */

import { COMPONENTS } from '../theme/designCatalog';
import { noteDesignCss } from '../utils/noteDesignCss';
import {
  componentSelectorsCss,
  projectionReport,
  projectedKinds,
  unprojectedKinds,
  notRenderableKinds,
} from '../utils/componentSelectors';
import { mergePreset } from '../utils/presetMerge';
import { checkContrast, contrastRatio, noteContrastWarnings } from '../utils/designContrast';
import {
  isComponentLocked,
  isDocumentLocked,
  setComponentLock,
  setDocumentLock,
} from '../utils/designLocks';
import { mayOverride, overridePolicyOf } from '../utils/designConstraints';
import { designFromPreset } from '../theme/notePresets';
import type { NoteDesign } from '../types';

let failures = 0;
let checks = 0;

function ok(condition: unknown, message: string) {
  checks += 1;
  if (!condition) {
    failures += 1;
    console.error(`✗ ${message}`);
  }
}

function eq(actual: unknown, expected: unknown, message: string) {
  checks += 1;
  if (actual !== expected) {
    failures += 1;
    console.error(`✗ ${message} — expected ${String(expected)}, got ${String(actual)}`);
  }
}

/* ── selector coverage ───────────────────────────────────────────── */
const report = projectionReport();
eq(report.length, 33, 'every catalog kind has one explicit projection state');
ok(report.every((r) => r.state === 'projected' || r.state === 'unprojected' || r.state === 'not-renderable'), 'no unknown projection state');
ok(projectedKinds().length >= 15, 'at least 15 kinds have a real consuming selector');
ok(projectedKinds().every((kind) => report.find((r) => r.kind === kind)?.selector), 'every projected kind names its selector');
ok(unprojectedKinds().every((kind) => COMPONENTS.find((c) => c.kind === kind)?.renderable), 'unprojected kinds are renderable');
ok(notRenderableKinds().every((kind) => !COMPONENTS.find((c) => c.kind === kind)?.renderable), 'not-renderable kinds have no markup');
eq(projectedKinds().length + unprojectedKinds().length + notRenderableKinds().length, 33, 'the three states partition the catalog');

const componentDesign: NoteDesign = {
  components: {
    callout: { backgroundColor: '#ff0000' },
    table: { borderColor: '#112233' },
    'made-up': { backgroundColor: '#00ff00' },
  },
};
const componentCss = componentSelectorsCss(componentDesign, { scope: '.ProseMirror' });
ok(componentCss.includes('.ProseMirror .edu-block'), 'callout selector is scoped to .edu-block');
ok(componentCss.includes('background-color: #ff0000'), 'validated component value is projected');
ok(!componentCss.includes('made-up'), 'unknown kind is ignored');
ok(!componentCss.includes('url('), 'no arbitrary value reaches CSS');

const fullCss = noteDesignCss(componentDesign);
ok(fullCss.includes('.edu-block'), 'noteDesignCss emits the component block');
ok(fullCss.includes('background-color: #ff0000'), 'noteDesignCss carries the component declaration');

/* ── preset merge ────────────────────────────────────────────────── */
const educational = designFromPreset('educational');
const manual: NoteDesign = {
  ...educational,
  typography: { ...(educational.typography ?? {}), textColor: '#123456', fontSize: 20 },
  constraints: {
    version: 1,
    lockedProperties: {
      fontSize: { value: 20, scope: 'document', setBy: 'user', updatedAt: 'now' },
    },
  },
  overrides: {
    'el-abcdef123456': {
      component: 'paragraph',
      styles: { textColor: '#aa0000' },
      source: 'manual',
      createdAt: 'now',
    },
  },
};
const exam = designFromPreset('exam');
const merged = mergePreset(manual, exam);
eq(merged.design.preset, 'exam', 'merge writes the new preset id');
eq(merged.design.typography?.textColor, '#123456', 'manual value survives the merge');
eq(merged.design.typography?.fontSize, 20, 'locked value survives the merge');
ok(merged.kept.includes('typography.textColor'), 'kept list reports the manual value');
ok(merged.kept.includes('typography.fontSize'), 'kept list reports the locked value');
ok(merged.applied.includes('typography.headingColor'), 'other preset values are applied');
eq(
  JSON.stringify(merged.design.overrides),
  JSON.stringify(manual.overrides),
  'element overrides are untouched by the preset merge',
);

const again = mergePreset(merged.design, exam);
eq(again.applied.length, 0, 're-applying the same preset is idempotent');

const openMerge = mergePreset(manual, exam, { policy: 'open' });
eq(openMerge.design.typography?.textColor, exam.typography?.textColor, 'policy open lets a preset replace a manual value');
eq(openMerge.design.typography?.fontSize, 20, 'policy open still cannot move a hard lock');

/* ── contrast ────────────────────────────────────────────────────── */
const blackWhite = contrastRatio('#000000', '#ffffff');
ok(blackWhite !== null && Math.abs(blackWhite - 21) < 0.1, 'black on white is 21:1');
const gray = checkContrast('#777777', '#ffffff');
ok(gray.available && gray.ratio !== null, 'a valid hex pair is measured');
ok(gray.passes === false && gray.required === 4.5, 'normal text below 4.5:1 is reported as a failure');
const large = checkContrast('#777777', '#ffffff', { fontSize: 26 });
ok(large.required === 3 && large.passes === true, 'large text uses the 3:1 threshold');
eq(checkContrast('#000000', '#ffffff').passes, true, 'high contrast passes');
eq(checkContrast('rgba(0,0,0,0.5)', '#ffffff').available, false, 'translucent colour is not claimed as measured');
const warnings = noteContrastWarnings({ typography: { textColor: '#eeeeee', headingColor: '#eeeeee', mutedColor: '#eeeeee' }, colors: { background: '#ffffff' } });
ok(warnings.length >= 1, 'note-level contrast warnings are produced');
eq(warnings[0].code, 'LOW_CONTRAST', 'warning code is LOW_CONTRAST');

/* ── locks ───────────────────────────────────────────────────────── */
const lockedDoc = setDocumentLock(null, 'textColor', true);
ok(isDocumentLocked(lockedDoc, 'textColor'), 'document lock is stored');
ok(lockedDoc.constraints?.lockedProperties?.textColor?.value !== undefined, 'lock captures the resolved value');
const unlockedDoc = setDocumentLock(lockedDoc, 'textColor', false);
ok(!isDocumentLocked(unlockedDoc, 'textColor'), 'document lock can be removed');
eq(unlockedDoc.constraints, undefined, 'an empty constraint block is removed');

const lockedComponent = setComponentLock(null, 'table', 'borderWidth', true, 2);
ok(isComponentLocked(lockedComponent, 'table', 'borderWidth'), 'component lock is stored');
eq(lockedComponent.constraints?.components?.table?.lockedProperties?.borderWidth?.value, 2, 'component lock keeps its value');
const invalidComponent = setComponentLock(null, 'table', 'textDecoration', true, 'underline');
ok(!isComponentLocked(invalidComponent, 'table', 'textDecoration'), 'unsupported component property is not lockable');

/* ── override policy ─────────────────────────────────────────────── */
const openPolicy: NoteDesign = { constraints: { version: 1, overridePolicy: 'open' } };
eq(overridePolicyOf(openPolicy), 'open', 'stored policy is read');
eq(overridePolicyOf(null), 'manual-only', 'default policy is manual-only');
const lockedPolicy: NoteDesign = { constraints: { version: 1, overridePolicy: 'locked' } };
ok(!mayOverride({ design: lockedPolicy, scope: 'document', property: 'textColor', source: 'ai' }), 'policy locked rejects AI');
ok(mayOverride({ design: lockedPolicy, scope: 'document', property: 'textColor', source: 'manual' }), 'policy locked still allows the user');
ok(!mayOverride({ design: openPolicy, scope: 'document', property: 'textColor', source: 'ai', manual: true }), 'AI on a manual value needs authorization');
ok(mayOverride({ design: openPolicy, scope: 'document', property: 'textColor', source: 'ai', manual: true, authorized: true }), 'authorized AI may change a manual value');
ok(mayOverride({ design: openPolicy, scope: 'document', property: 'textColor', source: 'theme', manual: true }), 'theme may change a manual value under open');
ok(!mayOverride({ design: { constraints: { version: 1 } }, scope: 'document', property: 'textColor', source: 'theme', manual: true }), 'default policy protects a manual value from a theme');

const colorful = mergePreset(educational, designFromPreset('colorful'));
eq(colorful.design.eduBlocks?.fillColors?.definition, '#6d28d9', 'nested colors are applied');
const blocked = { ...educational, ...lockedPolicy };
eq(JSON.stringify(mergePreset(blocked, exam).design), JSON.stringify(blocked), 'locked policy blocks the entire preset');
const firstTheme = mergePreset(educational, { typography: { fontSize: 18 } }, {source:'theme'}).design;
const secondTheme = mergePreset(firstTheme, { typography: { fontSize: 20 } }, {source:'theme'}).design;
eq(secondTheme.typography?.fontSize, 20, 'a previous theme value is not manual');
eq(mergePreset({...secondTheme, typography:{ fontSize: 19 }}, exam).design.typography?.fontSize, 19, 'manual edit after a theme survives');
console.log(`designPhase21: ${checks - failures}/${checks} checks passed`);
if (failures > 0) throw new Error(`${failures} Phase 2.1 client check(s) failed`);
