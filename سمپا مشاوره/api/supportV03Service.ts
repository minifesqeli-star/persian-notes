import {createHash,randomUUID} from "node:crypto";
import type {Collection,Filter} from "mongodb";

export const categories=["technical","billing","counseling","other"] as const;
export type Category=typeof categories[number];
export type Role="student"|"coach";
export type Status="open"|"waiting"|"resolved";
export type Actor={uid:string;role:Role};
export type TelegramScope={binding:string;chatId:string;boundAt:Date};
export type Message={
 id:string;direction:"user"|"support";text:string;at:Date;version:number;
 requestKey:string;requestHash:string;relayConsent?:boolean;
 telegramBinding?:string;telegramChatId?:string;telegramMessageId?:string;
 telegramReplyAllowed?:boolean;replyToEventId?:string;
};
type Ticket={
 id:string;uid:string;role:Role;category:Category;subject:string;status:Status;
 createdAt:Date;updatedAt:Date;version:number;readVersion:number;messages:Message[];
 createRequest:string;createHash:string;telegramKeys?:string[];
};
type Hooks={notify?:(uid:string,event:string)=>Promise<void>;audit?:(actor:Actor,ticketId:string,event:string)=>Promise<void>};
export class SupportError extends Error{constructor(public code:string,public status:number){super(code);}}
const bad=(code:string,status:number):never=>{throw new SupportError(code,status);};
const hash=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const duplicate=(e:unknown)=>typeof e==="object"&&e!==null&&"code" in e&&e.code===11000;
const majority={writeConcern:{w:"majority" as const}};
const label:Record<Category,string>={technical:"مشکل فنی",billing:"امور مالی",counseling:"مشاوره",other:"سایر"};
const MAX_MESSAGES=100;
const visible=(t:Ticket)=>({id:t.id,category:t.category,subject:t.subject,status:t.status,createdAt:t.createdAt.toISOString(),updatedAt:t.updatedAt.toISOString(),version:t.version,readVersion:t.readVersion,preview:t.messages.at(-1)?.text.slice(0,80)??"",lastDirection:t.messages.at(-1)?.direction??"user",unreadCount:t.messages.filter(m=>m.direction==="support"&&m.version>t.readVersion).length});
const detail=(t:Ticket)=>({...visible(t),messages:t.messages.map(m=>({id:m.id,direction:m.direction,text:m.text,at:m.at.toISOString(),version:m.version}))});
// Allow only a small, deliberately reviewed set of exact, generic technical
// questions. Never forward arbitrary text, even with consent. Canonicalizing
// spelling/whitespace cannot smuggle an appended name, file, URL or number.
const normalize=(v:string)=>v.normalize("NFKC").replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/\u200c/g," ").replace(/\s+/g," ").trim().toLowerCase();
const relayPhrases=[
 "وقتی دانلود PDF برنامه رو می‌زنم، فایل دانلود نمی‌شه.",
 "وقتی دانلود PDF برنامه رو می‌زنم فایل دانلود نمی‌شه.",
 "دانلود PDF برنامه کار نمی‌کند.",
 "فایل PDF برنامه دانلود نمی‌شود.",
 "دانلود برنامه PDF مشکل دارد.",
 "صفحه برنامه باز نمی‌شود.",
 "برنامه باز نمی‌شود.",
 "دکمه دانلود کار نمی‌کند.",
 "برنامه بارگذاری نمی‌شود.",
 "تغییر تم کار نمی‌کند.",
 "اعلان برنامه نمایش داده نمی‌شود.",
 "نسخه موبایل باز نمی‌شود.",
] as const;
const safePhrases=new Map(relayPhrases.map(v=>[normalize(v),v]));
export function supportTelegramMessage(t:Pick<Ticket,"category"|"status">,m:Pick<Message,"direction"|"relayConsent"|"text">):string|undefined{
 if(m.direction!=="user"||m.relayConsent!==true||!["technical","other"].includes(t.category)||t.status==="resolved")return;
 return safePhrases.get(normalize(m.text));
}
const eligible=(t:Ticket,m:Message)=>supportTelegramMessage(t,m)!==undefined;
const telegramKey=(scope:TelegramScope,kind:"notice"|"reply",msg:string)=>hash([scope.binding,scope.chatId,kind,msg]);

