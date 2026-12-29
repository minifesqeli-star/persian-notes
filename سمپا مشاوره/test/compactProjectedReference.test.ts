import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {compactProjectedReference} from '../deploy/compactProjectedReference';
import {saieBrowserProjection} from '../deploy/saieBrowserProjection';
test('emitted projected reference transport restores exact values, types, key/row order and absent keys',()=>{
 const plugin=compactProjectedReference();
 const resolveId=plugin.resolveId as Function,load=plugin.load as Function;
 for(const file of ['calendar-v1405.json','observed-scopes-v1405.json','curriculum-v1405.json','current-textbook-catalogue-candidates.json']){
  const source='../data/saie/'+file;
  const id=resolveId(source,fileURLToPath(new URL('../saie/studyPack.ts',import.meta.url)));
  assert.ok(id?.endsWith('.json.js'));
  const authored=load(id) as string;
  const helperId=JSON.parse(authored.match(/^import \{unpack\} from (.+);$/m)![1]);
  const module=load(helperId).replace('export const unpack=','return ');
  const unpack=new Function(module)();
  const actual=new Function('unpack',authored.replace(/^import .*$/m,'').replaceAll('export const ','const ').replace('export default ','return '))(unpack);
  const sourceData=JSON.parse(readFileSync(new URL('../data/saie/'+file,import.meta.url),'utf8'));
  const expected=saieBrowserProjection(file,sourceData);
  assert.deepStrictEqual(actual,expected,file);
  assert.equal(JSON.stringify(actual),JSON.stringify(expected),file+' property order');
 }
 assert.equal(resolveId('../data/saie/calendar-v1405.json','/unrelated/module.ts'),undefined);
 assert.equal(resolveId('../data/saie/evidence-v1.json','/test/saie/studyPack.ts'),undefined);
});
