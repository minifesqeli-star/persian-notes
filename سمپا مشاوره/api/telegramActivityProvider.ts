import {createHash,randomBytes} from "node:crypto";
import {open} from "node:fs/promises";
import {constants} from "node:fs";
import {isAbsolute} from "node:path";
import {readTelegramPolicy,type TelegramPolicy} from "./telegramActivityPolicy";

// Only these fixed labels leave the server. No source event/user ids, payload,
// names, contact details, amounts, study content, or free-form strings.
export const telegramActivityLabels={
 registered:"ثبت‌نام جدید",
 "payment-verified":"پرداخت تأیید شد",
 "complimentary-redeemed":"اشتراک هدیه فعال شد",
 "upgrade-verified":"ارتقای اشتراک تأیید شد",
 "advisor-assigned":"وضعیت تخصیص مشاور تغییر کرد",
 "payment-review":"مورد مالی برای بررسی ثبت شد",
 "upgrade-review":"مورد مالی برای بررسی ثبت شد",
 "plan-published":"برنامه منتشر شد",
 "plan-revised":"برنامهٔ منتشرشده اصلاح شد",
 "plan-scheduled":"انتشار برنامه زمان‌بندی شد",
 "study-report":"گزارش مطالعه ثبت شد",
 "exam-report":"گزارش آزمون ثبت شد",
 "exam-analysis":"تحلیل آزمون ثبت شد",
} as const;
export type TelegramActivityType=keyof typeof telegramActivityLabels;
export const telegramActivityTypes=Object.keys(telegramActivityLabels) as TelegramActivityType[];
export const telegramActivityType=(v:unknown): v is TelegramActivityType=>typeof v==="string"&&Object.hasOwn(telegramActivityLabels,v);
// Fixed existing authenticated entry point; no deep links carrying student ids,
// secrets or per-recipient tracking. Server authorization remains unchanged.
export const telegramAdminLink="https://sampastudy.ir/#/panel";
const tehranDate=new Intl.DateTimeFormat("fa-IR-u-ca-persian-nu-arabext",{timeZone:"Asia/Tehran",calendar:"persian",numberingSystem:"arabext",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hourCycle:"h23"});
function displayTehran(at:Date){
 if(!(at instanceof Date)||!Number.isFinite(at.getTime()))throw Error("Invalid activity metadata");
 const parts=Object.fromEntries(tehranDate.formatToParts(at).map(({type,value})=>[type,value]));
 return `${parts.year}/${parts.month}/${parts.day}، ساعت ${parts.hour}:${parts.minute} (تهران)`;
}
export function telegramActivityMessage(type:TelegramActivityType,at:Date):string{
 if(!telegramActivityType(type))throw Error("Invalid activity metadata");
 return `سمپا مشاوره | فعالیت جدید\n${telegramActivityLabels[type]}\n${displayTehran(at)}`;
}
export type TelegramDigest={from:Date;to:Date;counts:Partial<Record<TelegramActivityType,number>>;lateCount:number;part:number};
const faNumber=new Intl.NumberFormat("fa-IR",{numberingSystem:"arabext"});
export function telegramDigestMessage(summary:TelegramDigest){
 if(!(summary.from instanceof Date)||!(summary.to instanceof Date)||!Number.isFinite(+summary.from)||!Number.isFinite(+summary.to)||+summary.from>=+summary.to||!Number.isSafeInteger(summary.part)||summary.part<1||!Number.isSafeInteger(summary.lateCount)||summary.lateCount<0||!summary.counts||typeof summary.counts!=="object")throw Error("Invalid digest metadata");
 const map=new Map<string,number>();let total=0;
 for(const [type,count] of Object.entries(summary.counts)){
  if(!telegramActivityType(type)||!Number.isSafeInteger(count)||Number(count)<1||Number(count)>1000)throw Error("Invalid digest count");
  const label=telegramActivityLabels[type];map.set(label,(map.get(label)??0)+Number(count));total+=Number(count);
 }
 if(!total||total>1000||summary.lateCount>total)throw Error("Invalid digest total");
 const lines=[...map].map(([label,count])=>`${label}: ${faNumber.format(count)}`);
 return [`سمپا مشاوره | جمع‌بندی فعالیت‌ها${summary.part>1?` (بخش ${faNumber.format(summary.part)})`:""}`,`از ${displayTehran(summary.from)}`,`تا ${displayTehran(summary.to)}`,"",...lines,`جمع رویدادهای ثبت‌شده: ${faNumber.format(total)} (نه تعداد افراد یکتا)`,...(summary.lateCount?[`شامل ${faNumber.format(summary.lateCount)} رویداد دیرهنگام`]:[])].join("\n");
}

