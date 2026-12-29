import {test} from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFileSync} from "node:fs";
import {resolve,dirname} from "node:path";
import {pathToFileURL} from "node:url";
import {parseAst} from "rollup/parseAst";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {solarSprite} from "../deploy/solarSprite";

test("local Solar sprite retains exact original paths, limits transformation and delegates icon props",async()=>{
 const p=solarSprite(),req=createRequire(import.meta.url),pkg=dirname(req.resolve("@solar-icons/react/package.json"));
 let asset:{type:string;name:string;source:string}|undefined;
 await (p.buildStart as Function).call({parse:parseAst,emitFile:(a:typeof asset)=>{asset=a;return "fixture"}});
 assert.ok(asset);assert.equal(asset.type,"asset");assert.equal(asset.name,"solar-sprite.svg");
 const symbols=[...asset.source.matchAll(/<symbol id="s-([^"]+)-bold-duotone" viewBox="0 0 24 24">([\s\S]*?)<\/symbol>/g)];
 assert.ok(symbols.length>=60&&symbols.length<200);
 assert.equal(new Set(symbols.map(x=>x[1])).size,symbols.length);
 for(const [,name,html] of symbols){
  assert.doesNotMatch(html,/<(?:defs|script|foreignObject)\b|\bid=/i);
  const path=resolve(pkg,"dist/icons/bold-duotone",name+".mjs");
  const original=readFileSync(path,"utf8"),exportName=original.match(/export\{\w+ as (\w+)\}/)?.[1];assert.ok(exportName);
  const mod=await import(pathToFileURL(path).href),rendered=renderToStaticMarkup(createElement(mod[exportName]));
  assert.equal(rendered.match(/^<svg[^>]*>([\s\S]*)<\/svg>$/)?.[1],html,name);
  const loaded=(p.transform as Function)(original,path);assert.match(loaded.code,new RegExp(name+"-bold-duotone"));
 }
 assert.equal((p.transform as Function)("export const other=1;","/src/not-solar.ts"),undefined);
 const helper=(p.load as Function)("\0sampa-local-solar-sprite:");assert.match(helper,/IconBase/);assert.match(helper,/ref,\.\.\.props,iconName/);assert.match(helper,/ROLLUP_FILE_URL_fixture/);
});
