import {useEffect,useState} from "react";
import {NativeDevicePush} from "./NativeDevicePush";
import {NativeAnnouncementsInbox} from "./NativeAnnouncements";
import {api} from "./ui";

/** Account-level opt-in, not paid teaching content. This does not open any
 * protected desk route and appears only in the native shell. */
export function NativeAccountNotices(){
 const [native,setNative]=useState(!!window.__sampaNativePushAction);
 const [enabled,setEnabled]=useState(false),[testMode,setTestMode]=useState(false);
 const [opt,setOpt]=useState<boolean>(),[busy,setBusy]=useState(false),[error,setError]=useState("");
 useEffect(()=>{const ready=()=>setNative(true);window.addEventListener("sampa-native-push-ready",ready);return()=>window.removeEventListener("sampa-native-push-ready",ready);},[]);
 useEffect(()=>{if(!native)return;const c=new AbortController();api("native-push/status",undefined,c.signal).then(v=>{if(!c.signal.aborted){setEnabled(v.enabled===true);setTestMode(v.enabled===true&&v.test===true);}}).catch(()=>{});return()=>c.abort();},[native]);
 useEffect(()=>{if(!enabled)return;const c=new AbortController();api("account-notifications",undefined,c.signal).then(p=>setOpt(p.announcements===true)).catch(()=>{if(!c.signal.aborted)setError("دریافت تنظیمات اعلان ممکن نشد.");});return()=>c.abort();},[enabled]);
 if(!native||!enabled)return null;
 return <details className="settingsCenterGroup" style={{marginBlock:16}}><summary style={{cursor:"pointer"}}>{testMode?"آزمایش اعلان گوشی":"اطلاعیه‌ها و اعلان گوشی"}</summary><div style={{padding:12}}><NativeDevicePush testMode={testMode}/>
 {!testMode&&opt!==undefined&&<label className="settingsCenterSwitch"><span>دریافت اطلاعیه‌های سراسری</span><input type="checkbox" role="switch" checked={opt} disabled={busy} onChange={async e=>{const value=e.target.checked;setBusy(true);setError("");try{const p=await api("account-notifications",{key:"announcements",value});setOpt(p.announcements===true);}catch{setError("ذخیره تنظیمات اعلان تأیید نشد.");}finally{setBusy(false);}}}/><span className="settingsSwitchVisual" aria-hidden="true"/></label>}
 <small role="status">{error}</small>{!testMode&&<NativeAnnouncementsInbox/>}</div></details>;
}
