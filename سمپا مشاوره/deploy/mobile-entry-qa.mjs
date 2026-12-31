// Built, local-only app entry checks. All API responses are synthetic.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
import express from "express";
const { chromium, webkit } = createRequire(import.meta.url)("playwright");
const app = express();
const data = {
  "/auth/login":{token:"synthetic"},
  "/auth/me":{user:{id:"fixture", role:"user", name:"نمونه"}},
  "/desk":{coach:null,cases:[],serviceEndsAt:null},
  "/billing":{orders:[],offers:[],level:0,on:false},
};
app.use("/api",(req,res)=>res.json(data[req.path] ?? []));
app.use(express.static("dist"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
const browser = process.env.QA_WEBKIT
  ? await webkit.launch()
  : await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  for (const [platform,width,height,path] of [
    ["Android",390,812,"/#/login"],
    ["iPhone",375,812,"/app/"],
    ["Windows",1280,720,"/app/"],
    ["iPad",820,1180,"/app/signup/"],
  ]) {
    const wide = width >= 760;
    const reduce = platform === "iPhone";
    const agent = platform === "iPad" ? "Macintosh; Intel Mac OS X 10_15" : platform;
    const page = await browser.newPage({
      viewport:{width,height}, userAgent:"Mozilla/5.0 ("+agent+")", hasTouch:platform!=="Windows",
      serviceWorkers:"block", reducedMotion:reduce?"reduce":"no-preference",
    });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(15000);
    if(platform==="iPad") await page.addInitScript(()=>{
      Object.defineProperty(navigator,"maxTouchPoints",{value:5});
      Object.defineProperty(navigator,"standalone",{value:true});
    });
    await page.route(url=>url.origin!==base, route=>route.abort());
    // WebKit can report aborted requests as page errors when navigating
    // while the previous page's fixtures are still in flight.
    async function visit(path) {
      if(process.env.QA_WEBKIT) await page.waitForLoadState("networkidle");
      return path ? page.goto(base+path) : page.reload();
    }
    const intro = page.locator(".av-intro");
    const shell = page.locator(".av-shell");
    // A first visit from checkout must never land in the slideshow.
    await page.goto(base+"/app/?payment=pending");
    await page.waitForURL(base+"/app/login/?payment=pending");
    await shell.locator(".av-main").waitFor();
    assert.equal(await intro.count(),0);
    await visit(path);
    await page.waitForURL(base+(platform==="iPad"?"/app/signup/":"/app/login/"));
    await intro.waitFor();
    await page.evaluate(()=>document.fonts.ready);
    const play = intro.locator(".av-play");
    const selected = intro.locator('[aria-pressed="true"]');
    assert.equal(await play.count(),0);
    assert.equal(await shell.locator("form").count(),0);
    if(wide) {
      await intro.locator(".wi-plane").waitFor();
      await selected.focus();
      await page.keyboard.press("ArrowLeft");
      assert.equal(await selected.getAttribute("data-slide"),"1");
      await page.keyboard.press("ArrowRight");
      assert.equal(await selected.getAttribute("data-slide"),"0");
      if(platform==="Windows") {
        for(const slide of [1,2,0,1]) {
          await intro.locator('[aria-pressed=true][data-slide="'+slide+'"]').waitFor({timeout:8000});
          // An advancing progress bar alone cannot catch a frozen illustration.
          if(slide===2) continue;
          const selector = slide===0 ? ".wi-plane" : ".wi-pencil";
          const start = await intro.locator(selector).evaluate(el=>el.getScreenCTM().e);
          await page.waitForFunction(({selector,start,direction})=>{
            const el = document.querySelector(selector);
            return el && (el.getScreenCTM().e-start)*direction > innerWidth*.18;
          },{selector,start,direction:slide===0?1:-1},{timeout:4200});
        }
      }
    }
    for(const i of [0,1,2]){
      await intro.locator("[data-slide='"+i+"']").click();
      if(wide){
        await intro.locator([".wi-plane",".wi-pencil",".wi-lens"][i]).waitFor();
        assert.equal(await intro.locator(".av-scene>svg").count(),1);
        assert.ok(await intro.locator(".av-scene>svg").evaluate(el=>{
          const box = el.getBoundingClientRect();
          return Math.abs(box.left)<1 && Math.abs(box.top)<1 &&
            Math.abs(box.width-innerWidth)<1 && Math.abs(box.height-innerHeight)<1;
        }),platform+" scene "+i+" should fill the viewport");
      }else{
        const img = intro.locator("img:visible");
        await img.evaluate(el=>el.decode());
        assert.ok((await img.getAttribute("src")).startsWith("/intro/"+i+"-"));
      }
      assert.equal(await selected.getAttribute("aria-label"),await intro.locator("h1").textContent());
      assert.ok(await shell.evaluate(el=>el.scrollHeight<=el.clientHeight+1 && el.scrollWidth<=el.clientWidth+1),platform);
      await page.screenshot({path:"build/"+(process.env.QA_WEBKIT?"webkit-":"")+platform+i+".png"});
      if(i===1) await shell.locator(".av-theme").click();
    }
    if(platform==="iPad"){
      await page.setViewportSize({width:1180,height:820});
      await intro.locator(".wi-lens").waitFor();
      await page.setViewportSize({width:530,height:820});
      await intro.locator(".av-scene img:visible").waitFor();
      await page.setViewportSize({width,height});
      await intro.locator(".wi-lens").waitFor();
    }
    const destination = platform==="iPad"?"login":"signup";
    await intro.locator('[data-action="to-'+destination+'"]').click();
    await page.waitForURL(base+"/app/"+destination+"/");
    await shell.locator("form").waitFor();
    await visit();
    await shell.locator("form").waitFor();
    assert.equal(await intro.count(),0);
    await visit("/?plan=1#/signup");
    await page.waitForURL(base+"/app/signup/?plan=1");
    if (platform === "Android" || wide) {
      await visit("/app/login/");
      // Slow first load must not be cancelled by the auth route poll.
      let requests = 0;
      const panel = base+"/app/";
      await page.route(panel, async route=>{
        requests++;
        if(requests===1) await new Promise(resolve=>setTimeout(resolve,400));
        await route.continue();
      });
      await page.fill("#av-login-email","student@example.invalid");
      await page.fill("#av-login-password","fixture-only");
      await shell.locator('form[data-form="login"] button[type=submit]').click();
      await page.waitForURL(panel);
      await page.locator(".wrap.desk").waitFor();
      await page.unroute(panel);
      assert.equal(requests,1);
      await visit();
      await page.locator(".wrap.desk").waitFor();
      assert.equal(page.url(),base+"/app/");
      await visit("/#/panel");
      await page.locator(".wrap.desk").waitFor();
      assert.equal(page.url(),base+"/app/");
      await page.evaluate(()=>sessionStorage.setItem("sampa.native.system-dark","false"));
      await visit("/#/panel");
      await page.locator(".wrap.desk").waitFor();
      assert.equal(page.url(),base+"/#/panel");
    }
    assert.deepEqual(errors,[]);
    console.log("Passed",platform);
    await page.close();
  }
} finally {
  await browser.close();
  server.close();
}
