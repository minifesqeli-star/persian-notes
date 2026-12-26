import {mkdir,writeFile,readFile} from "node:fs/promises";
import {resolve} from "node:path";
import {createRequire} from "node:module";
const require=createRequire(import.meta.url),out=resolve("build/ux-accessibility-targeted");
await mkdir(out,{recursive:true});
// Each target is a proposed temporary CSS override, never a product change.
const specs=[
 {id:"UX-400",role:"admin",state:"dark-desktop-finance",theme:"dark",selector:".finHub[data-view=admin] .finBreak > button",textSelector:".finHub[data-view=admin] .finBreak > button > span, .finHub[data-view=admin] .finBreak > button > b",css:".dark .desk .finHub[data-view=admin] .finBreak > button {color:var(--accent)!important;}",kind:"contrast"},
 {id:"UX-401",role:"admin",state:"dark-desktop-finance-transactions",theme:"dark",selector:'.finHub[data-view=admin] button[aria-label="دریافت CSV"]',textSelector:'.finHub[data-view=admin] button[aria-label="دریافت CSV"]',css:'.dark .desk .finHub[data-view=admin] button[aria-label="دریافت CSV"] {color:var(--accent)!important;}',kind:"contrast"},
 {id:"UX-402",role:"admin",state:"dark-desktop-finance-transactions",theme:"dark",selector:".finHub[data-view=admin] .finState:not([data-kind=done]):not([data-kind=waiting])",textSelector:".finHub[data-view=admin] .finState:not([data-kind=done]):not([data-kind=waiting])",css:".dark .finHub[data-view=admin] .finState:not([data-kind=done]):not([data-kind=waiting]) {color:var(--accent)!important;}",kind:"contrast"},
 {id:"UX-403",role:"coach",state:"active-desktop-exam-dark",theme:"dark",selector:".coachAnalysisCounts > div:nth-child(2) dd",textSelector:".coachAnalysisCounts > div:nth-child(2) dd",css:".dark .coachAnalysisCounts > div:nth-child(2) dd {color:var(--accent)!important;}",kind:"contrast"},
 {id:"UX-404",role:"coach",state:"active-desktop-exam",theme:"light",selector:'.coachAnalysisQuestionList [data-status="غلط"]',textSelector:'.coachAnalysisQuestionList [data-status="غلط"]',css:'.coachAnalysisQuestionList [data-status="غلط"] {color:var(--alert)!important;}',kind:"contrast"},
 {id:"UX-404-dark",role:"coach",state:"active-desktop-exam-dark",theme:"dark",selector:'.coachAnalysisQuestionList [data-status="غلط"]',textSelector:'.coachAnalysisQuestionList [data-status="غلط"]',css:'.coachAnalysisQuestionList [data-status="غلط"] {color:var(--alert)!important;}',kind:"contrast"},
 {id:"UX-405",role:"coach",state:"active-phone-planner",theme:"light",selector:".desk .planner .studioGrid.daily .sheet td input[type=checkbox]",css:".desk .planner .studioGrid.daily .sheet td input[type=checkbox] {width:26px!important;height:26px!important;min-width:26px!important;min-height:26px!important;} .desk .planner .studioGrid.daily .sheet td input[type=checkbox]::before {width:18px;height:18px;}",kind:"target"},
 {id:"UX-406",role:"student",state:"active-compact-subjects-expanded",theme:"light",selector:".studyTrendBlocks",targetSelector:".studyTrendBlocks button.studyTrendCell",css:"@container study (width < 365px) { .studyHome .studyTrend .studyTrendBlocks {grid-template-columns:repeat(auto-fit,minmax(24px,1fr));} }",kind:"target"},
 {id:"UX-407",role:"admin",state:"dark-desktop-finance",theme:"dark",selector:".finHub[data-view=admin] .finTop nav button[aria-current]",textSelector:".finHub[data-view=admin] .finTop nav button[aria-current]",css:".dark .desk .finHub[data-view=admin] .finTop nav button[aria-current] {color:var(--accent)!important;}",kind:"contrast"}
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
 return {text:(e.getAttribute("aria-label")||e.textContent||"").trim().slice(0,120),foreground:c.color,background:b?.slice(0,3).map(Math.round)??null,contrast:ratio===null?null:Math.round(ratio*100)/100,threshold,fontSize:size,fontWeight:weight,rect:{x:r.x,y:r.y,width:r.width,height:r.height},computedWidth:c.width,computedHeight:c.height,hitPointsVisible:hit,center:{x:r.left+r.width/2,y:r.top+r.height/2},gap:c.gap};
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
  let style,restore;const opened=[];
  try{
   await page.evaluate(()=>document.fonts.ready);
   restore=await page.evaluate(()=>({x:scrollX,y:scrollY}));
   // The exam evidence state is normally collapsed. Open it using the actual
   // summary buttons before both captures, then restore it. No data changes.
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
   const loc=page.locator(s.selector+":visible").first();if(!await loc.count()||!await loc.isVisible())throw Error("selector not visible");
   await loc.scrollIntoViewIfNeeded();const scroll=await page.evaluate(()=>({x:scrollX,y:scrollY}));
   const before=await measure(page,s.textSelector||s.targetSelector||s.selector),beforeAxe=await getAxe(page);
   if(!before.count)throw Error("no measurable targets");
   const beforeImage=s.id+"-before.png",afterImage=s.id+"-after.png";
   await page.screenshot({path:resolve(out,beforeImage),animations:"disabled"});
   style=await page.addStyleTag({content:s.css});await page.evaluate(v=>scrollTo(v.x,v.y),scroll);
   await page.waitForTimeout(60);
   const after=await measure(page,s.textSelector||s.targetSelector||s.selector),afterAxe=await getAxe(page);
   await page.screenshot({path:resolve(out,afterImage),animations:"disabled"});
   const sameViewport=before.viewport.width===after.viewport.width&&before.viewport.height===after.viewport.height;
   const sameScroll=Math.abs(before.scrollX-after.scrollX)<=1&&Math.abs(before.scrollY-after.scrollY)<=1;
   const sameContent=JSON.stringify(before.rows.map(x=>x.text))===JSON.stringify(after.rows.map(x=>x.text));
   const noPageOverflow=after.scrollWidth<=Math.max(before.scrollWidth,after.viewport.width)+1;
   const colorOK=s.kind!=="contrast"||before.rows.some(r=>r.contrast!==null&&r.contrast<r.threshold)&&after.rows.every(r=>r.contrast!==null&&r.contrast>=r.threshold);
   const targetOK=s.kind!=="target"||after.minWidth>=24&&after.minHeight>=24;
   const accepted=sameViewport&&sameScroll&&sameContent&&noPageOverflow&&colorOK&&targetOK;
   results.push({...s,before,after,beforeAxe,afterAxe,beforeImage,afterImage,accepted,checks:{sameViewport,sameScroll,sameContent,noPageOverflow,colorOK,targetOK}});
  }catch(e){results.push({...s,error:String(e),accepted:false});}
  finally{if(style)await style.evaluate(e=>e.remove()).catch(()=>{});for(const item of opened.reverse())if(await item.count()&&await item.evaluate(e=>e.open))await item.locator(':scope > summary').click().catch(()=>{});if(restore)await page.evaluate(v=>scrollTo(v.x,v.y),restore).catch(()=>{});}
  await writeFile(resolve(out,"targeted-measurements.json"),JSON.stringify(results,null,2));
 }
}
