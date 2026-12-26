/* Actual coach panel bundle + synthetic, read-only service fixtures only. */
import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { resolve, relative, extname, sep } from "node:path";
import { createRequire } from "node:module";
import type { Order } from "../src/adminData";
import type { Student } from "../src/types";
import { describeDistribution } from "../economy/distribution";
const { chromium } = createRequire(import.meta.url)("playwright");
const root = resolve(process.argv[2] || "dist"),
  out = resolve(process.env.COACH_FIN_QA_OUT || "build/ux-approved-coach-finance");
await mkdir(out, { recursive: true });
const origin = "https://coach-finance-fixture.invalid",
  check = process.env.COACH_FIN_QA_ASSERT === "1";
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "application/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".webp": "image/webp",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
};
const now = new Date().toISOString(),
  coach = "fixture-coach";
const students: Student[] = [
  "دانش‌آموز نمونه اول با نام خانوادگی بلند",
  "دانش‌آموز نمونه دوم",
  "دانش‌آموز نمونه سوم",
].map((name, i) => ({
  student: "fixture-student-" + i,
  coach,
  name,
  grade: "دوازدهم تجربی",
  goal: "هدف نمونه",
  level: "متوسط",
  availability: "عصر",
  resources: "",
  preferred: "",
  weekly: 20,
  dailyMinutes: 180,
  serviceState: "active",
}));
const orders: Order[] = students.map((st, i) => ({
  _id: "fixture-order-" + i,
  student: st.student,
  coach,
  number: "QA-" + i,
  tier: "base",
  amount: 1230000,
  payout: 410000,
  at: now,
  paid: true,
  ...(i === 1
    ? { requested: now }
    : i === 2
      ? { settled: now, receipt: "QA-RECEIPT" }
      : {}),
}));
const economy = {
  uid: coach,
  period: "fixture-period",
  status: "open",
  perms: [],
  flags: {
    v1: true,
    contribution: true,
    payroll: true,
    redemption: false,
    conversion: false,
  },
  people: [],
  periods: [{ _id: "fixture-period", title: "دوره آزمایشی", status: "open" }],
  statements: [],
  estimates: [],
  tasks: [],
  rates: [{ code: "QA01", title: "فعالیت نمونه", cp: "100", unit: "item" }],
  sales: [],
  notices: [],
  costs: [],
  payments: [],
  disputes: [],
  books: [],
  scm: {
    v: { cash: "0", frozen: "10000000000" },
    wallet: { active: "2500000", locked: "0", transactions: [] },
    prices: [],
    requests: [],
    total: "10000000000",
    configured: false,
  },
  marketRevision: 1,
  marketAsOf: now,
};
// Synthetic verified rate snapshots and role-aware distribution projection.
// No private rows are supplied to coach: derive the same safe projection as the API.
const quote = (value: number) => ({ numerator: String(value), denominator: "1" });
const ago = (days: number) => new Date(Date.parse(now) - days * 86400000).toISOString();
const history = [
  { at: ago(1), price: quote(200) },
  { at: ago(15), price: quote(160) },
  { at: ago(28), price: quote(100) },
];
const aggregate = describeDistribution(new Map([
  [coach, 2500000n], ["fixture-other-a", 5000000n], ["fixture-other-b", 2500000n],
]), coach, false);
const anonymized = describeDistribution(new Map([
  [coach, 2500000n], ["fixture-other-a", 5000000n],
]), coach, false);
const zero = describeDistribution(new Map([
  [coach, 0n], ["fixture-other-a", 0n],
]), coach, false);
assert.equal(anonymized.total, null);
assert.equal(aggregate.rows, undefined);
function snapshot(mode: string) {
  const share = mode === "priced" ? aggregate : mode === "rank" ? anonymized : mode === "zero" ? zero : undefined;
  return {
    ...economy,
    // Names may be available to other parts of the application; the chart must not reveal them.
    people: [{ _id: "fixture-other-a", name: "نام خصوصی نمونه الف" }, { _id: "fixture-other-b", name: "نام خصوصی نمونه ب" }],
    scm: {
      ...economy.scm,
      wallet: mode === "zero" ? { ...economy.scm.wallet, active: "0" } : economy.scm.wallet,
      price: ["priced", "rank", "nohistory"].includes(mode) ? quote(200) : undefined,
      prices: ["priced", "rank"].includes(mode) ? history : [],
      distribution: share ? { all: share, period: share } : undefined,
    },
  };
}