export function createSupportV03Store(c:Collection<Ticket>,hooks:Hooks={},now=()=>new Date()){
 async function indexes(){
  await c.createIndex({id:1},{unique:true});
  await c.createIndex({uid:1,createRequest:1},{unique:true});
  await c.createIndex({uid:1,updatedAt:-1,id:-1});
  await c.createIndex({updatedAt:-1,id:-1});
  await c.createIndex({telegramKeys:1},{unique:true,partialFilterExpression:{telegramKeys:{$type:"array"}}});
 }
 async function current(id:string,uid?:string){
  const t=await c.findOne({id,...(uid?{uid}:{})});
  if(!t)return bad("TICKET_NOT_FOUND",404);
  return t;
 }
 async function sideEffect(t:Ticket,m:Message){
  // The committed message is itself the permanent audit record; the activity
  // ledger and push queue use stable event ids and are independently idempotent.
  // Never claim a failed side effect means that a committed reply was not sent.
  try{
   if(m.direction==="support")await hooks.notify?.(t.uid,m.id);
   else await hooks.audit?.({uid:t.uid,role:t.role},t.id,m.id);
  }catch{ /* durable message remains visible and same-request replay can repair */ }
 }
 const list=async(uid:string|undefined,limit:number,cursor?:string)=>{
  let f:Filter<Ticket>=uid?{uid}:{};
  if(cursor){
   try{
    const v=JSON.parse(Buffer.from(cursor,"base64url").toString("utf8"));
    if(v.scope!==hash(uid??"admin")||!Number.isSafeInteger(v.at)||!/^[-a-f0-9]{36}$/.test(v.id))throw Error();
    f={...f,$or:[{updatedAt:{$lt:new Date(v.at)}},{updatedAt:new Date(v.at),id:{$lt:v.id}}]};
   }catch{return bad("INVALID_CURSOR",400);}
  }
  const rows=await c.find(f).sort({updatedAt:-1,id:-1}).limit(limit+1).toArray();
  const items=rows.slice(0,limit),last=items.at(-1);
  const unread=uid?await c.aggregate<{total:number}>([{$match:{uid}},{$project:{n:{$size:{$filter:{input:"$messages",as:"m",cond:{$and:[{$eq:["$$m.direction","support"]},{$gt:["$$m.version","$readVersion"]}]}}}}}},{$group:{_id:null,total:{$sum:"$n"}}}]).toArray():[];
  return {tickets:items.map(t=>({...visible(t),...(!uid?{role:t.role}: {})})),...(uid?{unreadTotal:unread[0]?.total??0}:{}),nextCursor:rows.length>limit&&last?Buffer.from(JSON.stringify({scope:hash(uid??"admin"),at:+last.updatedAt,id:last.id})).toString("base64url"):null};
 };
 async function create(actor:Actor,input:{category:Category;subject?:string;text:string;requestId:string;telegramConsent?:boolean}){
  const reqHash=hash([input.category,input.subject??"",input.text,!!input.telegramConsent]);
  const existing=()=>c.findOne({uid:actor.uid,createRequest:input.requestId});
  let t=await existing();
  if(t){
   if(t.createHash!==reqHash)return bad("REQUEST_REUSED",409);
   await sideEffect(t,t.messages[0]);return {ticket:detail(t),replayed:true};
  }
  const at=now(),m:Message={id:randomUUID(),direction:"user",text:input.text,at,version:1,requestKey:"create:"+input.requestId,requestHash:reqHash,relayConsent:input.telegramConsent===true};
  const proposed:Ticket={id:randomUUID(),uid:actor.uid,role:actor.role,category:input.category,subject:input.subject||label[input.category],status:"open",createdAt:at,updatedAt:at,version:1,readVersion:0,messages:[m],createRequest:input.requestId,createHash:reqHash};
  try{await c.insertOne(proposed,majority);}
  catch(e){if(!duplicate(e))throw e;t=await existing();if(!t||t.createHash!==reqHash)return bad("REQUEST_REUSED",409);await sideEffect(t,t.messages[0]);return {ticket:detail(t),replayed:true};}
  await sideEffect(proposed,m);return {ticket:detail(proposed),replayed:false};
 }
 async function append(id:string,uid:string|undefined,params:{direction:"user"|"support";text:string;requestKey:string;requestHash:string;next:Status;relayConsent?:boolean;scope?:TelegramScope;eventId?:string;replyToMessageId?:string;telegramMessageId?:string}){
  for(let n=0;n<12;n++){
   const t=await current(id,uid);
   const prior=t.messages.find(m=>m.requestKey===params.requestKey);
   if(prior){
    if(prior.requestHash!==params.requestHash)return bad("REQUEST_REUSED",409);
    await sideEffect(t,prior);return {ticket:detail(t),replayed:true};
   }
   if(t.messages.length>=MAX_MESSAGES)return bad("TICKET_MESSAGE_LIMIT",409);
   if(params.direction==="user"&&t.status==="resolved")return bad("TICKET_CLOSED",409);
   const scope=params.scope,source=scope?t.messages.find(m=>m.id===params.eventId):undefined;
   if(scope&&(!source||source.telegramBinding!==scope.binding||source.telegramChatId!==scope.chatId||source.telegramMessageId!==params.replyToMessageId||source.telegramReplyAllowed!==true||!eligible(t,source)))return bad("REPLY_BINDING_REQUIRED",409);
   const at=now(),m:Message={id:randomUUID(),direction:params.direction,text:params.text,at,version:t.version+1,requestKey:params.requestKey,requestHash:params.requestHash,...(params.direction==="user"?{relayConsent:params.relayConsent===true}:{}),...(scope?{replyToEventId:source!.id,telegramBinding:scope.binding,telegramChatId:scope.chatId,telegramMessageId:params.telegramMessageId}: {})};
   try{
    const updated=await c.findOneAndUpdate({id,...(uid?{uid}:{}),version:t.version},{
     $set:{updatedAt:at,status:params.next},$inc:{version:1},$push:{messages:m},...(scope?{$addToSet:{telegramKeys:telegramKey(scope,"reply",params.telegramMessageId!)}}:{})
    },{...majority,returnDocument:"after"});
    if(updated){await sideEffect(updated,m);return {ticket:detail(updated),replayed:false};}
   }catch(e){if(duplicate(e))return bad("TELEGRAM_ID_REUSED",409);throw e;}
  }
  return bad("CONCURRENT_UPDATE",409);
 }
 async function followup(actor:Actor,id:string,input:{text:string;requestId:string;telegramConsent?:boolean}){
  return append(id,actor.uid,{direction:"user",text:input.text,requestKey:"user:"+input.requestId,requestHash:hash([input.text,!!input.telegramConsent]),next:"open",relayConsent:input.telegramConsent});
 }
 async function reply(operatorId:string,id:string,input:{text:string;requestId:string;next:"waiting"|"resolved"}){
  return append(id,undefined,{direction:"support",text:input.text,requestKey:"admin:"+operatorId+":"+input.requestId,requestHash:hash([input.text,input.next]),next:input.next});
 }
 async function read(actor:Actor,id:string,throughVersion:number){
  const t=await current(id,actor.uid);
  if(throughVersion>t.version)return bad("INVALID_VERSION",400);
  const updated=await c.findOneAndUpdate({id,uid:actor.uid},{$max:{readVersion:throughVersion}},{...majority,returnDocument:"after"});
  if(!updated)return bad("TICKET_NOT_FOUND",404);
  return {ticket:detail(updated)};
 }
 async function queue(scope:TelegramScope){
  // Forward-only, bounded queue; only exact consented safe technical phrases.
  // No account identity, subject or arbitrary message content is exposed.
  const earliest=new Date(Math.max(+scope.boundAt,+now()-24*60*60*1000));
  const rows=await c.find({messages:{$elemMatch:{direction:"user",at:{$gte:earliest},telegramMessageId:{$exists:false}}}}).sort({updatedAt:1,id:1}).limit(100).toArray();
  return {tickets:rows.flatMap(t=>t.messages.filter(m=>m.direction==="user"&&m.at>=earliest&&!m.telegramMessageId).map(m=>({id:t.id,eventId:m.id,role:t.role,category:t.category,status:t.status,updatedAt:m.at.toISOString(),unreadCount:visible(t).unreadCount,telegramReplyAllowed:eligible(t,m),...(supportTelegramMessage(t,m)?{message:supportTelegramMessage(t,m)}:{})}))).slice(0,100)};
 }
 async function bind(scope:TelegramScope,id:string,eventId:string,messageId:string){
  const t=await current(id),m=t.messages.find(x=>x.id===eventId&&x.direction==="user");
  if(!m||m.at<scope.boundAt||+m.at<+now()-24*60*60*1000)return bad("TICKET_NOT_FOUND",404);
  if(m.telegramMessageId){
   if(m.telegramBinding!==scope.binding||m.telegramChatId!==scope.chatId||m.telegramMessageId!==messageId)return bad("TELEGRAM_ID_REUSED",409);
   return {ok:true,replayed:true,telegramReplyAllowed:m.telegramReplyAllowed===true};
  }
  if(t.telegramKeys?.includes(telegramKey(scope,"notice",messageId)))return bad("TELEGRAM_ID_REUSED",409);
  const allowed=eligible(t,m);
  let result;
  try{
   result=await c.updateOne({id,version:t.version,telegramKeys:{$ne:telegramKey(scope,"notice",messageId)},messages:{$elemMatch:{id:eventId,direction:"user",telegramMessageId:{$exists:false}}}},
    {$set:{"messages.$.telegramBinding":scope.binding,"messages.$.telegramChatId":scope.chatId,"messages.$.telegramMessageId":messageId,"messages.$.telegramReplyAllowed":allowed},
     $addToSet:{telegramKeys:telegramKey(scope,"notice",messageId)}},majority);
  }catch(e){if(duplicate(e))return bad("TELEGRAM_ID_REUSED",409);throw e;}
  if(!result.modifiedCount){
   const next=await current(id),saved=next.messages.find(x=>x.id===eventId);
   if(saved?.telegramBinding===scope.binding&&saved.telegramChatId===scope.chatId&&saved.telegramMessageId===messageId)return {ok:true,replayed:true,telegramReplyAllowed:saved.telegramReplyAllowed===true};
   return bad("CONCURRENT_UPDATE",409);
  }
  return {ok:true,replayed:false,telegramReplyAllowed:allowed};
 }
 async function telegramReply(scope:TelegramScope,input:{ticketId:string;eventId:string;replyToMessageId:string;telegramMessageId:string;text:string}){
  const r=await append(input.ticketId,undefined,{direction:"support",text:input.text,requestKey:"telegram:"+telegramKey(scope,"reply",input.telegramMessageId),requestHash:hash([input.ticketId,input.eventId,input.replyToMessageId,input.text]),next:"waiting",scope,eventId:input.eventId,replyToMessageId:input.replyToMessageId,telegramMessageId:input.telegramMessageId});
  return {ok:true,replayed:r.replayed};
 }
 return {indexes,create,list,detail:async(uid:string|undefined,id:string)=>({ticket:detail(await current(id,uid))}),followup,read,reply,queue,bind,telegramReply};
}
export type SupportStore=ReturnType<typeof createSupportV03Store>;
export type SupportTicketDocument=Ticket;
