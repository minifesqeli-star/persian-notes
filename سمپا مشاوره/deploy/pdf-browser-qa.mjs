import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
const out="build/pdf-qa";await mkdir(out,{recursive:true});
const server=spawn(process.execPath,["../node_modules/vite/bin/vite.js","--host","127.0.0.1","--port","5187","--strictPort"],{stdio:"inherit"});
const browser=await chromium.launch();
const url="http://127.0.0.1:5187/pdf-fixture.html";
const results=[];
try{
 for(let i=0;i<60;i++){try{if((await fetch(url)).ok)break;}catch{}await new Promise(r=>setTimeout(r,500));}
 for(const [scenario,viewport,items] of [
 ["normal",{width:1366,height:900},[["default","دانلود PDF"],["portrait","PDF عمودی"],["landscape","PDF افقی"],["mobile","PDF موبایل"],["mono","PDF کم‌مصرف"],["receipt","صورتحساب PDF"],["baseline","خروجی قدیمی"]]],
 ["dense",{width:390,height:844},[["dense","دانلود PDF"]]],
 ["empty",{width:390,height:844},[["empty","PDF موبایل"]]],
 ["max",{width:390,height:844},[["long","PDF موبایل"]]],
 ]){
  const page=await browser.newPage({viewport,acceptDownloads:true});
  const errors=[];page.on("pageerror",e=>{errors.push(String(e));console.error(e)});page.on("console",m=>{if(m.type()==="error")console.error(m.text())});
  await page.goto(url+"?case="+scenario);await page.waitForFunction(()=>window.fixture!=null);
  await page.evaluate(()=>{window.renderedPdfText=[];window.renderedPdfPositions=[];const original=CanvasRenderingContext2D.prototype.fillText;CanvasRenderingContext2D.prototype.fillText=function(text,...args){if(this.canvas.width>=1000){window.renderedPdfText.push(String(text));window.renderedPdfPositions.push({text:String(text),x:args[0],y:args[1]});}return original.call(this,text,...args);};});
  for(const [label,button] of items){
   await page.evaluate(()=>{window.renderedPdfText=[];window.renderedPdfPositions=[];});
   console.log("starting",label);
   const started=Date.now();
   const [file]=await Promise.all([Promise.race([page.waitForEvent("download",{timeout:180000}),page.locator("[data-sampa-notice],small[role=alert]").first().waitFor({state:"visible",timeout:180000}).then(async()=>{throw Error("PDF UI error: "+await page.locator("[data-sampa-notice],small[role=alert]").first().innerText())})]),page.getByRole("button",{name:button,exact:["دانلود PDF","صورتحساب PDF","خروجی قدیمی"].includes(button)}).click()]);
   const path=out+"/"+label+".pdf";
   await file.saveAs(path);
   const {PDFDocument}=await import("pdf-lib");
   const {readFile}=await import("node:fs/promises");const data=await readFile(path);const pdf=await PDFDocument.load(data);
   const n=pdf.getPageCount();assert.ok(n>0);if(label==="dense"||label==="long")assert.ok(n>2);
   if(label==="default"){
     assert.ok(n<=4,"normal weekly print should be at most four pages");
     const rendered=await page.evaluate(()=>window.renderedPdfText.join(" "));
     for(const extra of ["برنامه‌ریزی اختصاصی","ورود به برنامه","تست ثبت‌شده","پارت مطالعه"])assert.ok(!rendered.includes(extra),"unnecessary copy: "+extra);
     const positions=await page.evaluate(()=>window.renderedPdfPositions);
     const columns=["روز","پارت ۱","پارت ۲","پارت ۳","پارت ۴"].map(label=>positions.find(x=>x.text===label));
     assert.ok(columns.every(Boolean));
     assert.equal(new Set(columns.map(x=>Math.round(x.x))).size,5);
     assert.ok(positions.some(x=>x.text==="مادهٔ وراثتی و بیان ژن")||rendered.includes("مادهٔ وراثتی و بیان ژن"));
     for(const actual of ["۱۲ تا ۱۸","مرور نکات آزمون قبلی","تنظیم گزارش مطالعه","کلاس مدرسه","ابتدا شکل‌ها","پایان هر روز"])assert.ok(rendered.includes(actual),actual);
     assert.ok(!rendered.includes("۰۸:۰۰")&&!rendered.includes("۶۰ دقیقه")&&!rendered.includes("زمان / پارت"));

   }
   if(label==="dense"){
    assert.ok(n<=30,"dense 196-part sample should not expand beyond 30 pages");
    const rendered=await page.evaluate(()=>window.renderedPdfText.join(" "));
    const fa=x=>String(x).replace(/\d/g,c=>"۰۱۲۳۴۵۶۷۸۹"[+c]);
    for(let d=0;d<14;d++)for(let j=0;j<14;j++)assert.ok(rendered.includes(fa("مبحث یکتا "+d+"-"+j)),"missing task "+d+"-"+j);
   }
   if(label==="long"){
     const rendered=await page.evaluate(()=>window.renderedPdfText.join(" "));
     const fa=x=>String(x).replace(/\d/g,c=>"۰۱۲۳۴۵۶۷۸۹"[+c]);
     for(let d=0;d<14;d++)for(let j=0;j<3;j++){
       assert.ok(rendered.includes(fa("مبحث-پایان-"+d+"-"+j)),"long topic lost "+d+"-"+j);
       assert.ok(rendered.includes(fa("دستور-پایان-"+d+"-"+j)),"long instruction lost "+d+"-"+j);
     }
     assert.ok(rendered.includes("پایان یادداشت کامل"),"last note lost");
   }
   if(label==="mobile"||label==="empty"||label==="long")assert.equal(pdf.getPage(0).getWidth(),360);
   if(label==="landscape")assert.ok(Math.abs(pdf.getPage(0).getWidth()-841.89)<1);
   if(label==="receipt"){assert.equal(n,1);assert.ok(Math.abs(pdf.getPage(0).getWidth()-419.53)<1);}
   if(label==="mobile"){
     const positions=await page.evaluate(()=>window.renderedPdfPositions);
     assert.ok(positions.some(x=>x.text==="پارت ۱"));
     const first=positions.find(x=>x.text==="پارت ۱"),second=positions.find(x=>x.text==="پارت ۲");
     assert.ok(first.x>second.x,"RTL two column grid");
     const subject=positions.find(x=>x.text==="زیست‌شناسی"&&Math.abs(x.x-first.x)<.01);
     assert.ok(subject,"subject and part labels share exact right edge");
     const activity=positions.find(x=>x.text==="کتاب درسی"&&Math.abs(x.x-first.x)<.01);
     assert.ok(activity,"activity right-aligned");
     assert.ok(positions.some(x=>x.text.includes("خیلی سبز")&&Math.abs(x.x-first.x)<.01),"resource same right axis");
     assert.ok(!positions.some(x=>x.text.includes("۰۸:۰۰")||x.text.includes("۶۰ دقیقه")));

   }
   if(label==="portrait"||label==="mono")assert.ok(Math.abs(pdf.getPage(0).getWidth()-595.28)<1);
   console.log("finished",label,n);
   results.push({scenario,label,pages:n,bytes:data.length,elapsedMs:Date.now()-started,width:pdf.getPage(0).getWidth(),height:pdf.getPage(0).getHeight()});
  }
  assert.deepEqual(errors,[]);await page.close();
 }
 // Test receipt edge cases through renderer without manufacturing a real payment.
 const page=await browser.newPage();await page.goto(url+"?case=normal");await page.waitForFunction(()=>window.fixture!=null);
 for(const [label,overrides] of [["review",{upgradeState:"review",kind:"upgrade"}],["unpaid",{paid:false}],["gift",{amount:0}]]){
  const bytes=await page.evaluate(async (overrides)=>Array.from(new Uint8Array(await (await window.fixture.receiptPdf({...window.fixture.order,...overrides})).arrayBuffer())),overrides);
  await writeFile(out+"/"+label+".pdf",Uint8Array.from(bytes));
 }
 await page.close();
 await writeFile(out+"/results.json",JSON.stringify(results,null,2));console.log(JSON.stringify(results));
}finally{await browser.close();server.kill();}
