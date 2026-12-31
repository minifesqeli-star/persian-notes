import {test} from "node:test";
import assert from "node:assert/strict";
import {rosterPublicationCandidates,rosterBioRefreshCandidates,APPROVED_ROSTER_UIDS,ROSTER_PUBLICATION_VERSION,ROSTER_BIO_UPDATE_VERSION,ROSTER_DEC31_UPDATE_VERSION,rosterDec31RefreshCandidates} from "../coachRosterPublication";
const names=["آرمین کهندل","پرهام حاجی آقا","سینا پیرزاد","مهدیس مالکی","سارا اصولی"];
const rows=names.map((name,i)=>({name,uid:String(i+1).padStart(24,"0"),active:true}));
const eligible=new Set(rows.map(r=>r.uid));
const at="2026-12-28T13:50:00Z";
const bindings=Object.fromEntries(rows.map(r=>[r.name,r.uid]));
test("five explicitly approved existing accounts are assigned exact individual photo, education and fields",()=>{
 const updates=rosterPublicationCandidates(rows,eligible,at,bindings);
 assert.equal(updates.length,5);
 assert.equal(updates[0].profile.education,"دانشجوی فقه و حقوق تهران");
 assert.deepEqual(updates[0].profile.fields,["انسانی"]);
 assert.equal(updates[0].profile.rank,undefined);
 for(const u of updates.slice(1)){
  assert.equal(u.profile.education,"دانشجوی دندان‌پزشکی ارومیه");
  assert.deepEqual(u.profile.fields,["ریاضی","تجربی"]);
 }
 assert.deepEqual(updates.map(x=>x.profile.photoPath),["/coaches/armin-kohandel.webp","/coaches/parham-haji-agha.webp","/coaches/sina-pirzad.webp","/coaches/mahdis-maleki.webp","/coaches/sara-osouli.webp"]);
 assert.deepEqual(updates.map(x=>x.profile.rank),[undefined,1186,597,589,386]);
});
test("idempotent and skips duplicate names, ineligible accounts, withdrawals and previously reviewed profiles",()=>{
 const dup={...rows[0],uid:"123456789012345678901234"};
 assert.deepEqual(rosterPublicationCandidates([...rows,dup],new Set(),at,bindings),[]);
 assert.deepEqual(rosterPublicationCandidates([...rows,dup],eligible,at,bindings).map(x=>x.name),names.slice(1));
 assert.equal(rosterPublicationCandidates([{...rows[0],publicProfileWithdrawnAt:at}],eligible,at,bindings).length,0);
 assert.equal(rosterPublicationCandidates([{...rows[0],publicProfileRosterVersion:"2026-12-28-owner-approved"}],eligible,at,bindings).length,0);
 assert.equal(rosterPublicationCandidates([{...rows[0],publicProfile:{}}],eligible,at,bindings).length,0);
 assert.equal(rosterPublicationCandidates([{...rows[0],active:false}],eligible,at,bindings).length,0);
 assert.equal(rosterPublicationCandidates([{...rows[0],uid:dup.uid}],new Set([dup.uid]),at,bindings).length,0);
});

test("owner-approved Sara and Mahdis introductions use supplied biographies and regional ranks",()=>{
 const updates=rosterPublicationCandidates(rows,eligible,at,bindings);
 const sara=updates.find(x=>x.name==="سارا اصولی")!.profile;
 const mahdis=updates.find(x=>x.name==="مهدیس مالکی")!.profile;
 assert.equal(sara.rankContext,"منطقه دو کنکور تجربی");
 assert.equal(mahdis.rankContext,"منطقه دو کنکور تجربی");
 assert.match(sara.followUp,/از زمانت بهترین استفاده/);assert.match(sara.followUp,/اعتمادبه‌نفس/);
 assert.match(mahdis.followUp,/پیگیری مستمر/);assert.match(mahdis.followUp,/روزهای سخت/);
 assert.equal(sara.followUp.length,639);assert.equal(mahdis.followUp.length,599);assert.match(sara.followUp,/هدفمون فقط رسیدن به رتبه بهتر نیست/);assert.match(mahdis.followUp,/هدفم اینه که با انتقال تجربه‌های خودم/);
 assert.equal(updates[0].profile.followUp,"");assert.match(updates[1].profile.followUp,/ورودی ۱۴۰۴/);assert.match(updates[2].profile.followUp,/قرار نیست این مسیر رو به‌تنهایی طی کنید/);
});

test("bio refresh is restricted to exact owner-bound, untouched approved profiles",()=>{
 const official=Object.entries(APPROVED_ROSTER_UIDS).map(([name,uid])=>({name,uid,active:true}));
 const ids=new Set(official.map(x=>x.uid));
 const seeded=rosterPublicationCandidates(official,ids,at).map(({uid,name,profile})=>({uid,name,active:true,publicProfile:{...profile,education:name==="سارا اصولی"?"دانشجوی دندان‌پزشکی ارومیه":profile.education,rankContext:"طبق معرفی رسمی سمپا",followUp:""},publicProfileRosterVersion:ROSTER_PUBLICATION_VERSION}));
 const refresh=rosterBioRefreshCandidates(seeded,ids,"2026-12-30T00:00:00Z");
 assert.deepEqual(refresh.map(x=>x.name),["سارا اصولی","مهدیس مالکی"]);
 assert.equal(refresh[0].profile.rank,386);assert.equal(refresh[1].profile.rank,589);
 let row=seeded.find(x=>x.name==="سارا اصولی")!;
 for(const change of [{active:false},{uid:"f".repeat(24)},{publicProfileWithdrawnAt:at},{publicProfileDraft:{}},{publicProfileRosterVersion:ROSTER_BIO_UPDATE_VERSION},{publicProfile:{...row.publicProfile,followUp:"ویرایش دستی"}},{publicProfile:undefined}])assert.equal(rosterBioRefreshCandidates([{...row,...change}],ids,at).length,0);
 assert.equal(rosterBioRefreshCandidates([row,{...row,uid:"f".repeat(24)}],ids,at).length,0);
 assert.equal(rosterBioRefreshCandidates([row],new Set(),at).length,0);
});

