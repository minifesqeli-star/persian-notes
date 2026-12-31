import {test} from "node:test";
import assert from "node:assert/strict";
import {MongoClient} from "mongodb";
import {MongoMemoryServer} from "mongodb-memory-server";
import {createSupportV03Store,supportTelegramMessage,supportTelegramManualEligible,type SupportTicketDocument} from "../api/supportV03Service";

test("ordinary support: durable replay, own-ticket isolation, atomic followups, exact Telegram link and read state",async t=>{
 const mongo=await MongoMemoryServer.create();
 const client=new MongoClient(mongo.getUri());
 await client.connect();
 t.after(async()=>{await client.close();await mongo.stop();});
 const c=client.db("support-v03-fixtures").collection<SupportTicketDocument>("tickets");
 const notify=new Set<string>(),audit=new Set<string>();
 const store=createSupportV03Store(c,{notify:async(uid,event)=>{notify.add(uid+":"+event);},audit:async(actor,id,event)=>{audit.add(actor.uid+":"+id+":"+event);}});
 await store.indexes();
 const student={uid:"111111111111111111111111",role:"student" as const};
 const coach={uid:"222222222222222222222222",role:"coach" as const};
 const scope={binding:"a".repeat(64),chatId:"1234567",boundAt:new Date(Date.now()-1000)};
 const i={category:"technical" as const,text:"وقتی دانلود PDF برنامه رو می‌زنم، فایل دانلود نمی‌شه.",requestId:"create-11111",telegramConsent:true};
 const rows=await Promise.all(Array.from({length:8},()=>store.create(student,i)));
 assert.equal(new Set(rows.map(r=>r.ticket.id)).size,1);assert.equal(rows.filter(x=>!x.replayed).length,1);
 const id=rows[0].ticket.id,event=rows[0].ticket.messages[0].id;
 assert.equal(await c.countDocuments(),1);
 await assert.rejects(store.create(student,{...i,text:"different"}),{code:"REQUEST_REUSED"});
 await assert.rejects(store.detail(coach.uid,id),{code:"TICKET_NOT_FOUND"});
 await assert.rejects(store.followup(coach,id,{text:"wrong owner",requestId:"follow-wrong"}),{code:"TICKET_NOT_FOUND"});
 await assert.rejects(store.read(coach,id,1),{code:"TICKET_NOT_FOUND"});
 assert.equal((await store.list(coach.uid,20)).tickets.length,0);
 const privateRow=await store.create(coach,{category:"billing",text:"Synthetic billing question",requestId:"create-22222",telegramConsent:true});
 const privateEvent=privateRow.ticket.messages[0].id;
 const q=await store.queue(scope);
 assert.equal(q.tickets.length,2);
 assert.equal(q.tickets.find(x=>x.eventId===event)?.telegramReplyAllowed,true);
 assert.equal(q.tickets.find(x=>x.eventId===event)?.message,i.text);
 assert.equal(q.tickets.find(x=>x.eventId===privateEvent)?.telegramReplyAllowed,false);
 assert.equal(JSON.stringify(q).includes("Synthetic"),false);assert.equal(JSON.stringify(q).includes(student.uid),false);
 const notice=await store.bind(scope,id,event,"1001");assert.equal(notice.replayed,false);
 assert.equal((await store.bind(scope,id,event,"1001")).replayed,true);
 await assert.rejects(store.bind(scope,id,event,"1002"),{code:"TELEGRAM_ID_REUSED"});
 await assert.rejects(store.bind(scope,privateRow.ticket.id,privateEvent,"1001"),{code:"TELEGRAM_ID_REUSED"});
 await store.bind(scope,privateRow.ticket.id,privateEvent,"1003");
 assert.equal((await store.queue(scope)).tickets.length,0);
 await assert.rejects(store.telegramReply(scope,{ticketId:privateRow.ticket.id,eventId:privateEvent,replyToMessageId:"1003",telegramMessageId:"3000",text:"not allowed"}),{code:"REPLY_BINDING_REQUIRED"});
 await assert.rejects(store.telegramReply(scope,{ticketId:id,eventId:event,replyToMessageId:"1002",telegramMessageId:"3001",text:"wrong reply"}),{code:"REPLY_BINDING_REQUIRED"});
 const answer={ticketId:id,eventId:event,replyToMessageId:"1001",telegramMessageId:"3002",text:"Synthetic admin answer"};
 const replies=await Promise.all(Array.from({length:8},()=>store.telegramReply(scope,answer)));
 assert.equal(replies.filter(x=>!x.replayed).length,1);assert.equal(notify.size,1);
 await assert.rejects(store.telegramReply(scope,{...answer,text:"changed"}),{code:"REQUEST_REUSED"});
 assert.equal((await store.detail(student.uid,id)).ticket.unreadCount,1);
 assert.equal((await store.list(student.uid,1)).unreadTotal,1);
 await assert.rejects(store.read(student,id,3),{code:"INVALID_VERSION"});
 await store.read(student,id,2);await store.read(student,id,1);
 assert.equal((await store.detail(student.uid,id)).ticket.readVersion,2);
 assert.equal((await store.list(student.uid,1)).unreadTotal,0);
 const ops=await Promise.all(Array.from({length:8},(_,n)=>store.followup(student,id,{text:"Follow "+n,requestId:"follow-"+n+"0000"})));
 assert.equal(ops.filter(x=>!x.replayed).length,8);
 assert.equal(new Set((await store.detail(student.uid,id)).ticket.messages.map(m=>m.version)).size,10);
 assert.equal((await store.detail(student.uid,id)).ticket.status,"open");
 await store.reply("333333333333333333333333",id,{text:"Done",requestId:"admin-resolve-000",next:"resolved"});
 await assert.rejects(store.followup(student,id,{text:"late",requestId:"follow-late"}),{code:"TICKET_CLOSED"});
 assert.equal((await store.list(student.uid,1)).unreadTotal,1);
 assert.equal(notify.size,2);
 assert.equal(audit.size,10);
 const rotated={...scope,binding:"b".repeat(64),boundAt:new Date(Date.now()+1)};
 assert.equal((await store.queue(rotated)).tickets.length,0);
 await assert.rejects(store.telegramReply(rotated,answer),{code:"REPLY_BINDING_REQUIRED"});
});

