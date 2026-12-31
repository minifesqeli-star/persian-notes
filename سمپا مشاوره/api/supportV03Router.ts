import {Router,type Request,type Response} from "express";
import {timingSafeEqual,createHash} from "node:crypto";
import {z} from "zod";
import type {Actor,SupportStore,TelegramScope} from "./supportV03Service";
import {SupportError,categories,createSupportV03Store,type SupportTicketDocument} from "./supportV03Service";
import {db,type Req} from "./db";
import type {Collection} from "mongodb";
import {enqueueNative} from "./nativePush";
import {recordActivity} from "./adminActivity";
import {validChatId} from "./telegramActivityProvider";

const ticketId=z.string().uuid();
const requestId=z.string().regex(/^[A-Za-z0-9_-]{8,128}$/);
const text=z.string().trim().min(1).max(1200);
const input=z.object({category:z.enum(categories),subject:z.string().trim().min(1).max(80).optional(),text,requestId,telegramConsent:z.boolean().optional()}).strict();
const follow=z.object({text,requestId,telegramConsent:z.boolean().optional()}).strict();
const next=z.object({text,requestId,next:z.enum(["waiting","resolved"])}).strict();
const read=z.object({throughVersion:z.number().int().min(0).max(100)}).strict();
const query=z.object({limit:z.coerce.number().int().min(1).max(50).default(20),cursor:z.string().max(512).optional()}).strict();
const chatId=z.string().refine(validChatId);
const telegramId=z.string().regex(/^[1-9]\d{0,15}$/).refine(v=>Number.isSafeInteger(Number(v)));
const queueQuery=z.object({chatId}).strict();
const bindBody=z.object({chatId,ticketId,eventId:ticketId,messageId:telegramId}).strict();
const approvalBody=z.object({eventId:ticketId,expectedVersion:z.number().int().min(1).max(100),reviewToken:z.string().regex(/^\d{10,16}\.[a-f0-9]{64}$/),confirm:z.literal(true)}).strict();
const authorizationBody=bindBody.extend({telegramMessageId:telegramId}).strict();
const replyBody=z.object({chatId,ticketId,eventId:ticketId,replyToMessageId:telegramId,telegramMessageId:telegramId,text}).strict();
const statusMessages:Record<string,string>={TICKET_NOT_FOUND:"درخواست در دسترس نیست.",REQUEST_REUSED:"این شناسه قبلاً برای درخواست دیگری استفاده شده است.",CONCURRENT_UPDATE:"وضعیت درخواست تغییر کرده است؛ دوباره تلاش کن.",TICKET_MESSAGE_LIMIT:"ظرفیت پیام‌های این درخواست تکمیل شده است.",TICKET_CLOSED:"این درخواست بسته شده است.",INVALID_VERSION:"نسخه درخواست معتبر نیست.",INVALID_CURSOR:"نشان صفحه معتبر نیست.",REPLY_BINDING_REQUIRED:"پیام به درخواست معتبر متصل نیست.",TELEGRAM_ID_REUSED:"شناسه پیام قبلاً ثبت شده است.",TELEGRAM_REVIEW_REQUIRED:"ابتدا پیام را دوباره در پنل بررسی کن.",TELEGRAM_APPROVAL_NOT_ALLOWED:"این پیام فقط از پنل قابل پاسخ‌گویی است.",TELEGRAM_BINDING_REQUIRED:"اتصال ربات مدیریت در دسترس نیست."};
function failure(res:Response,error:unknown){
 if(error instanceof z.ZodError)return res.status(400).json({code:"INVALID_INPUT",error:"اطلاعات درخواست را بررسی کن."});
 if(error instanceof SupportError)return res.status(error.status).json({code:error.code,error:statusMessages[error.code]??"انجام درخواست ممکن نیست."});
 return res.status(503).json({code:"SUPPORT_UNAVAILABLE",error:"پشتیبانی موقتاً در دسترس نیست."});
}
type Auth={(req:Request):Promise<Actor|null>};
type Admin={(req:Request):Promise<string|null>};
type Telegram={(req:Request,chat:string):Promise<TelegramScope|null>};
export function createSupportV03Routers(store:SupportStore,auth:Auth,admin:Admin,telegram:Telegram,adminTelegram:()=>Promise<TelegramScope|null>=async()=>null){
 const user=Router(),operator=Router(),service=Router();
 for(const router of [user,operator,service])router.use((_req,res,n)=>{res.set("Cache-Control","private, no-store");n();});
 const useUser=(fn:(actor:Actor,req:Request)=>Promise<unknown>)=>async(req:Request,res:Response)=>{
  try{const actor=await auth(req);if(!actor)return res.status(403).json({code:"SUPPORT_CONTEXT_REQUIRED"});return res.json(await fn(actor,req));}catch(e){return failure(res,e);}
 };
 const useAdmin=(fn:(uid:string,req:Request)=>Promise<unknown>)=>async(req:Request,res:Response)=>{
  try{const uid=await admin(req);if(!uid)return res.status(403).json({code:"SUPPORT_ADMIN_REQUIRED"});return res.json(await fn(uid,req));}catch(e){return failure(res,e);}
 };
 user.get("/status",useUser(async()=>({available:true,telegramRelayAvailable:process.env.CONSULT_SUPPORT_TELEGRAM_ENABLED==="true"})));
 user.get("/tickets",useUser(async(actor,req)=>{const q=query.parse(req.query);return store.list(actor.uid,q.limit,q.cursor);}));
 user.post("/tickets",useUser((actor,req)=>store.create(actor,input.parse(req.body))));
 user.get("/tickets/:id",useUser((actor,req)=>store.detail(actor.uid,ticketId.parse(req.params.id))));
 user.post("/tickets/:id/followup",useUser((actor,req)=>store.followup(actor,ticketId.parse(req.params.id),follow.parse(req.body))));
 user.post("/tickets/:id/read",useUser((actor,req)=>store.read(actor,ticketId.parse(req.params.id),read.parse(req.body).throughVersion)));
 operator.get("/tickets",useAdmin(async(_uid,req)=>{const q=query.parse(req.query);return store.list(undefined,q.limit,q.cursor);}));
 operator.get("/tickets/:id",useAdmin(async(uid,req)=>store.adminDetail(uid,ticketId.parse(req.params.id),await adminTelegram())));
 operator.post("/tickets/:id/telegram-approve",useAdmin(async(uid,req)=>store.approve(uid,ticketId.parse(req.params.id),approvalBody.parse(req.body),await adminTelegram())));
 operator.post("/tickets/:id/reply",useAdmin((uid,req)=>store.reply(uid,ticketId.parse(req.params.id),next.parse(req.body))));
 const callTelegram=(schema:z.ZodTypeAny,isQuery:boolean,fn:(scope:TelegramScope,v:any)=>Promise<unknown>)=>async(req:Request,res:Response)=>{
  try{
   const v=schema.parse(isQuery?req.query:req.body);
   const scope=await telegram(req,v.chatId);
   if(!scope)return res.status(403).json({code:"TELEGRAM_BINDING_REQUIRED"});
   return res.json(await fn(scope,v));
  }catch(e){return failure(res,e);}
 };
 service.get("/queue",callTelegram(queueQuery,true,(s)=>store.queue(s)));
 service.post("/bind-message",callTelegram(bindBody,false,(s,v)=>store.bind(s,v.ticketId,v.eventId,v.messageId)));
 service.post("/reply-authorization",callTelegram(authorizationBody,false,(s,v)=>store.replyAuthorization(s,v.ticketId,v.eventId,v.messageId,v.telegramMessageId)));
 service.post("/reply",callTelegram(replyBody,false,(s,v)=>store.telegramReply(s,v)));
 return {user,operator,service};
}