export type TelegramConfig={token:string;chatId:string;activatedAt:Date;binding:string;policy?:TelegramPolicy};
export const validChatId=(id:unknown):id is string=>typeof id==="string"&&/^[1-9][0-9]{0,15}$/.test(id)&&Number(id)<=2**52-1&&String(Number(id))===id;
const tokenFormat=(token:string)=>/^[1-9][0-9]{4,19}:[A-Za-z0-9_-]{20,200}$/.test(token);
export function telegramBinding(token:string,chatId:string){return createHash("sha256").update(token).update("\0").update(chatId).digest("hex");}
function invalidConfig():never{throw Error("Telegram activity config invalid; service disabled");}
export async function readTelegramConfig(env:NodeJS.ProcessEnv=process.env):Promise<TelegramConfig|null>{
 if(env.CONSULT_TELEGRAM_ENABLED!=="true")return null;
 const chatId=env.CONSULT_TELEGRAM_ADMIN_CHAT_ID, file=env.CONSULT_TELEGRAM_TOKEN_FILE, raw=env.CONSULT_TELEGRAM_ACTIVATED_AT,policy=readTelegramPolicy(env);
 if(!policy||!validChatId(chatId)||!file||!isAbsolute(file)||!raw||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(raw))return invalidConfig();
 const activatedAt=new Date(raw);
 if(!Number.isFinite(activatedAt.getTime())||activatedAt.toISOString().replace(".000Z","Z")!==raw.replace(".000Z","Z"))return invalidConfig();
 // Deployment is Linux. Refuse symlinks, non-regular files, and owner/group
 // permissions other than private read/write. Never print path or secret.
 let token:string;
 try{
  const fd=await open(file,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{const info=await fd.stat();if(!info.isFile()||info.size>256||(info.mode&0o077)!==0||(typeof process.getuid==="function"&&info.uid!==process.getuid()))return invalidConfig();token=(await fd.readFile("utf8")).trim();}
  finally{await fd.close();}
 }catch{return invalidConfig();}
 if(!tokenFormat(token))return invalidConfig();
 return {token,chatId,activatedAt,binding:telegramBinding(token,chatId),policy};
}

type Json=Record<string,unknown>;
const asJson=(v:unknown):Json|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Json:null;
const privateChat=(v:unknown,id:string)=>{const chat=asJson(v);return !!chat&&chat.type==="private"&&typeof chat.id==="number"&&Number.isSafeInteger(chat.id)&&String(chat.id)===id;};
export type TelegramSendResult={status:"sent"}|{status:"retry";delayMs:number}|{status:"dead";reason:"provider-rejected"|"recipient-unavailable"}|{status:"uncertain";reason:"ambiguous-delivery"};
export type TelegramTransport={verifyPrivate():Promise<boolean>;send(type:TelegramActivityType,at:Date,silent?:boolean):Promise<TelegramSendResult>;sendDigest(summary:TelegramDigest,silent?:boolean):Promise<TelegramSendResult>;verifyChallenge(challenge:string,issuedAt:Date,now:Date):Promise<boolean>};
export const telegramChallenge=()=>randomBytes(24).toString("base64url");
const challengePattern=/^[A-Za-z0-9_-]{32}$/;
const API="https://api.telegram.org";
const fetchTimeout=8_000;

// Telegram has no sendMessage idempotency key. A timeout, unexpected response,
// or missing acknowledgement is ambiguous: do NOT blindly resend it.
export function createTelegramTransport(config:TelegramConfig,fetcher:typeof fetch=fetch):TelegramTransport{
 if(!validChatId(config.chatId)||!tokenFormat(config.token)||config.binding!==telegramBinding(config.token,config.chatId))throw Error("Telegram config invalid");
 async function call(method:"getChat"|"sendMessage"|"getUpdates",body:Json):Promise<{code:number;json:Json|null}|null>{
  try{
   const response=await fetcher(`${API}/bot${config.token}/${method}`,{method:"POST",redirect:"error",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),signal:AbortSignal.timeout(fetchTimeout)});
   // Only the API envelope is inspected. Do not retain descriptions, raw
   // responses or fetch exceptions (URLs include the bot credential).
   const reader=response.body?.getReader();if(!reader)return {code:response.status,json:null};
   let size=0;const chunks:Uint8Array[]=[];
   try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256*1024){await reader.cancel();return null;}chunks.push(value);}}
   finally{reader.releaseLock();}
   const json=asJson(JSON.parse(Buffer.concat(chunks).toString("utf8")));return {code:response.status,json};
  }catch{return null;}
 }
 async function verifyPrivate(){const r=await call("getChat",{chat_id:config.chatId});return r?.code===200&&r.json?.ok===true&&privateChat(r.json.result,config.chatId);}
 async function sendText(text:string,silent:boolean):Promise<TelegramSendResult>{
   const r=await call("sendMessage",{chat_id:config.chatId,text,link_preview_options:{is_disabled:true},protect_content:true,disable_notification:silent,reply_markup:{inline_keyboard:[[{text:"ورود به پنل مدیریت",url:telegramAdminLink}]]}});
   if(!r||!r.json)return {status:"uncertain",reason:"ambiguous-delivery"};
   const result=asJson(r.json.result);
   if(r.code===200&&r.json.ok===true&&result&&Number.isSafeInteger(result.message_id)&&Number(result.message_id)>0&&privateChat(result.chat,config.chatId))return {status:"sent"};
   if(r.json.ok!==false||typeof r.json.error_code!=="number"||r.json.error_code!==r.code)return {status:"uncertain",reason:"ambiguous-delivery"};
   if(r.code===429){const seconds=asJson(r.json.parameters)?.retry_after;const n=typeof seconds==="number"&&Number.isSafeInteger(seconds)&&seconds>0?Math.min(seconds,31_536_000):60;return {status:"retry",delayMs:n*1000};}
   if(r.code>=500&&r.code<=599)return {status:"retry",delayMs:30_000};
   return {status:"dead",reason:[401,403,404].includes(r.code)?"recipient-unavailable":"provider-rejected"};
 }
 return {verifyPrivate,
  async send(type,at,silent=false){if(!telegramActivityType(type))return {status:"dead",reason:"provider-rejected"};return sendText(telegramActivityMessage(type,at),silent);},
  async sendDigest(summary,silent=true){try{return await sendText(telegramDigestMessage(summary),silent);}catch{return {status:"dead",reason:"provider-rejected"};}},
  async verifyChallenge(challenge,issuedAt,now){
   if(!challengePattern.test(challenge)||!Number.isFinite(issuedAt.getTime())||!Number.isFinite(now.getTime())||now<issuedAt||now.getTime()-issuedAt.getTime()>5*60_000||!await verifyPrivate())return false;
   // Only for the owner's explicit one-time bind command. Do not confirm an
   // update offset, start a poller, or store any incoming message.
   const r=await call("getUpdates",{limit:100,timeout:0,allowed_updates:["message"]});
   if(r?.code!==200||r.json?.ok!==true||!Array.isArray(r.json.result))return false;
   return r.json.result.some((u:unknown)=>{
    const message=asJson(asJson(u)?.message),from=asJson(message?.from),date=message?.date;
    return !!message&&privateChat(message.chat,config.chatId)&&from?.is_bot===false&&typeof from.id==="number"&&String(from.id)===config.chatId&&typeof date==="number"&&Number.isSafeInteger(date)&&date*1000>=Math.floor(issuedAt.getTime()/1000)*1000&&date*1000<=now.getTime()+10_000&&message.text===`/start ${challenge}`;
   });
  },
 };
}
