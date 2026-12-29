import {useEffect,useRef,useState} from "react";
import {api} from "./ui";
import {askUser} from "./Prompt";
type Announcement={key:string;title:string;body:string;state?:string;publishedAt?:string};
export function NativeAnnouncementsInbox(){
 const [rows,setRows]=useState<Announcement[]>([]),[loaded,setLoaded]=useState(false);
 useEffect(()=>{const c=new AbortController();api("native-push/announcements",undefined,c.signal).then(v=>{setRows(v.rows||[]);setLoaded(true);}).catch(()=>{});return()=>c.abort();},[]);
 if(!loaded||!rows.length)return null;
 return <section className="settingsCenterGroup" aria-label="اطلاعیه‌های سمپا"><h3>اطلاعیه‌های سمپا</h3><div className="settingsCenterRows">{rows.map(r=><article key={r.key} className="settingsCenterValueRow" style={{display:"block",paddingBlock:12}}><strong>{r.title}</strong><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{r.body}</p>{r.publishedAt&&<small>{new Date(r.publishedAt).toLocaleDateString("fa-IR")}</small>}</article>)}</div></section>;
}
export function NativeAnnouncementsAdmin({standalone=false}:{standalone?:boolean}){
 const [rows,setRows]=useState<Announcement[]>([]),[enabled,setEnabled]=useState(false),[title,setTitle]=useState(""),[body,setBody]=useState(""),[busy,setBusy]=useState(false),[status,setStatus]=useState(""),[loaded,setLoaded]=useState(false),inflight=useRef(false);
 async function reload(){setLoaded(false);try{const v=await api("admin/native-announcements");setRows(v.rows||[]);setEnabled(v.enabled===true);setStatus("");}finally{setLoaded(true);}}
 useEffect(()=>{void reload().catch(()=>setStatus("دریافت اطلاعیه‌ها ممکن نشد."));},[]);
 async function draft(e:React.FormEvent){e.preventDefault();if(inflight.current)return;inflight.current=true;setBusy(true);setStatus("");try{await api("admin/native-announcements/draft",{title,body});setTitle("");setBody("");await reload();setStatus("پیش‌نویس ثبت شد؛ هنوز ارسال نشده.");}catch{setStatus("ثبت پیش‌نویس تأیید نشد؛ فهرست را دوباره بررسی کن.");}finally{inflight.current=false;setBusy(false);}}
 async function publish(r:Announcement){
  if(inflight.current||!enabled)return;
  if(!await askUser("ارسال سراسری؟",r.title+" — متن در پنل همه کاربران منتشر می‌شود و اعلان عمومی به دستگاه‌های دارای رضایت فعال ارسال خواهد شد.","انتشار سراسری"))return;
  if(inflight.current)return;inflight.current=true;setBusy(true);setStatus("");try{await api("admin/native-announcements/publish",{key:r.key,confirm:true});await reload();setStatus("اطلاعیه منتشر شد؛ ارسال گوشی در صف است. تحویل قطعی نیست.");}catch{setStatus("نتیجه ارسال تأیید نشد؛ فهرست را به‌روزرسانی کن و خودکار تکرار نکن.");}finally{inflight.current=false;setBusy(false);}
 }
 if(!enabled)return standalone?<section className="panel stack" aria-label="وضعیت اطلاعیه‌ها"><h2>اطلاعیه‌های سراسری</h2><p role="status">{!loaded?"دریافت وضعیت اطلاعیه‌ها…":status||"ارسال اطلاعیه در حال حاضر فعال نیست."}</p><button disabled={!loaded} onClick={()=>void reload().catch(()=>setStatus("دریافت اطلاعیه‌ها ممکن نشد."))}>دریافت دوباره</button></section>:null;
 return <section className="card stack" aria-label="اطلاعیه‌های سراسری"><h2>اطلاعیه‌های سراسری</h2><p>{enabled?"انتشار نیاز به تأیید جداگانه دارد؛ فقط گوشی‌های دارای رضایت اعلان دریافت می‌کنند.":"ارسال گوشی هنوز فعال نیست؛ ساخت پیش‌نویس امکان‌پذیر است."}</p><form className="stack" onSubmit={draft}><label>عنوان<input value={title} onChange={e=>setTitle(e.target.value)} maxLength={70} minLength={2} required/></label><label>متن اطلاعیه<textarea value={body} onChange={e=>setBody(e.target.value)} minLength={2} maxLength={500} required/></label><button disabled={busy||title.trim().length<2||body.trim().length<2}>ثبت پیش‌نویس</button></form><div className="stack">{rows.map(r=><article key={r.key} className="card"><strong>{r.title}</strong><p style={{overflowWrap:"anywhere"}}>{r.body}</p><small>{r.state==="published"?"منتشر شده":"پیش‌نویس"}</small>{r.state==="draft"&&<button disabled={busy||!enabled} onClick={()=>void publish(r)}>بازبینی و انتشار</button>}</article>)}</div><button disabled={busy} onClick={()=>void reload().catch(()=>setStatus("دریافت اطلاعیه‌ها ممکن نشد."))}>به‌روزرسانی اطلاعیه‌ها</button><small role="status">{status}</small></section>;
}
