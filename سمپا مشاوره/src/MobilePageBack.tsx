import {createContext,useCallback,useContext,useLayoutEffect,useRef,useState,type ReactNode} from "react";
import {usePhoneLayout} from "./preferences";
import "./mobilePageBack.css";
type Options={title:string;onBack:()=>unknown;disabled?:boolean;priority?:number;enabled?:boolean;label?:string};
type Entry=[title:string,back:()=>unknown,priority:number,disabled:boolean,label:string];
const Registry=createContext<((e:Entry)=>()=>void)|null>(null);
const Current=createContext<Entry|undefined>(undefined);

/** A deeper mounted route takes precedence; unmount removes its own registration. */
export function MobileBackProvider({children}:{children:ReactNode}){
 const mobile=usePhoneLayout(767),[entries,set]=useState<Entry[]>([]);
 const register=useCallback((entry:Entry)=>{
  set(rows=>[...rows,entry]);
  return()=>set(rows=>rows.filter(e=>e!==entry));
 },[]);
 const active=mobile?entries.reduce<Entry|undefined>((best,e)=>!best||e[2]>=best[2]?e:best,undefined):undefined;
 return <Registry.Provider value={mobile?register:null}><Current.Provider value={active}>{children}</Current.Provider></Registry.Provider>;
}
export function MobileBackScope({enabled,children}:{enabled:boolean;children:ReactNode}){
 const register=useContext(Registry);
 return <Registry.Provider value={enabled?register:null}>{children}</Registry.Provider>;
}
export function useMobilePageBack({title,onBack,disabled=false,priority=10,enabled=true,label="بازگشت"}:Options){
 const register=useContext(Registry),latest=useRef(onBack);latest.current=onBack;
 useLayoutEffect(()=>enabled&&register?register([title,()=>latest.current(),priority,disabled,label]):undefined,[register,enabled,title,disabled,priority,label]);
 return !!register&&enabled;
}
export function MobilePageBack({children,...options}:Options&{children:ReactNode}){
 return useMobilePageBack(options)?null:children;
}
export function MobileBackSlot({children}:{children:ReactNode}){
 const entry=useContext(Current);
 return entry?<div className="sampa-page-context" dir="rtl">
  <button type="button" className="sampa-page-back" aria-label={entry[4]} disabled={entry[3]} onClick={entry[1]}/><h2 className="sampa-page-title">{entry[0]}</h2>
 </div>:children;
}
