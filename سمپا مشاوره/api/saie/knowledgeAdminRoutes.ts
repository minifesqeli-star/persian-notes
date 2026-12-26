import {Router,type RequestHandler,type Request,type Response} from "express";
import {z} from "zod";
import {kindSchema,academicYearSchema} from "./knowledgeSchema";
import {createKnowledgeService,KnowledgeFault,previewBundledSaieResearch,type KnowledgeActor,type KnowledgeRepository} from "./knowledgeStore";
type AdminRequest=Request & {user?:{id:string;role:string}};
const target=z.object({kind:kindSchema,academicYear:academicYearSchema}).strict();
const revision=z.number().int().min(0).max(100000);
const versionId=z.string().regex(/^kv-[0-9a-f]{64}$/);
const digest=z.string().regex(/^[0-9a-f]{64}$/);
const note=z.string().trim().min(6).max(240);
const base=target.extend({expectedRevision:revision});
const actionBase=base.extend({versionId,confirmed:z.literal(true),reason:note});
const actor=(req:AdminRequest):KnowledgeActor=>({id:req.user?.id||"",role:req.user?.role==="admin"?"admin":"other"});
const faultStatus:Record<KnowledgeFault["code"],number>={FORBIDDEN:403,INVALID_DOCUMENT:400,STALE_REVISION:409,VERSION_CONFLICT:409,NOT_FOUND:404,REVIEW_REQUIRED:409,REVIEW_CONFLICT:409,LIMIT:409,UNAVAILABLE:503};
function guarded(fn:(req:AdminRequest,res:Response)=>Promise<void>):RequestHandler{
 return async (req:AdminRequest,res)=>{
  // Independent role guard even if a router is mounted in the wrong place.
  if(actor(req).role!=="admin"){res.status(403).json({error:"دسترسی مدیریت لازم است.",code:"FORBIDDEN"});return;}
  try{await fn(req,res);}
  catch(e){
   if(e instanceof KnowledgeFault){res.status(faultStatus[e.code]).json({error:e.message,code:e.code});return;}
   if(e instanceof z.ZodError){res.status(400).json({error:"ساختار درخواست معتبر نیست.",code:"INVALID_DOCUMENT"});return;}
   res.status(503).json({error:"مدیریت پایگاه دانش موقتاً در دسترس نیست.",code:"UNAVAILABLE"});
  }
 };
}
/** Core route construction accepts a repository for isolated fixture tests.
 * Never mount this directly in production; use createSaieKnowledgeAdminRouter. */
export function knowledgeManagementHandlers(repo:KnowledgeRepository,clock:()=>Date=()=>new Date()){
 const route=Router(),service=createKnowledgeService(repo,clock);
 route.get("/ledger",guarded(async(req,res)=>{const t=target.parse(req.query);res.json(await service.list(actor(req),t.kind,t.academicYear));}));
 route.get("/versions/:id",guarded(async(req,res)=>{const t=target.parse(req.query);res.json(await service.inspect(actor(req),t.kind,t.academicYear,versionId.parse(req.params.id)));}));
 route.get("/bundled",guarded(async(req,res)=>{const t=target.parse(req.query),p=await previewBundledSaieResearch(t.kind,t.academicYear);if(!p)throw new KnowledgeFault("NOT_FOUND","پیش‌نویس پژوهشی منطبق در دسترس نیست.");res.json(p);}));
 route.post("/import",guarded(async(req,res)=>{const i=base.extend({data:z.unknown()}).strict().parse(req.body);if(!Object.hasOwn(req.body,"data"))throw new KnowledgeFault("INVALID_DOCUMENT","محتوای داده لازم است.");res.json(await service.importDraft(actor(req),{kind:i.kind,academicYear:i.academicYear,expectedRevision:i.expectedRevision,data:i.data}));}));
 route.post("/import-bundled",guarded(async(req,res)=>{
  const i=base.extend({digest}).strict().parse(req.body),p=await previewBundledSaieResearch(i.kind,i.academicYear);
  if(!p)throw new KnowledgeFault("NOT_FOUND","پیش‌نویس پژوهشی منطبق در دسترس نیست.");
  if(p.digest!==i.digest)throw new KnowledgeFault("VERSION_CONFLICT","پیش‌نویس پژوهشی تغییر کرده؛ دوباره بررسی کن.");
  res.json(await service.importDraft(actor(req),{kind:i.kind,academicYear:i.academicYear,expectedRevision:i.expectedRevision,data:p.data}));
 }));
 route.post("/approve",guarded(async(req,res)=>{
  const i=base.extend({versionId,digest,confirmed:z.literal(true),rightsConfirmed:z.literal(true),sourceReviewRef:note,educationalReviewRef:note}).strict().parse(req.body);
  res.json(await service.approve(actor(req),i));
 }));
 route.post("/activate",guarded(async(req,res)=>{const i=actionBase.strict().parse(req.body);res.json(await service.activate(actor(req),i));}));
 route.post("/rollback",guarded(async(req,res)=>{const i=actionBase.strict().parse(req.body);res.json(await service.activate(actor(req),{...i,rollback:true}));}));
 route.post("/quarantine",guarded(async(req,res)=>{const i=actionBase.strict().parse(req.body);res.json(await service.quarantine(actor(req),i));}));
 return route;
}
