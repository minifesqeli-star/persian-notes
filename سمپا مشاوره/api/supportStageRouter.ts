import {Router,type Request,type Response} from "express";
import {z} from "zod";
import type {createSupportStageService} from "./supportStageService";
import type {TicketActor} from "../supportTicketV2";

type Service=ReturnType<typeof createSupportStageService>;
type Scope={role:"student";subjectRef:string}|TicketActor;
type SubjectClient=ReturnType<Service["subject"]>;
type OperatorClient=ReturnType<Service["operator"]>;
const reference=z.string().regex(/^[A-Za-z0-9_-]{8,128}$/);
const version=z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const category=z.enum(["technical","billing","counseling","privacy","conduct"]);
const bodyText=z.string().trim().min(1).max(1200);
const receive=z.object({category,description:bodyText}).strict();
const transition=z.object({ticketId:reference,expectedVersion:version}).strict();
const detail=z.object({ticketId:reference}).strict();
const respond=transition.extend({response:bodyText,next:z.enum(["waiting","resolved"])}).strict();
const messages:Record<string,string>={
 STALE_VERSION:"وضعیت درخواست تغییر کرده؛ ابتدا دوباره دریافت کن.",
 REQUEST_CLOSED:"درخواست بسته شده؛ ابتدا وضعیت آن را بررسی کن.",
 REQUEST_NOT_IN_REVIEW:"درخواست هنوز در مرحله رسیدگی نیست.",
 NOT_RESOLVED:"اعتراض تنها پس از ثبت نتیجه امکان‌پذیر است.",
 APPEAL_REQUIRES_INDEPENDENT_REVIEW:"رسیدگی مستقل دیگری لازم است.",
 INDEPENDENT_REVIEW_REQUIRED:"این درخواست به رسیدگی مستقل نیاز دارد.",
 OWNER_REQUIRED:"درخواست باید ابتدا به مسئول رسیدگی تخصیص داده شود.",
};
function failure(res:Response,error:unknown){
  if(error instanceof z.ZodError)return res.status(400).json({code:"INVALID_INPUT",message:"اطلاعات درخواست را بررسی کن."});
  const code=error instanceof Error?error.message:"";
  if(code==="TICKET_NOT_FOUND")return res.status(404).json({code,message:"درخواست در دسترس نیست."});
  if(Object.hasOwn(messages,code))return res.status(409).json({code,message:messages[code]});
  return res.status(503).json({code:"SUPPORT_STAGE_UNAVAILABLE",message:"دریافت وضعیت درخواست ممکن نشد؛ بعداً دوباره بررسی کن."});
}
/** Locally instantiated synthetic transport only. Session/role comes from
 * a fixture resolver supplied by the test application; never request body.
 * Neither the live support API nor production router imports this file. */
export function createSupportStageRouter(service:Service,resolveScope:(req:Request)=>Promise<Scope|undefined>){
 if(process.env.NODE_ENV!=="test")throw Error("SYNTHETIC_SUPPORT_SCOPE_REQUIRED");
 const router=Router();
 function handle<T>(get:(scope:Scope)=>T|undefined,run:(client:T,req:Request)=>Promise<unknown>){
   return async(req:Request,res:Response)=>{
     res.setHeader("Cache-Control","no-store");
     if(process.env.NODE_ENV!=="test")return res.sendStatus(404);
     try{
       const scope=await resolveScope(req),client=scope&&get(scope);
       if(!client)return res.status(401).json({code:"SUPPORT_CONTEXT_REQUIRED",message:"برای این بخش، حساب مجاز لازم است."});
       return res.json(await run(client,req));
     }catch(error){return failure(res,error);}
   };
 }
 const student=(run:(client:SubjectClient,req:Request)=>Promise<unknown>)=>handle(scope=>scope.role==="student"?service.subject(scope):undefined,run);
 const operator=(run:(client:OperatorClient,req:Request)=>Promise<unknown>)=>handle(scope=>scope.role==="support"||scope.role==="independent"?service.operator(scope):undefined,run);
 router.get("/subject/list",student(client=>client.list()));
 router.post("/subject/receive",student((client,req)=>client.receive(receive.parse(req.body))));
 router.post("/subject/appeal",student((client,req)=>{const v=transition.parse(req.body);return client.appeal(v.ticketId,v.expectedVersion);}));
 router.get("/operator/queue",operator(client=>client.queue()));
 router.post("/operator/assign",operator((client,req)=>{const v=transition.parse(req.body);return client.assign(v.ticketId,v.expectedVersion);}));
 router.post("/operator/details",operator((client,req)=>client.details(detail.parse(req.body).ticketId)));
 router.post("/operator/respond",operator((client,req)=>{const v=respond.parse(req.body);return client.respond(v.ticketId,v.expectedVersion,v.response,v.next);}));
 return router;
}
