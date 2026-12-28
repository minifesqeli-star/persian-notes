/**
 * The app's native customizable select is already themed in experience.css.
 * Legacy engines cannot style the OS picker. Enhance only those single
 * selects in place. The original form control remains the focus owner,
 * preserving labels, validity, FormData, and React/native change events.
 */
type Choice = { source: HTMLOptionElement; disabled: boolean; node: HTMLElement };
type Picker = {
  select: HTMLSelectElement; popup: HTMLElement; choices: Choice[]; active: number;
  attrs: Map<string, string | null>; owner: HTMLElement | null; local: boolean;
  observer?: MutationObserver; resize?: ResizeObserver; frame: number; type: string; typeAt: number;
};
const attrs = ["aria-expanded", "aria-controls", "aria-activedescendant"] as const;
let installed = false, serial = 0;
export function hasThemedNativePicker(select: HTMLSelectElement): boolean {
  return typeof CSS !== "undefined" &&
    CSS.supports("appearance", "base-select") &&
    CSS.supports("selector(select::picker(select))") &&
    getComputedStyle(select).getPropertyValue("appearance") === "base-select";
}
function eligible(select: HTMLSelectElement): boolean {
  return select.isConnected && !select.multiple && select.size <= 1 &&
    !select.matches(":disabled") && !select.hasAttribute("data-native-popup") &&
    select.options.length > 0 && select.getClientRects().length > 0 &&
    !hasThemedNativePicker(select);
}
function closestSelect(target: EventTarget | null): HTMLSelectElement | null {
  return target instanceof Element ? target.closest("select") : null;
}
function popupOwner(select: HTMLSelectElement): HTMLElement | null {
  // Disclosures dismiss on outside pointer/focus; keep the picker in their
  // DOM region even while the platform popover is rendered in the top layer.
  const disclosure=select.closest<HTMLElement>(".accountMenu,.deskMenu,.siteLinks,.moreLinks");
  if(disclosure)return disclosure;
  const parent = select.closest<HTMLDialogElement>("dialog[open]");
  if (!parent) return null;
  try { return parent.matches(":modal") ? parent : null; } catch { return parent; }
}
const normalize = (text: string) => text.trim().toLocaleLowerCase("fa")
  .replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/\u200c/g,"");

