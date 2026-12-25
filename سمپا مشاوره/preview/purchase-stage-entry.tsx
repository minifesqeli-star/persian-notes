import {createRoot} from "react-dom/client";
import {PurchaseStagePreview} from "./PurchaseStagePreview";
import {createPurchaseStageClient} from "../src/purchaseStageClient";
import "../src/style.css";
import "../src/profile.css";
import "./purchase-stage.css";
const client=createPurchaseStageClient(async({method,path,body})=>{
  const response=await fetch("/fixture/purchase"+path,{method,headers:{"Content-Type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:response.status,body:await response.json()};
});
createRoot(document.getElementById("root")!).render(<PurchaseStagePreview client={client} quote={{quoteId:"fixture-preview-quote",title:"طرح متوسط نمونه",displayedAmountToman:2490000,termsVersion:"fixture-preview-terms",termsDigest:"a".repeat(64)}} coaches={[{id:"fixture-preview-coach",name:"مشاور نمونه"}]}/>);
