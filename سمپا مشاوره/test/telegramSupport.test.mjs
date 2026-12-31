import {test} from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,chmod,readFile,rm,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createSupportWorker,notice,localSupportState,makeSupportTelegram,makeSupportAPI} from '../api/telegramSupport.mjs';
const role='student',chatId='12345',ticketId='ticket_1',eventId='event_1';
const privateOwner={id:12345,type:'private'};
const normal={id:ticketId,eventId,role,category:'technical',telegramReplyAllowed:true,message:'نمونه آزمایشی'};
const commit=(replyAllowed=true,replayed=false)=>({code:200,json:{ok:true,replayed,telegramReplyAllowed:replyAllowed}});
const update=(id=11,text='پاسخ آزمایشی',chat=privateOwner,reply=41)=>({update_id:id,message:{message_id:id+100,chat,from:{id:12345,is_bot:false},text,reply_to_message:{chat:privateOwner,message_id:reply}}});
function fixture(ticket=normal){
 let s={version:1,binding:'b',offset:0,events:{}},sends=[],replies=[],binds=[],authorizations=[],queue=[ticket],updates=[],bound=true,verify=true,replyResponse=commit(),bindResponse=commit(),authorizationResponse={code:200,json:{ok:true,telegramReplyAllowed:true}},sendStatus='sent',clock=100000;
 const state={read:async()=>structuredClone(s),write:async a=>{s=structuredClone(a)}};
 const api={queue:async()=>({code:200,json:{tickets:queue}}),bind:async x=>{binds.push(x);if(bindResponse?.json?.ok)queue=[];return bindResponse},authorization:async x=>{authorizations.push(x);return authorizationResponse},reply:async x=>{replies.push(x);return replyResponse}};
 const telegram={verifyPrivate:async()=>verify,send:async(text,replyTo)=>{sends.push([text,replyTo]);return sendStatus==='sent'?{status:'sent',messageId:41}:sendStatus==='retry'?{status:'retry',delayMs:1000}:{status:sendStatus}},updates:async offset=>updates.filter(u=>u.update_id>=offset)};
 const worker=createSupportWorker({chatId,state,api,telegram,isBound:async()=>bound,now:()=>clock});
 return {worker,sends,replies,binds,authorizations,state:()=>s,setAuthorization:x=>authorizationResponse=x,setLegacy:()=>{delete s.events[eventId].approvalEligible;},setUpdates:x=>updates=x,setReply:x=>replyResponse=x,setBind:x=>bindResponse=x,setBound:x=>bound=x,setVerify:x=>verify=x,setSend:x=>sendStatus=x,advance:x=>clock+=x};
}
test('normal consented notice, opaque ID and role; no identity',()=>{const n=notice({...normal,name:'private',phone:'secret'});assert.equal(n.replyAllowed,true);assert.match(n.text,/نمونه آزمایشی/);assert.doesNotMatch(n.text,/private|secret/)});
test('sensitive and unconsented are generic, not replyable',()=>{for(const x of [{...normal,category:'billing'},{...normal,telegramReplyAllowed:false},{...normal,role:'guest'},{...normal,message:'a'.repeat(3001)},{...normal,message:undefined}]){const n=notice(x);assert.equal(n.replyAllowed,false);assert.doesNotMatch(n.text,/نمونه آزمایشی|aaaa/)}});
test('bound private chat-only, fails closed',async()=>{const f=fixture();f.setBound(false);assert.equal(await f.worker.tick(),'unbound');f.setBound(true);f.setVerify(false);assert.equal(await f.worker.tick(),'unbound');assert.equal(f.sends.length,0)});
test('commit notification binding then exact reply and ACK',async()=>{const f=fixture();await f.worker.tick();assert.equal(f.binds.length,1);assert.deepEqual(f.binds[0],{ticketId,eventId,messageId:41});f.setUpdates([update()]);await f.worker.tick();assert.equal(f.replies.length,1);assert.deepEqual(f.authorizations[0],{ticketId,eventId,messageId:41,telegramMessageId:111});assert.equal(f.replies[0].eventId,eventId);assert.equal(f.replies[0].replyToMessageId,41);assert.equal(f.state().offset,12);assert.deepEqual(f.sends[1],['پاسخ ثبت شد.',111])});
test('unauthorized chat, mismatched reply, command, forwarded ignored',async()=>{const f=fixture();await f.worker.tick();const forward=update(14);forward.message.forward_origin={type:'user'};f.setUpdates([update(11,'test',{id:111,type:'group'}),update(12,'test',privateOwner,42),update(13,'/start'),forward]);await f.worker.tick();assert.equal(f.replies.length,0);assert.equal(f.authorizations.length,0);assert.equal(f.state().offset,15)});
test('metadata-only ack never allows reply even if backend erroneous allow',async()=>{const f=fixture({...normal,category:'billing'});await f.worker.tick();f.setUpdates([update()]);await f.worker.tick();assert.equal(f.replies.length,0);assert.equal(f.authorizations.length,0);assert.equal(f.binds.length,1);assert.equal(f.state().events[eventId].replyAllowed,false)});
test('temporary bind failure replays same message, never resend',async()=>{const f=fixture();f.setBind({code:503,json:{}});assert.equal(await f.worker.tick(),'api-pending');f.setBind(commit(true,true));await f.worker.tick();assert.equal(f.sends.length,1);assert.equal(f.binds.length,2);assert.deepEqual(f.binds[0],f.binds[1])});
test('temporary reply failure retains offset and no success; retry exact commit',async()=>{const f=fixture();await f.worker.tick();f.setUpdates([update()]);f.setReply({code:503,json:{}});assert.equal(await f.worker.tick(),'api-pending');assert.equal(f.state().offset,0);assert.equal(f.sends.length,1);f.setReply(commit(true,true));await f.worker.tick();assert.equal(f.state().offset,12);assert.deepEqual(f.replies[0],f.replies[1]);assert.equal(f.sends[1][0],'پاسخ ثبت شد.')});
test('conflict never success-confirmed',async()=>{const f=fixture();await f.worker.tick();f.setUpdates([update()]);f.setReply({code:409,json:{}});await f.worker.tick();assert.equal(f.state().offset,12);assert.match(f.sends[1][0],/ثبت نشد/)});
test('ambiguous send never automatically resent',async()=>{const f=fixture();f.setSend('uncertain');await f.worker.tick();f.advance(900000);await f.worker.tick();assert.equal(f.sends.length,1);assert.equal(f.binds.length,0);assert.equal(f.state().events[eventId].phase,'uncertain')});
test('explicit 429 retries after delay',async()=>{const f=fixture();f.setSend('retry');await f.worker.tick();f.advance(500);await f.worker.tick();assert.equal(f.sends.length,1);f.advance(500);f.setSend('sent');await f.worker.tick();assert.equal(f.sends.length,2)});
test('durable state no message content, rejects binding change',async()=>{const dir=await mkdtemp(join(tmpdir(),'sampa-support-'));try{await chmod(dir,0o700);const path=join(dir,'state');const s=localSupportState(path,'one');const value=await s.read();value.offset=23;await s.write(value);assert.equal((await s.read()).offset,23);assert.doesNotMatch(await readFile(path,'utf8'),/نمونه آزمایشی/);await assert.rejects(localSupportState(path,'two').read());}finally{await rm(dir,{recursive:true,force:true})}});
test('Telegram transport fixed recipient protected plain text and no redirects',async()=>{let observed;const fake=async(url,init)=>{observed={url,init,payload:JSON.parse(init.body)};return new Response(JSON.stringify({ok:true,result:{chat:privateOwner,message_id:41}}),{status:200})};const t=makeSupportTelegram({token:'synthetic',chatId},fake);assert.equal((await t.send('<test>')).status,'sent');assert.equal(observed.payload.protect_content,true);assert.equal(observed.payload.chat_id,chatId);assert.equal(observed.payload.parse_mode,undefined);assert.equal(observed.init.redirect,'error')});
test('support API scoped bearer, exact chat, no redirects',async()=>{let seen;const a=makeSupportAPI('synthetic',chatId,async(url,init)=>{seen={url,init};return new Response('{"ok":true,"replayed":false}',{status:200})});await a.reply({ticketId,eventId,text:'sample',telegramMessageId:111,replyToMessageId:41});assert.match(seen.url,/^https:\/\/sampastudy\.ir\/api\/support-v03\/telegram\/reply$/);assert.equal(JSON.parse(seen.init.body).chatId,chatId);assert.equal(JSON.parse(seen.init.body).telegramMessageId,'111');assert.equal(JSON.parse(seen.init.body).replyToMessageId,'41');assert.equal(seen.init.headers.Authorization,'Bearer synthetic');assert.equal(seen.init.redirect,'error')});

