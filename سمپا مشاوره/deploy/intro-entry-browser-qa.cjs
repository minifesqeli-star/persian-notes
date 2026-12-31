/* Run from the built Consulting project. All API traffic is local synthetic
 * fixtures; real prerendered pages, actual React bundle and auth-v2 assets. */
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),http=require("node:http");
const {chromium}=require("playwright");
const dist=path.resolve(process.argv[2]||"dist"),baseline=process.env.INTRO_BASELINE_JS;
const types={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".webp":"image/webp",".png":"image/png",".woff2":"font/woff2",".ttf":"font/ttf"};
const offers=[{tier:"base",amount:1990000,days:30,firstMonth:1190000},{tier:"smart",amount:2490000,days:30,firstMonth:1790000},{tier:"all",amount:3490000,days:30,firstMonth:2690000}];
const student={id:"fixture-student",name:"دانش آموز نمونه",role:"user"};
const future=Date.now()+86400000;
let baselineMode=false;
const server=http.createServer((req,res)=>{
 const p=new URL(req.url,"http://127.0.0.1").pathname;
 const json=(v,status=200)=>{res.writeHead(status,{"content-type":"application/json"});res.end(JSON.stringify(v))};
 if(p.startsWith("/api/")){
  if(p==="/api/offers")return json(offers);
  if(p==="/api/coaches")return json([]);
  if(p==="/api/auth/features")return json({phoneVerification:true,emailVerification:true,consultDeferredName:false});
  if(p==="/api/auth/me")return json({user:student});
  if(p==="/api/desk")return json({coach:null,cases:[{student:"fixture-student",coach:"fixture-coach",name:"دانش آموز نمونه",grade:"دوازدهم تجربی",goal:"کنکور",level:"متوسط",availability:"عصر",resources:"",preferred:"",weekly:21,dailyMinutes:180,serviceState:"active"}],serviceEndsAt:future});
  if(p.includes("/study/fixture-student"))return json({current:null,versions:[],draft:null,events:[],reports:[],templates:[],planStatus:"waiting"});
  if(p.endsWith("/student-access"))return json({endsAt:future,staff:false});
  if(p.includes("/watch")){res.writeHead(200,{"content-type":"text/event-stream"});res.write(": fixture\n\n");return}
  return json([]);
 }
 if(p==="/sw.js"){res.writeHead(404);return res.end();}
 if(baselineMode&&p==="/auth-v2.js"){res.setHeader("content-type","application/javascript");return fs.createReadStream(baseline).pipe(res)}
 const file=path.join(dist,p.endsWith("/")?p+"index.html":p);
 if(!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404);return res.end();}
 res.setHeader("content-type",types[path.extname(file)]||"application/octet-stream");res.setHeader("content-security-policy","default-src 'self'; media-src 'self' blob:; img-src 'self' blob: data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'; form-action 'self'; connect-src 'self' blob:");
 fs.createReadStream(file).pipe(res);
});
(async()=>{await new Promise(r=>server.listen(0,"127.0.0.1",r));const origin="http://127.0.0.1:"+server.address().port;
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE,args:["--no-sandbox"]}),results=[];
async function scenario(name,fn,opts={}){
 const c=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:"block",...opts}),page=await c.newPage(),errors=[];
 await c.route("**/*",route=>route.request().url().startsWith(origin+"/")?route.continue():route.abort());
 page.on("pageerror",e=>errors.push(e.message));
 try{await fn(page,c);assert.deepEqual(errors,[]);results.push(name);console.log("PASS",name)}finally{await c.close()}
}
const intro=page=>page.locator(".av-intro");
const form=async(page,mode)=>{await page.locator(".av-shell form[data-form='"+(mode==="signup"?"signup-contact":"login")+"']").waitFor({state:"visible"});assert.equal(await intro(page).count(),0)};
const introReady=async page=>{await intro(page).waitFor({state:"visible"});await page.locator(".wi-plane").waitFor();assert.equal(await page.locator(".av-intro [data-slide]").count(),3)};
const seed=async(c,values)=>{await c.addInitScript(values=>{if(!sessionStorage.getItem("test-seeded")){for(const [k,v] of Object.entries(values))sessionStorage.setItem(k,v);localStorage.setItem("consult.theme","light");sessionStorage.setItem("test-seeded","1")}},values)};
try{
 if(baseline){baselineMode=true;await scenario("baseline-reproduces-stale-tab-direct-login",async(p,c)=>{await seed(c,{"sampa.introSeen":"1"});await p.goto(origin+"/app/login/");await form(p,"login")});baselineMode=false}
 for(const viewport of [{width:320,height:568},{width:390,height:844},{width:1280,height:720}]){
 await scenario("homepage-entry-"+viewport.width,async p=>{
  await p.goto(origin+"/");await p.locator(".sp-header-login").click();await introReady(p);
  assert.match(p.url(),/\/app\/login\/$/);const geometry=await intro(p).boundingBox();assert.ok(Math.abs(geometry.width-viewport.width)<1&&Math.abs(geometry.height-viewport.height)<1);
  for(const [i,selector] of [".wi-plane",".wi-pencil",".wi-lens"].entries()){
   await p.locator('.av-intro [data-slide="'+i+'"]').click();const shape=p.locator(selector);await shape.waitFor();await p.waitForTimeout(140);const a=await shape.evaluate(e=>e.getScreenCTM().e);await p.waitForTimeout(420);const b=await shape.evaluate(e=>e.getScreenCTM().e);assert.ok(Math.abs(a-b)>.4,"real animation "+selector);
  }
  await p.locator('[data-slide="0"][aria-pressed=true]').waitFor({timeout:7000});
  await p.locator(".av-intro>[data-action=to-login]").click();await form(p,"login");
  assert.equal(await p.evaluate(()=>history.state.sampaAuthIntent),"continue");
  await p.reload();await form(p,"login");
  await p.locator(".av-wrap [data-action=to-signup]").click();await form(p,"signup");
  await p.reload();await form(p,"signup");
  await p.locator(".av-wrap [data-action=to-login]").click();await form(p,"login");
  await p.locator(".av-home").click();await p.locator(".sp-header-login").waitFor();await p.locator(".sp-header-login").click();await introReady(p);
 },{viewport});
 }
 await scenario("old-session-marker-and-offer-do-not-mute-new-entry",async(p,c)=>{await seed(c,{"sampa.introSeen":"1","sampa.selectedOffer":"smart"});await p.goto(origin+"/app/login/");await introReady(p);assert.equal(await p.evaluate(()=>sessionStorage.getItem("sampa.selectedOffer")),"smart");await p.locator(".av-intro>[data-action=to-signup]").click();await form(p,"signup")});
 for(const route of ["/app/login/?payment=pending","/app/login/?purchase-v2=1","/app/login/?plan=1","/app/signup/?coach=fixture","/#/login","/#/signup"]){
 await scenario("direct-entry-"+route,async p=>{await p.goto(origin+route);await form(p,route.includes("signup")?"signup":"login")})}
 await scenario("active-plan-selection-bypasses-intro",async p=>{await p.goto(origin+"/");await p.locator("#plans .sp-plan-actions button:not([disabled]):visible").first().click();await p.locator("dialog[open]").getByRole("button",{name:"ساخت حساب و ادامه"}).click();await form(p,"signup");assert.equal(await p.evaluate(()=>history.state.sampaAuthIntent),"checkout");await p.reload();await form(p,"signup");assert.ok(await p.evaluate(()=>sessionStorage.getItem("sampa.selectedOffer")))});
 await scenario("authenticated-native-dashboard",async(p,c)=>{await seed(c,{"sampa.consult.token":"fixture-only"});await c.addInitScript(()=>{window.__sampaNativeBridge=true;window.__sampaNativeApp={protocol:1,packageName:"ir.sampastudy.sampa_consulting_native",version:"1.0.0",versionCode:2015}});await p.goto(origin+"/app/login/");await p.waitForURL(origin+"/app/");await p.locator(".studyHome").waitFor();assert.equal(await intro(p).count(),0)});
 await scenario("reduced-motion-manual-and-clean-reload",async p=>{await p.goto(origin+"/app/login/");await introReady(p);const a=await p.locator(".wi-plane").evaluate(e=>e.getScreenCTM().e);await p.waitForTimeout(5600);assert.equal(await p.locator('[data-slide="0"]').getAttribute("aria-pressed"),"true");assert.equal(await p.locator(".wi-plane").evaluate(e=>e.getScreenCTM().e),a);await p.locator('[data-slide="2"]').click();await p.locator(".wi-lens").waitFor();await p.locator(".av-intro>[data-action=to-login]").click();await form(p,"login")},{reducedMotion:"reduce"});
 console.log(JSON.stringify({passed:results.length,results},null,2));
}finally{await browser.close();server.closeAllConnections();server.close()}})().catch(e=>{console.error(e);process.exit(1)});
