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
const root=createRoot(document.getElementById("root")!);
async function start(){
 try{
  const response=await fetch("/fixture/quote",{cache:"no-store"});
  if(!response.ok)throw Error("پیشنهاد نمونه در دسترس نیست.");
  const quote=await response.json();
  if(!quote||typeof quote.quoteId!=="string"||typeof quote.title!=="string"||
     !Number.isSafeInteger(quote.displayedAmountToman)||quote.displayedAmountToman<=0||
     typeof quote.termsVersion!=="string"||typeof quote.termsText!=="string"||!quote.termsText.trim()||typeof quote.termsDigest!=="string"||!/^[a-f0-9]{64}$/.test(quote.termsDigest))
      throw Error("پیشنهاد نمونه معتبر نیست.");
  root.render(<PurchaseStagePreview client={client} quote={quote} coaches={[{id:"fixture-preview-coach",name:"مشاور نمونه"}]}/>);
 }catch{
  root.render(<main dir="rtl" className="qa-stage"><div className="qa-content" role="alert">پیشنهاد نمونه در دسترس نیست؛ صفحه را دوباره بارگیری کن.</div></main>);
 }
}
void start();
