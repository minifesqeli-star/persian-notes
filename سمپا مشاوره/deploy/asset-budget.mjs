import { readFile, readdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import { gzipSync } from "node:zlib";

const root = resolve("dist");
const html = await readFile(resolve(root, "index.html"), "utf8");
const head = html.split("</head>")[0];
const attrs = (tag) => Object.fromEntries([...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([,k,v])=>[k,v]));
const local = new Set(["/index.html"]);
for (const tag of head.matchAll(/<(?:script|link)\b[^>]*>/g)) {
  const a = attrs(tag[0]);
  const path = a.src || a.href;
  if (path?.startsWith("/") && !path.startsWith("//") &&
    (a.src || ["preload", "modulepreload", "stylesheet"].includes(a.rel))) local.add(path);
}
const compressible = new Set([".js",".css",".html",".json",".svg"]);
async function size(path) {
  const bytes = await readFile(resolve(root, "." + path));
  return { path, raw: bytes.length, estimated: compressible.has(extname(path)) ? gzipSync(bytes).length : bytes.length };
}
const initial = await Promise.all([...local].map(size));
const assets = await readdir(resolve(root,"assets"));
const appScripts = await Promise.all(assets.filter(x=>x.endsWith(".js")).map(x=>size("/assets/"+x)));
const solarSprite = await Promise.all(assets.filter(x=>/^solar-sprite-.*\.svg$/.test(x)).map(x=>size("/assets/"+x)));
const sum = (rows,key)=>rows.reduce((n,r)=>n+r[key],0);
// Account startup has a much tighter budget than aggregate optional features.
// Walk ALL static imports of the actual index + Desk entries (never the capped
// preload list, which could hide regressions). Staff-only dynamic modules must
// stay off the student's critical graph.
const manifest=JSON.parse(await readFile(resolve(root,".vite/manifest.json"),"utf8"));
const mainKey=Object.keys(manifest).find(k=>manifest[k].isEntry&&/(^|\/)(main\.tsx|index\.html)$/.test(manifest[k].src||k));
const deskKey=Object.keys(manifest).find(k=>manifest[k].name==="Desk"&&manifest[k].isDynamicEntry||/(^|\/)Desk\.tsx$/.test(manifest[k].src||k));
if(!mainKey||!deskKey)throw Error("Missing required account entry manifest");
const visited=new Set(),critical=new Set();
function walk(key){
 if(visited.has(key))return;
 visited.add(key);
 const chunk=manifest[key];
 if(!chunk)throw Error("Missing critical static import "+key);
 if(["Admin","Planner"].includes(chunk.name))throw Error("Staff-only module in student startup: "+key);
 for(const file of [chunk.file,...(chunk.css||[])]){
  if(!/^assets\/[A-Za-z0-9_-]+\.(js|css)$/.test(file))throw Error("Invalid critical asset "+file);
  critical.add("/"+file);
 }
 for(const dep of chunk.imports||[])walk(dep);
}
walk(mainKey);walk(deskKey);
for(const roleName of ["Admin","Planner"]){
 const role=Object.keys(manifest).find(k=>manifest[k].isDynamicEntry&&manifest[k].name===roleName);
 if(!role||visited.has(role)||critical.has("/"+manifest[role].file))throw Error("Missing isolated staff route: "+roleName);
}
const criticalRows=await Promise.all([...critical].sort().map(size));
const criticalStudentJsGzip=sum(criticalRows.filter(r=>r.path.endsWith(".js")),"estimated");
const criticalStudentCombinedGzip=sum(criticalRows,"estimated");
const total = { criticalStudentJsGzip,criticalStudentCombinedGzip,declaredRaw:sum(initial,"raw"), declaredEstimated:sum(initial,"estimated"), allAppJsRaw:sum(appScripts,"raw"), allAppJsGzip:sum(appScripts,"estimated"), localSolarSpriteGzip:sum(solarSprite,"estimated"), allAppJsPlusSolarGzip:sum(appScripts,"estimated")+sum(solarSprite,"estimated") };
console.log(JSON.stringify({scope:"Static HTML declarations, emitted JS and separately reported local Solar SVG sprite; excludes timing and cache behavior",total,initial,criticalStudent:criticalRows},null,2));
// Guard large regressions; this is not a CWV measurement and does not imply actual transfer size.
// 0.3.2 measured: aggregate 550634→556193 bytes, critical JS
// 355025→242210 and critical JS+CSS 500317→359345. A small aggregate
// allowance for separate role chunks is paired with strict new startup limits.
// Desktop R2 adds the actual workstation table, calendar, inspector and support views.
// Local pre-final aggregate 559532 -> 562785 gzip bytes (+3253); critical JS
// 245550 -> 248802, combined remains under 380000. Desktop CSS is on-demand.
// Only the aggregate cap gains 5KB (under 1%); startup and role isolation limits unchanged.
const budget={declaredRaw:1050000,declaredEstimated:550000,allAppJsGzip:565000,criticalStudentJsGzip:250000,criticalStudentCombinedGzip:380000};
for (const [k,v] of Object.entries(budget)) {
  if (total[k]>v) throw new Error("Asset budget exceeded: "+k+" ("+total[k]+" > "+v+")");
}
