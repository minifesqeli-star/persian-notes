import {open, rename, unlink, lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {dirname,isAbsolute} from 'node:path';
import {randomBytes} from 'node:crypto';

const PANEL='https://sampastudy.ir/#/panel';
const API='https://sampastudy.ir/api/support-v03/telegram';
const DAY=86400000;
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,80}$/.test(v);
const msgId=v=>Number.isSafeInteger(v)&&v>0;
const privateChat=(chat,chatId)=>chat?.type==='private'&&msgId(chat.id)&&String(chat.id)===chatId;
const owner=(msg,chatId)=>privateChat(msg?.chat,chatId)&&msg.from?.is_bot===false&&String(msg.from.id)===chatId;
const categoryAllowed=c=>c==='technical'||c==='other';
const roleLabels=Object.freeze({student:'دانش‌آموز',coach:'مشاور',guest:'مهمان'});
const validRole=v=>typeof v==='string'&&Object.hasOwn(roleLabels,v);
const fixedRole=v=>validRole(v)?roleLabels[v]:'کاربر';

// An explicit consent assertion and server classification are necessary but not
// sufficient: fail closed on invalid shape or oversized message. Never render HTML.
export function notice(ticket){
 if(!id(ticket?.id)||!id(ticket?.eventId))return null;
 const allow=ticket.telegramReplyAllowed===true&&['student','coach'].includes(ticket.role)&&categoryAllowed(ticket.category)&&typeof ticket.message==='string'&&ticket.message.trim().length>0&&ticket.message.length<=1200;
 return {
  replyAllowed:allow,
  approvalEligible:['student','coach'].includes(ticket.role)&&categoryAllowed(ticket.category),
  text:allow
   ? ['سمپا مشاوره | پیام پشتیبانی',fixedRole(ticket.role),`شناسه: ${ticket.id}`,'',ticket.message,'','برای پاسخ به همین پیام Reply بزن.'].join('\n')
   : ['سمپا مشاوره | درخواست پشتیبانی',fixedRole(ticket.role),`شناسه: ${ticket.id}`,'برای بررسی وارد پنل مدیریت شو.'].join('\n'),
 };
}

async function secret(path){
 if(!isAbsolute(path??''))throw Error('Support configuration invalid');
 const fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const st=await fd.stat();
  if(!st.isFile()||st.size>256||(st.mode&0o077)!==0||(typeof process.getuid==='function'&&st.uid!==process.getuid()))throw Error('Support configuration invalid');
  const value=(await fd.readFile('utf8')).trim();
  if(!/^[A-Za-z0-9_~-]{32,200}$/.test(value))throw Error('Support configuration invalid');
  return value;
 }finally{await fd.close();}
}
export async function readSupportConfig(env=process.env){
 if(env.CONSULT_SUPPORT_TELEGRAM_ENABLED!=='true')return null;
 const statePath=env.CONSULT_SUPPORT_TELEGRAM_STATE_FILE;
 if(!isAbsolute(statePath??''))throw Error('Support configuration invalid');
 const dir=await lstat(dirname(statePath));
 if(!dir.isDirectory()||dir.isSymbolicLink()||(dir.mode&0o077)!==0||(typeof process.getuid==='function'&&dir.uid!==process.getuid()))throw Error('Support state directory invalid');
 return {serviceToken:await secret(env.CONSULT_SUPPORT_TELEGRAM_TOKEN_FILE),statePath};
}

