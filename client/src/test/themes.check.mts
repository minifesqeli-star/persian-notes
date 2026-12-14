function equal(a: unknown, b: unknown) {
  if (!Object.is(a,b)) throw new Error('Expected ' + b + ', got ' + a);
}
const assert = {
  equal,
  ok: (value: boolean) => equal(value,true),
  deepEqual: (a: unknown,b: unknown) => equal(JSON.stringify(a), JSON.stringify(b)),
};
import { allParts, appearance, extractTheme, planTheme } from '../utils/applyTheme';
import { designFromPreset } from '../theme/notePresets';
import { resolvePageLayout } from '../utils/pageGeometry';
import type { NoteDesign } from '../types';

const first: NoteDesign = designFromPreset('educational');
first.layout = resolvePageLayout(first);
first.layout.header = { enabled:true, distanceMm:6, text:'نام مدرس' };
first.border!.headerLabel = 'درس';
first.overrides = {};
first.designMeta = { lastRevision:4 };
const safe = extractTheme(first);
assert.equal(safe.layout!.header!.text, undefined);
assert.equal(safe.border!.headerLabel, undefined);
assert.ok(!safe.designMeta && !safe.overrides);
const target = { ...designFromPreset('exam'), layout: resolvePageLayout(null) };
target.layout.columns.count = 2;
const source = { design:target };
const before = structuredClone(first);
const result = planTheme(first,source,{parts:allParts},['cover','framed']);
assert.deepEqual(first,before);
assert.equal(result.design.layout!.header!.text,'نام مدرس');
assert.equal(result.design.typography!.fontSize,14.5);
assert.equal(result.singleColumn,1);
assert.deepEqual(result.design.overrides,{});
assert.equal(result.design.designMeta!.lastRevision,4);
assert.equal(planTheme(result.design,source,{parts:allParts}).applied.length,0);
assert.deepEqual(planTheme(first,source,{parts:[...appearance]}).design.layout,first.layout);
assert.deepEqual(planTheme(first,source,{parts:['layout']}).design.typography,first.typography);
const locked: NoteDesign = {...first,constraints:{version:1,overridePolicy:'locked'}};
assert.deepEqual(planTheme(locked,source,{parts:allParts,preserveManual:false}).design,locked);
const manual = {...first,typography:{fontSize:19}};
assert.equal(planTheme(manual,source,{parts:allParts}).design.typography?.fontSize,19);
assert.equal(planTheme(manual,source,{parts:['typography'],preserveManual:false}).design.typography?.fontSize,14.5);
target.layout.columns.count = 1;
assert.equal(result.design.layout!.columns.count,2);
console.log('Portable snapshots, policy, selected parts, page types, text and repeated application passed.');