export function installThemedSelectFallback(): void {
  if (installed || typeof document === "undefined") return;
  installed = true;
  let current: Picker | null = null;
  let suppress: { select: HTMLSelectElement; at: number; touch?: boolean } | null = null;
  let touch: { select: HTMLSelectElement; id: number; x: number; y: number; moved: boolean } | null = null;
  function close() {
    const p = current; if (!p) return;
    current = null; cancelAnimationFrame(p.frame); p.observer?.disconnect(); p.resize?.disconnect();
    if (p.popup.hasAttribute("popover")) try { p.popup.hidePopover(); } catch {}
    p.popup.remove(); p.select.removeAttribute("data-sampa-picker-open");
    for (const [name,value] of p.attrs) {
      if (value === null) p.select.removeAttribute(name); else p.select.setAttribute(name,value);
    }
  }
  function position(p: Picker): boolean {
    const { select,popup,owner,local } = p;
    if (!eligible(select)) return false;
    const rect = select.getBoundingClientRect(), vv = window.visualViewport, edge = 8;
    let left = (vv?.offsetLeft || 0) + edge, top = (vv?.offsetTop || 0) + edge;
    let right = (vv?.offsetLeft || 0) + (vv?.width || document.documentElement.clientWidth) - edge;
    let bottom = (vv?.offsetTop || 0) + (vv?.height || document.documentElement.clientHeight) - edge;
    let originX = 0, originY = 0;
    if (local && owner) {
      const bounds = owner.getBoundingClientRect();
      left = Math.max(left,bounds.left+edge); right = Math.min(right,bounds.right-edge);
      top = Math.max(top,bounds.top+edge); bottom = Math.min(bottom,bounds.bottom-edge);
      originX = bounds.left + owner.clientLeft - owner.scrollLeft;
      originY = bounds.top + owner.clientTop - owner.scrollTop;
    }
    if (rect.bottom <= top || rect.top >= bottom || rect.right <= left || rect.left >= right || right-left<90) return false;
    const width = Math.min(right-left, Math.max(rect.width,264));
    const rtl = getComputedStyle(select).direction === "rtl"; popup.dir = rtl?"rtl":"ltr";
    popup.style.width = width+"px";
    const x = Math.max(left,Math.min(right-width,rtl?rect.right-width:rect.left));
    const spaceBelow=bottom-rect.bottom-6,spaceAbove=rect.top-top-6;
    const desired=Math.min(408,(bottom-top)*.62,popup.scrollHeight);
    const above=spaceBelow<Math.min(desired,180)&&spaceAbove>spaceBelow;
    const height=Math.min(408,(bottom-top)*.62,above?spaceAbove:spaceBelow);
    if(height<44)return false;
    popup.style.maxHeight=height+"px"; const actual=Math.min(height,popup.getBoundingClientRect().height);
    popup.style.left=(x-originX)+"px";
    popup.style.top=((above?rect.top-6-actual:rect.bottom+6)-originY)+"px";
    popup.dataset.placement=above?"above":"below"; return true;
  }
  function schedule(p=current) {
    if(!p||p.frame)return;
    p.frame=requestAnimationFrame(()=>{p.frame=0;if(current===p&&!position(p))close();});
  }
  function activate(p:Picker,index:number,reveal=true) {
    if(index<0||!p.choices[index]||p.choices[index].disabled)return;
    if(p.active>=0)p.choices[p.active]?.node.removeAttribute("data-active");
    p.active=index; const node=p.choices[index].node; node.dataset.active="true";
    p.select.setAttribute("aria-activedescendant",node.id);
    // Reveal the choice without scrolling the page or changing planner layout.
    if(reveal){const a=p.popup.getBoundingClientRect(),b=node.getBoundingClientRect();
      if(b.top<a.top+6)p.popup.scrollTop+=b.top-a.top-6;
      else if(b.bottom>a.bottom-6)p.popup.scrollTop+=b.bottom-a.bottom+6;}
  }
  function commit(p:Picker,index:number) {
    if(current!==p||!eligible(p.select)){close();return;}
    const c=p.choices[index],s=p.select;
    if(!c||c.disabled||!s.contains(c.source)||c.source.disabled||
      (c.source.parentElement instanceof HTMLOptGroupElement&&c.source.parentElement.disabled))return;
    const next=c.source.index,old=s.selectedIndex;close();
    if(old!==next){s.selectedIndex=next;s.dispatchEvent(new Event("input",{bubbles:true}));s.dispatchEvent(new Event("change",{bubbles:true}));}
    if(s.isConnected)s.focus({preventScroll:true});
  }
  function open(select:HTMLSelectElement):boolean {
    if(!eligible(select))return false;
    if(current?.select===select){close();return true;}close();
    const popup=document.createElement("div");popup.className="sampaSelectChoices";
    popup.id="sampa-select-choices-"+(++serial);popup.setAttribute("role","listbox");
    const labelled=select.getAttribute("aria-labelledby");
    if(labelled)popup.setAttribute("aria-labelledby",labelled);
    else {const label=select.labels?.[0]?.cloneNode(true) as HTMLElement|undefined;
      label?.querySelectorAll("select,input,button,textarea").forEach(n=>n.remove());
      popup.setAttribute("aria-label",select.getAttribute("aria-label")||label?.textContent?.trim()||select.title||"گزینه‌ها");}
    const choices:Choice[]=[];
    function addOption(option:HTMLOptionElement,parent:HTMLElement,groupDisabled=false) {
      if(option.hidden||option.style.display==="none")return;
      const item=document.createElement("div");item.className="sampaSelectChoice";
      item.setAttribute("role","option");item.id=popup.id+"-option-"+choices.length;
      item.dataset.choice=String(choices.length);item.setAttribute("aria-selected",String(option.selected));
      const disabled=option.disabled||groupDisabled;if(disabled)item.setAttribute("aria-disabled","true");
      const label=document.createElement("span");label.textContent=option.label;
      const mark=document.createElement("span");mark.className="sampaSelectMark";mark.setAttribute("aria-hidden","true");mark.textContent="✓";
      item.append(label,mark);parent.append(item);choices.push({source:option,disabled,node:item});
    }
    for(const node of Array.from(select.children)){
      if(node instanceof HTMLOptGroupElement&&!node.hidden){
        const group=document.createElement("div");group.className="sampaSelectGroup";group.setAttribute("role","group");group.setAttribute("aria-label",node.label);
        const title=document.createElement("div");title.className="sampaSelectGroupLabel";title.textContent=node.label;title.setAttribute("aria-hidden","true");group.append(title);
        for(const o of Array.from(node.children))if(o instanceof HTMLOptionElement)addOption(o,group,node.disabled);
        if(group.children.length>1)popup.append(group);
      }else if(node instanceof HTMLOptionElement)addOption(node,popup);
    }
    if(!choices.length)return false;
    const owner=popupOwner(select),popover=typeof popup.showPopover==="function";
    if(popover)popup.setAttribute("popover","manual");
    const p:Picker={select,popup,choices,owner,local:!popover&&!!owner,active:-1,attrs:new Map(attrs.map(n=>[n,select.getAttribute(n)])),frame:0,type:"",typeAt:0};
    popup.style.position=p.local?"absolute":"fixed";(owner||document.body).append(popup);current=p;
    try{select.focus({preventScroll:true});if(popover)popup.showPopover();if(!position(p)){close();return false;}}catch{close();return false;}
    select.dataset.sampaPickerOpen="true";select.setAttribute("aria-expanded","true");select.setAttribute("aria-controls",popup.id);
    const selected=choices.findIndex(o=>o.source.selected&&!o.disabled);
    activate(p,selected<0?choices.findIndex(o=>!o.disabled):selected);
    // Invalidate dynamic options, disabled, detached and hidden anchors.
    p.observer=new MutationObserver(records=>{if(current!==p)return;if(!eligible(select)||records.some(r=>select.contains(r.target)))close();else schedule(p);});
    p.observer.observe(document.body,{subtree:true,childList:true,attributes:true,attributeFilter:["disabled","hidden","open","selected","label","value"]});
    if(typeof ResizeObserver!=="undefined"){p.resize=new ResizeObserver(()=>schedule(p));p.resize.observe(select);}
    popup.addEventListener("pointermove",e=>{if(e.pointerType==="touch")return;const item=(e.target as Element).closest<HTMLElement>("[data-choice]");if(item)activate(p,Number(item.dataset.choice),false);});
    popup.addEventListener("mousedown",e=>e.preventDefault());
    popup.addEventListener("click",e=>{const item=(e.target as Element).closest<HTMLElement>("[data-choice]");if(item)commit(p,Number(item.dataset.choice));});
    return true;
  }
  function step(p:Picker,direction:number,count=1){
    let n=p.active;if(n<0)n=direction>0?-1:p.choices.length;
    for(let i=0;i<count;i++){let q=n+direction;while(q>=0&&q<p.choices.length&&p.choices[q].disabled)q+=direction;if(q<0||q>=p.choices.length)break;n=q;}
    activate(p,n);
  }
  document.addEventListener("keydown",e=>{
    if(e.isComposing||e.ctrlKey||e.metaKey)return;
    const s=closestSelect(e.target);if(!s||!eligible(s))return;const p=current?.select===s?current:null;
    if(!p){ // Alt+Down remains an explicit native picker escape hatch.
      if(e.altKey||![" ","Enter","ArrowDown","ArrowUp"].includes(e.key))return;
      if(open(s)){e.preventDefault();e.stopPropagation();}return;
    }
    if(e.key==="Tab"){close();return;}if(e.altKey&&e.key==="ArrowDown"){close();return;}
    if(e.key==="Escape"||(e.altKey&&e.key==="ArrowUp")){e.preventDefault();e.stopImmediatePropagation();close();return;}
    if(e.key==="Enter"||e.key===" "){e.preventDefault();e.stopImmediatePropagation();commit(p,p.active);return;}
    if(["ArrowDown","ArrowUp","Home","End","PageDown","PageUp"].includes(e.key)){
      e.preventDefault();e.stopImmediatePropagation();const enabled=p.choices.map((o,i)=>o.disabled?-1:i).filter(i=>i>=0);
      if(e.key==="Home"||e.key==="End")activate(p,e.key==="Home"?enabled[0]:enabled[enabled.length-1]);
      else step(p,["ArrowDown","PageDown"].includes(e.key)?1:-1,e.key.startsWith("Page")?5:1);return;
    }
    if(e.key.length===1&&!e.altKey){
      e.preventDefault();e.stopImmediatePropagation();const elapsed=performance.now()-p.typeAt,ch=normalize(e.key);p.typeAt=performance.now();p.type=elapsed>650||p.type===ch?ch:p.type+ch;
      for(let i=1;i<=p.choices.length;i++){const n=(p.active+i)%p.choices.length;if(!p.choices[n].disabled&&normalize(p.choices[n].source.label).startsWith(p.type)){activate(p,n);break;}}
    }
  },true);
  document.addEventListener("pointerdown",e=>{
    const s=closestSelect(e.target);if(current&&e.target instanceof Node&&!current.popup.contains(e.target)&&s!==current.select)close();
    if(e.button!==0||!s||!eligible(s))return;
    if(e.pointerType==="touch"){touch={select:s,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};e.preventDefault();return;}
    if(open(s)){suppress={select:s,at:performance.now()};e.preventDefault();}
  },true);
  document.addEventListener("pointermove",e=>{if(touch?.id===e.pointerId&&Math.hypot(e.clientX-touch.x,e.clientY-touch.y)>10)touch.moved=true;},true);
  document.addEventListener("pointercancel",()=>{touch=null;},true);
  document.addEventListener("pointerup",e=>{if(touch?.id!==e.pointerId)return;const t=touch;touch=null;if(!t.moved&&eligible(t.select)&&open(t.select)){suppress={select:t.select,at:performance.now(),touch:true};e.preventDefault();}},true);
  document.addEventListener("mousedown",e=>{const s=closestSelect(e.target);if(typeof PointerEvent!=="undefined"||e.button!==0||!s||!eligible(s))return;if(open(s)){suppress={select:s,at:performance.now()};e.preventDefault();}},true);
  document.addEventListener("click",e=>{const s=closestSelect(e.target);if(!s||!eligible(s))return;
    if(suppress?.select===s&&performance.now()-suppress.at<800&&(suppress.touch||e.detail!==0)){suppress=null;e.preventDefault();e.stopPropagation();return;}
    if(open(s)){e.preventDefault();e.stopPropagation();}
  },true);
  document.addEventListener("focusin",e=>{if(current&&e.target!==current.select&&e.target instanceof Node&&!current.popup.contains(e.target))close();},true);
  document.addEventListener("change",e=>{if(current?.select===e.target)close();},true);
  document.addEventListener("reset",()=>close(),true);
  document.addEventListener("scroll",e=>{if(current&&e.target instanceof Node&&!current.popup.contains(e.target))schedule();},true);
  window.addEventListener("resize",()=>schedule());
  window.visualViewport?.addEventListener("resize",()=>schedule());
  window.visualViewport?.addEventListener("scroll",()=>schedule());
  window.addEventListener("blur",close);
}