function empty(binding){return {version:1,binding,offset:0,events:{}}}
function safeState(raw,binding){
 if(raw?.version!==1||raw.binding!==binding||!Number.isSafeInteger(raw.offset)||raw.offset<0||!raw.events||Object.getPrototypeOf(raw.events)!==Object.prototype||Object.keys(raw.events).length>5000)throw Error('Support state invalid');
 for(const [eventId,entry] of Object.entries(raw.events)){
  if(!id(eventId)||!id(entry.ticketId)||!['sending','sent','acked','uncertain','dead'].includes(entry.phase)||typeof entry.replyAllowed!=='boolean'||(entry.approvalEligible!==undefined&&typeof entry.approvalEligible!=='boolean')||!Number.isSafeInteger(entry.at)||(entry.phase==='sent'||entry.phase==='acked')&&!msgId(entry.messageId))throw Error('Support state invalid');
 }
 return raw;
}
export function localSupportState(path,binding){
 return {
  async read(){
   let fd;
   try{fd=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);}
   catch(e){if(e?.code==='ENOENT')return empty(binding);throw e;}
   try{
    const st=await fd.stat();
    if(!st.isFile()||st.size>2*1024*1024||(st.mode&0o077)!==0||(typeof process.getuid==='function'&&st.uid!==process.getuid()))throw Error('Support state invalid');
    return safeState(JSON.parse(await fd.readFile('utf8')),binding);
   }finally{await fd.close();}
  },
  async write(state){
   safeState(state,binding);
   const tmp=path+'.'+randomBytes(12).toString('hex')+'.tmp';
   const fd=await open(tmp,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
   try{await fd.writeFile(JSON.stringify(state),'utf8');await fd.sync();await fd.close();await rename(tmp,path);const d=await open(dirname(path),constants.O_RDONLY);try{await d.sync()}finally{await d.close()}}
   catch(e){await fd.close().catch(()=>{});await unlink(tmp).catch(()=>{});throw e;}
  }
 };
}
async function jsonCall(fetcher,url,init){
 try{
  const r=await fetcher(url,{...init,redirect:'error',signal:AbortSignal.timeout(8000)});
  const reader=r.body?.getReader();if(!reader)return {code:r.status,json:null};
  let size=0;const chunks=[];try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>256*1024){await reader.cancel();return null;}chunks.push(value);}}finally{reader.releaseLock()}
  return {code:r.status,json:JSON.parse(Buffer.concat(chunks).toString('utf8'))};
 }catch{return null;}
}
export function makeSupportAPI(serviceToken,chatId,fetcher=fetch){
 const call=(suffix,body)=>jsonCall(fetcher,API+suffix,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+serviceToken,'Content-Type':'application/json','Cache-Control':'no-store'},...(body?{body:JSON.stringify({chatId,...body})}:{})});
 return {
  queue:()=>call('/queue?chatId='+encodeURIComponent(chatId)),
  bind:body=>call('/bind-message',{...body,messageId:String(body.messageId)}),
  authorization:body=>call('/reply-authorization',{...body,messageId:String(body.messageId),telegramMessageId:String(body.telegramMessageId)}),
  reply:body=>call('/reply',{...body,replyToMessageId:String(body.replyToMessageId),telegramMessageId:String(body.telegramMessageId)}),
 };
}
export function makeSupportTelegram(config,fetcher=fetch){
 const call=(method,body)=>jsonCall(fetcher,`https://api.telegram.org/bot${config.token}/${method}`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 const chatId=config.chatId;
 async function send(text,replyToMessageId){
  const r=await call('sendMessage',{chat_id:chatId,text,protect_content:true,link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:[[{text:'ورود به پنل مدیریت',url:PANEL}]]},...(replyToMessageId?{reply_parameters:{message_id:replyToMessageId,allow_sending_without_reply:false}}:{})});
  if(r?.code===200&&r.json?.ok===true&&privateChat(r.json.result?.chat,chatId)&&msgId(r.json.result?.message_id))return {status:'sent',messageId:r.json.result.message_id};
  if(r?.code===429&&r.json?.ok===false&&r.json.error_code===429)return {status:'retry',delayMs:Math.min(86400000,Math.max(1000,(Number(r.json.parameters?.retry_after)||60)*1000))};
  // Unknown provider outcome is ambiguous; no repeated send. 5xx likewise may
  // have been accepted by provider prior to the failure.
  if(r&&r.code>=400&&r.code<500&&r.json?.ok===false&&r.json.error_code===r.code)return {status:'dead'};
  return {status:'uncertain'};
 }
 return {
  async verifyPrivate(){const r=await call('getChat',{chat_id:chatId});return r?.code===200&&r.json?.ok===true&&privateChat(r.json.result,chatId)},
  send,
  async updates(offset){const r=await call('getUpdates',{offset,limit:30,timeout:0,allowed_updates:['message']});return r?.code===200&&r.json?.ok===true&&Array.isArray(r.json.result)?r.json.result:null},
 };
}

function committed(r){return r?.code===200&&r.json?.ok===true&&typeof r.json.replayed==='boolean'}
function permanent(r){return [400,404,409,422].includes(r?.code)}
function ordinaryReply(m){return typeof m?.text==='string'&&m.text.trim().length>0&&m.text.length<=1200&&!m.text.startsWith('/')&&!m.forward_origin&&!m.forward_date&&!m.via_bot&&!m.is_automatic_forward&&!m.photo&&!m.document&&!m.video&&!m.audio&&!m.voice&&!m.animation&&!m.sticker&&!m.contact&&!m.location}

