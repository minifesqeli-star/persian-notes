import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {once} from "node:events";
import express from "express";
import mongoose from "mongoose";
import {publicOffers} from "../api/publicOffers";
import {launchPrices} from "../api/launchPricing";
import {withPublicPrices} from "../api/publicSearch";
import {createPublicTariffDocuments,decoratePublicPlans,withPublicPlanPrices,withPublicLlmsPrices} from "../api/publicTariffs";
import {createPurchaseV2PublicDocuments} from "../api/purchaseV2PublicDocuments";
import {ownerPolicyV2,ownerPolicyV2Text} from "../legalPolicyV2";
import {plans} from "../src/publicContent";
import {planComparison,llmsTariffFallback} from "../seo/planComparison.mjs";

const site="https://sampastudy.ir",name="همراه پایه";
const graph={"@context":"https://schema.org","@graph":[
 {"@type":"WebPage",url:site+"/plans.html",description:"legacy"},
 {"@type":"Service","@id":site+"/#consulting",url:site+"/consulting.html"},
 {"@type":"BreadcrumbList",itemListElement:[]},
]};
const plansDoc='<html lang="fa" dir="rtl"><head><link rel="canonical" href="'+site+'/plans.html"><script type="application/ld+json">'+JSON.stringify(graph)+'</script></head><body><main><article><h1>مقایسه طرح‌ها</h1><p>LEGACY_FLOW</p>'+planComparison(plans)+'</article></main></body></html>';
const llmsDoc="# سمپا\n\n- [صفحهٔ اصلی]("+site+"/)\n- [طرح‌ها]("+site+"/plans.html)\n"+llmsTariffFallback;
const homeDoc='<html><head><script type="application/ld+json">'+JSON.stringify(graph)+'</script></head><body>'+["base","smart","all"].map(t=>'<span class="sp-no-price" data-price-tier="'+t+'">offline</span>').join("")+'</body></html>';
const schema=(html:string)=>JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)![1])["@graph"].find((x:{["@type"]:string})=>x["@type"]==="Service");
const fa=(n:number)=>n.toLocaleString("fa-IR");
const readDocument=async(n:"plans"|"llms")=>n==="plans"?plansDoc:llmsDoc;
const supplier="FIXTURE_PRIVATE_SUPPLIER_ADDRESS_ONLY";
const content=ownerPolicyV2Text+"\n\nاطلاعات ارائه‌دهنده و راه شکایت\n"+supplier;
const released={version:ownerPolicyV2.version,content,contentDigest:createHash("sha256").update(content).digest("hex")};

