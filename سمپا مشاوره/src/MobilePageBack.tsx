import {createContext,useCallback,useContext,useLayoutEffect,useMemo,useRef,useState,type ReactNode} from "react";
import {usePhoneLayout} from "./preferences";
import "./mobilePageBack.css";

type Options={title:string;onBack:()=>unknown;disabled?:boolean;priority?:number;enabled?:boolean;label?:string};
type Entry={title:string;onBack:()=>unknown;disabled:boolean;priority:number;label:string};
const Registry=createContext<{mobile:boolean;register:(e:Entry)=>()=>void}|null>(null);
const Current=createContext<Entry|undefined>(undefined);
const Scope=createContext(true);

/** Higher priority belongs to deeper pages; unmount removes its own registration. */
export function MobileBackProvider({children}:{children:ReactNode}){
 const mobile=usePhoneLayout(767),[entries,set]=useState<Entry[]>([]);
 const register=useCallback((entry:Entry)=>{
  set(rows=>[...rows,entry]);
  return()=>set(rows=>rows.filter(e=>e!==entry));
 },[]);
 const registry=useMemo(()=>({mobile,register}),[mobile,register]);
 const active=mobile?entries.reduce<Entry|undefined>((best,e)=>!best||e.priority>=best.priority?e:best,undefined):undefined;
 return <Registry.Provider value={registry}><Current.Provider value={active}>{children}</Current.Provider></Registry.Provider>;
}
export function MobileBackScope({enabled,children}:{enabled:boolean;children:ReactNode}){
 return <Scope.Provider value={enabled}>{children}</Scope.Provider>;
}
export function useMobilePageBack({title,onBack,disabled=false,priority=10,enabled=true,label="بازگشت"}:Options){
 const registry=useContext(Registry),scope=useContext(Scope),latest=useRef(onBack);latest.current=onBack;
 const active=!!registry?.mobile&&scope&&enabled;
 useLayoutEffect(()=>active&&registry?registry.register({title,disabled,priority,label,onBack:()=>latest.current()}):undefined,[registry,active,title,disabled,priority,label]);
 return active;
}
export function MobilePageBack({children,...options}:Options&{children:ReactNode}){
 return useMobilePageBack(options)?null:children;
}
export function MobileBackSlot({children}:{children:ReactNode}){
 const entry=useContext(Current);
 return entry?<div className="sampa-page-context" dir="rtl">
  <button type="button" className="sampa-page-back" aria-label={entry.label} disabled={entry.disabled} onClick={entry.onBack}>
   <svg aria-hidden="true" focusable="false" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12h15m-6.5-6.5L19 12l-6.5 6.5"/></svg>
  </button><h2 className="sampa-page-title">{entry.title}</h2>
 </div>:children;
}