// Only one worker tick at a time (integrated into existing standalone poll loop).
// Durable offset advances only after successful committed reply or deterministic
// ignore; an outage leaves the Telegram update unacknowledged for exact replay.
export function createSupportWorker({chatId,state,api,telegram,isBound,now=()=>Date.now()}){
 let busy=false,nextSendAt=0;
 async function tick(){
  if(busy)return 'busy';
  busy=true;
  try{
   if(!await isBound()||!await telegram.verifyPrivate())return 'unbound';
   const s=await state.read();
   // An interrupted send cannot safely be retried; retain marker and allow the
   // secure portal to remain the source of truth.
   for(const e of Object.values(s.events))if(e.phase==='sending')e.phase='uncertain';
   // Prune completed records only; retain unresolved/uncertain rows for manual
   // reconciliation until operator explicitly archives state.
   for(const [event,e] of Object.entries(s.events))if(e.phase==='acked'&&e.at<now()-30*DAY)delete s.events[event];
   await state.write(s);
   const queue=await api.queue();
   if(queue?.code!==200||!Array.isArray(queue.json?.tickets)||queue.json.tickets.length>100)return 'api-pending';
   for(const ticket of queue.json.tickets){
    const n=notice(ticket);if(!n)continue;
    let e=Object.hasOwn(s.events,ticket.eventId)?s.events[ticket.eventId]:null;
    if(e&&e.ticketId!==ticket.id)throw Error('Support event inconsistent');
    if(e?.phase==='sent'){
     const ack=await api.bind({ticketId:e.ticketId,eventId:ticket.eventId,messageId:e.messageId});
     if(committed(ack)){e.phase='acked';e.replyAllowed=e.replyAllowed&&ack.json.telegramReplyAllowed===true;await state.write(s)}
     else if(permanent(ack)){e.phase='dead';await state.write(s)}
     else return 'api-pending';
    }else if(!e&&now()>=nextSendAt&&Object.keys(s.events).length<5000){
     if(!await isBound()||!await telegram.verifyPrivate())return 'unbound';
     e={ticketId:ticket.id,phase:'sending',replyAllowed:n.replyAllowed,approvalEligible:n.approvalEligible,at:now()};
     Object.defineProperty(s.events,ticket.eventId,{value:e,enumerable:true,writable:true,configurable:true});
     await state.write(s);
     const sent=await telegram.send(n.text);
     nextSendAt=now()+1250;
     if(sent.status==='retry'){delete s.events[ticket.eventId];nextSendAt=now()+sent.delayMs;await state.write(s)}
     else if(sent.status==='sent'){
      e.phase='sent';e.messageId=sent.messageId;await state.write(s);
      const ack=await api.bind({ticketId:e.ticketId,eventId:ticket.eventId,messageId:e.messageId});
      if(committed(ack)){e.phase='acked';e.replyAllowed=e.replyAllowed&&ack.json.telegramReplyAllowed===true;await state.write(s)}
      else if(permanent(ack)){e.phase='dead';await state.write(s)}
      else return 'api-pending';
     }else{e.phase=sent.status==='dead'?'dead':'uncertain';await state.write(s)}
     break; // No notification flood; rate limit also protects activity worker.
    }
   }
   const updates=await telegram.updates(s.offset);
   if(!updates)return 'telegram-pending';
   for(const u of updates.sort((a,b)=>a.update_id-b.update_id)){
    if(!Number.isSafeInteger(u?.update_id)||u.update_id<0||u.update_id<s.offset)continue;
    const m=u.message;
    let result=null,denied=false;
    if(owner(m,chatId)&&msgId(m.message_id)&&ordinaryReply(m)&&privateChat(m.reply_to_message?.chat,chatId)&&msgId(m.reply_to_message?.message_id)){
     const matches=Object.entries(s.events).filter(([,e])=>e.phase==='acked'&&e.messageId===m.reply_to_message.message_id);
     // A local mapping identifies the exact, durably bound notification. It is
     // not authorization: the portal can grant or revoke approval after delivery.
     if(matches.length===1){
      const [eventId,e]=matches[0];
      // Newly known sensitive/guest notices are never eligible. Existing state
      // (pre-upgrade) lacks this boolean; exact server authorization decides.
      if(e.approvalEligible===false){denied=true;}
      else{
       if(!await isBound()||!await telegram.verifyPrivate())return 'unbound';
       const auth=await api.authorization({ticketId:e.ticketId,eventId,messageId:e.messageId,telegramMessageId:m.message_id});
       if(auth?.code===200&&auth.json?.ok===true&&typeof auth.json.telegramReplyAllowed==='boolean'){
        if(!auth.json.telegramReplyAllowed)denied=true;
        else{
         result=await api.reply({ticketId:e.ticketId,eventId,replyToMessageId:e.messageId,telegramMessageId:m.message_id,text:m.text});
         if(!committed(result)&&!permanent(result))return 'api-pending';
        }
       }else if(permanent(auth)){denied=true;}
       else{return 'api-pending';}
      }
     }
    }
    s.offset=u.update_id+1;await state.write(s);
    // Only durable successful commit gets success confirmation. Never echo text.
    if((result||denied)&&await isBound()&&await telegram.verifyPrivate()){
     if(committed(result))await telegram.send('پاسخ ثبت شد.',m.message_id);
     else if(denied||permanent(result))await telegram.send('این پاسخ ثبت نشد. در پنل مدیریت پیگیری کن.',m.message_id);
    }
   }
   return 'idle';
  }finally{busy=false}
 }
 return {tick};
}
