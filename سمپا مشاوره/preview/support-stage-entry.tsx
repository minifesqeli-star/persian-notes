import {createRoot} from "react-dom/client";
import {useMemo,useState} from "react";
import {SupportOperatorPanel,SupportSubjectPanel} from "../src/SupportStagePanel";
import {createSupportStageClient} from "../src/supportStageClient";
import "../src/style.css";
import "./support-stage-preview.css";
function Preview(){
 const [scope,setScope]=useState("student");
 const requested=new URLSearchParams(location.search).get("device");
 const device=["desktop","phone","compact"].includes(requested||"")?requested:"desktop";
 const client=useMemo(()=>createSupportStageClient(async data=>{
   const result=await fetch("/fixture/"+device+data.path,{method:data.method,headers:{"X-Fixture-Scope":scope,"Content-Type":"application/json"},...(data.body===undefined?{}:{body:JSON.stringify(data.body)})});
   return {status:result.status,body:await result.json()};
 }),[scope,device]);
 return <main className="support-stage-shell" dir="rtl">
  <div className="panel support-brand"><div className="row"><img alt="سمپا" src="/mark.svg" width="50" height="50"/><div><h1>پشتیبانی سمپا</h1><p>محیط کاملاً مصنوعی · نه پنل واقعی · هیچ درخواست بیرونی ارسال نمی‌شود</p></div></div></div>
  <nav className="support-scope" aria-label="نمای نمونه">
   {Object.entries({student:"دانش‌آموز نمونه",reviewer:"پشتیبان نمونه",independent:"رسیدگی مستقل"}).map(([id,label])=><button key={id} aria-pressed={scope===id} onClick={()=>setScope(id)}>{label}</button>)}
  </nav>
  {scope==="student"?<SupportSubjectPanel key={scope} client={client.subject}/>:<SupportOperatorPanel key={scope} client={client.operator} independent={scope==="independent"}/>}
 </main>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
