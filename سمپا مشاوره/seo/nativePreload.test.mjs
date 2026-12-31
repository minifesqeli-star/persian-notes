import assert from "node:assert/strict";import {test} from "node:test";
import {panelPreloadFiles,insertPanelPreload} from "./nativePreload.mjs";
const manifest={
 "index.html":{isEntry:true,src:"index.html",file:"assets/index-ABCD1234.js",imports:["_vendor"],css:["assets/index-CCDD1234.css"],dynamicImports:["src/Desk.tsx","src/Admin.tsx"]},
 "src/Desk.tsx":{isDynamicEntry:true,src:"src/Desk.tsx",file:"assets/Desk-ABCDEFGH.js",imports:["_vendor","_tool"],css:["assets/DESK-ABCDEFGH.css"]},
 "src/Admin.tsx":{file:"assets/ADMIN123.js"}, "_vendor":{file:"assets/VENDOR12.js"}, "_tool":{file:"assets/TOOL1234.js",imports:["_vendor"]},
 "bad":{file:"https://bad.invalid/assets/ABCDEFGH.js"}
};
test("preload only main/Desk and shared static imports; no admin or API",()=>{
 const r=panelPreloadFiles(manifest,()=>100);
 assert.deepEqual(r.files,["assets/index-ABCD1234.js","assets/index-CCDD1234.css","assets/VENDOR12.js","assets/Desk-ABCDEFGH.js","assets/DESK-ABCDEFGH.css","assets/TOOL1234.js"]);
 assert.equal(r.bytes,600);assert(!r.files.includes("assets/ADMIN123.js"));
 const html=insertPanelPreload("<html><head></head><body></body></html>",r.files);
 assert.match(html,/rel="modulepreload"/);assert.match(html,/rel="preload" as="style"/);assert.doesNotMatch(html,/<script|\/api\//);
});
test("budget and manifest path validation cap downloads; no arbitrary URLs",()=>{
 assert.equal(panelPreloadFiles(manifest,()=>100,220,1).files.length,1);
 const hostile=structuredClone(manifest);hostile["src/Desk.tsx"].file="https://bad.invalid/assets/ABCDEF12.js";hostile["src/Desk.tsx"].css=["/api/billing"];assert(!panelPreloadFiles(hostile,()=>100).files.some(f=>f.includes("bad.invalid")||f.includes("/api/")));
});
test("actual Vite compact dynamic alias still selects Desk and CSS",()=>{
 const built={"index.html":{isEntry:true,file:"assets/index-IxXqPp-Z.js",dynamicImports:["src/PublicDetails.tsx","_BktQMmhB.js"],css:["assets/index-BGcLTT4P.css"]},"_BktQMmhB.js":{name:"Desk",isDynamicEntry:true,file:"assets/BktQMmhB.js",imports:["index.html","_Gxj-HAkZ.js"],css:["assets/Desk-Do2D2aL-.css"]},"_Gxj-HAkZ.js":{name:"AnswerRow",file:"assets/Gxj-HAkZ.js",imports:["index.html"]},"src/PublicDetails.tsx":{file:"assets/PUBLICDE.js"}};
 const r=panelPreloadFiles(built,()=>300000);
 assert.ok(r.files.includes("assets/BktQMmhB.js"));assert.ok(r.files.includes("assets/Desk-Do2D2aL-.css"));
 assert.ok(r.bytes<=2500000);assert.ok(!r.files.includes("assets/PUBLICDE.js"));
});
