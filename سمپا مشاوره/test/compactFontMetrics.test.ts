import { readFileSync } from 'node:fs';
import { dirname,join } from 'node:path';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { compactFontMetrics } from '../deploy/compactFontMetrics';
import { test } from 'node:test';
test('built PDF font dictionary restores each of 14 standard fonts exactly at runtime', () => {
  const require=createRequire(import.meta.url);
  const root=dirname(require.resolve('@pdf-lib/standard-fonts/package.json'));
  const modulePath=join(root,'es/Font.js');
  const plugin=compactFontMetrics();
  const transform=plugin.transform as Function;
  const output=transform(readFileSync(modulePath,'utf8'),modulePath);
  assert.ok(output?.code);
  const utils=require(join(root,'lib/utils.js'));
  const original=require(join(root,'lib/Font.js'));
  // Execute the emitted runtime, not the build-time decoder, to catch
  // any transpilation helper accidentally captured by Function#toString.
  const emitted=output.code.replace("import { decompressJson } from './utils';",'').replace('export var FontNames;','var FontNames;').replace('export { Font };','return {Font,FontNames};');
  const actual=new Function('decompressJson',emitted)(utils.decompressJson);
  let glyphs=0,kerns=0;
  for(const name of Object.values(original.FontNames) as string[]){
    const a=actual.Font.load(name), b=original.Font.load(name);
    for(const key of Object.keys(b))if(typeof b[key]!=='function')assert.deepStrictEqual(a[key],b[key],name+' '+key);
    for(const {N,WX} of b.CharMetrics){assert.equal(a.getWidthOfGlyph(N),WX);glyphs++;}
    for(const [l,r,k] of b.KernPairs){assert.equal(a.getXAxisKerningForPair(l,r),k);kerns++;}
    assert.equal(actual.Font.load(name),a);
  }
  assert.equal(glyphs,4172);
  assert.equal(kerns,19046);
});
