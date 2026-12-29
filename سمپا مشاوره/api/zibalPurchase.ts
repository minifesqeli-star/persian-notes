import { z } from "zod";
import { ApiError, db, handle } from "./db";

// Explicit opt-in; production credentials never appear in source or browser.
export function zibalConfig(env: NodeJS.ProcessEnv = process.env) {
  const mode = env.CONSULT_ZIBAL_MODE || "off";
  if (mode === "off") return null;
  if (mode !== "sandbox" && mode !== "live")
    throw new Error("Invalid CONSULT_ZIBAL_MODE");
  if (env.CONSULT_ZARIN_MERCHANT)
    throw new Error("Select only one direct payment gateway");
  if (mode === "sandbox") {
    if (env.NODE_ENV === "production" || env.CONSULT_ZIBAL_MERCHANT)
      throw new Error("Use an isolated sandbox without production credentials");
    return { mode, merchant: "zibal", callbackUrl: "https://fixture.invalid/api/payments/zibal" } as const;
  }
  const merchant = env.CONSULT_ZIBAL_MERCHANT?.trim();
  if (!merchant || merchant === "zibal")
    throw new Error("Configure the live Zibal merchant privately");
  if (env.NODE_ENV !== "production")
    throw new Error("Live Zibal is disabled outside production");
  return { mode, merchant, callbackUrl: "https://sampastudy.ir/api/payments/zibal" } as const;
}
export const zibalEnabled = () => zibalConfig()?.mode === "live";
const host = "https://gateway.zibal.ir";
const trackSchema = z.union([z.number().int().positive().safe(),z.string().regex(/^[1-9][0-9]{0,15}$/)])
  .transform(String).refine(v=>Number.isSafeInteger(Number(v)));
const refSchema = z.union([z.number().int().positive().safe(),z.string().regex(/^[A-Za-z0-9_-]{1,80}$/)]).transform(String);
export const tomanToRial = (amount: number) => {
  if (!Number.isSafeInteger(amount) || amount <= 0 || !Number.isSafeInteger(amount*10))
    throw new ApiError(400,"مبلغ سفارش معتبر نیست.");
  return amount * 10;
};
/** Shared strict response check for V2. A non-confirmation is not a terminal
 * outcome, and a success lacking the exact bound order or amount is review. */
export function boundZibalVerification(result:Record<string,unknown>,number:string,amount:number):string|undefined {
  if(result.result!==100)return undefined;
  const ref=refSchema.safeParse(result.refNumber);
  if(result.amount!==tomanToRial(amount)||result.orderId!==number||!ref.success)throw new ApiError(409,"تطابق سفارش و مبلغ پرداخت تأیید نشد.");
  return "zb_"+ref.data;
}
/** Independent inquiry states. A waiting (-1) result is NOT a terminal
 * failure; after local expiry the checkout can be released without losing
 * the original track, which remains eligible for late confirmation. */
export type ZibalSettlement =
  | {kind:"verified";ref:string}
  | {kind:"unpaid";status:-1}
  | {kind:"terminal";status:number}
  | {kind:"pending"};
