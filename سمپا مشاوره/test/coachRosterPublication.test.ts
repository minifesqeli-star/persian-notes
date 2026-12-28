import {test} from "node:test";
import assert from "node:assert/strict";
import {rosterPublicationCandidates} from "../coachRosterPublication";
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
