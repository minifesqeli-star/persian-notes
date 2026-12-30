// Built, local-only app entry checks. All API responses are synthetic.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
import express from "express";
const { chromium } = createRequire(import.meta.url)("playwright");
const app = express();
app.use(express.static("dist"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH});
try {
  for (const [platform,width] of [["Android",390],["iPhone",375],["Windows",1280]]) {
    const page = await browser.newPage({
      viewport:{width,height:812}, userAgent:"Mozilla/5.0 ("+platform+")",
      serviceWorkers:"block", reducedMotion:platform==="iPhone"?"reduce":"no-preference",
    });
    const errors = [];
    page.on("pageerror", e => errors.push(e.message));
    page.setDefaultTimeout(9000);
    await page.route("**/*",route=>{
      const url = new URL(route.request().url());
      if(url.origin!==base) return route.abort();
      if(!url.pathname.startsWith("/api/")) return route.continue();
      const user = {id:"fixture", role:"user", name:"نمونه"};
      const data = {
        "/api/auth/login":{token:"synthetic"},
        "/api/auth/me":{user},
        "/api/desk":{coach:null,cases:[],serviceEndsAt:null},
        "/api/billing":{orders:[],offers:[],level:0,on:false},
      };
      return route.fulfill({json:data[url.pathname] ?? []});
    });
    await page.goto(base+"/#/login");
    await page.waitForURL(base+"/app/login/");
    const intro = page.locator(".av-intro");
    const shell = page.locator(".av-shell");
    await shell.waitFor();
    if(platform!=="Windows"){
      await intro.waitFor();
      await page.evaluate(()=>document.fonts.ready);
      for(const i of [0,1,2]){
        await intro.locator("[data-slide='"+i+"']").click();
        const img = intro.locator("img:visible");
        await img.evaluate(el=>el.decode());
        assert.ok((await img.getAttribute("src")).startsWith("/intro/"+i+"-"));
        assert.ok(await shell.evaluate(el=>el.scrollHeight<=el.clientHeight+1));
        await page.screenshot({path:"build/"+platform+i+".png",animations:"disabled"});
        if(i===1) await shell.locator(".av-theme").click();
      }
      await intro.locator('[data-action="to-signup"]').click();
      await page.waitForURL(base+"/app/signup/");
      await shell.locator(".av-main").waitFor();
      await page.reload();
      await shell.locator(".av-main").waitFor();
    }
    assert.equal(await intro.count(),0);
    await page.goto(base+"/app/?payment=pending");
    await page.waitForURL(base+"/app/login/?payment=pending");
    await shell.locator(".av-main").waitFor();
    await page.goto(base+"/?plan=1#/signup");
    await page.waitForURL(base+"/app/signup/?plan=1");
    if (platform === "Android") {
      await page.goto(base+"/app/login/");
      await page.fill("#av-login-email","student@example.invalid");
      await page.fill("#av-login-password","fixture-only");
      await shell.locator('form[data-form="login"] button[type=submit]').click();
      await page.waitForURL(base+"/app/");
      await page.locator(".wrap.desk").waitFor();
      await page.reload();
      await page.locator(".wrap.desk").waitFor();
      assert.equal(page.url(),base+"/app/");
      await page.goto(base+"/#/panel");
      await page.locator(".wrap.desk").waitFor();
      assert.equal(page.url(),base+"/app/");
      await page.evaluate(()=>sessionStorage.setItem("sampa.native.system-dark","false"));
      await page.goto(base+"/#/panel");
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
