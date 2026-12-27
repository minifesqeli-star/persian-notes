import {db,handle,ApiError,type Req} from "./db";
import {purchaseFirstFor,type PurchaseFirstRuntime} from "./purchaseFirst";
import {isPlanKey} from "../planChange";

// Only a current paid base cycle opens the student workspace. An upgrade,
// an unfinished checkout, a future cycle or a linked note account is not a cycle.
export async function studentServiceEndsAt(student:string,runtime:PurchaseFirstRuntime,now=Date.now(),state?:Awaited<ReturnType<PurchaseFirstRuntime["state"]>>):Promise<number|null>{
  const rows=await db("orders").find({student,paid:true,kind:{$ne:"upgrade"},until:{$gt:new Date(now)},
    $or:[{startsAt:{$exists:false}},{startsAt:{$lte:new Date(now)}}]},
    {projection:{tier:1,until:1,purchaseVersion:1,v2OrderId:1,paymentState:1}}).sort({until:-1}).toArray();
  if(!rows.length)return null;
  const mode=state??await runtime.state(student);
  for(const row of rows){
    if(!isPlanKey(row.tier)||!(row.until instanceof Date)||!Number.isSafeInteger(+row.until)||["refunded","refund-pending","failed","cancelled"].includes(row.paymentState))continue;
    if(row.purchaseVersion===2){
      if(mode.mode!=="v2"||mode.view?.result!=="ready"||mode.view?.journey?.state!=="active"||mode.view.order?.id!==row.v2OrderId||mode.view.order?.endsAt!==+row.until)continue;
    }else if(mode.mode==="v2")continue;
    return +row.until;
  }
  return null;
}
export async function workspaceAccess(req:Req){
  const uid=req.user!.id;
  if(req.user!.role==="admin"||await db("coaches").findOne({uid,active:true},{projection:{_id:1}}))return {staff:true,endsAt:null};
  return {staff:false,endsAt:await studentServiceEndsAt(uid,purchaseFirstFor(req))};
}
// All service data routes enforce this on the server as well as in navigation.
// Billing, identity, onboarding, refund/support and account-data rights remain accessible.
export const requireStudentService=handle(async(req:Req,res,next)=>{
  const path=req.path.toLowerCase().replace(/\/+$/,"");
  const protectedRoute=/^\/(study|exams|advisor|groups|catalog|live|pulse)(\/|$)/.test(path)||path==="/service/rating"||path==="/profile"||path==="/service/request"&&req.body?.kind==="تغییر مشاور";
  if(!protectedRoute||path==="/live/push"&&req.method==="POST"&&req.body?.remove===true)return next();
  const a=await workspaceAccess(req);
  if(a.staff||a.endsAt!==null)return next();
  if(path==="/pulse")return res.json([]);
  if(path==="/profile"){
    const mode=await purchaseFirstFor(req).state(req.user!.id);
    // Existing legacy intake still needs the profile to establish checkout
    // eligibility; V2 can complete it only after verified payment.
    if(mode.mode==="v2")return next();
    const record=await db("cases").findOne({student:req.user!.id},{projection:{coach:1,closed:1}});
    if(!record||!record.coach&&record.closed!==true)return next();
  }
  throw new ApiError(403,"برای دسترسی به این بخش، ابتدا اشتراک فعال تهیه کن.");
});
