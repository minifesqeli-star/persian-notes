import type {Plugin} from "vite";
import {createRequire} from "node:module";
import {dirname,resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {readdirSync,readFileSync} from "node:fs";
import {createElement} from "react";
import {renderToStaticMarkup} from "react-dom/server";
const key="\0sampa-local-solar-sprite:";
const require=createRequire(import.meta.url);

// Cache the exact existing Solar vector paths independently of JS releases.
// Keep IconBase (props, title, accessibility, size and color) unchanged.
// Only known local named imports and static, self-contained SVG shapes enter
// the sprite; any ambiguous icon keeps the original module unchanged.
export function solarSprite():Plugin{
 const packageDir=dirname(require.resolve("@solar-icons/react/package.json"));
 const mapping=new Map<string,{name:string;id:string;exportName:string}>();
 let asset:string|undefined,base="";
 return {name:"sampa-local-solar-sprite",apply:"build",enforce:"pre",
  async buildStart(){
   mapping.clear();let symbols:string[]=[];
   const scan=(dir:string):string=>readdirSync(dir,{withFileTypes:true}).map(f=>f.isDirectory()?scan(resolve(dir,f.name)):/\.tsx?$/.test(f.name)?readFileSync(resolve(dir,f.name),"utf8"):"").join("\n");
   const text=scan(resolve("src")),names=new Set([...text.matchAll(/import\s*\{([^}]+)\}\s*from\s*["']@solar-icons\/react\/bold-duotone["']/g)].flatMap(m=>m[1].split(",").map(x=>x.trim().split(" as ")[0])));
   const barrel=resolve(packageDir,"dist/icons/style/bold-duotone.mjs"),tree=this.parse(readFileSync(barrel,"utf8")) as any;
   const sources=new Map<string,string>();
   for(const node of tree.body)if(node.type==="ImportDeclaration")for(const spec of node.specifiers)sources.set(spec.local.name,resolve(dirname(barrel),node.source.value));
   const last=tree.body.at(-1),entries=last?.specifiers||[];
   for(const spec of entries)if(names.has(spec.exported.name)){
    const path=sources.get(spec.local.name);if(!path)continue;
    const source=readFileSync(path,"utf8");
    const name=source.match(/iconName:`([^\x60]+)`/)?.[1];
    if(!name||!/^[a-z0-9-]+$/.test(name))continue;
    const mod=await import(pathToFileURL(path).href),icon=mod[spec.exported.name];if(!icon)continue;
    const html=renderToStaticMarkup(createElement(icon)),children=html.match(/^<svg[^>]*>([\s\S]*)<\/svg>$/)?.[1];
    if(!children||/<(?:defs|title|script|foreignObject)\b|\bid=|url\(/i.test(children))continue;
    const id="s-"+name;symbols.push(`<symbol id="${id}" viewBox="0 0 24 24">${children}</symbol>`);
    mapping.set(path.replaceAll("\\","/"),{name,id,exportName:spec.exported.name});
   }
   if(symbols.length){
    base=resolve(packageDir,"dist/lib/IconBase.mjs");
    const license=["LICENSE","LICENSE-THIRD-PARTY"].map(file=>readFileSync(resolve(packageDir,file),"utf8")).join("\n").replaceAll("--","–");
    asset=this.emitFile({type:"asset",name:"solar-sprite.svg",source:'<svg xmlns="http://www.w3.org/2000/svg"><!-- Solar icon path data. https://github.com/saoudi-h/solar-icons · Solar Icons by 480 Design, https://www.figma.com/community/file/1166831539721848736 · https://creativecommons.org/licenses/by/4.0/ · Paths unchanged; sprite packaging only. '+license+' -->'+symbols.join("")+'</svg>'});
   }
  },
  resolveId(id){if(id===key)return id},
  load(id){if(id===key&&asset)return `import IconBase from ${JSON.stringify(base)};import {forwardRef} from "react";import {jsx} from "react/jsx-runtime";const sprite=import.meta.ROLLUP_FILE_URL_${asset};export const makeIcon=(iconName,id)=>forwardRef((props,ref)=>jsx(IconBase,{ref,...props,iconName,children:jsx("use",{href:sprite+"#"+id})}));`},
  transform(_code,id){const meta=mapping.get(id.replaceAll("\\","/"));if(!meta||!asset)return;return {code:`import {makeIcon} from ${JSON.stringify(key)};export const ${meta.exportName}=/* @__PURE__ */makeIcon(${JSON.stringify(meta.name)},${JSON.stringify(meta.id)});`,map:null}}
 };
}
