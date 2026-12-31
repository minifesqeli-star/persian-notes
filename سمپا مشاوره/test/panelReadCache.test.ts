import {test} from "node:test";
import assert from "node:assert/strict";
import {PanelReadCache,readPanelIdentity,PANEL_NAV_FRESH_MS,beginPanelStartup,takePanelStartup} from "../panelReadCache";
const study="study/fixture-student", exam="exams/fixture-student";
const delay=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
function deferred<T>() {let resolve!:(x:T)=>void, reject!:(e:unknown)=>void; const promise=new Promise<T>((a,b)=>{resolve=a;reject=b});return {promise,resolve,reject};}
test("login identity and desk both begin immediately, no partial authorization",async()=>{
  const a=deferred<{user:string}>(), b=deferred<{scope:string}>(), calls:string[]=[];
  const boot=readPanelIdentity(()=>{calls.push("auth");return a.promise},()=>{calls.push("desk");return b.promise});
  assert.deepEqual(calls,["auth","desk"]);let ready=false;boot.then(()=>{ready=true});
  a.resolve({user:"fixture"});await Promise.resolve();assert.equal(ready,false);
  b.resolve({scope:"fixture"});assert.deepEqual(await boot,[{user:"fixture"},{scope:"fixture"}]);
  await assert.rejects(readPanelIdentity(async()=>{throw Error("denied")},async()=>({scope:"fixture"})));
});
test("warm repeated case tabs are instant; expiry and explicit mutations fetch fresh",async()=>{
  let now=1000,calls=0;
  const cache=new PanelReadCache(()=>true,()=>now), fetch=async()=>({seq:++calls});
  assert.deepEqual(await cache.read(study,fetch),{seq:1});
  for(let i=0;i<5;i++)assert.deepEqual(await cache.read(study,fetch),{seq:1});
  assert.equal(calls,1);
  now+=PANEL_NAV_FRESH_MS;
  assert.equal(cache.peek(study),undefined);
  assert.deepEqual(await cache.read(study,fetch),{seq:2});
  assert.deepEqual(await cache.read(study,fetch,true),{seq:3});
});
test("in-flight navigation requests coalesce; a later explicit write refresh supersedes the older response",async()=>{
  const cache=new PanelReadCache(()=>true), first=deferred<number>(), next=deferred<number>();let calls=0;
  const a=cache.read(study,()=>{calls++;return first.promise});
  const b=cache.read(study,()=>{calls++;return Promise.resolve(99)});
  assert.equal(calls,1);
  const c=cache.read(study,()=>{calls++;return next.promise},true);
  assert.equal(calls,2);next.resolve(2);assert.equal(await c,2);
  first.resolve(1);await assert.rejects(a);await assert.rejects(b);
  assert.equal(cache.peek(study),2);
});
test("account, selected-case and permission transitions cannot reuse another scope",async()=>{
  let active=true;const c=new PanelReadCache(()=>active), other=new PanelReadCache(()=>true);
  await c.read(study,async()=>({secret:"hypothetical"}));
  assert.equal(other.peek(study),undefined);
  assert.equal(c.peek("study/another"),undefined);
  assert.rejects(c.read("billing",async()=>({})));
  assert.rejects(c.read("auth/me",async()=>({})));
  assert.rejects(c.read("purchase-v2/payment/check",async()=>({})));
  active=false;assert.equal(c.peek(study),undefined);
  await assert.rejects(c.read(study,async()=>({})));
  const e=deferred<number>();const inFlight=other.read(study,()=>e.promise);other.invalidate();e.resolve(8);
  await assert.rejects(inFlight);assert.equal(other.peek(study),undefined);
});
test("a server 403 clears all study/exam cached values; subsequent server recheck still possible",async()=>{
  const cache=new PanelReadCache(()=>true);
  await cache.read(study,async()=>1);await cache.read(exam,async()=>2);
  await assert.rejects(cache.read(study,async()=>{throw Object.assign(Error("denied"),{status:403})},true));
  assert.equal(cache.peek(study),undefined);assert.equal(cache.peek(exam),undefined);
  assert.equal(await cache.read(study,async()=>3),3);
});
test("controlled network benchmark with 200 ms auth, 450 ms desk and 350 ms case",async()=>{
  let begin=performance.now();await delay(200);await delay(450);let serial=performance.now()-begin;
  begin=performance.now();await readPanelIdentity(()=>delay(200),()=>delay(450));let concurrent=performance.now()-begin;
  const cache=new PanelReadCache(()=>true);let calls=0;
  const get=async()=>{calls++;await delay(350);return {case:"fixture"};};
  await cache.read(study,get);
  begin=performance.now();for(let i=0;i<5;i++)await get();let repeated=performance.now()-begin;
  calls=0;begin=performance.now();for(let i=0;i<5;i++)await cache.read(study,get);let warm=performance.now()-begin;
  assert.equal(calls,0);assert.ok(serial-concurrent>100);assert.ok(warm<50);
  console.log(JSON.stringify({fixtureOnly:true,serialAuthDeskMs:Math.round(serial),parallelAuthDeskMs:Math.round(concurrent),baselineFiveCaseReadsMs:Math.round(repeated),warmFiveTabsMs:Number(warm.toFixed(2)),warmNetworkReads:calls}));
});
test("startup reads overlap lazy route handoff exactly once and never survive token switch",async()=>{
 const auth=deferred<number>(),desk=deferred<number>();
 beginPanelStartup("fixture-A",()=>auth.promise,()=>desk.promise);
 const boot=takePanelStartup<number,number>("fixture-A");
 assert.ok(boot);assert.equal(takePanelStartup("fixture-A"),undefined);
 auth.resolve(1);desk.resolve(2);assert.deepEqual(await boot,[1,2]);
 let aborted=false;
 beginPanelStartup("fixture-A",async signal=>{signal.addEventListener("abort",()=>aborted=true);return 1},async()=>2);
 assert.equal(takePanelStartup("fixture-B"),undefined);assert.equal(aborted,true);
});
test("published catalog navigation shares reads only within exact session scope",async()=>{
 let active=true,n=0;const cache=new PanelReadCache(()=>active);
 assert.equal(await cache.read("catalog",async()=>++n),1);
 assert.equal(await cache.read("catalog",async()=>++n),1);
 active=false;assert.equal(cache.peek("catalog"),undefined);
 await assert.rejects(cache.read("catalog",async()=>++n));assert.equal(n,1);
});