test('metadata-only ordinary notice remains generic; exact portal approval permits reply',async()=>{
 const f=fixture({...normal,telegramReplyAllowed:false,message:undefined});f.setBind(commit(false));
 await f.worker.tick();assert.equal(f.state().events[eventId].replyAllowed,false);assert.equal(f.state().events[eventId].approvalEligible,true);
 assert.doesNotMatch(f.sends[0][0],/نمونه آزمایشی/);f.setAuthorization({code:200,json:{ok:true,telegramReplyAllowed:false}});
 f.setUpdates([update(11)]);await f.worker.tick();assert.equal(f.replies.length,0);assert.match(f.sends[1][0],/ثبت نشد/);
 f.setAuthorization({code:200,json:{ok:true,telegramReplyAllowed:true}});f.setUpdates([update(12)]);await f.worker.tick();
 assert.deepEqual(f.authorizations,[{ticketId,eventId,messageId:41,telegramMessageId:111},{ticketId,eventId,messageId:41,telegramMessageId:112}]);
 assert.equal(f.replies.length,1);assert.equal(f.replies[0].telegramMessageId,112);assert.equal(f.sends[2][0],'پاسخ ثبت شد.');
});
test('revocation of auto-safe phrase is honored before reply',async()=>{
 const f=fixture();await f.worker.tick();assert.equal(f.state().events[eventId].replyAllowed,true);
 f.setAuthorization({code:200,json:{ok:true,telegramReplyAllowed:false}});f.setUpdates([update()]);await f.worker.tick();
 assert.equal(f.replies.length,0);assert.equal(f.authorizations.length,1);assert.match(f.sends[1][0],/ثبت نشد/);
});
test('authorization 503/malformed stays pending then fresh allowed reply',async()=>{
 const f=fixture({...normal,telegramReplyAllowed:false,message:undefined});await f.worker.tick();f.setUpdates([update()]);
 f.setAuthorization({code:503,json:{}});assert.equal(await f.worker.tick(),'api-pending');
 f.setAuthorization({code:200,json:{ok:true,telegramReplyAllowed:'true'}});assert.equal(await f.worker.tick(),'api-pending');
 assert.equal(f.state().offset,0);assert.equal(f.replies.length,0);assert.equal(f.sends.length,1);
 f.setAuthorization({code:200,json:{ok:true,telegramReplyAllowed:true}});await f.worker.tick();assert.equal(f.replies.length,1);assert.equal(f.state().offset,12);
});
test('legacy persisted metadata binding refreshes without requiring a new message',async()=>{
 const f=fixture({...normal,telegramReplyAllowed:false,message:undefined});await f.worker.tick();f.setLegacy();f.setUpdates([update()]);
 await f.worker.tick();assert.equal(f.replies.length,1);assert.equal(f.authorizations.length,1);assert.equal(f.binds.length,1);assert.equal(f.sends.length,2);
});
test('authorization endpoint sends only exact opaque IDs and string message ID',async()=>{
 let seen;const a=makeSupportAPI('synthetic',chatId,async(url,init)=>{seen={url,init};return new Response('{"ok":true,"telegramReplyAllowed":true}',{status:200})});
 await a.authorization({ticketId,eventId,messageId:41,telegramMessageId:111});
 assert.equal(seen.url,'https://sampastudy.ir/api/support-v03/telegram/reply-authorization');
 assert.deepEqual(JSON.parse(seen.init.body),{chatId,ticketId,eventId,messageId:'41',telegramMessageId:'111'});
 assert.equal(seen.init.redirect,'error');
});