const supportStore=createSupportV03Store(db("support_v03_tickets") as unknown as Collection<SupportTicketDocument>,{
 notify:(uid,event)=>enqueueNative("support-reply:"+event,uid,"messages",new Date(Date.now()+24*60*60*1000)),
 audit:(actor,ticketId,event)=>recordActivity({type:"support-request",actorRole:actor.role,actorId:actor.uid,resourceId:ticketId,key:event})
});
export const supportV03Indexes=()=>supportStore.indexes();
const digest=(s:string)=>createHash("sha256").update(s).digest();
async function configuredSupportTelegram():Promise<TelegramScope|null>{
 const token=process.env.CONSULT_SUPPORT_TELEGRAM_TOKEN,expectedChat=process.env.CONSULT_TELEGRAM_ADMIN_CHAT_ID,binding=process.env.CONSULT_SUPPORT_TELEGRAM_BINDING;
 if(process.env.CONSULT_SUPPORT_TELEGRAM_ENABLED!=="true"||!token||!(/^[A-Za-z0-9_-]{32,128}$/.test(token))||!validChatId(expectedChat)||!binding||!(/^[a-f0-9]{64}$/.test(binding)))return null;
 const row=await db("telegram_activity_control").findOne({key:"binding",binding},{projection:{boundAt:1}}).catch(()=>null);
 if(!(row?.boundAt instanceof Date)||!Number.isFinite(+row.boundAt))return null;
 return {binding,chatId:expectedChat,boundAt:row.boundAt};
}
export async function resolveSupportTelegram(req:Request,chat:string):Promise<TelegramScope|null>{
 const token=process.env.CONSULT_SUPPORT_TELEGRAM_TOKEN,header=req.get("authorization");
 if(!token||!header?.startsWith("Bearer ")||header.length>150||!timingSafeEqual(digest(header.slice(7)),digest(token)))return null;
 const scope=await configuredSupportTelegram();
 return scope?.chatId===chat?scope:null;
}
export const supportV03=createSupportV03Routers(supportStore,async req=>{
 const user=(req as Req).user;if(!user||user.role==="admin"||!(/^[a-f0-9]{24}$/.test(user.id)))return null;
 const coach=await db("coaches").findOne({uid:user.id,active:true},{projection:{_id:1}});
 return {uid:user.id,role:coach?"coach":"student"};
},async req=>{const user=(req as Req).user;return user?.role==="admin"?user.id:null;},resolveSupportTelegram,configuredSupportTelegram);