test("both prior exact shortened versions migrate; manual text override never migrates",()=>{
 const official=Object.entries(APPROVED_ROSTER_UIDS).map(([name,uid])=>({name,uid,active:true}));
 const ids=new Set(official.map(x=>x.uid));
 const shortened={"مهدیس مالکی":"در مشاوره با صبر، مسئولیت‌پذیری و تعهد پیش می‌روم. ابتدا توانایی‌های هر دانش‌آموز را می‌شناسم و با پیگیری مستمر، در روزهای سخت هم همراهش هستم. تلاش می‌کنم تجربه‌های خودم را در مسیر مطالعه و کنکور با او به اشتراک بگذارم.","سارا اصولی":"برای هر دانش‌آموز ابتدا شرایط تحصیلی‌اش را می‌شناسم، عملکرد آزمون‌ها و نقاط قوت و ضعفش را بررسی می‌کنم و راهکار متناسب می‌دهم. کمک می‌کنم روش درست مطالعه، شناخت اشتباهات و مدیریت زمان را یاد بگیرد و با استمرار و اعتمادبه‌نفس پیش برود."} as Record<string,string>;
 const seeded=rosterPublicationCandidates(official,ids,at).filter(x=>shortened[x.name]).map(({uid,name,profile})=>({uid,name,active:true,publicProfile:{...profile,followUp:shortened[name]},publicProfileRosterVersion:"2026-12-30-owner-approved-introductions"}));
 for(const row of seeded){
  for(const previousVersion of [ROSTER_PUBLICATION_VERSION,"2026-12-30-owner-approved-introductions"]){
   const candidate=rosterBioRefreshCandidates([{...row,publicProfileRosterVersion:previousVersion}],ids,at);
   assert.equal(candidate.length,1);assert.equal(candidate[0].previousVersion,previousVersion);assert.ok(candidate[0].profile.followUp.length>500);
  }
  assert.equal(rosterBioRefreshCandidates([{...row,publicProfile:{...row.publicProfile,followUp:"متن تازهٔ مدیر"}}],ids,at).length,0);
 }
});

test("Dec 31 introductions migrate exact previous published profiles and preserve Sara's full biography",()=>{
 const official=Object.entries(APPROVED_ROSTER_UIDS).map(([name,uid])=>({name,uid,active:true}));
 const ids=new Set(official.map(x=>x.uid));
 const targets=["سینا پیرزاد","پرهام حاجی آقا","سارا اصولی"];
 const seeded=rosterPublicationCandidates(official,ids,at).filter(x=>targets.includes(x.name)).map(({uid,name,profile})=>({uid,name,active:true,publicProfile:name==="سارا اصولی"?{...profile,education:"دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه"}:{...profile,followUp:""},publicProfileRosterVersion:name==="سارا اصولی"?ROSTER_BIO_UPDATE_VERSION:ROSTER_PUBLICATION_VERSION}));
 const refreshed=rosterDec31RefreshCandidates(seeded,ids,at);
 assert.deepEqual(refreshed.map(x=>x.name),targets);
 for(const x of refreshed){
  assert.equal(x.profile.education,"دانشجوی دندان‌پزشکی ارومیه");
  assert.equal(x.profile.rank,x.previous.rank);assert.equal(x.profile.photoPath,x.previous.photoPath);assert.deepEqual(x.profile.fields,x.previous.fields);
  assert.doesNotMatch(x.profile.followUp,/\p{Extended_Pictographic}/u);
  if(x.name==="سارا اصولی")assert.equal(x.profile.followUp,x.previous.followUp);
  else assert.ok(x.profile.followUp.length>300);
 }
 assert.match(refreshed[0].profile.followUp,/بررسی کنیم/);
 assert.match(refreshed[1].profile.followUp,/ورودی ۱۴۰۴/);
 assert.equal(rosterDec31RefreshCandidates(refreshed.map(x=>({uid:x.uid,name:x.name,active:true,publicProfile:x.profile,publicProfileRosterVersion:ROSTER_DEC31_UPDATE_VERSION})),ids,at).length,0);
 for(const row of seeded){
  for(const override of [{active:false},{uid:"f".repeat(24)},{publicProfileDraft:{}},{publicProfileWithdrawnAt:at},{publicProfileRosterVersion:"manual"},{publicProfile:{...row.publicProfile,followUp:"ویرایش دستی"}},{publicProfile:{...row.publicProfile,unknown:"keep"}}]){
   assert.equal(rosterDec31RefreshCandidates([{...row,...override}],ids,at).length,0);
  }
  assert.equal(rosterDec31RefreshCandidates([row,{...row,uid:"f".repeat(24)}],ids,at).length,0);
  assert.equal(rosterDec31RefreshCandidates([row],new Set(),at).length,0);
 }
});
