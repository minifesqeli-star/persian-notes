import {useEffect,useState} from "react";
import {DownloadIcon,RefreshIcon} from "@solar-icons/react/bold-duotone";
import {type AndroidRelease,type InstalledAndroid,updateStatus} from "../androidRelease";
import {useAndroidRelease,useInstalledAndroid,type ReleaseState} from "./androidReleaseState";
import {Modal} from "./ui";
import "./androidUpdate.css";
export function useAndroidUpdate(enabled:boolean){
 const installed=useInstalledAndroid(enabled),result=useAndroidRelease(enabled&&installed.kind!=="web");
 return {...result,installed};
}
export type AndroidUpdateState=ReturnType<typeof useAndroidUpdate>;
const labels={available:"نسخهٔ جدید",current:"به‌روز",unknown:"نامشخص"};
export function versionStatus(info:AndroidUpdateState){
 if(info.state.status==="loading")return "در حال بررسی";
 if(info.state.status==="offline")return "بدون اتصال";
 return labels[updateStatus(info.installed,info.state.status==="ready"?info.state.release:undefined)];
}
function DownloadActions({release}:{release:AndroidRelease}){
 const [copy,setCopy]=useState(false);
 const url=location.origin+release.downloadPath;
 return <div className="updateActions">
  {window.__sampaNativeUpdate?<button className="primary" onClick={()=>window.__sampaNativeUpdate?.(release.downloadPath)}><DownloadIcon aria-hidden="true"/> دانلود نسخهٔ جدید</button>:<a className="primary" href={release.downloadPath} download><DownloadIcon aria-hidden="true"/> دانلود نسخهٔ جدید</a>}
  {!window.__sampaNativeUpdate&&<><button type="button" className="ghost" onClick={async()=>{try{await navigator.clipboard.writeText(url);setCopy(true)}catch{setCopy(true)}}}>کپی لینک دانلود</button>{copy&&<input aria-label="لینک رسمی دانلود" value={url} readOnly onFocus={e=>e.target.select()} dir="ltr"/>}</>}
 </div>;
}
export function AndroidUpdatePanel({info}:{info:AndroidUpdateState}){
 const r=info.state.status==="ready"?info.state.release:undefined,status=updateStatus(info.installed,r);
 return <section className="appUpdatePanel" aria-label="به‌روزرسانی">
  <dl><div><dt>نسخهٔ نصب‌شده</dt><dd>{info.installed.kind==="installed"?info.installed.version:"قابل تشخیص نیست"}</dd></div><div><dt>آخرین نسخهٔ منتشرشده</dt><dd>{r?.version??"—"}</dd></div><div><dt>وضعیت</dt><dd role="status">{versionStatus(info)}</dd></div></dl>
  {status==="available"&&r&&<DownloadActions release={r}/>}
  <button type="button" className="updateCheck" disabled={info.state.status==="loading"} onClick={info.check}><RefreshIcon aria-hidden="true"/> بررسی به‌روزرسانی</button>
 </section>;
}
const seen=new Set<number>();
export function AndroidUpdatePrompt({info,enabled}:{info:AndroidUpdateState;enabled:boolean}){
 const r=info.state.status==="ready"?info.state.release:undefined;
 const available=updateStatus(info.installed,r)==="available";
 const [open,setOpen]=useState(false);
 useEffect(()=>{
  if(!enabled||!r||!available)return;const code=r.versionCode,key="sampa.update.notice."+code;
  if(seen.has(code))return;
  try{const t=Number(localStorage.getItem(key));if(t>0&&Date.now()-t<86400000&&t<=Date.now())return}catch{}
  let n=0;const timer=setInterval(()=>{
   if(++n>20){clearInterval(timer);return;}
   if(document.hidden||document.querySelector("dialog[open]")||window.location.search.includes("purchase-v2=")||window.location.search.includes("payment="))return;
   clearInterval(timer);seen.add(code);
   try{localStorage.setItem(key,String(Date.now()))}catch{}
   setOpen(true);
  },650);
  return()=>clearInterval(timer);
 },[enabled,r?.versionCode,available]);
 if(!open||!r||!available)return null;
 return <Modal title="نسخهٔ جدید آماده‌ست" close={()=>setOpen(false)}><p>نسخهٔ {r.version} سمپا مشاوره منتشر شده.</p><DownloadActions release={r}/><button type="button" className="ghost" onClick={()=>setOpen(false)}>بعداً</button></Modal>;
}
