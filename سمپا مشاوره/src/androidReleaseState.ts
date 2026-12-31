import {useEffect,useState} from "react";
import {ANDROID_RELEASE_MANIFEST,parseAndroidRelease,installedAndroid,type AndroidRelease,type InstalledAndroid} from "../androidRelease";
declare global{interface Window{__sampaNativeBridge?:boolean;__sampaNativeApp?:unknown;__sampaNativeUpdate?:(path:string)=>void;}}
export type ReleaseState={status:"idle"|"loading"|"offline"|"unknown"}|{status:"ready";release:AndroidRelease};
export function useAndroidRelease(enabled:boolean){
 const [state,set]=useState<ReleaseState>({status:"idle"}),[attempt,retry]=useState(0);
 useEffect(()=>{
  if(!enabled)return;
  const c=new AbortController();let active=true;
  const timer=setTimeout(()=>c.abort(),7000);set({status:"loading"});
  fetch(ANDROID_RELEASE_MANIFEST,{cache:"no-store",credentials:"omit",signal:c.signal})
    .then(async r=>{const release=r.ok?parseAndroidRelease(await r.json()):undefined;if(active)set(release?{status:"ready",release}:{status:"unknown"})})
    .catch(()=>{if(active)set({status:navigator.onLine===false?"offline":"unknown"})})
    .finally(()=>clearTimeout(timer));
  return()=>{active=false;clearTimeout(timer);c.abort()};
 },[enabled,attempt]);
 return {state,check:()=>retry(a=>a+1)};
}
export function useInstalledAndroid(enabled:boolean){
 const [value,set]=useState<InstalledAndroid>({kind:"web"});
 useEffect(()=>{
  if(!enabled)return;
  const read=()=>{const v=installedAndroid(window.__sampaNativeApp,window.__sampaNativeBridge===true);set(old=>JSON.stringify(old)===JSON.stringify(v)?old:v);return v.kind!=="web"};
  if(read())return;
  // Old native bridge is injected shortly after Desk is visible; no API call
  // or account wait for detection. Website browsers never receive a popup.
  const tick=setInterval(()=>{if(read())clearInterval(tick)},250),stop=setTimeout(()=>clearInterval(tick),7000);
  window.addEventListener("sampa-native-app-info",read);
  return()=>{clearInterval(tick);clearTimeout(stop);window.removeEventListener("sampa-native-app-info",read)};
 },[enabled]);
 useEffect(()=>{if(!enabled)return;const sync=()=>set(installedAndroid(window.__sampaNativeApp,window.__sampaNativeBridge===true));window.addEventListener("sampa-native-app-info",sync);return()=>window.removeEventListener("sampa-native-app-info",sync)},[enabled]);
 return value;
}
