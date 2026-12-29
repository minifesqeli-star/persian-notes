import {useEffect,useState} from "react";
import {BellIcon,SmartphoneIcon,CheckCircleIcon} from "@solar-icons/react/bold-duotone";
import {Push} from "./Chat";
import {api} from "./ui";
import "./notificationDevice.css";
declare global{interface Window{__sampaNativePushAction?:(a:"status"|"enable"|"disable"|"settings")=>void;}}
const labels:Record<string,string>={active:"فعال",inactive:"خاموش",permission:"اجازه لازم است.",unavailable:"فعلاً در دسترس نیست.",unsupported:"در این نسخه در دسترس نیست.",error:"دوباره تلاش کن.",local_off:"خاموش شد؛ دوباره بررسی کن."};
export function NativeDevicePush({enabled=true,testMode=false}:{enabled?:boolean;testMode?:boolean}){
 const [native,setNative]=useState(!!window.__sampaNativePushAction),[state,setState]=useState(""),[busy,setBusy]=useState(false);
 const [testBusy,setTestBusy]=useState(false),[testStatus,setTestStatus]=useState("");
 useEffect(()=>{
  let timer:number|undefined;
  const ready=()=>{setNative(true);if(enabled)window.__sampaNativePushAction?.("status");};
  const status=(e:Event)=>{const s=(e as CustomEvent).detail?.state;if(typeof s==="string"&&s in labels){setState(s);setBusy(false);window.clearTimeout(timer);}};
  const focus=()=>{if(enabled)window.__sampaNativePushAction?.("status");};
  window.addEventListener("sampa-native-push-ready",ready);window.addEventListener("sampa-native-push-status",status);window.addEventListener("focus",focus);
  if(window.__sampaNativePushAction)ready();
  else timer=window.setTimeout(()=>{if(window.__sampaNativePushAction)ready();},300);
  return()=>{window.removeEventListener("sampa-native-push-ready",ready);window.removeEventListener("sampa-native-push-status",status);window.removeEventListener("focus",focus);window.clearTimeout(timer);};
 },[enabled]);
 useEffect(()=>{if(!busy)return;const t=window.setTimeout(()=>{setBusy(false);setState("error");},100000);return()=>window.clearTimeout(t);},[busy]);
 if(!native)return <section className="notificationDevice" aria-label="اعلان این دستگاه"><div className="notificationDeviceRow"><span className="notificationDeviceIcon"><BellIcon aria-hidden="true"/></span><h3>اعلان دستگاه</h3><div className="notificationDeviceWeb"><Push/></div></div></section>;
 async function runTest(){if(testBusy||!testMode||state!=="active")return;setTestBusy(true);setTestStatus("");try{await api("native-push/test",{confirm:true});setTestStatus("در صف ارسال؛ تحویل هنوز تأیید نشده.");}catch(e){setTestStatus(e instanceof Error?e.message:"درخواست آزمایشی ثبت نشد.");}finally{setTestBusy(false);}}
 const send=(a:"enable"|"disable"|"settings")=>{setBusy(true);window.__sampaNativePushAction?.(a);};
 const currentState=enabled?state:"unavailable";
 const active=currentState==="active",actionable=currentState!==""&&currentState!=="unsupported"&&currentState!=="unavailable";
 return <section className="notificationDevice" aria-label="اعلان این دستگاه">
 <div className="notificationDeviceRow">
  <span className="notificationDeviceIcon"><SmartphoneIcon aria-hidden="true"/></span>
  <h3>اعلان گوشی</h3>
  <small className="notificationDeviceStatus" role="status">{active&&<CheckCircleIcon aria-hidden="true"/>}{labels[currentState]||"در حال بررسی…"}</small>
  {actionable&&<button className={active?"notificationDeviceAction notificationDeviceQuiet":"notificationDeviceAction"} type="button" disabled={busy} aria-label={active?"غیرفعال کردن اعلان گوشی":"فعال کردن اعلان گوشی"} onClick={()=>send(active?"disable":"enable")}>{busy?"در حال بررسی…":active?"غیرفعال‌کردن":"فعال‌کردن"}</button>}
 </div>
 {currentState==="permission"&&<button className="notificationDeviceSettings" type="button" disabled={busy} onClick={()=>send("settings")}>تنظیمات اعلان گوشی</button>}
 {testMode&&active&&<div className="notificationDeviceTest">
  <strong>اعلان آزمایشی</strong>
  <button type="button" disabled={testBusy} aria-label="ارسال اعلان آزمایشی" onClick={()=>void runTest()}>{testBusy?"در حال ثبت…":"ارسال"}</button>
  {testStatus&&<small className="notificationDeviceTestStatus" role="status">{testStatus}</small>}
 </div>}
 </section>;
}
