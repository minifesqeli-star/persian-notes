import { deepStrictEqual } from 'node:assert';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import type { Plugin } from 'vite';
import { saieBrowserProjection } from './saieBrowserProjection';

// Transport only: the existing projected browser fields are unchanged. Pack
// repeated row shapes by columns; omit absent keys without conflating null.
// This restores the exact own-property order and values, with no fetch.
function unpack(keys: string[], columns: unknown[][]) {
  return columns[0].map((_,i)=>Object.fromEntries(keys.flatMap((key,j)=>columns[j][i]===undefined?[]:[[key,columns[j][i]]])));
}
const prefix = '\0sampa-projected-reference:';
const helper = prefix+'unpack.js';
const files = new Set(['calendar-v1405.json','observed-scopes-v1405.json','curriculum-v1405.json','current-textbook-catalogue-candidates.json']);
const literal = (value: unknown) => value===undefined?'void 0':JSON.stringify(value);
export function compactReferenceModule(projected: Record<string,unknown>) {
  const declarations:string[]=[];
  for(const [key,value] of Object.entries(projected)) {
    if(!/^[$A-Z_a-z][$\w]*$/.test(key)) throw Error('Invalid projected export '+key);
    let source=literal(value);
    if(Array.isArray(value)&&value.length&&value.every(row=>row&&typeof row==='object'&&!Array.isArray(row))) {
      const rows=value as Record<string,unknown>[];
      const keys=Object.keys(rows.reduce((a,b)=>Object.keys(a).length>=Object.keys(b).length?a:b));
      const columns=keys.map(k=>rows.map(row=>Object.hasOwn(row,k)?row[k]:undefined));
      const reconstructed=unpack(keys,columns);
      // A new incompatible shape must remain literal, never silently change.
      if(JSON.stringify(reconstructed)===JSON.stringify(value)) {
        deepStrictEqual(reconstructed,value);
        source='unpack('+JSON.stringify(keys)+',['+columns.map(column=>'['+column.map(literal).join(',')+']').join(',')+'])';
      }
    }
    declarations.push('export const '+key+'='+source+';');
  }
  return 'import {unpack} from '+JSON.stringify(helper)+';\n'+declarations.join('\n')+'\nexport default {'+Object.keys(projected).join(',')+'};';
}
export function compactProjectedReference():Plugin {
  return {
    name:'sampa-projected-reference-transport', apply:'build', enforce:'pre',
    resolveId(source, importer) {
      if(source===helper)return source;
      if(!importer||!/(?:^|\/)saie\/(?:studyPack|library)\.ts$/.test(importer.replaceAll('\\','/')))return;
      const match=source.match(/^\.\.\/data\/saie\/(.+\.json)$/);
      if(match&&files.has(match[1]))return prefix+resolve(dirname(importer),source)+'.js';
    },
    load(id) {
      if(id===helper)return 'export const unpack='+unpack.toString()+';';
      if(!id.startsWith(prefix)||!id.endsWith('.json.js'))return;
      const path=id.slice(prefix.length,-3);
      const file=path.split(/[\\/]/).at(-1)!;
      if(!files.has(file))return;
      const original=JSON.parse(readFileSync(path,'utf8'));
      const projected=saieBrowserProjection(file,original);
      return compactReferenceModule(projected);
    }
  };
}
