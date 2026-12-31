import {Router} from "express";
import {readFile} from "node:fs/promises";
import {plans} from "../src/publicContent";
import {readPublicOffers,type PublicOffer} from "../src/publicOfferState";
import {publicPlanTiers} from "../src/publicPlanPreview";
import {llmsTariffHeading,llmsTariffFallback} from "../seo/planComparison.mjs";
import {freshPublicSnapshot,publicOfferSchema} from "./publicSearch";

const money=(value:number)=>value.toLocaleString("fa-IR");
const graphTag=/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;
const homeLink="[مقایسهٔ طرح‌ها](https://sampastudy.ir/plans.html)";
function tariffLine(label:string,value:string){
  return '<span class="planPriceLine"><small>'+label+'</small><strong>'+value+'</strong></span>';
}
function planPrice(offer:PublicOffer){
  return tariffLine(offer.firstMonth!=null?"ماه اول":"هزینهٔ دوره",money(offer.firstMonth??offer.amount)+" تومان")+
    tariffLine("تمدید فعلی",money(offer.amount)+" تومان")+
    tariffLine("مدت دوره",money(offer.days)+" روز");
}
// Strict readPublicOffers projection, never raw DB fields or a stale snapshot.
export function withPublicPlanPrices(html:string,raw:unknown){
  const offers=readPublicOffers(raw),schema:object[]=[];
  const visible=html.replace(
    /(<td role="cell" data-plan-price-tier="(base|smart|all)" id="plan-\2">)[\s\S]*?(<\/td>)/g,
    (_,open,tier,close)=>{
      const offer=offers.find(row=>row.tier===tier);
      if(!offer)return open+"تعرفهٔ فعال ندارد"+close;
      schema.push(publicOfferSchema(offer,"https://sampastudy.ir/plans.html#plan-"+tier));
      return open+planPrice(offer)+close;
    },
  );
  if(!schema.length)return visible;
  return visible.replace(graphTag,(_,open,json,close)=>{
    const data=JSON.parse(json);
    if(!Array.isArray(data?.["@graph"]))throw Error("Invalid public plans schema");
    const service=data["@graph"].find((item:Record<string,unknown>)=>item?.["@type"]==="Service"&&item?.["@id"]==="https://sampastudy.ir/#consulting");
    if(service)service.offers=schema;
    return open+JSON.stringify(data).replaceAll("<","\\u003c")+close;
  });
}
export function withPublicLlmsPrices(document:string,raw:unknown){
  const offers=readPublicOffers(raw);
  const rows=publicPlanTiers.map((tier,index)=>{
    const offer=offers.find(row=>row.tier===tier),name=plans[index].name;
    if(!offer)return "- "+name+": تعرفهٔ فعال ندارد.";
    const initial=offer.firstMonth!=null?"ماه اول":"هزینهٔ دوره";
    return "- "+name+": "+initial+" "+(offer.firstMonth??offer.amount)+" تومان؛ تمدید فعلی "+offer.amount+" تومان؛ مدت دوره "+offer.days+" روز.";
  });
  const note=offers.length?"قیمت‌ها تعرفهٔ عمومی همین پاسخ‌اند؛ مبلغ نهایی پیش از پرداخت مشخص می‌شود و تمدید خودکار نیست. ":"";
  const section="\n"+llmsTariffHeading+"\n\n"+rows.join("\n")+"\n\n"+note+homeLink+"\n";
  // A new server paired with older generated files still keeps all public links.
  return document.includes(llmsTariffFallback)
    ?document.replace(llmsTariffFallback,()=>section)
    :document.trimEnd()+"\n"+section;
}
type ReadOffers=()=>Promise<unknown>;
type DocumentName="plans"|"llms";
type ReadDocument=(name:DocumentName)=>Promise<string>;
const defaultRead:ReadDocument=name=>readFile(new URL("../dist/"+(name==="llms"?"llms.txt":"plans.html"),import.meta.url),"utf8");
export const decoratePublicPlans=(html:string,read:ReadOffers)=>freshPublicSnapshot(html,read,withPublicPlanPrices);
export function createPublicTariffDocuments(read:ReadOffers,readDocument:ReadDocument=defaultRead){
  const router=Router();
  for(const name of ["plans","llms"] as const)router.get(name==="plans"?"/plans.html":"/llms.txt",async(_,res,next)=>{
    try{
      const document=await readDocument(name);
      const updated=await freshPublicSnapshot(document,read,name==="plans"?withPublicPlanPrices:withPublicLlmsPrices);
      res.set("Cache-Control","private, no-store").type(name==="plans"?"html":"text/plain").send(updated);
    }catch(error){next(error)}
  });
  return router;
}
