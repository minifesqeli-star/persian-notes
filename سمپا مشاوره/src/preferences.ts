import {useEffect,useState} from "react";
export type ThemePreference="light"|"dark"|"system";
const event="sampa-preference-change";
const query="(prefers-color-scheme: dark)";
export function themePreference():ThemePreference{
 const saved=typeof window==="undefined"?null:localStorage.getItem("consult.theme");
 return saved==="dark"||saved==="system"?saved:"light";
}
// Only a visual preference supplied by the native host, never an auth or access signal.
export function systemDark(){
 if(typeof window==="undefined")return false;
 try{const native=sessionStorage.getItem("sampa.native.system-dark");if(native==="true"||native==="false")return native==="true";}catch{}
 return matchMedia(query).matches;
}
export const darkTheme=()=>themePreference()==="dark"||themePreference()==="system"&&systemDark();
const announce=()=>window.dispatchEvent(new Event(event));
export function applyTheme(){document.documentElement.classList.toggle("dark",darkTheme());}
export function setThemePreference(next:ThemePreference){
 localStorage.setItem("consult.theme",next);applyTheme();announce();
}
export const readAccessibility=(key:"readable"|"contrast")=>typeof window!=="undefined"&&localStorage.getItem("consult."+key)==="true";
export function setAccessibility(key:"readable"|"contrast",value:boolean){
 localStorage.setItem("consult."+key,String(value));document.documentElement.classList.toggle(key,value);announce();
}
export function installPreferences(){
 const system=matchMedia(query);
 const sync=()=>{applyTheme();for(const key of ["readable","contrast"] as const)document.documentElement.classList.toggle(key,readAccessibility(key));announce();};
 system.addEventListener("change",sync);
 window.addEventListener("storage",sync);
 window.addEventListener("sampa-native-system-theme",sync);
 sync();
}
export function usePreferences(){
 const [snapshot,setSnapshot]=useState(()=>({theme:themePreference(),dark:darkTheme(),readable:readAccessibility("readable"),contrast:readAccessibility("contrast")}));
 useEffect(()=>{const update=()=>setSnapshot({theme:themePreference(),dark:darkTheme(),readable:readAccessibility("readable"),contrast:readAccessibility("contrast")});window.addEventListener(event,update);update();return()=>window.removeEventListener(event,update);},[]);
 return snapshot;
}
function useMediaMatch(query:string){
 const [matched,setMatched]=useState(()=>typeof window!=="undefined"&&matchMedia(query).matches);
 useEffect(()=>{const media=matchMedia(query),sync=()=>setMatched(media.matches);media.addEventListener("change",sync);sync();return()=>media.removeEventListener("change",sync)},[query]);
 return matched;
}
/** Real viewport and pointing capability; a coarse-only tablet keeps its adaptive UI. */
export function useDesktopStudentWindow(){
 return useMediaMatch("(min-width:1024px) and (hover:hover) and (pointer:fine), (min-width:1200px) and (any-hover:hover) and (any-pointer:fine)");
}
export function usePhoneLayout(maxWidth=480){
 return useMediaMatch(`(max-width: ${maxWidth}px), (pointer: coarse) and (max-width: 980px) and (max-height: 480px)`);
}