test('lost committed response retries same pending reply ID; new reply ID requires fresh approval',async()=>{
 const f=fixture({...normal,telegramReplyAllowed:false,message:undefined});f.setBind(commit(false));
 await f.worker.tick();f.setUpdates([update(11)]);
 // Backend committed, but no HTTP reply reached the bot; original update stays pending.
 f.setReply(null);assert.equal(await f.worker.tick(),'api-pending');
 assert.equal(f.state().offset,0);assert.equal(f.sends.length,1);
 // Backend verifies exact committed prior reply and returns replay authorization.
 f.setReply(commit(true,true));await f.worker.tick();
 assert.deepEqual(f.authorizations[0],f.authorizations[1]);assert.equal(f.authorizations[0].telegramMessageId,111);
 assert.deepEqual(f.replies[0],f.replies[1]);assert.equal(f.state().offset,12);
 assert.equal(f.sends[1][0],'پاسخ ثبت شد.');
 // Same notice, a different incoming reply ID after one-use approval consumed.
 f.setAuthorization({code:200,json:{ok:true,telegramReplyAllowed:false}});f.setUpdates([update(12)]);await f.worker.tick();
 assert.equal(f.authorizations[2].telegramMessageId,112);assert.equal(f.replies.length,2);
 assert.match(f.sends[2][0],/ثبت نشد/);
});
