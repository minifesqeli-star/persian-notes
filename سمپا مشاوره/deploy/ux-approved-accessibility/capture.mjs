import assert from "node:assert/strict";
import {mkdir,writeFile,readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url),out=resolve("build/ux-approved-accessibility/"+process.env.AUDIT_ROLE);
await mkdir(out,{recursive:true});
// These assertions measure the actual compiled candidate; no injected CSS or DOM styling.
const specs=[
  {
    "id": "UX-400",
    "role": "admin",
    "state": "dark-desktop-finance",
    "theme": "dark",
    "selector": ".finHub[data-view=admin] .finBreak > button",
    "textSelector": ".finHub[data-view=admin] .finBreak > button > span, .finHub[data-view=admin] .finBreak > button > b",
    "kind": "contrast"
  },
  {
    "id": "UX-401",
    "role": "admin",
    "state": "dark-desktop-finance-transactions",
    "theme": "dark",
    "selector": ".finHub[data-view=admin] button[aria-label=\"دریافت CSV\"]",
    "kind": "contrast"
  },
  {
    "id": "UX-402",
    "role": "admin",
    "state": "dark-desktop-finance-transactions",
    "theme": "dark",
    "selector": ".finHub[data-view=admin] .finState:not([data-kind=done]):not([data-kind=waiting])",
    "kind": "contrast"
  },
  {
    "id": "UX-403",
    "role": "coach",
    "state": "active-desktop-exam-dark",
    "theme": "dark",
    "selector": ".coachAnalysisCounts > div:nth-child(2) dd",
    "kind": "contrast"
  },
  {
    "id": "UX-404",
    "role": "coach",
    "state": "active-desktop-exam",
    "theme": "light",
    "selector": ".coachAnalysisQuestionList [data-status=\"غلط\"]",
    "kind": "contrast"
  },
  {
    "id": "UX-404-dark",
    "role": "coach",
    "state": "active-desktop-exam-dark",
    "theme": "dark",
    "selector": ".coachAnalysisQuestionList [data-status=\"غلط\"]",
    "kind": "contrast"
  },
  {
    "id": "UX-405",
    "role": "coach",
    "state": "active-phone-planner",
    "theme": "light",
    "selector": ".desk .planner .studioGrid.daily .sheet td input[type=checkbox]",
    "kind": "target"
  },
  {
    "id": "UX-407",
    "role": "admin",
    "state": "dark-desktop-finance",
    "theme": "dark",
    "selector": ".finHub[data-view=admin] .finTop nav button[aria-current]",
    "kind": "contrast"
  }
];
const results=[],seen=new Set();
async function getAxe(page){
 try{
  if(!await page.evaluate(()=>!!window.axe))await page.addScriptTag({content:await readFile(require.resolve("axe-core/axe.min.js"),"utf8")});
  return await page.evaluate(async()=>{const a=await window.axe.run(document,{runOnly:{type:"rule",values:["color-contrast","target-size"]}});return a.violations.map(v=>({id:v.id,nodes:v.nodes.map(n=>({target:n.target,failureSummary:n.failureSummary}))}));});
 }catch(e){return {error:String(e)};}
}

