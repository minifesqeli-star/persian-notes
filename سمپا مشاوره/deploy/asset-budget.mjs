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
const total = { declaredRaw:sum(initial,"raw"), declaredEstimated:sum(initial,"estimated"), allAppJsRaw:sum(appScripts,"raw"), allAppJsGzip:sum(appScripts,"estimated"), localSolarSpriteGzip:sum(solarSprite,"estimated"), allAppJsPlusSolarGzip:sum(appScripts,"estimated")+sum(solarSprite,"estimated") };
console.log(JSON.stringify({scope:"Static HTML declarations, emitted JS and separately reported local Solar SVG sprite; excludes timing and cache behavior",total,initial},null,2));
// Guard large regressions; this is not a CWV measurement and does not imply actual transfer size.
const budget={declaredRaw: 1050000, declaredEstimated: 550000, allAppJsGzip: 550000};
for (const [k,v] of Object.entries(budget)) {
  if (total[k]>v) throw new Error("Asset budget exceeded: "+k+" ("+total[k]+" > "+v+")");
}
