import {useEffect,useState} from "react";
import {createSupportStageClient,SupportStageRequestError} from "./supportStageClient";

type Client=ReturnType<typeof createSupportStageClient>;
type SubjectRow=Awaited<ReturnType<Client["subject"]["list"]>>[number];
type OperatorRow=Awaited<ReturnType<Client["operator"]["queue"]>>[number];
type Category=SubjectRow["category"];
const categories:Record<Category,string>={technical:"مشکل فنی",billing:"پرداخت و اشتراک",counseling:"خدمات مشاوره",privacy:"اطلاعات و حریم خصوصی",conduct:"شکایت و رفتار"};
const statuses:Record<SubjectRow["status"],string>={received:"دریافت شد",reviewing:"در حال رسیدگی",waiting:"در انتظار پیگیری",resolved:"نتیجه ثبت شد",appealed:"اعتراض ثبت شد"};
const problem=(error:unknown)=>error instanceof SupportStageRequestError?error.message:"ارتباط با محیط آزمایشی برقرار نشد؛ وضعیت قبلی را دوباره بررسی کن.";
function useRefresh<T>(load:()=>Promise<T[]>){
 const [rows,set]=useState<T[]>(),[notice,show]=useState(""),[busy,working]=useState(false);
 const reload=async()=>{working(true);try{set(await load());show("");}catch(error){show(problem(error));}finally{working(false);}};
 return {rows,notice,busy,reload,show,working};
}
export function SupportSubjectPanel({client}:{client:Client["subject"]}){
 const state=useRefresh(client.list),[category,choose]=useState<Category>("technical"),[description,edit]=useState("");
 const [receipt,received]=useState("");
 useEffect(()=>{void state.reload();},[client]);
 async function create(){state.working(true);state.show("");try{
    const row=await client.receive({category,description});received(row.id);edit("");
    await state.reload();
 }catch(error){state.show(problem(error));}finally{state.working(false);}}
 async function appeal(row:SubjectRow){state.working(true);try{
    await client.appeal(row.id,row.version);await state.reload();
 }catch(error){state.show(problem(error));}finally{state.working(false);}}
 return <section className="panel stack sampa-support-preview" aria-label="درخواست‌های من">
  <div className="support-section-heading"><h2>پشتیبانی و پیگیری درخواست</h2><p>برای ثبت درخواست، موضوع را انتخاب کن. فرایند رسیدگی اینجا به‌صورت آزمایشی نمایش داده می‌شود.</p></div>
  <form className="stack support-form" onSubmit={e=>{e.preventDefault();void create();}}>
   <label>موضوع درخواست<select value={category} onChange={e=>choose(e.target.value as Category)}>
    {Object.entries(categories).map(([v,label])=><option key={v} value={v}>{label}</option>)}
   </select></label>
   <label>توضیح درخواست<textarea maxLength={1200} required value={description} onChange={e=>edit(e.target.value)} placeholder="فقط توضیح نمونه؛ اطلاعات حساس وارد نکن." rows={4}/></label>
   <button className="primary" type="submit" disabled={state.busy||!description.trim()}>ثبت درخواست آزمایشی</button>
  </form>
  {receipt&&<div className="support-receipt" role="status">رسید ثبت شد · <bdi>{receipt}</bdi></div>}
  {state.notice&&<p role="alert">{state.notice}</p>}
  <div className="row split"><h3>درخواست‌های من</h3><button onClick={()=>void state.reload()} disabled={state.busy}>به‌روزرسانی</button></div>
  {state.rows===undefined?<p>در حال دریافت وضعیت…</p>:state.rows.length===0?<p>درخواستی ثبت نشده است.</p>:state.rows.map(row=><article className="support-row" key={row.id}>
   <div className="row split"><strong>{categories[row.category]}</strong><span className="support-badge">{statuses[row.status]}</span></div>
   <small>شماره پیگیری: <bdi>{row.id}</bdi></small>
   {row.response&&<p>{row.response}</p>}
   {row.status==="resolved"&&<button disabled={state.busy} onClick={()=>void appeal(row)}>ثبت اعتراض آزمایشی</button>}
  </article>)}
 </section>;
}
export function SupportOperatorPanel({client,independent}:{client:Client["operator"];independent:boolean}){
 const state=useRefresh(client.queue),[selected,select]=useState<string>(),[response,edit]=useState(""),[description,setDescription]=useState("");
 const row=state.rows?.find(x=>x.id===selected);
 useEffect(()=>{void state.reload();select(undefined);edit("");setDescription("");},[client,independent]);
 async function assign(row:OperatorRow){state.working(true);try{await client.assign(row.id,row.version);const d=await client.details(row.id);setDescription(d.description);select(row.id);await state.reload();}catch(error){state.show(problem(error));}finally{state.working(false);}}
 async function resolve(next:"waiting"|"resolved"){
  if(!row)return;state.working(true);try{await client.respond(row.id,row.version,response,next);edit("");setDescription("");select(undefined);await state.reload();}
  catch(error){state.show(problem(error));}finally{state.working(false);}
 }
 return <section className="panel stack sampa-support-preview" aria-label={independent?"رسیدگی مستقل":"صف پشتیبانی"}>
  <div className="support-section-heading"><h2>{independent?"رسیدگی مستقل":"صف پشتیبانی"}</h2><p>{independent?"درخواست‌های خصوصی و اعتراض‌ها نیازمند مسئول مستقل‌اند.":"فقط درخواست‌های پشتیبانی معمولی در این صف نمایش داده می‌شوند."}</p></div>
  {state.notice&&<p role="alert">{state.notice}</p>}
  <div className="row split"><h3>درخواست‌های قابل مشاهده</h3><button disabled={state.busy} onClick={()=>void state.reload()}>به‌روزرسانی</button></div>
  {state.rows===undefined?<p>در حال دریافت وضعیت…</p>:state.rows.length===0?<p>درخواستی در صف نیست.</p>:state.rows.map(row=><article className="support-row" key={row.id}>
   <div className="row split"><strong>{categories[row.category]}</strong><span className="support-badge">{statuses[row.status]}</span></div>
   <small>شماره پیگیری: <bdi>{row.id}</bdi></small>
   <p>{row.dueAt===null?"زمان پاسخ‌گویی مصوب ثبت نشده است.":row.overdue?"مهلت ثبت‌شده گذشته است.":"مهلت مصوب ثبت شده است."}</p>
   {row.status!=="resolved"&&<button disabled={state.busy} onClick={()=>void assign(row)}>پذیرش رسیدگی آزمایشی</button>}
  </article>)}
  {row&&<form className="stack support-form" onSubmit={e=>{e.preventDefault();void resolve("resolved");}}>
   <h3>ثبت نتیجه برای <bdi>{row.id}</bdi></h3>
   <div className="support-row"><strong>توضیح درخواست</strong><p>{description}</p></div>
   <label>متن نتیجه<textarea required maxLength={1200} rows={4} value={response} onChange={e=>edit(e.target.value)} placeholder="پاسخ آزمایشی"/></label>
   <div className="row"><button type="button" disabled={state.busy||!response.trim()} onClick={()=>void resolve("waiting")}>پیگیری بیشتر</button>
   <button type="submit" className="primary" disabled={state.busy||!response.trim()}>ثبت نتیجه آزمایشی</button></div>
  </form>}
 </section>;
}
