import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {createRequire} from 'node:module';
const require=createRequire(import.meta.url);
const results=[],root=resolve(process.env.AUDIT_OUT||"build/ux-accessibility");
const seen=new Set(),behaviorSeen=new Set();let candidateCount=0,targetCount=0;
await mkdir(root,{recursive:true});
export function domMetrics(){
 const vis=e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width>0&&r.height>0&&c.visibility==='visible'&&c.display!=='none'&&!e.closest('[inert],[hidden],[aria-hidden="true"]')};
 const selector=e=>{if(e.id)return '#'+CSS.escape(e.id);const parts=[];while(e&&e!==document.body&&parts.length<30){let s=e.tagName.toLowerCase();if(e.classList.length)s+='.'+[...e.classList].slice(0,3).map(CSS.escape).join('.');if(e.parentElement){const sib=[...e.parentElement.children].filter(x=>x.tagName===e.tagName);if(sib.length>1)s+=':nth-of-type('+(sib.indexOf(e)+1)+')'}parts.unshift(s);e=e.parentElement}return 'body > '+parts.join(' > ')};
 const rgb=s=>{const m=s.match(/^rgba?\(\s*([0-9.]+)[, ]+\s*([0-9.]+)[, ]+\s*([0-9.]+)(?:\s*[,/]\s*([0-9.]+))?\s*\)$/);return m?m.slice(1,4).map(Number).concat(m[4]===undefined?1:Number(m[4])):null};
 const composite=(top,bottom)=>{const a=top[3]+bottom[3]*(1-top[3]);return a?[0,1,2].map(i=>(top[i]*top[3]+bottom[i]*bottom[3]*(1-top[3]))/a).concat(a):[0,0,0,0]};
 const lum=c=>[0.2126,0.7152,0.0722].reduce((v,w,i)=>{let p=c[i]/255;return v+w*(p<=0.04045?p/12.92:Math.pow((p+0.055)/1.055,2.4))},0);
 const ratio=(a,b)=>{let x=lum(a),y=lum(b);return (Math.max(x,y)+0.05)/(Math.min(x,y)+0.05)};
 const bg=e=>{let b=[0,0,0,0];for(let a=e;a;a=a.parentElement){const c=getComputedStyle(a);if(c.opacity!=='1'||c.mixBlendMode!=='normal'||c.filter!=='none')return null;if(b[3]<0.999&&c.backgroundImage!=='none')return null;const layer=rgb(c.backgroundColor);if(!layer)return null;b=composite(b,layer);if(b[3]>=0.999)return b}return composite(b,[255,255,255,1])};
 const sample=e=>[...e.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent).join(' ').trim().replace(/\s+/g,' ').slice(0,100);
 const rect=e=>{let r=e.getBoundingClientRect();return {x:Math.round(r.x*10)/10,y:Math.round(r.y*10)/10,width:Math.round(r.width*10)/10,height:Math.round(r.height*10)/10}};
 const controls=[...document.querySelectorAll('a[href],button,input:not([type=hidden]),select,textarea,summary,[role=button],[role=tab],[tabindex]')].filter(vis).filter(e=>!e.matches(':disabled,[aria-disabled=true]')).map(e=>({selector:selector(e),tag:e.tagName,role:e.getAttribute('role'),label:(e.getAttribute('aria-label')||e.textContent||e.getAttribute('title')||'').trim().slice(0,85),rect:rect(e),font:getComputedStyle(e).fontSize,inlineLink:e.tagName==='A'&&e.parentElement&&['P','LI','SPAN'].includes(e.parentElement.tagName)&&sample(e.parentElement).length>15}));
 const small=controls.filter(x=>x.rect.width<24||x.rect.height<24).map(x=>{const c={x:x.rect.x+x.rect.width/2,y:x.rect.y+x.rect.height/2};const intersect=controls.filter(y=>y!==x).some(y=>{if(y.rect.width<24||y.rect.height<24)return Math.hypot(c.x-(y.rect.x+y.rect.width/2),c.y-(y.rect.y+y.rect.height/2))<24;const nx=Math.max(y.rect.x,Math.min(c.x,y.rect.x+y.rect.width)),ny=Math.max(y.rect.y,Math.min(c.y,y.rect.y+y.rect.height));return Math.hypot(nx-c.x,ny-c.y)<12});return {...x,spacingConflict:intersect}});
 let measured=0,excluded=0;const contrasts=[];
 for(const e of [...document.querySelectorAll('body *')].filter(vis)){
   if(!sample(e)||['SCRIPT','STYLE','SVG','OPTION'].includes(e.tagName)||e.closest('svg,canvas,[aria-hidden=true]')||e.matches(':disabled')||e.closest('button:disabled,[aria-disabled=true]'))continue;
   const c=getComputedStyle(e),b=bg(e),f=rgb(c.color);if(!b||!f){excluded++;continue;}
   measured++;const effective=composite(f,b),r=ratio(effective,b),size=parseFloat(c.fontSize),weight=parseInt(c.fontWeight)||400,threshold=size>=24||(size>=18.667&&weight>=700)?3:4.5;
   if(r+0.001<threshold)contrasts.push({selector:selector(e),tag:e.tagName,text:sample(e),ratio:Math.round(r*100)/100,threshold,fg:c.color,bg:b.slice(0,3).map(Math.round),fontPx:size,fontWeight:weight,rect:rect(e)});
 }
 const clippings=[...document.querySelectorAll('body *')].filter(vis).filter(e=>sample(e)&&!e.matches('svg,path,canvas,script,style')&&['hidden','clip'].includes(getComputedStyle(e).overflowX)&&e.scrollWidth>e.clientWidth+2).map(e=>({selector:selector(e),text:sample(e),scrollWidth:e.scrollWidth,width:e.clientWidth,rect:rect(e)})).slice(0,50);
 return {width:innerWidth,height:innerHeight,scrollWidth:document.documentElement.scrollWidth,scrollHeight:document.documentElement.scrollHeight,dir:document.documentElement.dir,lang:document.documentElement.lang,controls:controls.length,smallTargets:small.slice(0,100),contrastMeasured:measured,contrastExcluded:excluded,contrasts:contrasts.slice(0,100),clippings};
}
export async function ax(page){
 const cd=await page.context().newCDPSession(page);try{const {nodes}=await cd.send('Accessibility.getFullAXTree');
 const ctl=nodes.filter(n=>!n.ignored&&['button','link','textField','comboBox','checkBox','radioButton','tab','switch','slider','spinButton','searchBox'].includes(n.role?.value));
 return {controls:ctl.length,nameless:ctl.filter(n=>!String(n.name?.value||'').trim()).map(n=>({role:n.role?.value,backendDOMNodeId:n.backendDOMNodeId})).slice(0,60)};
 }finally{await cd.detach();}
}
export async function keyboard(page,max=30){
 await page.evaluate(()=>{document.activeElement?.blur();scrollTo(0,0)});
 const steps=[];
 for(let j=0;j<max;j++){await page.keyboard.press('Tab');const v=await page.evaluate(()=>{
 const e=document.activeElement,c=getComputedStyle(e),r=e.getBoundingClientRect();
 const x=Math.min(innerWidth-1,Math.max(0,r.left+r.width/2)),y=Math.min(innerHeight-1,Math.max(0,r.top+r.height/2)),hit=document.elementFromPoint(x,y);
 return {tag:e.tagName,id:e.id,classes:String(e.className).slice(0,90),label:(e.getAttribute('aria-label')||e.textContent||e.placeholder||'').trim().slice(0,70),visible:e.matches(':focus-visible'),outline:c.outline,shadow:c.boxShadow,border:c.borderColor,within:r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth,centerHit:!!hit&&(e===hit||e.contains(hit)||hit.contains(e)),rect:{x:r.x,y:r.y,w:r.width,h:r.height}};
 });steps.push(v);if(v.tag==='BODY'&&j>0)break;}
 await page.evaluate(()=>{document.activeElement?.blur();scrollTo(0,0)});
 return steps;
}
export async function motion(page){return page.evaluate(()=>[...document.getAnimations()].map(a=>({target:a.effect?.target?.tagName,classes:String(a.effect?.target?.className||'').slice(0,100),playState:a.playState,timing:a.effect?.getTiming(),duration:a.effect?.getComputedTiming()?.duration})).slice(0,80));}
export async function measureTextResize(page){
 const before=await page.evaluate(domMetrics); await page.evaluate(()=>{
  const els=[...document.querySelectorAll('body *')].filter(e=>e.getBoundingClientRect().width>0&&([...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())||e.matches('input,button,textarea,select')));
  const sizes=els.map(e=>({e,size:parseFloat(getComputedStyle(e).fontSize)}));
  for(const {e,size} of sizes){e.setAttribute('data-audit-previous-style',e.getAttribute('style')||'');e.style.setProperty('font-size',(size*2)+'px','important')}
 });const after=await page.evaluate(domMetrics);await page.evaluate(()=>{for(const e of document.querySelectorAll('[data-audit-previous-style]')){e.setAttribute('style',e.getAttribute('data-audit-previous-style'));e.removeAttribute('data-audit-previous-style')}});
 return {before:{scrollWidth:before.scrollWidth,clippings:before.clippings},after:{scrollWidth:after.scrollWidth,clippings:after.clippings},method:'temporary computed 2x font size stress, not actual browser zoom'};
}
async function axeScan(page){
 try{
  if(!await page.evaluate(()=>!!window.axe)){const script=await readFile(require.resolve("axe-core/axe.min.js"),"utf8");await page.addScriptTag({content:script});}
  const a=await page.evaluate(async()=>await window.axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
  return {violations:a.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,helpUrl:v.helpUrl,nodes:v.nodes.slice(0,30).map(n=>({target:n.target,failureSummary:n.failureSummary,contrast:n.any.map(k=>k.data).filter(Boolean)}))})),incomplete:a.incomplete.map(v=>({id:v.id,count:v.nodes.length})),passes:a.passes.map(v=>v.id)};
 }catch(e){return {error:String(e)};}
}
const rgb=(x)=>x.map(v=>{let p=v/255;return p<=.04045?p/12.92:Math.pow((p+.055)/1.055,2.4)});
const lum=x=>rgb(x).reduce((n,v,i)=>n+v*[.2126,.7152,.0722][i],0);
const contrast=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
async function preview(page,candidate,theme,contextLabel){
 const key=JSON.stringify([contextLabel.split(":")[0],candidate.tag,candidate.selector.split(" > ").slice(-2).join(">"),candidate.fg,candidate.bg,theme]);
 if(seen.has(key)||candidateCount>=10)return null;
 const el=page.locator(candidate.selector);
 if(await el.count()!==1||!await el.isVisible())return null;
 if(candidate.rect.width<5||candidate.rect.height<5||candidate.text.length<2)return null;
 // No global overrides. Use existing palette shades and check exact rendered foreground/background.
 const colors=theme==="dark"?[{hex:"#FFF8FF",rgb:[255,248,255]},{hex:"#DDFA77",rgb:[221,250,119]},{hex:"#33203f",rgb:[51,32,63]}]:[{hex:"#33203f",rgb:[51,32,63]},{hex:"#8E2C72",rgb:[142,44,114]},{hex:"#FFF8FF",rgb:[255,248,255]}];
 const chosen=colors.find(c=>contrast(c.rgb,candidate.bg)>=candidate.threshold);
 if(!chosen)return null;
 const state=await el.evaluate(e=>({style:e.getAttribute('style'),x:scrollX,y:scrollY}));
 const index=++candidateCount;const id="candidate-"+process.env.AUDIT_ROLE+"-"+String(index).padStart(2,'0');
 try{
  await el.scrollIntoViewIfNeeded();const scroll=await page.evaluate(()=>({x:scrollX,y:scrollY}));
  const before=await el.boundingBox();if(!before)return null;
  await page.screenshot({path:resolve(root,id+"-before.png"),animations:"disabled"});
  await el.evaluate((e,col)=>e.style.setProperty("color",col,"important"),chosen.hex);
  const computed=await el.evaluate(e=>getComputedStyle(e).color);
  const after=await el.boundingBox(),afterScroll=await page.evaluate(()=>({x:scrollX,y:scrollY}));
  const current=await page.evaluate(domMetrics);
  if(!after||Math.abs(afterScroll.y-scroll.y)>1||Math.abs(afterScroll.x-scroll.x)>1||current.contrasts.some(x=>x.selector===candidate.selector&&x.text===candidate.text))return null;
  await page.screenshot({path:resolve(root,id+"-after.png"),animations:"disabled"});
  seen.add(key);
  return {id,kind:"contrast candidate",context:contextLabel,selector:candidate.selector,text:candidate.text,viewport:page.viewportSize(),theme,scroll,beforeImage:id+"-before.png",afterImage:id+"-after.png",before:candidate,after:{fg:computed,ratio:Math.round(contrast(chosen.rgb,candidate.bg)*100)/100,rect:after},source:"isolated inline color override only; actual candidate DOM unchanged after restore"};
 }finally{
  await el.evaluate((e,s)=>{if(s.style===null)e.removeAttribute('style');else e.setAttribute('style',s.style);},state);await page.evaluate(s=>scrollTo(s.x,s.y),state);
 }
}