const terminalPaymentStatuses=new Set([3,4,5,6,7,8,9,10,11,12,15,18,21]);
export async function inspectBoundZibalPayment(number:string,trackId:string,amount:number,call:(action:"inquiry"|"verify",payload:object)=>Promise<Record<string,unknown>>):Promise<ZibalSettlement>{
  const track=trackSchema.parse(trackId),payload={trackId:Number(track)};
  const bound=(row:Record<string,unknown>)=>row.result===100&&row.orderId===number&&row.amount===tomanToRial(amount)&&
    (row.trackId==null||trackSchema.safeParse(row.trackId).success&&String(row.trackId)===track);
  const inspect=async()=>{const r=await call("inquiry",payload);if(!bound(r))throw new ApiError(409,"تطابق سفارش و مبلغ پرداخت تأیید نشد.");return r;};
  let r=await inspect();
  if(r.status===2){
    const checked=await call("verify",payload);
    if(checked.result===100){
      const ref=boundZibalVerification(checked,number,amount);
      if(!bound(checked)||!ref||checked.status!=null&&checked.status!==1)throw new ApiError(409,"تطابق تأیید پرداخت ممکن نشد.");
      return {kind:"verified",ref};
    }
    // A previous confirmation or conflicting response must be reconciled via
    // inquiry again; do not release an order that was observed paid.
    r=await inspect();
    if(r.status!==1)return {kind:"pending"};
  }
  if(r.status===1){const ref=boundZibalVerification(r,number,amount);if(!ref)throw new ApiError(409,"مرجع پرداخت تأیید نشد.");return {kind:"verified",ref};}
  if(r.status===-1)return {kind:"unpaid",status:-1};
  if(typeof r.status==="number"&&terminalPaymentStatuses.has(r.status))return {kind:"terminal",status:r.status};
  return {kind:"pending"};
}
type Config = Omit<NonNullable<ReturnType<typeof zibalConfig>>,"callbackUrl"> & {callbackUrl:string};
export function zibalClient(config:Config, transport?:typeof fetch) {
  // Synthetic sandbox deliberately cannot make a network call. Real sandbox
  // URLs and staging must be separately authorized and configured.
  const send=transport??(config.mode==="live"?fetch:undefined);
  async function post(action:"request"|"verify"|"inquiry",payload:object) {
    try {
      if(!send)throw new Error("sandbox transport missing");
      const r=await send(host+"/v1/"+action,{
        method:"POST", headers:{"Content-Type":"application/json",Accept:"application/json"},
        body:JSON.stringify({merchant:config.merchant,...payload}),
        redirect:"error", signal:AbortSignal.timeout(12000),
      });
      if(!r.ok) throw new Error("gateway HTTP error");
      return z.object({result:z.number().int()}).passthrough().parse(await r.json());
    } catch { throw new ApiError(502,"پاسخ درگاه قابل بررسی نیست؛ سفارش در انتظار بررسی است."); }
  }
  async function verifyOrder(number:string,trackId:string,amount:number,requireOrderId:boolean) {
    const result=await post("verify",{trackId:Number(trackSchema.parse(trackId))});
    const ref=refSchema.safeParse(result.refNumber);
    // Legacy remains compatible with its current response contract;
    // the isolated V2 fixture demands an explicit order match.
    if(result.result!==100||result.amount!==tomanToRial(amount)||!ref.success||
       ((requireOrderId||result.orderId!==undefined)&&result.orderId!==number))
      throw new ApiError(409,"درگاه هنوز مبلغ و سفارش را تأیید نکرده است.");
    return "zb_"+ref.data;
  }
  return {
    async request(number:string,amount:number){
      const result=await post("request",{
        amount:tomanToRial(amount),orderId:number,
        callbackUrl:config.callbackUrl,
        description:"اشتراک سمپا مشاوره",
      });
      const parsed=trackSchema.safeParse(result.trackId);
      if(result.result!==100||!parsed.success) throw new ApiError(502,"درگاه این سفارش را نپذیرفت.");
      return {trackId:parsed.data,url:host+"/start/"+parsed.data};
    },
    verify(number:string,trackId:string,amount:number){
      return verifyOrder(number,trackId,amount,false);
    },
    // Test-only V2 verification contract. No live caller uses this method.
    async verifyBoundLive(number:string,trackId:string,amount:number){
      if(config.mode!=="live"||process.env.NODE_ENV!=="production"||process.env.CONSULT_PURCHASE_V2_ZIBAL_BOUND_VERIFIED!=="true")throw Error("V2_PROVIDER_APPROVAL_REQUIRED");
      const result=await post("verify",{trackId:Number(trackSchema.parse(trackId))});
      return boundZibalVerification(result,number,amount);
    },
    async inspectBoundLive(number:string,trackId:string,amount:number){
      if(config.mode!=="live"||process.env.NODE_ENV!=="production"||process.env.CONSULT_PURCHASE_V2_ZIBAL_BOUND_VERIFIED!=="true")throw Error("V2_PROVIDER_APPROVAL_REQUIRED");
      return inspectBoundZibalPayment(number,trackId,amount,post);
    },
    verifyBound(number:string,trackId:string,amount:number){
      if(config.mode!=="sandbox"||process.env.NODE_ENV!=="test")
        throw Error("SYNTHETIC_ZIBAL_PURCHASE_ONLY");
      return verifyOrder(number,trackId,amount,true);
    },
  };
}
export async function beginZibal(number:string,amount:number){
  const config=zibalConfig();
  if(config?.mode!=="live")throw new ApiError(503,"درگاه فعال نیست.");
  const paymentLinkStartedAt=new Date();
  const payment=await zibalClient(config).request(number,amount);
  const updated=await db("orders").updateOne(
    {number,amount,paid:false,paymentProvider:"zibal",zibalTrackId:{$exists:false}},
    {$set:{zibalTrackId:payment.trackId,checkoutUrl:payment.url,paymentLinkStartedAt}});
  if(!updated.matchedCount)throw new ApiError(409,"سفارش در انتظار بررسی است.");
  return payment.url;
}
export const verifyZibal=handle(async(req,res)=>{
  const track=trackSchema.safeParse(req.query.trackId);
  if(!track.success)throw new ApiError(400,"شناسه پرداخت معتبر نیست.");
  const order=await db("orders").findOne({paymentProvider:"zibal",zibalTrackId:track.data});
  if(!order)throw new ApiError(404,"سفارش یافت نشد.");
  if(req.query.orderId!==undefined&&req.query.orderId!==order.number)return res.redirect("/?payment=unknown");
  // Use the same strict independent inquiry/verification and atomic claim as
  // the direct adapter, so callback and student retry cannot race each other.
  const {historicalZibalOrder,reconcile}=await import("./zibal");
  if(!historicalZibalOrder(order))return res.redirect("/?payment=pending");
  return res.redirect("/?payment="+await reconcile(order.number,req.query.success==="1",true));
});