test("actual public tariff HTTP routes use current DB projection, first-month policy and canonical schema, identically for search and people",async(t)=>{
  const previous=process.env.finance_v2_enabled;
  process.env.finance_v2_enabled="false";
  t.after(()=>{if(previous===undefined)delete process.env.finance_v2_enabled;else process.env.finance_v2_enabled=previous;});
  let rows=[
    {tier:"base",enabled:true,amount:launchPrices.base.regular,days:30,privateNote:"FIXTURE_PRIVATE_OFFER_ONLY"},
    {tier:"smart",enabled:true,amount:2345678,days:45,privateNote:"FIXTURE_PRIVATE_OFFER_ONLY"},
    {tier:"all",enabled:false,amount:9876543,days:30,privateNote:"FIXTURE_PRIVATE_OFFER_ONLY"},
  ];
  let dbReads=0;
  // Actual production publicOffers() reads the collection; a synthetic DB
  // fixture verifies the EXACT query and projection, without a Mongo download.
  t.mock.method(mongoose.connection,"collection",((collection:string)=>{
    assert.equal(collection,"consult_offers");
    return {find:(filter:unknown,options:unknown)=>{
      assert.deepEqual(filter,{enabled:true});assert.deepEqual(options,{projection:{_id:0,tier:1,amount:1,days:1}});
      dbReads++;
      return {toArray:async()=>rows.filter(r=>r.enabled).map(({tier,amount,days})=>({tier,amount,days}))};
    }};
  }) as unknown as typeof mongoose.connection.collection);
  let mode:"ready"|"malformed"|"missing"|"error"|"timeout"="ready",v2=false;
  const read=async()=>mode==="ready"?publicOffers():mode==="malformed"?[{tier:"fake",amount:1234,days:30}]:mode==="missing"?undefined:mode==="error"?Promise.reject(Error("fixture offline")):new Promise(()=>{});
  const app=express();
  app.use(createPurchaseV2PublicDocuments(async()=>v2?released:undefined,async()=>plansDoc,html=>decoratePublicPlans(html,read)));
  app.use(createPublicTariffDocuments(read,readDocument));
  app.get("/api/offers",async(_,res)=>res.json(await publicOffers()));
  const server=app.listen(0,"127.0.0.1");await once(server,"listening");
  const a=server.address();assert(a&&typeof a!=="string");const local="http://127.0.0.1:"+a.port;
  const get=async(path:string,ua="OAI-SearchBot")=>{
    const response=await fetch(local+path,{headers:{"user-agent":ua}});
    assert.equal(response.status,200);assert.equal(response.headers.get("cache-control"),"private, no-store");
    assert.match(response.headers.get("content-type")||"",path.endsWith(".txt")?/text\/plain/:/text\/html/);
    return response.text();
  };
  try{
    const home=withPublicPrices(homeDoc,await publicOffers()),html=await get("/plans.html");
    assert.equal(html,await get("/plans.html","Mozilla/5.0"));
    assert.match(html,new RegExp(fa(launchPrices.base.first)));
    assert.match(html,new RegExp(fa(launchPrices.base.regular)));
    assert.match(html,/۴۵ روز/);assert.match(html,/تعرفهٔ فعال ندارد/);
    assert.doesNotMatch(html,/FIXTURE_PRIVATE|۹٬۸۷۶٬۵۴۳/);
    assert.ok(html.includes('rel="canonical" href="'+site+'/plans.html"'));
    const offers=schema(html).offers;assert.equal(offers.length,2);
    assert.equal(offers[0].price,launchPrices.base.first*10);assert.equal(offers[0].priceCurrency,"IRR");
    assert.equal(offers[1].price,2345678*10);assert.equal(offers[0].url,site+"/plans.html#plan-base");
    assert.deepEqual(offers.map((x:{price:number})=>x.price),schema(home).offers.map((x:{price:number})=>x.price));
    const llms=await get("/llms.txt");assert.equal(llms,await get("/llms.txt","Mozilla/5.0"));
    assert.ok(llms.includes(name+": ماه اول "+launchPrices.base.first+" تومان؛ تمدید فعلی "+launchPrices.base.regular+" تومان؛ مدت دوره 30 روز."));
    assert.match(llms,/همراه آزمون: هزینهٔ دوره 2345678 تومان؛ تمدید فعلی 2345678 تومان؛ مدت دوره 45 روز/);
    assert.match(llms,/همراه نزدیک: تعرفهٔ فعال ندارد/);assert.doesNotMatch(llms,/FIXTURE_PRIVATE|9876543/);
    assert.ok(llms.includes(site+"/plans.html"));assert.ok(llms.includes(site+"/)"));
    rows[0].amount=1765432;rows[1].enabled=false;
    const updated=await get("/plans.html"),updatedLlms=await get("/llms.txt");
    assert.equal(schema(updated).offers[0].price,1765432*10);assert.equal(schema(updated).offers.length,1);
    assert.match(updatedLlms,/هزینهٔ دوره 1765432 تومان/);assert.doesNotMatch(updatedLlms,/2345678/);
    assert.ok(!updated.includes(fa(launchPrices.base.first)));
    rows.forEach(r=>r.enabled=false);assert.equal(schema(await get("/plans.html")).offers,undefined);
    assert.match(await get("/llms.txt"),/تعرفهٔ فعال ندارد/);
    for(const bad of ["malformed","missing","error"] as const){
      mode=bad;assert.equal(await get("/plans.html"),plansDoc);assert.equal(await get("/llms.txt"),llmsDoc);
    }
    mode="timeout";const start=Date.now();const [timedPlans,timedLlms]=await Promise.all([get("/plans.html"),get("/llms.txt")]);
    assert.equal(timedPlans,plansDoc);assert.equal(timedLlms,llmsDoc);assert.ok(Date.now()-start<2100);
    // The independently released V2 route remains first, and a tariff read
    // failure never substitutes the legacy article after approval.
    v2=true;mode="ready";rows[0].enabled=true;const approved=await get("/plans.html");assert.doesNotMatch(approved,/LEGACY_FLOW|FIXTURE_PRIVATE_SUPPLIER/);
    assert.match(approved,/پس از تأیید پرداخت/);assert.equal(schema(approved).offers[0].price,1765432*10);
    mode="error";const approvedFallback=await get("/plans.html");assert.doesNotMatch(approvedFallback,/LEGACY_FLOW|FIXTURE_PRIVATE_SUPPLIER/);
    assert.match(approvedFallback,/تعرفهٔ جاری قابل تأیید نیست/);assert.equal(schema(approvedFallback).offers,undefined);
    assert.ok(dbReads>5);
    assert.equal((await fetch(local+"/api/private-fixture")).status,404);
  }finally{server.closeAllConnections();server.close();}
});

test("strict projection rejects duplicate/unknown/malformed tiers without partial public amounts or schema",()=>{
  const base={tier:"base",amount:1234567,days:30,firstMonth:1000000};
  for(const raw of [[base,base],[{...base,tier:"unknown"}],[{...base,days:0}],[{...base,firstMonth:2000000}],[{...base,amount:-1}]]){
    assert.throws(()=>withPublicPlanPrices(plansDoc,raw));assert.throws(()=>withPublicLlmsPrices(llmsDoc,raw));
  }
  assert.equal(schema(withPublicPlanPrices(plansDoc,[])).offers,undefined);
  assert.equal((withPublicPlanPrices(plansDoc,[base]).match(/class="planPriceLine"/g)||[]).length,3);
  assert.ok(withPublicLlmsPrices(llmsDoc,[{...base,privateData:"DO_NOT_EXPOSE"}]).includes("1000000 تومان"));
  assert.doesNotMatch(withPublicLlmsPrices(llmsDoc,[{...base,privateData:"DO_NOT_EXPOSE"}]),/DO_NOT_EXPOSE/);
});
