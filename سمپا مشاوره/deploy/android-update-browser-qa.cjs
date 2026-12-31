const assert=require("node:assert/strict"),http=require("node:http"),fs=require("node:fs"),path=require("node:path"),{chromium}=require("playwright");
const dist=path.resolve(process.argv[2]||"dist"),chrome=process.env.CHROMIUM_EXECUTABLE;
const release={version:"1.0.0",versionCode:2015,bytes:1000,sha256:"a".repeat(64),downloadPath:"/downloads/consulting/SamPa-Consulting-1.0.0-arm64.apk"};
const future=Date.now()+86400000,requests=[];let releaseMode="ready",fixtureRole="student";
const types={".js":"text/javascript",".css":"text/css",".html":"text/html; charset=utf-8",".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".woff2":"font/woff2",".ttf":"font/ttf"};
const server=http.createServer((req,res)=>{
 let p=new URL(req.url,"http://localhost").pathname;
 const json=(v,status=200)=>{res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(v))};
 if(p==="/downloads/consulting/latest.json"){requests.push(p);return releaseMode==="ready"?json(release):json({status:"unavailable"},503)}
 if(p.startsWith("/api/")){
   let v=[];
   if(p==="/api/auth/me")v={user:{id:fixtureRole==="coach"?"fixture-coach":"fixture-student",name:"دانش آموز نمونه",role:"user"}};
   else if(p==="/api/desk")v={coach:fixtureRole==="coach"?{uid:"fixture-coach",name:"مشاور نمونه",active:true}:null,cases:[{student:"fixture-student",coach:"fixture-coach",name:"دانش آموز نمونه",grade:"دوازدهم تجربی",goal:"کنکور",level:"متوسط",availability:"عصر",resources:"",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"}],serviceEndsAt:future};
   else if(p.includes("/study/fixture-student"))v={current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"};
   else if(p.endsWith("/student-access"))v={endsAt:future,staff:false};
   else if(p.includes("/watch")){res.writeHead(200,{"content-type":"text/event-stream"});res.write(": fixture\n\n");return}
   return json(v)
 }
 if(p==="/sw.js"){res.writeHead(404);return res.end()}
 const file=path.join(dist,p==="/app/"?"/app/index.html":p==="/"?"/index.html":p);
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);res.end();return}
 res.setHeader("content-type",types[path.extname(file)]||"application/octet-stream");fs.createReadStream(file).pipe(res);
});
(async()=>{await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port,browser=await chromium.launch({...(chrome?{executablePath:chrome}:{}),args:["--no-sandbox"]}),results=[];
async function scenario(kind,mode="ready",role="student"){
 releaseMode=mode;fixtureRole=role;const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block"});const before=requests.length;
 await c.addInitScript(({kind})=>{sessionStorage.setItem("sampa.consult.token","fixture-only");if(kind==="offline")Object.defineProperty(navigator,"onLine",{get:()=>false});if(kind!=="web"){window.__sampaNativeBridge=true;if(kind!=="legacy"){window.__sampaNativeApp=kind==="unknown"?{protocol:1}:{protocol:1,packageName:"ir.sampastudy.sampa_consulting_native",version:kind==="current"?"1.0.0":"0.3.3",versionCode:kind==="current"?2015:2014};window.__sampaNativeUpdate=p=>window.__fixtureDownloaded=p;}}},{kind});
 const page=await c.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));if(kind==="offline")await page.route("**/downloads/consulting/latest.json",r=>r.abort());await page.goto(origin+"/app/");await page.locator(role==="coach"?".roster":".studyHome").waitFor();
 const dialog=page.getByRole("dialog"),expected=(kind==="old"||kind==="legacy")&&mode==="ready";
 if(expected){await dialog.waitFor();assert.match(await dialog.innerText(),/1\.0\.0/);await dialog.getByRole("button",{name:"بعداً"}).click();await dialog.waitFor({state:"detached"})}
 else {await page.waitForTimeout(1000);assert.equal(await dialog.count(),0)}
 assert.equal(await page.locator(".appUpdatePanel,.settingsCenter").count(),0,"No permanent dashboard app update row");assert.equal(await page.getByRole("button",{name:"دانلود نسخهٔ جدید"}).count(),0);
 await page.locator('.mobile-tabs [data-route="بیشتر"]').click();
 if(kind==="web"){assert.equal(await page.getByRole("button",{name:/به‌روزرسانی/}).count(),0);assert.equal(requests.length,before)}
 else{
  await page.getByRole("button",{name:/به‌روزرسانی/}).click();const panel=page.locator(".appUpdatePanel");await panel.waitFor();if(mode==="ready"&&kind==="current")assert.match(await panel.innerText(),/به‌روز/);
  if(kind==="legacy"){assert.match(await panel.innerText(),/قابل تشخیص نیست/);if(mode==="ready"){await panel.getByRole("button",{name:"کپی لینک دانلود"}).click();assert.equal(await panel.getByRole("textbox",{name:"لینک رسمی دانلود"}).inputValue(),origin+release.downloadPath)}}
  if(kind==="old"&&mode==="ready"){await panel.getByRole("button",{name:"دانلود نسخهٔ جدید"}).click();assert.equal(await page.evaluate(()=>window.__fixtureDownloaded),release.downloadPath);await page.reload();await page.waitForTimeout(1200);assert.equal(await page.getByRole("dialog").count(),0)}
  if(mode==="unavailable")assert.match(await panel.innerText(),/نامشخص/);if(kind==="offline")assert.match(await panel.innerText(),/بدون اتصال/);
 }
 assert.deepEqual(errors,[]);results.push({kind,mode,role,popup:expected,errors});console.log(JSON.stringify(results.at(-1)));await c.close();
}
try{
 for(const [kind,mode] of [["old","ready"],["current","ready"],["legacy","ready"],["unknown","ready"],["web","ready"],["old","unavailable"],["offline","ready"]])await scenario(kind,mode);
 await scenario("old","ready","coach");fixtureRole="student";
 releaseMode="ready";const p=await browser.newPage();await p.goto(origin+"/download.html?platform=android");const link=p.locator('a[href="'+release.downloadPath+'"]');await link.waitFor();assert.match(await link.innerText(),/1\.0\.0/);assert.equal(await p.locator('a[href$="0.3.3-arm64.apk"]').count(),0);results.push({publicDownload:true,version:release.version});await p.close();
 releaseMode="unavailable";const unavailable=await browser.newPage();await unavailable.goto(origin+"/download.html?platform=android");await unavailable.getByText("به‌زودی").first().waitFor();assert.equal(await unavailable.locator('a[href^="/downloads/consulting/"]').count(),0);results.push({publicUnavailable:true});await unavailable.close();
 console.log(JSON.stringify(results,null,2))
}finally{await browser.close();server.closeAllConnections();server.close()}})().catch(e=>{console.error(e);process.exit(1)});
