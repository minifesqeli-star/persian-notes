import {useEffect,useState} from "react";
import {Push} from "./Chat";
import {api} from "./ui";
declare global{interface Window{__sampaNativePushAction?:(a:"status"|"enable"|"disable"|"settings")=>void;}}
const labels:Record<string,string>={active:"اعلان گوشی فعال است.",inactive:"اعلان گوشی فعال نیست.",permission:"با اجازهٔ سیستم می‌توانی اعلان دریافت کنی.",unavailable:"ارسال اعلان روی سرور هنوز فعال نشده است.",unsupported:"این نسخه از برنامه از اعلان گوشی پشتیبانی نمی‌کند.",error:"ثبت اعلان انجام نشد. دوباره تلاش کن.",local_off:"اعلان گوشی در دستگاه خاموش شد؛ همگام‌سازی سرور تأیید نشد."};
export function NativeDevicePush({enabled=true,testMode=false}:{enabled?:boolean;testMode?:boolean}){
 const [native,setNative]=useState(!!window.__sampaNativePushAction),[state,setState]=useState(""),[busy,setBusy]=useState(false);
 const [testBusy,setTestBusy]=useState(false),[testStatus,setTestStatus]=useState("");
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
 async function runTest(){if(testBusy||!testMode||state!=="active")return;setTestBusy(true);setTestStatus("");try{await api("native-push/test",{confirm:true});setTestStatus("درخواست آزمایشی در صف ثبت شد؛ تحویل هنوز تأیید نشده است.");}catch(e){setTestStatus(e instanceof Error?e.message:"ثبت درخواست آزمایشی تأیید نشد.");}finally{setTestBusy(false);}}
 const send=(a:"enable"|"disable"|"settings")=>{setBusy(true);window.__sampaNativePushAction?.(a);};
 return <><small role="status">{labels[state]||"در حال بررسی وضعیت اعلان گوشی…"}</small>
 {state!=="unsupported"&&state!=="unavailable"&&state&&<button type="button" disabled={busy} onClick={()=>send(state==="active"?"disable":"enable")}>{busy?"در حال بررسی…":state==="active"?"غیرفعال کردن اعلان گوشی":"فعال کردن اعلان گوشی"}</button>}
 {testMode&&state==="active"&&<div><button type="button" disabled={testBusy} onClick={()=>void runTest()}>{testBusy?"در حال ثبت…":"ارسال اعلان آزمایشی"}</button><small>یک اعلان نمونه، فقط به گوشی‌های ثبت‌شده همین حساب؛ نشان‌دهنده رویداد واقعی نیست.</small>{testStatus&&<small role="status">{testStatus}</small>}</div>}
 {state==="permission"&&<button type="button" disabled={busy} onClick={()=>send("settings")}>تنظیمات اعلان گوشی</button>}</>;
}
