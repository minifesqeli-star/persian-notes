import {useEffect,useRef,useState} from "react";
import {Book2Icon,ShieldCheckIcon,RefreshIcon} from "@solar-icons/react/bold-duotone";
import {api,fa} from "./ui";
import {saieTehranDay} from "../saieIntegrationProfile";
import "./saieAdmin.css";
const kinds={curriculum:"ساختار کتاب‌ها",calendar:"تقویم آزمون‌ها",phases:"فازهای تحصیلی",evidence:"شواهد علمی",rules:"قواعد تصمیم‌گیری",coverage:"پوشش داده"} as const;
type Kind=keyof typeof kinds;
type Entry={id:string;version:string;digest:string;status:string;importedAt?:string;review?:unknown};
type Ledger={revision:number;activeId:string|null;storedActiveId?:string|null;versions:Entry[];history?:{action:string;after:string|null}[]};
const stateLabel:Record<string,string>={draft:"پیش‌نویس",approved:"بازبینی‌شده",quarantined:"قرنطینه"};
const validDigest=(v:unknown):v is string=>typeof v==="string"&&/^[a-f0-9]{64}$/.test(v);
const labelYear=(x:string)=>x==="general"?"عمومی":x.replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[+d]);
export function SaieKnowledgeAdmin({standalone=false}:{standalone?:boolean}){
 const [open,setOpen]=useState(standalone),[kind,setKind]=useState<Kind>("curriculum"),[year,setYear]=useState(saieTehranDay(new Date()).academicYear),[ledger,setLedger]=useState<Ledger|null>(),[selected,setSelected]=useState<Entry>(),[detail,setDetail]=useState<unknown>(),[file,setFile]=useState<{name:string;data:unknown}>(),[bundled,setBundled]=useState<{digest:string;data:unknown}>(),[busy,setBusy]=useState(false),[notice,setNotice]=useState(""),[error,setError]=useState(""),[sourceRef,setSource]=useState(""),[educationalRef,setEducational]=useState(""),[rights,setRights]=useState(false),[confirmed,setConfirm]=useState(false),[reason,setReason]=useState("");
 const active=useRef(0),detailRevision=useRef(0),bundleRevision=useRef(0);
 const years=(()=>{const [start]=saieTehranDay(new Date()).academicYear.split("-").map(Number);return [-1,0,1].map(d=>(start+d)+"-"+(start+d+1)).concat("general");})();
 const params="?kind="+encodeURIComponent(kind)+"&academicYear="+encodeURIComponent(year);
 async function load(){
  const rev=++active.current;setLedger(undefined);setError("");
  try{const x=await api("admin/saie/ledger"+params);if(rev===active.current)setLedger(x&&Number.isInteger(x.revision)&&Array.isArray(x.versions)?x:null);}
  catch(e){if(rev===active.current){setLedger(null);setError((e as Error).message);}}
 }
 useEffect(()=>{detailRevision.current++;bundleRevision.current++;setSelected(undefined);setDetail(undefined);setFile(undefined);setBundled(undefined);setNotice("");setConfirm(false);setRights(false);setSource("");setEducational("");setReason("");if(open)void load();return()=>{active.current++;detailRevision.current++;bundleRevision.current++;};},[open,kind,year]);
 async function inspect(entry:Entry){const rev=++detailRevision.current;setSelected(entry);setDetail(undefined);setConfirm(false);setRights(false);setSource("");setEducational("");setReason("");setError("");try{const x=await api("admin/saie/versions/"+encodeURIComponent(entry.id)+params);if(rev===detailRevision.current){if(x?.version?.id!==entry.id)throw Error("نسخهٔ دریافت‌شده با انتخاب هماهنگ نیست.");setDetail(x.version);}}catch(e){if(rev===detailRevision.current)setError((e as Error).message);}}
 async function run(action:string,payload:Record<string,unknown>){
  if(busy||!ledger)return;
  setBusy(true);setError("");setNotice("");
  try{await api("admin/saie/"+action,{kind,academicYear:year,expectedRevision:ledger.revision,...payload});setNotice(action==="import"||action==="import-bundled"?"پیش‌نویس ثبت شد؛ هنوز فعال نیست.":action==="approve"?"بازبینی ثبت شد؛ فعال‌سازی جداگانه است.":"نسخهٔ فعال یا وضعیت نسخه با موفقیت به‌روزرسانی شد.");setSelected(undefined);setDetail(undefined);setConfirm(false);setRights(false);setSource("");setEducational("");setReason("");setFile(undefined);setBundled(undefined);await load();}
  catch(e){setError((e as Error).message);setConfirm(false);}
  finally{setBusy(false);}
 }
 async function previewBundled(){const rev=++bundleRevision.current;setError("");try{const x=await api("admin/saie/bundled"+params);if(rev!==bundleRevision.current)return;if(!validDigest(x.digest))throw Error("پیش‌نمایش نسخهٔ بسته‌بندی‌شده معتبر نیست.");setBundled({digest:x.digest,data:x.data??x.payload??x});}catch(e){if(rev===bundleRevision.current){setBundled(undefined);setError((e as Error).message);}}}
 return <details className="panel saieAdmin" open={open} onToggle={e=>setOpen(e.currentTarget.open)}>
  <summary><Book2Icon aria-hidden="true"/><b>پایگاه دانش SAIE</b><small>نسخه‌بندی و بازبینی</small></summary>
  <div className="saieAdminBody">
   <div className="saieAdminFilters"><label>نوع داده<select aria-label="نوع داده SAIE" value={kind} disabled={busy} onChange={e=>{const k=e.target.value as Kind;setKind(k);setYear(k==="evidence"||k==="phases"?"general":saieTehranDay(new Date()).academicYear);}}>{Object.entries(kinds).map(([k,v])=><option key={k} value={k}>{v}</option>)}</select></label><label>دوره اعتبار<select aria-label="دوره پایگاه دانش" value={year} disabled={busy} onChange={e=>setYear(e.target.value)}>{years.map(v=><option key={v} value={v}>{labelYear(v)}</option>)}</select></label><button type="button" disabled={busy} onClick={()=>void load()} aria-label="بازخوانی نسخه‌ها"><RefreshIcon aria-hidden="true"/> بازخوانی</button></div>
   {ledger===undefined?<small role="status">در حال دریافت نسخه‌ها…</small>:ledger===null?<small role="status">فهرست نسخه‌ها در دسترس نیست.</small>:<>
    <div className="saieAdminActive"><ShieldCheckIcon aria-hidden="true"/><span><small>نسخهٔ مورد استفادهٔ موتور</small><b>{ledger.activeId?ledger.versions.find(v=>v.id===ledger.activeId)?.version||"نسخهٔ فعال ثبت شده":"نسخهٔ تأیید و فعال‌شده در دسترس نیست"}</b>{ledger.storedActiveId&&!ledger.activeId&&<small>نسخهٔ ذخیره‌شده برای استفاده معتبر نیست.</small>}</span></div>
    <div className="saieAdminVersions" aria-label="نسخه‌های داده">{ledger.versions.map(v=><button type="button" disabled={busy} key={v.id} aria-pressed={selected?.id===v.id} onClick={()=>void inspect(v)}><span><b>{v.version}</b><small>{stateLabel[v.status]||v.status} · <bdi>{v.digest.slice(0,12)}</bdi></small></span>{v.id===ledger.activeId&&<small>فعال</small>}</button>)}</div>
    {!ledger.versions.length&&<small>نسخه‌ای ثبت نشده است.</small>}
    <details className="saieAdminImport"><summary>ورود نسخهٔ جدید</summary>
     <label>فایل فراداده (JSON)<input type="file" accept=".json,application/json" disabled={busy} onChange={async e=>{const f=e.target.files?.[0];setFile(undefined);setError("");if(!f)return;if(f.size>600*1024){setError("حجم فایل باید کمتر از ۶۰۰ کیلوبایت باشد.");return;}try{const data=JSON.parse(await f.text());if(typeof data!=="object"||data===null)throw Error("JSON معتبر نیست.");setFile({name:f.name,data});}catch{setError("فایل JSON قابل خواندن نیست.");}}}/></label>
     {file&&<div className="saieAdminPreview"><b>{file.name}</b><details><summary>پیش‌نمایش دادهٔ فایل</summary><pre>{JSON.stringify(file.data,null,2)}</pre></details><button type="button" className="primary" disabled={busy} onClick={()=>void run("import",{data:file.data})}>ثبت به‌عنوان پیش‌نویس</button></div>}
     <button type="button" disabled={busy} onClick={()=>void previewBundled()}>دیدن دادهٔ پژوهشی بسته‌بندی‌شده</button>
     {bundled&&<div className="saieAdminPreview"><small>دادهٔ پژوهشی؛ هنوز تأیید نشده</small><details><summary>محتوا و منشأ داده</summary><pre>{JSON.stringify(bundled.data,null,2)}</pre></details><button type="button" disabled={busy} onClick={()=>void run("import-bundled",{digest:bundled.digest})}>ورود نسخهٔ پژوهشی به پیش‌نویس</button></div>}
    </details>
    {selected&&<section className="saieAdminReview" aria-label="بازبینی نسخه"><div className="saieAdminReviewHead"><b>{selected.version}</b><button type="button" onClick={()=>{detailRevision.current++;setSelected(undefined);setDetail(undefined);}}>بستن</button></div><small><bdi>{selected.digest}</bdi></small>
     {detail===undefined?<small>نسخه در حال بررسی است…</small>:<details><summary>محتوای معتبرسنجی‌شدهٔ نسخه</summary><pre>{JSON.stringify(detail,null,2)}</pre></details>}
     {detail!==undefined&&selected.status==="draft"&&<><label>مرجع بررسی منشأ<input value={sourceRef} minLength={6} maxLength={240} placeholder="مرجع بررسی منبع" onChange={e=>setSource(e.target.value)}/></label><label>مرجع بررسی آموزشی<input value={educationalRef} minLength={6} maxLength={240} placeholder="مرجع تأیید تخصصی" onChange={e=>setEducational(e.target.value)}/></label><label className="saieAdminCheck"><input type="checkbox" checked={rights} onChange={e=>setRights(e.target.checked)}/>مجوز استفاده از داده بررسی شد.</label><label className="saieAdminCheck"><input type="checkbox" checked={confirmed} onChange={e=>setConfirm(e.target.checked)}/>من این نسخه و منشأ آن را مستقل بررسی کرده‌ام.</label><button type="button" className="primary" disabled={busy||!rights||!confirmed||sourceRef.trim().length<6||educationalRef.trim().length<6||!validDigest(selected.digest)} onClick={()=>void run("approve",{versionId:selected.id,digest:selected.digest,confirmed:true,rightsConfirmed:true,sourceReviewRef:sourceRef.trim(),educationalReviewRef:educationalRef.trim()})}>ثبت بازبینی مستقل</button></>}
     {detail!==undefined&&selected.status==="approved"&&<><label>دلیل تصمیم<input value={reason} minLength={6} maxLength={240} placeholder="دلیل فعال‌سازی یا بازگشت" onChange={e=>setReason(e.target.value)}/></label><label className="saieAdminCheck"><input type="checkbox" checked={confirmed} onChange={e=>setConfirm(e.target.checked)}/>تغییر نسخهٔ مورد استفاده را تأیید می‌کنم.</label><div className="saieAdminActions">{selected.id!==ledger.activeId&&<><button className="primary" type="button" disabled={busy||!confirmed||reason.trim().length<6} onClick={()=>void run("activate",{versionId:selected.id,confirmed:true,reason:reason.trim()})}>فعال‌سازی</button><button type="button" disabled={busy||!confirmed||!reason.trim()} onClick={()=>void run("rollback",{versionId:selected.id,confirmed:true,reason:reason.trim()})}>بازگشت به این نسخه</button></>}<button type="button" disabled={busy||!confirmed||!reason.trim()} onClick={()=>void run("quarantine",{versionId:selected.id,confirmed:true,reason:reason.trim()})}>قرنطینه</button></div></>}
    </section>}
   </>}
   {notice&&<small role="status">{notice}</small>}{error&&<p className="error" role="alert">{error}</p>}
  </div>
 </details>;
}