const widths=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const viewport=(w:number)=>({width:w,height:w<768?844:w<=1024?1024:900});
const sampled=(w:number,dark:boolean)=>[320,390,820,1366].includes(w)&&(!dark||[390,1366].includes(w));
const inspect=async(page:any,scope:string)=>page.evaluate(`(function(){const root=document.querySelector(${JSON.stringify(scope)});if(!root)throw new Error("scope not found "+${JSON.stringify(scope)});const round=n=>Math.round(n*10)/10;const get=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {tag:e.tagName,cls:typeof e.className==="string"?e.className:"",text:(e.innerText||e.getAttribute("aria-label")||e.getAttribute("placeholder")||"").replace(/\\s+/g," ").trim().slice(0,150),name:e.getAttribute("aria-label"),x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height),font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,fg:s.color,bg:s.backgroundColor,pad:s.padding,gap:s.gap,radius:s.borderRadius,scroll:e.scrollWidth,client:e.clientWidth,transition:s.transitionDuration,outline:s.outlineStyle};};const data=[...root.querySelectorAll("button,a,input,select,textarea,summary,small,label,h1,h2,h3,h4,[role=img],[role=status],.record,.chip,.scmEntry,.saieAdminReviewHead,dt,dd,pre,.scmYAxis,.scmAxis")].filter(e=>{let r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none"&&(!e.closest("details:not([open])")||e.matches("summary")||e.closest("summary"));}).map(get);return {viewport:{width:innerWidth,height:innerHeight},root:get(root),docWidth:document.documentElement.scrollWidth,docHeight:document.documentElement.scrollHeight,visibleCount:data.length,targets:data.filter(x=>["BUTTON","A","INPUT","SELECT","TEXTAREA","SUMMARY"].includes(x.tag)&&(x.w<44||x.h<44)),small:data.filter(x=>parseFloat(x.font)<12),overflow:data.filter(x=>x.scroll>x.client+2&&x.client>0),elements:data.slice(0,170)};})()`);
async function capture(page:any,scope:string,state:string,w:number,dark:boolean,results:any[]){await page.waitForTimeout(70);await page.evaluate(()=>window.scrollTo(0,0));let m=await inspect(page,scope);results.push({state,width:w,dark,...m});await compareEach(page,state,w,dark);if([390,1366].includes(w)&&!dark&&["admin-overview","admin-students","admin-coaches","admin-finance","admin-resources","priced-coach-overview","priced-coach-ledger","wallet-coach-settlement","wallet-coach-wallet","wallet-coach-vault","wallet-coach-tools"].includes(state)){await page.screenshot({path:resolve(out,state+"-"+w+"-baseline.png"),fullPage:true,animations:"disabled"});}}
const proposals=[{"id":"UX-309","state":"priced-coach-chart","width":320,"dark":false,"target":".scmQuote","selector":".scmYAxis"},{"id":"UX-311","state":"priced-coach-receipt","width":320,"dark":false,"target":"dialog.planDrawer:has(.finCoachReceipt) .drawerHead","selector":"dialog.planDrawer:has(.finCoachReceipt) .drawerHead small"}];
const registry:any[]=[],problems:any[]=[],composites:any[]=[];
async function measureProposal(page:any,p:any){
return page.evaluate(`(function(){const selector=${JSON.stringify(p.selector)},target=${JSON.stringify(p.target)};const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};const nodes=[...document.querySelectorAll(selector)].filter(visible);const root=[...document.querySelectorAll(target)].find(visible);if(!nodes.length||!root)return null;
const rgb=s=>{if(!s||!s.startsWith('rgb'))return null;const vals=s.match(/[\\d.]+/g)?.map(Number);return vals?.length>=3?[vals[0],vals[1],vals[2],vals[3]??1]:null};
const blend=(fg,bg)=>[0,1,2].map(i=>fg[i]*fg[3]+bg[i]*(1-fg[3])).concat(1);
const lum=c=>[.2126,.7152,.0722].reduce((sum,f,i)=>{const x=c[i]/255;return sum+f*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)},0);
const contrast=e=>{let layers=[],x=e;while(x){const s=getComputedStyle(x);if(s.backgroundImage!=='none')return null;const c=rgb(s.backgroundColor);if(c&&c[3]>0){layers.push(c);if(c[3]>=.999)break;}x=x.parentElement;}let bg=[255,255,255,1];for(let i=layers.length-1;i>=0;i--)bg=blend(layers[i],bg);const fg=rgb(getComputedStyle(e).color);if(!fg)return null;let a=lum(blend(fg,bg)),b=lum(bg);return Math.round(100*(Math.max(a,b)+.05)/(Math.min(a,b)+.05))/100;};
const detail=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),after=getComputedStyle(e,'::after');return {text:(e.innerText||e.getAttribute('aria-label')||e.getAttribute('placeholder')||'').trim().slice(0,200),width:r.width,height:r.height,x:r.x,y:r.y,fontSize:s.fontSize,lineHeight:s.lineHeight,padding:s.padding,border:s.borderWidth,whiteSpace:s.whiteSpace,color:s.color,background:s.backgroundColor,contrastSolid:contrast(e),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,pseudoAfter:{content:after.content,width:after.width,height:after.height,border:after.borderWidth,transform:after.transform},targetRole:e.getAttribute('role'),ariaLabel:e.getAttribute('aria-label'),ariaPressed:e.getAttribute('aria-pressed')};};
return {target:detail(root),elements:nodes.slice(0,12).map(detail),viewport:{width:innerWidth,height:innerHeight},scroll:{x:window.scrollX,y:window.scrollY},docWidth:document.documentElement.scrollWidth,docHeight:document.documentElement.scrollHeight,text:root.innerText.slice(0,300)};})()`);
}
async function compareEach(page:any,state:string,w:number,dark:boolean){
 for(const p of proposals.filter(p=>p.state===state&&p.width===w&&p.dark===dark)){
  try{
   const candidate=page.locator(p.selector).first();
   await candidate.waitFor({state:"visible",timeout:2000});
   await candidate.evaluate((e:HTMLElement)=>e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
   await page.waitForTimeout(100);
   const actual=await measureProposal(page,p);
   assert.ok(actual?.elements?.length,"No measured selector");
   const e=actual.elements, every=(fn:(x:any)=>boolean)=>e.every(fn), font=(size:number)=>every(x=>parseFloat(x.fontSize)>=size-.05), height=(size:number)=>every(x=>x.height>=size-.5);
   assert.ok(actual.docWidth<=w+1,"Document horizontal overflow");
   switch(p.id){
   case "UX-300":assert.ok(font(12)&&height(58)&&every(x=>x.whiteSpace==="normal"));break;
   case "UX-301":assert.ok(font(12)&&every(x=>x.whiteSpace==="nowrap"));break;
   case "UX-302":assert.ok(font(12)&&height(56)&&every(x=>x.whiteSpace==="normal"));break;
   case "UX-303":assert.ok(font(12.8)&&every(x=>x.whiteSpace==="normal"));break;
   case "UX-304":assert.ok(font(12.8));break;
   case "UX-305":assert.ok(every(x=>x.border==="2px")&&e.some(x=>x.ariaPressed==="true"));break;
   case "UX-306":assert.ok(height(48));break;
   case "UX-307":assert.ok(font(12.8)&&every(x=>parseFloat(x.lineHeight)>=21));break;
   case "UX-308":assert.ok(font(12.8)&&every(x=>x.whiteSpace==="normal"));break;
   case "UX-309":assert.ok(font(12));break;
   case "UX-310":assert.ok(font(12.8)&&height(44)&&every(x=>x.width>=43.5));break;
   case "UX-311":assert.ok(every(x=>x.whiteSpace==="normal"&&x.scrollWidth<=x.clientWidth+1));break;
   case "UX-312":assert.ok(height(44));break;
   case "UX-313":assert.equal(e[0].text,p.afterText);break;
   }
   const image=p.id+"-actual.png";await page.screenshot({path:resolve(out,image),animations:"disabled"});
   registry.push({...p,image,actual});console.log("VERIFIED_PROPOSAL",p.id,JSON.stringify(e));
  }catch(e){problems.push({id:p.id,error:String(e)});console.error("PROPOSAL_ERROR",p.id,String(e))}
 }
}
async function finalizeAudit(results:any[],checks:any[]){
 const failures=checks.filter(c=>c.error||c.errors?.length||c.writes?.length||c.mutations);
 const overflow=results.filter(r=>r.docWidth>r.viewport.width+1);
 const summary={renderedStates:results.length,contexts:checks.length,failures,overflow:overflow.map(r=>({state:r.state,width:r.width,dark:r.dark,docWidth:r.docWidth})),verified:registry.map(x=>x.id),problems};
 await writeFile(resolve(out,"coverage.json"),JSON.stringify({summary,results,checks,assertions:registry},null,2));
 console.log("APPROVED_ADMIN_QA",JSON.stringify(summary));
 assert.equal(problems.length,0,"Approved proposal mismatch");
 assert.deepEqual([...new Set(registry.map(x=>x.id))].sort(),proposals.map(p=>p.id).sort(),"Incomplete proposal coverage");
 assert.equal(failures.length,0,"Fixture failures or writes");
 assert.equal(overflow.length,0,"Document overflow regression");
}
const browser=await chromium.launch(),results:any[]=[],checks:any[]=[];
try{for(const width of widths)for(const dark of [false,true])for(const mode of (sampled(width,dark)?["priced","wallet","empty","nohistory","zero","readiness","rank","network"]:["priced"])){
 const {height}=viewport(width),name=String(width),chartOnly=["priced","rank","nohistory","zero"].includes(mode);const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});const errors:string[]=[],unknown:string[]=[];let mutations=0,page:any;
       try {
        await context.addInitScript({content:`sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",${JSON.stringify(dark?"dark":"light")});`});
        await context.route("**/*", async (route: any) => {
          const u = new URL(route.request().url()),
            method = route.request().method();
          if (u.origin !== origin) return route.abort();
          const json = (value: unknown, status = 200) =>
            route.fulfill({
              status,
              contentType: "application/json",
              body: JSON.stringify(value),
            });
          if (u.pathname.startsWith("/api/")) {
            if (method !== "GET") {
              mutations++;
              return json({ error: "Read-only synthetic fixture" }, 409);
            }
            if (u.pathname === "/api/auth/me")
              return json({
                user: { id: coach, name: "مشاور نمونه", role: "coach" },
              });
            if (u.pathname === "/api/desk")
              return json({
                coach: {
                  uid: coach,
                  name: "مشاور نمونه",
                  bio: "نمونه",
                  capacity: 10,
                  active: true,
                  email: "fixture@example.invalid",
                },
                economy: mode === "wallet" || mode === "readiness" || mode==="network" || chartOnly,
                cases: students,
              });
            if (u.pathname === "/api/billing/earnings")
              return json({ orders: mode === "empty" ? [] : orders });
            if(u.pathname==="/api/economy"&&mode==="network")return json({error:"ارتباط آزمایشی قطع شده"},503);if (u.pathname === "/api/economy") return json(mode==="readiness"?{...economy,scm:{...economy.scm,v:0}}:chartOnly ? snapshot(mode) : economy);
            if (u.pathname === "/api/economy/market/watch")
              return json({ revision: 1, asOf: now });
            if (u.pathname.includes("pulse")) return json([]);
            if (u.pathname.startsWith("/api/study/"))
              return json({
                current: null,
                versions: [],
                draft: null,
                events: [],
                reports: [],
                templates: [],
              });
            if (u.pathname.startsWith("/api/live/"))
              return route.fulfill({
                status: 200,
                contentType: "text/event-stream",
                body: "",
              });
            if (u.pathname.startsWith("/api/exams/"))
              return json({ results: [] });
            unknown.push(u.pathname);
            return json([], 200);
          }
          if (method !== "GET") return route.abort();
          const f = resolve(
            root,
            u.pathname === "/"
              ? "index.html"
              : "." + decodeURIComponent(u.pathname),
          );
          if (f === root || relative(root, f).startsWith(".." + sep))
            return route.abort();
          const bytes = await readFile(f).catch(() => null);
          return bytes
            ? route.fulfill({
                status: 200,
                contentType: types[extname(f)] || "application/octet-stream",
                body: bytes,
              })
            : route.fulfill({ status: 404, body: "not found" });
        });
        page = await context.newPage();page.setDefaultTimeout(3500);
        page.on("pageerror", (e: Error) => errors.push(e.message));
        await page.goto(origin + "/#/panel", { waitUntil: "load" });
        if (width <= 760) {
          const more = page
            .locator(".mobile-tabs")
            .getByRole("button", { name: "بیشتر", exact: true });
          await more.waitFor();
          await more.click();
        }
        await page
          .getByRole("button", { name: "امور مالی", exact: true })
          .first()
          .click();
        const hub = page.getByRole("region", { name: "امور مالی مشاور" });
        await hub.waitFor();
        await page.evaluate(() => document.fonts.ready);

 const state=async(label:string,fn:()=>Promise<void>)=>{try{await fn();await capture(page,await page.getByRole("dialog").isVisible()?"dialog":".finHub",mode+"-coach-"+label,width,dark,results);}catch(e){checks.push({width,dark,mode,state:label,error:String(e)});console.log("STATE_ERROR",width,dark,mode,label,String(e))}};
 await state("overview",async()=>{if(mode==="wallet"||chartOnly)await hub.locator(".scmMarket").waitFor();if(mode==="readiness")await hub.locator(".scmNone").waitFor();if(mode==="network")await hub.locator(".finError").waitFor()});
 if(mode==="priced"||mode==="rank")await state("chart",async()=>{await hub.getByRole("combobox",{name:"بازهٔ نمودار قیمت"}).selectOption("30");let s=hub.getByRole("slider",{name:"مرور قیمت‌های ثبت‌شده"});await s.focus();await s.press("Home");await s.blur()});
 if(["priced","wallet","empty"].includes(mode)){
 await state("ledger",async()=>{await hub.getByRole("button",{name:"تراکنش‌ها",exact:true}).click()});
 if(mode!=="empty")await state("receipt",async()=>{await hub.locator(".finOrder").first().click();await page.getByRole("dialog").waitFor()});if(await page.getByRole("dialog").isVisible()){await page.keyboard.press("Escape");await page.getByRole("dialog").waitFor({state:"hidden"})}
 await state("settlement",async()=>{await hub.getByRole("button",{name:"تسویه‌ها",exact:true}).click()});
 if(mode==="wallet"){
 await state("tools",async()=>{await hub.getByRole("button",{name:"ابزارها"}).click();await page.getByRole("dialog").waitFor()});
 await page.keyboard.press("Escape");
 for(const [tool,label] of [["گزارش دوره","report"],["فعالیت‌ها","activity"],["نرخ‌نامه","rates"],["صورت‌حساب","statement"],["هزینه‌ها","costs"],["کیف پول","wallet"],["خزانه","vault"]])await state(label,async()=>{await hub.getByRole("button",{name:"ابزارها"}).click();await page.getByRole("dialog").getByRole("button",{name:tool,exact:true}).click();await hub.getByRole("heading",{name:tool,exact:true}).waitFor()})
 }}
 checks.push({width,dark,mode,errors,unknown,mutations});console.log("AUDIT_CONTEXT",width,dark,mode,JSON.stringify({errors,unknown,mutations}));console.log("FIN",width,dark,mode,JSON.stringify(results.filter(x=>x.width===width&&x.dark===dark&&x.state.startsWith(mode)).map(x=>({state:x.state,target:x.targets.slice(0,4),overflow:x.overflow.slice(0,3),small:x.small.slice(0,3)}))));
 }catch(e){checks.push({width,dark,mode,error:String(e),errors,unknown,mutations});console.log("CONTEXT_ERROR",width,dark,mode,String(e));}finally{await context.close()}
}}finally{await browser.close();await finalizeAudit(results,checks)}