test("only exact consented safe phrases relay; free-form, personal or sensitive text never leaves API",()=>{
 const ticket={category:"technical" as const,status:"open" as const};
 const m={direction:"user" as const,relayConsent:true,text:"وقتی دانلود PDF برنامه رو می‌زنم، فایل دانلود نمی‌شه."};
 assert.equal(supportTelegramMessage(ticket,m),m.text);
 for(const text of [m.text+" سارا",m.text+" 09123456789",m.text+" user@example.invalid","پزشک گفت",m.text+" کارت بانکی",m.text+" نمره آزمون"]){
  assert.equal(supportTelegramMessage(ticket,{...m,text}),undefined);
 }
 assert.equal(supportTelegramMessage(ticket,{...m,relayConsent:false}),undefined);
 assert.equal(supportTelegramMessage({...ticket,category:"billing"},m),undefined);
 assert.equal(supportTelegramMessage({...ticket,status:"resolved"},m),undefined);
});

test("arbitrary opted-in technical content stays private; exact one-time admin review authorizes one Telegram reply",async t=>{
 const mongo=await MongoMemoryServer.create();
 const client=new MongoClient(mongo.getUri());await client.connect();
 t.after(async()=>{await client.close();await mongo.stop();});
 const c=client.db("support-v03-approval-fixtures").collection<SupportTicketDocument>("tickets");
 let now=new Date();
 const store=createSupportV03Store(c,{},()=>now);
 await store.indexes();
 const actor={uid:"111111111111111111111111",role:"student" as const};
 const admin="222222222222222222222222",differentAdmin="333333333333333333333333";
 const scope={binding:"a".repeat(64),chatId:"1234567",boundAt:new Date(+now-1000)};
 const arbitrary="وقتی روی دکمه ذخیره در صفحه تنظیمات می‌زنم خطای ناشناخته می‌بینم.";
 const receipt=await store.create(actor,{category:"technical",text:arbitrary,requestId:"ordinary-approval-1",telegramConsent:true});
 const id=receipt.ticket.id,eventId=receipt.ticket.messages[0].id;
 const q=await store.queue(scope);
 assert.equal(q.tickets[0].eventId,eventId);
 assert.equal(q.tickets[0].telegramReplyAllowed,false);
 assert.equal("message" in q.tickets[0],false);
 assert.equal(JSON.stringify(q).includes(arbitrary),false);
 const bind=await store.bind(scope,id,eventId,"1001");assert.equal(bind.telegramReplyAllowed,false);
 const reply={ticketId:id,eventId,replyToMessageId:"1001",telegramMessageId:"2001",text:"Synthetic response after approval"};
 assert.equal((await store.replyAuthorization(scope,id,eventId,"1001","2001")).telegramReplyAllowed,false);
 await assert.rejects(store.telegramReply(scope,reply),{code:"REPLY_BINDING_REQUIRED"});
 await assert.rejects(store.replyAuthorization(scope,id,eventId,"1002","2001"),{code:"REPLY_BINDING_REQUIRED"});
 assert.equal("telegramApproval" in (await store.detail(actor.uid,id)).ticket.messages[0],false);
 const view=await store.adminDetail(admin,id,scope),m=view.ticket.messages[0];
 assert.equal(m.text,arbitrary);
 assert.ok("telegramApproval" in m&&m.telegramApproval?.canApprove&&m.telegramApproval.reviewToken);
 const reviewToken=m.telegramApproval!.reviewToken!;
 const approval={eventId,expectedVersion:view.ticket.version,reviewToken};
 await assert.rejects(store.approve(admin,id,{...approval,reviewToken:"invalid"},scope),{code:"TELEGRAM_REVIEW_REQUIRED"});
 await assert.rejects(store.approve(differentAdmin,id,approval,scope),{code:"TELEGRAM_REVIEW_REQUIRED"});
 await assert.rejects(store.approve(admin,id,{...approval,eventId:"12345678-0000-4000-8000-123456789abc"},scope),{code:"TICKET_NOT_FOUND"});
 await assert.rejects(store.approve(admin,id,approval,null),{code:"TELEGRAM_BINDING_REQUIRED"});
 const approved=await store.approve(admin,id,approval,scope);
 assert.equal(approved.replayed,false);
 assert.equal((await store.approve(admin,id,approval,scope)).replayed,true);
 assert.equal((await store.replyAuthorization(scope,id,eventId,"1001","2001")).telegramReplyAllowed,true);
 assert.equal((await store.bind(scope,id,eventId,"1001")).telegramReplyAllowed,true);
 const replies=await Promise.all(Array.from({length:6},()=>store.telegramReply(scope,reply)));
 assert.equal(replies.filter(x=>!x.replayed).length,1);
 assert.equal((await store.replyAuthorization(scope,id,eventId,"1001","2001")).telegramReplyAllowed,true);
 assert.equal((await store.replyAuthorization(scope,id,eventId,"1001","2002")).telegramReplyAllowed,false);
 await assert.rejects(store.telegramReply(scope,{...reply,text:"changed reply"}),{code:"REQUEST_REUSED"});
 await assert.rejects(store.telegramReply(scope,{...reply,telegramMessageId:"2002"}),{code:"REPLY_BINDING_REQUIRED"});
 assert.equal((await store.telegramReply(scope,reply)).replayed,true);
 const rebound={...scope,boundAt:new Date(+now+1)};
 await assert.rejects(store.replyAuthorization(rebound,id,eventId,"1001","2001"),{code:"REPLY_BINDING_REQUIRED"});
 await assert.rejects(store.telegramReply(rebound,reply),{code:"REPLY_BINDING_REQUIRED"});
 const fixtures=[
  {category:"billing" as const,text:arbitrary,telegramConsent:true},
  {category:"counseling" as const,text:arbitrary,telegramConsent:true},
  {category:"other" as const,text:arbitrary,telegramConsent:true},
  {category:"technical" as const,text:arbitrary,telegramConsent:false},
  {category:"technical" as const,text:"اعتراض به نقض حریم خصوصی",telegramConsent:true},
  {category:"technical" as const,text:"تراکنش بانکی بررسی شود",telegramConsent:true},
  {category:"technical" as const,text:arbitrary+" user@example.invalid",telegramConsent:true},
 ];
 for(let i=0;i<fixtures.length;i++){
  const r=await store.create(actor,{...fixtures[i],requestId:"denied-fixture-"+i});
  const e=r.ticket.messages[0].id,b=await store.bind(scope,r.ticket.id,e,String(1100+i));
  assert.equal(b.telegramReplyAllowed,false);
  const a=await store.adminDetail(admin,r.ticket.id,scope),message=a.ticket.messages[0];
  assert.ok("telegramApproval" in message);assert.equal(message.telegramApproval?.canApprove,false);
  assert.equal(message.telegramApproval?.reviewToken,undefined);
  await assert.rejects(store.approve(admin,r.ticket.id,{eventId:e,expectedVersion:r.ticket.version,reviewToken},scope),{code:"TELEGRAM_APPROVAL_NOT_ALLOWED"});
 }
 const closing=await store.create(actor,{category:"technical",text:arbitrary,requestId:"closing-ticket-1",telegramConsent:true});
 const ce=closing.ticket.messages[0].id;await store.bind(scope,closing.ticket.id,ce,"1200");
 const cv=await store.adminDetail(admin,closing.ticket.id,scope),cm=cv.ticket.messages[0];
 assert.ok("telegramApproval" in cm&&cm.telegramApproval?.reviewToken);
 const closingApproval={eventId:ce,expectedVersion:cv.ticket.version,reviewToken:cm.telegramApproval!.reviewToken!};
 await store.reply(admin,closing.ticket.id,{text:"Resolved",requestId:"close-request-1",next:"resolved"});
 await assert.rejects(store.approve(admin,closing.ticket.id,closingApproval,scope),{code:"TELEGRAM_APPROVAL_NOT_ALLOWED"});
 assert.equal((await store.replyAuthorization(scope,closing.ticket.id,ce,"1200","2200")).telegramReplyAllowed,false);
 const stale=await store.create(actor,{category:"technical",text:arbitrary,requestId:"stale-ticket-1",telegramConsent:true});
 const se=stale.ticket.messages[0].id;await store.bind(scope,stale.ticket.id,se,"1300");
 const sv=await store.adminDetail(admin,stale.ticket.id,scope),sm=sv.ticket.messages[0];
 assert.ok("telegramApproval" in sm&&sm.telegramApproval?.reviewToken);
 now=new Date(+now+11*60*1000);
 await assert.rejects(store.approve(admin,stale.ticket.id,{eventId:se,expectedVersion:sv.ticket.version,reviewToken:sm.telegramApproval!.reviewToken!},scope),{code:"TELEGRAM_REVIEW_REQUIRED"});
});

