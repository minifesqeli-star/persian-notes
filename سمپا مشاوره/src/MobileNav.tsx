import { MenuDotsIcon, Book2Icon, TuningIcon } from "@solar-icons/react/bold-duotone";
import { useState, type CSSProperties } from "react";
import "./mobileNotch.css";
import { useDisclosure } from "./Navigation";
import {usePhoneLayout} from "./preferences";
import {mobilePrimaryOrder} from "../settingsRoutes";
export function MobileNav({items,page,go}:{items:[string,typeof Book2Icon][];page:string;go:(p:string)=>void}) {
 const phone=usePhoneLayout(767);
 const [more,show]=useState(false);
 const menu=useDisclosure(more,()=>show(false));
 const coach=items.some(([name])=>name==="دانش‌آموزان");
 const primary=phone?mobilePrimaryOrder(items.map(([name])=>name),coach).map(name=>items.find(([n])=>n===name)!):items.slice(0,4);
 const extra=items.filter(([n])=>!primary.some(([p])=>p===n));
 const hasMore=phone||extra.length>0;
 const count=primary.length+(hasMore?1:0);
 if(!count)return null;
 const selected=primary.findIndex(([name])=>name===page);
 const position=selected>=0?selected:hasMore&&(page==="بیشتر"||extra.some(([n])=>n===page))?primary.length:-1;
 const geometry={"--nav-count":count,"--nav-notch-x":position<0?"-100px":`${100-(position+.5)*100/count}%`} as CSSProperties;
 const label=(name:string)=>phone&&coach?name==="خانه"?"پرونده":name==="برنامه"?"برنامه‌ساز":name:name;
 const button=([name,Icon]:[string,typeof Book2Icon])=><button key={name} data-route={name} aria-current={page===name?"page":undefined} onClick={()=>{show(false);go(name);window.scrollTo({top:0});}}><span className="mobileTabIcon"><Icon aria-hidden="true"/></span><span className="mobileTabText">{label(name)}</span></button>;
 return <nav className={"mobile-tabs"+(phone?" phoneCapsuleNav":"")} aria-label="بخش‌های پنل" style={geometry}>
 {primary.map(button)}
 {hasMore&&(phone?<button data-route="بیشتر" aria-current={position===primary.length?"page":undefined} onClick={()=>{show(false);go("بیشتر")}}><span className="mobileTabIcon"><TuningIcon aria-hidden="true"/></span><span className="mobileTabText">بیشتر</span></button>:<button aria-current={position===primary.length?"page":undefined} {...menu.button} onClick={()=>show(!more)}><span className="mobileTabIcon"><MenuDotsIcon aria-hidden="true"/></span><span className="mobileTabText">بیشتر</span></button>)}
 {!phone&&more&&<div {...menu.panel} className="moreLinks" role="group" aria-label="بخش‌های دیگر">{extra.map(button)}</div>}
 </nav>;
}