async function previewTarget(page,target,theme,contextLabel){
 if(targetCount>=6||!target.spacingConflict||target.inlineLink||!['BUTTON'].includes(target.tag))return null;
 const key="target:"+JSON.stringify([target.selector.split(" > ").slice(-2).join(">"),theme]);if(seen.has(key))return null;
 const el=page.locator(target.selector);if(await el.count()!==1||!await el.isVisible())return null;
 if(target.rect.width<4||target.rect.height<4)return null;
 const state=await el.evaluate(e=>({style:e.getAttribute('style'),x:scrollX,y:scrollY,sw:document.documentElement.scrollWidth}));
 const id="target-"+process.env.AUDIT_ROLE+"-"+String(++targetCount).padStart(2,'0');
 try{
  await el.scrollIntoViewIfNeeded();const scroll=await page.evaluate(()=>({x:scrollX,y:scrollY}));
  const before=await el.boundingBox();if(!before)return null;
  await page.screenshot({path:resolve(root,id+"-before.png"),animations:"disabled"});
  await el.evaluate(e=>{e.style.setProperty("min-inline-size","24px","important");e.style.setProperty("min-block-size","24px","important");});
  const after=await el.boundingBox(),afterScroll=await page.evaluate(()=>({x:scrollX,y:scrollY,sw:document.documentElement.scrollWidth}));
  if(!after||after.width<24||after.height<24||afterScroll.sw>state.sw+1||Math.abs(afterScroll.y-scroll.y)>1||Math.abs(afterScroll.x-scroll.x)>1)return null;
  await page.screenshot({path:resolve(root,id+"-after.png"),animations:"disabled"});
  seen.add(key);
  return {id,kind:"target-size candidate",context:contextLabel,selector:target.selector,text:target.label,viewport:page.viewportSize(),theme,scroll,beforeImage:id+"-before.png",afterImage:id+"-after.png",before:{rect:before,spacingConflict:true},after:{rect:after,scrollWidth:afterScroll.sw},source:"isolated min-inline-size:24px;min-block-size:24px override only; actual candidate DOM restored"};
 }finally{
  await el.evaluate((e,s)=>{if(s.style===null)e.removeAttribute('style');else e.setAttribute('style',s.style);},state);await page.evaluate(s=>scrollTo(s.x,s.y),state);
 }
}

