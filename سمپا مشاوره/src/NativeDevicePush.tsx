import {useEffect,useState} from "react";
import {Push} from "./Chat";
declare global{interface Window{__sampaNativePushAction?:(a:"status"|"enable"|"disable"|"settings")=>void;}}
const labels:Record<string,string>={active:"اعلان گوشی فعال است.",inactive:"اعلان گوشی فعال نیست.",permission:"با اجازهٔ سیستم می‌توانی اعلان دریافت کنی.",unavailable:"ارسال اعلان روی سرور هنوز فعال نشده است.",unsupported:"این نسخه از برنامه از اعلان گوشی پشتیبانی نمی‌کند.",error:"ثبت اعلان انجام نشد. دوباره تلاش کن.",local_off:"اعلان گوشی در دستگاه خاموش شد؛ همگام‌سازی سرور تأیید نشد."};
export function NativeDevicePush({enabled=true}:{enabled?:boolean}){
 const [native,setNative]=useState(!!window.__sampaNativePushAction),[state,setState]=useState(""),[busy,setBusy]=useState(false);
 useEffect(()=>{
  if(!enabled)return;
  let timer:number|undefined;
  const ready=()=>{setNative(true);window.__sampaNativePushAction?.("status");};
  const status=(e:Event)=>{const s=(e as CustomEvent).detail?.state;if(typeof s==="string"&&s in labels){setState(s);setBusy(false);window.clearTimeout(timer);}};
  const focus=()=>window.__sampaNativePushAction?.("status");
  window.addEventListener("sampa-native-push-ready",ready);window.addEventListener("sampa-native-push-status",status);window.addEventListener("focus",focus);
  if(window.__sampaNativePushAction)ready();
  else timer=window.setTimeout(()=>{if(window.__sampaNativePushAction)ready();},300);
  return()=>{window.removeEventListener("sampa-native-push-ready",ready);window.removeEventListener("sampa-native-push-status",status);window.removeEventListener("focus",focus);window.clearTimeout(timer);};
 },[enabled]);
 useEffect(()=>{if(!busy)return;const t=window.setTimeout(()=>{setBusy(false);setState("error");},100000);return()=>window.clearTimeout(t);},[busy]);
 if(!enabled||!native)return <Push/>;
 const send=(a:"enable"|"disable"|"settings")=>{setBusy(true);window.__sampaNativePushAction?.(a);};
 return <><small role="status">{labels[state]||"در حال بررسی وضعیت اعلان گوشی…"}</small>
 {state!=="unsupported"&&state!=="unavailable"&&state&&<button type="button" disabled={busy} onClick={()=>send(state==="active"?"disable":"enable")}>{busy?"در حال بررسی…":state==="active"?"غیرفعال کردن اعلان گوشی":"فعال کردن اعلان گوشی"}</button>}
 {state==="permission"&&<button type="button" disabled={busy} onClick={()=>send("settings")}>تنظیمات اعلان گوشی</button>}</>;
}