async function measure(page,sel){
 return page.evaluate(selector=>{
 const parse=s=>{const m=s.match(/^rgba?\(\s*([0-9.]+)[, ]+\s*([0-9.]+)[, ]+\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+))?\s*\)$/);return m?m.slice(1,4).map(Number).concat(m[4]===undefined?1:Number(m[4])):null};
 const composite=(top,bottom)=>{const a=top[3]+bottom[3]*(1-top[3]);return a?[0,1,2].map(i=>(top[i]*top[3]+bottom[i]*bottom[3]*(1-top[3]))/a).concat(a):[0,0,0,0]};
 const lumin=c=>[.2126,.7152,.0722].reduce((v,w,i)=>{const p=c[i]/255;return v+w*(p<=.04045?p/12.92:Math.pow((p+.055)/1.055,2.4))},0);
 const background=e=>{let b=[0,0,0,0];for(let a=e;a;a=a.parentElement){const c=getComputedStyle(a);if(c.opacity!=="1"||c.mixBlendMode!=="normal"||c.filter!=="none")return null;if(b[3]<.999&&c.backgroundImage!=="none")return null;const layer=parse(c.backgroundColor);if(!layer)return null;b=composite(b,layer);if(b[3]>=.999)return b}return composite(b,[255,255,255,1])};
 const rows=[...document.querySelectorAll(selector)].filter(e=>{const r=e.getBoundingClientRect();return r.width&&r.height&&getComputedStyle(e).visibility==="visible"}).map(e=>{
 const r=e.getBoundingClientRect(),c=getComputedStyle(e),b=background(e),f=parse(c.color),size=parseFloat(c.fontSize),weight=parseInt(c.fontWeight)||400,threshold=size>=24||size>=18.667&&weight>=700?3:4.5;
 const ratio=b&&f?(Math.max(lumin(composite(f,b)),lumin(b))+.05)/(Math.min(lumin(composite(f,b)),lumin(b))+.05):null;
 const corners=[[r.left+1,r.top+1],[r.right-1,r.top+1],[r.left+1,r.bottom-1],[r.right-1,r.bottom-1],[r.left+r.width/2,r.top+r.height/2]];
 const hit=corners.filter(([x,y])=>{if(x<0||x>=innerWidth||y<0||y>=innerHeight)return false;const n=document.elementFromPoint(x,y);return n===e||e.contains(n)}).length;
 const marker=getComputedStyle(e,"::before");return {marker:{width:marker.width,height:marker.height},text:(e.getAttribute("aria-label")||e.textContent||"").trim().slice(0,120),foreground:c.color,background:b?.slice(0,3).map(Math.round)??null,contrast:ratio===null?null:Math.round(ratio*100)/100,threshold,fontSize:size,fontWeight:weight,rect:{x:r.x,y:r.y,width:r.width,height:r.height},computedWidth:c.width,computedHeight:c.height,hitPointsVisible:hit,center:{x:r.left+r.width/2,y:r.top+r.height/2},gap:c.gap};
 });
 let minSpacing=null;
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){const d=Math.hypot(rows[i].center.x-rows[j].center.x,rows[i].center.y-rows[j].center.y);minSpacing=minSpacing===null?d:Math.min(minSpacing,d);}
 return {rows,count:rows.length,minWidth:Math.min(...rows.map(x=>x.rect.width)),minHeight:Math.min(...rows.map(x=>x.rect.height)),minCenterSpacing:minSpacing,scrollWidth:document.documentElement.scrollWidth,scrollX,scrollY,viewport:{width:innerWidth,height:innerHeight}};
 },sel);
}

export async function targetedCapture(page,opts={}){
 const state=String(opts.path||"").split("/").at(-1).replace(/\.png$/,"");
 for(const s of specs.filter(x=>x.role===process.env.AUDIT_ROLE&&x.state===state)){
  if(seen.has(s.id))continue;seen.add(s.id);
  let restore; const opened=[];
  try{
   await page.evaluate(()=>document.fonts.ready);
   restore=await page.evaluate(()=>({x:scrollX,y:scrollY}));
   const theme=await page.evaluate(()=>document.documentElement.classList.contains("dark")?"dark":"light");
   assert.equal(theme,s.theme,s.id+" actual theme");
   if(s.id.startsWith("UX-403")||s.id.startsWith("UX-404")){
     const evidence=page.locator(".examEvidencePanel").first();
     if(await evidence.count()&&!(await evidence.evaluate(e=>e.open))){
       await evidence.locator(":scope > summary").click();opened.push(evidence);
     }
     await evidence.locator(".coachAnalysisWorkspace").waitFor({state:"visible",timeout:8000});
     if(s.id.startsWith("UX-404")){
       const details=evidence.locator(".coachAnalysisQuestions").first();
       if(await details.count()&&!(await details.evaluate(e=>e.open))){
         await details.locator(":scope > summary").click();opened.push(details);
       }
     }
   }
   const loc=page.locator(s.selector+":visible").first();
   assert.ok(await loc.count()&&await loc.isVisible(),s.id+" visible selector");
   await loc.scrollIntoViewIfNeeded();
   const current=await measure(page,s.textSelector||s.selector),axe=await getAxe(page);
   assert.ok(current.count,s.id+" target count");
   const image=s.id+".png"; await page.screenshot({path:resolve(out,image),animations:"disabled"});
   assert.ok(current.scrollWidth<=current.viewport.width+1,s.id+" no document overflow");
   const colorOK=s.kind!=="contrast"||current.rows.every(r=>r.contrast!==null&&r.contrast>=r.threshold);
   const targetOK=s.kind!=="target"||current.minWidth>=25.9&&current.minHeight>=25.9&&current.rows.every(r=>r.marker.width==="18px"&&r.marker.height==="18px")&&current.rows.some(r=>r.hitPointsVisible>=1);
   const targetAxeOK=s.kind!=="target"||Array.isArray(axe)&&!axe.some(v=>v.id==="target-size"&&v.nodes.some(n=>n.target.join(" ").includes("checkbox")));
   const accepted=colorOK&&targetOK&&targetAxeOK;
   results.push({...s,current,axe,image,accepted,checks:{colorOK,targetOK,targetAxeOK}});
  }catch(e){results.push({...s,error:String(e),accepted:false});}
  finally{for(const item of opened.reverse())if(await item.count()&&await item.evaluate(e=>e.open))await item.locator(':scope > summary').click().catch(()=>{});if(restore)await page.evaluate(v=>scrollTo(v.x,v.y),restore).catch(()=>{});}
  await writeFile(resolve(out,"measurements.json"),JSON.stringify(results,null,2));
 }
}