test("manual candidate classifier is narrow: arbitrary technical opt-in only, known sensitive, identifiers and wrong category fail closed",()=>{
 const ticket={category:"technical" as const,status:"open" as const};
 const m={direction:"user" as const,relayConsent:true,text:"وقتی روی دکمه ذخیره می‌زنم خطای ناشناخته می‌بینم."};
 assert.equal(supportTelegramManualEligible(ticket,m),true);
 assert.equal(supportTelegramMessage(ticket,m),undefined);
 for(const text of [m.text+" ۰۹۱۲۳۴۵۶۷۸۹",m.text+" user@example.invalid","شکایت از مشاور","درخواست بررسی حریم خصوصی","پرداخت بانک مشکل دارد","کارنامه و نمره آزمون","رمز عبور من","https://example.invalid","دارو و درمان"]){
  assert.equal(supportTelegramManualEligible(ticket,{...m,text}),false);
  assert.equal(supportTelegramMessage(ticket,{...m,text}),undefined);
 }
 for(const category of ["billing","counseling","other"] as const)assert.equal(supportTelegramManualEligible({...ticket,category},m),false);
 assert.equal(supportTelegramManualEligible({...ticket,status:"resolved"},m),false);
 assert.equal(supportTelegramManualEligible(ticket,{...m,relayConsent:false}),false);
});
