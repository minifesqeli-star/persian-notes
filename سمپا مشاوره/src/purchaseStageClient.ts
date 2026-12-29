import type { readStudentPurchase } from "../purchaseReadModel";

type StageView=ReturnType<typeof readStudentPurchase>;
type StageResponse={status:number;body:unknown};
type StageTransport=(request:{method:"GET"|"POST";path:string;body?:unknown})=>Promise<StageResponse>;
export type DisplayedQuoteAcceptance={quoteId:string;displayedAmountToman:number;termsVersion:string;termsDigest:string;confirmed:boolean};
export class StageRequestError extends Error {
  constructor(public readonly code:string,message:string){super(message);this.name="StageRequestError";}
}
const states=new Set(["registered","awaiting-payment","payment-expired","duplicate-review","failed","cancelled","refund-pending","refunded","profile-pending","advisor-pending","active","expired"]);
const actions=new Set(["browse-plans","check-payment","complete-profile","choose-counselor","open-dashboard","support"]);
function record(value:unknown):value is Record<string,unknown>{return !!value&&typeof value==="object"&&!Array.isArray(value);}
function view(body:unknown):body is StageView {
  if(!record(body)||typeof body.newPurchaseAllowed!=="boolean")return false;
  if(body.result==="conflict")return body.newPurchaseAllowed===false&&body.order===null&&body.journey===null&&typeof body.message==="string";
  if(body.result!=="ready"||body.message!==null||!record(body.journey))return false;
  const j=body.journey;
  if(typeof j.state!=="string"||!states.has(j.state)||typeof j.action!=="string"||!actions.has(j.action)||
    typeof j.currentStep!=="number"||!Number.isInteger(j.currentStep)||j.currentStep<0||j.currentStep>3||
    typeof j.profileUnlocked!=="boolean"||typeof j.counselorUnlocked!=="boolean"||
    typeof j.title!=="string"||typeof j.description!=="string"||typeof j.actionLabel!=="string")return false;
  if(body.order===null)return body.newPurchaseAllowed===true&&j.state==="registered";
  const o=body.order;
  if(!record(o)||typeof o.id!=="string"||!["base","smart","all"].includes(String(o.tier))||o.state!==j.state||j.state==="registered")return false;
  if(j.state==="active"||j.state==="expired")return Number.isSafeInteger(o.startsAt)&&Number.isSafeInteger(o.endsAt)&&Number(o.endsAt)>Number(o.startsAt);
  return true;
}
/** Client contract for isolated preview harness; caller owns the transport.
 * Not imported or wired by the active Desk or checkout. */
export function createPurchaseStageClient(transport:StageTransport) {
  async function send(method:"GET"|"POST",path:string,body?:unknown):Promise<StageView>{
    const r=await transport({method,path,...(body===undefined?{}:{body})});
    if(r.status<200||r.status>=300) {
      const problem=r.body&&typeof r.body==="object"?r.body as Record<string,unknown>:{};
      throw new StageRequestError(typeof problem.code==="string"?problem.code:"STAGE_UNAVAILABLE",
        typeof problem.message==="string"?problem.message:"وضعیت خرید در دسترس نیست.");
    }
    if(!view(r.body))throw new StageRequestError("INVALID_RESPONSE","وضعیت دریافت‌شده معتبر نیست.");
    return r.body;
  }
  return {
    read:()=>send("GET","/state"),
    checkout:(input:DisplayedQuoteAcceptance)=>send("POST","/checkout",input),
    requestPayment:(orderId:string)=>send("POST","/payment/request",{orderId}),
    completeProfile:(orderId:string)=>send("POST","/profile/complete",{orderId}),
    requestRefund:(orderId:string)=>send("POST","/refund/request",{orderId}),
    selectCoach:(orderId:string,coachId:string)=>send("POST","/coach/select",{orderId,coachId}),
  };
}