export async function auditCapture(page,opts={}){
 const filename=String(opts.path||"state").split("/").at(-1).replace(/\.png$/,"");
 if(filename.endsWith("-viewport")||filename.includes("failure"))return;
 const contextLabel=(process.env.AUDIT_ROLE||"public")+":"+filename;
 try{
  await page.evaluate(()=>document.fonts.ready);
  const m=await page.evaluate(domMetrics), theme=await page.evaluate(()=>document.documentElement.classList.contains("dark")?"dark":"light");
  const row={context:contextLabel,route:new URL(page.url()).pathname+new URL(page.url()).hash,viewport:page.viewportSize(),theme,...m,ax:await ax(page)};
  if([390,1366].includes(m.width)){row.axe=await axeScan(page);}
  if([390,1366].includes(m.width)&&row.contrasts.length){
   row.candidates=[];for(const item of row.contrasts.filter(x=>x.ratio<x.threshold-.08).slice(0,12)){
    const p=await preview(page,item,theme,contextLabel).catch(()=>null);if(p){row.candidates.push(p);if(row.candidates.length>=3)break;}
   }
  }
  if([390,1366].includes(m.width)&&m.smallTargets.length){
   row.targetCandidates=[];for(const t of m.smallTargets.filter(x=>x.spacingConflict&&!x.inlineLink)){
    const p=await previewTarget(page,t,theme,contextLabel).catch(()=>null);if(p){row.targetCandidates.push(p);if(row.targetCandidates.length>=2)break;}
   }
  }
  const behaviorKey=(process.env.AUDIT_ROLE||"public")+":"+m.width+":"+theme;
  if(process.env.AUDIT_ROLE!=="public"&&[320,390,1366].includes(m.width)&&!behaviorSeen.has(behaviorKey)){
   behaviorSeen.add(behaviorKey);
   const restore=await page.evaluate(()=>{window.__uxAuditPrevFocus=document.activeElement;return{x:scrollX,y:scrollY}});
   try{row.keyboard=await keyboard(page,18);row.motionReduce=await motion(page);await page.emulateMedia({reducedMotion:'no-preference'});row.motionStandard=await motion(page);await page.emulateMedia({reducedMotion:'reduce'});row.textResize=await measureTextResize(page);}
   finally{await page.evaluate(s=>{const e=window.__uxAuditPrevFocus;delete window.__uxAuditPrevFocus;if(e?.isConnected&&e!==document.body)e.focus({preventScroll:true});scrollTo(s.x,s.y)},restore)}
  }
  results.push(row);
 }catch(e){results.push({context:contextLabel,error:String(e)});}
 await writeFile(resolve(root,"measurements.json"),JSON.stringify(results,null,2));
}
