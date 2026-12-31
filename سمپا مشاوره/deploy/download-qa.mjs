// Run against the built site. Synthetic install events never install an app.
import assert from "node:assert/strict";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import express from "express";

const { chromium } = createRequire(import.meta.url)("playwright");
const out = "build/download-qa";
await mkdir(out, { recursive: true });
const app = express();
app.get("/api/offers", (_, res) => res.json([]));
app.get("/api/purchase-v2/public", (_, res) => res.json({ available: false }));
app.use(express.static("dist"));
const server = app.listen(0, "127.0.0.1");
await once(server, "listening");
const base = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
});
async function checkArtwork(page) {
  const width = page.viewportSize().width;
  await page.waitForFunction(() =>
    [".dl-mascot", ".dl-screen img"].every(
      (selector) => document.querySelector(selector)?.naturalWidth > 0,
    ),
  );
  // Measure in phone coordinates so the tilt does not change the clearance.
  const gap = await page.locator(".dl-device").evaluate((device) => {
    const mascot = device.querySelector(".dl-mascot");
    const camera = device.querySelector(".dl-status i");
    return camera.offsetTop - (mascot.offsetTop + mascot.offsetHeight);
  });
  assert.ok(gap >= 2, "Camera clearance at " + width + "px on " + page.url());
  const art = await page.locator(".dl-art").boundingBox();
  const mascot = await page.locator(".dl-mascot").boundingBox();
  assert.ok(mascot.y >= art.y, "Cropped mascot at " + width);
  if (await page.locator(".dl-banner").count()) {
    assert.equal(await page.locator(".dl-qr").count(), 0);
    return;
  }
  const qr = await page.locator(".dl-qr").boundingBox();
  if (width <= 760) {
    assert.equal(qr, null);
  } else {
    const phone = await page.locator(".dl-screen").boundingBox();
    assert.ok(qr.x >= art.x + 10 && qr.width >= 104, "QR size at " + width);
    assert.ok(qr.x + qr.width + 12 <= phone.x, "QR clearance at " + width);
  }
}

const errors = [];
try {
  for (const [width, device, agent] of [
    [1366, "windows", "Windows NT 10.0"],
    [390, "android", "Linux; Android 14"],
    [375, "ios", "iPhone; CPU iPhone OS 17_0"],
    [768, "ios", "iPad; CPU OS 17_0"],
    [320, "android", "Linux; Android 12"],
    [980, "windows", "Windows NT 10.0"],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height: 900 },
      userAgent: "Mozilla/5.0 (" + agent + ") AppleWebKit/537.36",
      serviceWorkers: "block",
    });
    page.setDefaultTimeout(7500);
    page.on("pageerror", (error) => errors.push(String(error)));
    await page.route("**/*", (route) =>
      new URL(route.request().url()).origin === base
        ? route.continue()
        : route.abort(),
    );
    await page.goto(base + "/download.html");
    await page.locator("#dl-view-" + device).waitFor();
    await page.evaluate(() => document.fonts.ready);
    await checkArtwork(page);
    await page.screenshot({
      path: out + "/" + width + ".png",
      animations: "disabled",
    });
    const cut = await page.evaluate(() =>
      Array.from(
        document.querySelectorAll(
          ".dl-page,.sp-nav,.dl-picker,.dl-channel,.sp-header-inner,.sp-foot-brand",
        ),
      )
        .filter((el) => el.clientWidth && el.scrollWidth > el.clientWidth + 2)
        .map((el) => el.className),
    );
    assert.deepEqual(cut, [], width + " overflow");
    assert.equal(await page.locator(".dl-view:visible").count(), 1);
    assert.equal(
      await page.locator(".dl-view:visible .dl-channel").count(),
      { ios: 0, windows: 1, android: 3 }[device],
    );
    if (device !== "ios")
      await page.locator(".dl-view:visible summary").click();
    await page.locator(".dl-view:visible details[open] li").first().waitFor();
    if (device === "ios") {
      const guide = await page.locator("#dl-view-ios details").innerText();
      assert.match(guide, /Safari/);
      assert.match(guide, /Add to Home Screen/);
      assert.match(guide, /Open as Web App/);
      await page.addInitScript(() => Object.defineProperty(navigator, "standalone", { value: true }));
      await page.reload();
      await page.locator("#dl-view-ios [role=status]").waitFor();
      assert.equal(await page.locator("#dl-view-ios details").count(), 0);
    }
    await page.locator('label[for="dl-android"]').click();
    await page.locator("#dl-view-android").waitFor();
    if (width === 1366) {
      const toggle = page.locator(".sp-header-actions button.icon").first();
      for (const theme of ["light", "dark"]) {
        if (theme === "dark") await toggle.click();
        const preview = page.locator(
          '.dl-screen img[src$="-' + theme + '.webp"]',
        );
        await preview.evaluate((image) => image.decode());
        await checkArtwork(page);
        await page.screenshot({
          path: out + "/desktop-" + theme + ".png",
          animations: "disabled",
        });
      }
      await toggle.click();
    }
    await page.locator('label[for="dl-ios"]').click();
    await page.locator("#dl-view-ios").waitFor();
    assert.equal(await page.locator(".dl-channel:visible").count(), 0);
    assert.equal(
      await page.locator(".dl-view:visible .dl-actions a").getAttribute("href"),
      "/app/login/",
    );
    await page.reload();
    await page.locator("#dl-view-ios").waitFor();
    await page.goto(base + "/");
    const banner = page.locator("#download");
    await banner.scrollIntoViewIfNeeded();
    await page.evaluate(() => document.fonts.ready);
    await checkArtwork(page);
    await banner.screenshot({
      path: out + "/banner-" + width + ".png",
      animations: "disabled",
    });
    await banner.locator('a[href="/download.html?platform=windows"]').click();
    await page.locator("#dl-view-windows").waitFor();
    if (device === "android") {
      await page.locator('label[for="dl-android"]').click();
      await page.evaluate(() =>
        window.dispatchEvent(
          Object.assign(
            new Event("beforeinstallprompt", { cancelable: true }),
            {
              prompt: async () =>
                window.dispatchEvent(new Event("appinstalled")),
              userChoice: Promise.resolve({ outcome: "accepted" }),
            },
          ),
        ),
      );
      await page.locator(".dl-actions button:visible").click();
      await page.locator(".dl-view:visible [role=status]").waitFor();
      await page.locator('label[for="dl-ios"]').click();
      assert.equal(await page.locator(".dl-actions button:visible").count(), 0);
    }
    if (device === "windows") {
      await page.evaluate(() => {
        window.attempts = 0;
        window.dispatchEvent(
          Object.assign(
            new Event("beforeinstallprompt", { cancelable: true }),
            {
              prompt: async () => {
                window.attempts++;
              },
              userChoice: Promise.resolve({ outcome: "dismissed" }),
            },
          ),
        );
      });
      await page.locator(".dl-actions button:visible").click();
      assert.equal(await page.evaluate(() => window.attempts), 1);
      await page.locator("#dl-view-windows summary").waitFor();
      await page.evaluate(() =>
        window.dispatchEvent(new Event("appinstalled")),
      );
      await page.locator(".dl-view:visible [role=status]").waitFor();
    }
    await page.close();
    console.log("Passed", width, device);
  }
  const offline = await browser.newPage({
    javaScriptEnabled: false,
    serviceWorkers: "block",
    reducedMotion: "reduce",
  });
  await offline.route("**/*", (route) =>
    new URL(route.request().url()).origin === base
      ? route.continue()
      : route.abort(),
  );
  await offline.goto(base + "/download.html");
  await offline.locator('label[for="dl-ios"]').click();
  await offline.locator("#dl-view-ios").waitFor();
  await offline.locator("#dl-view-ios li").first().waitFor();
  await offline.locator('label[for="dl-windows"]').click();
  await offline.locator("#dl-view-windows summary").click();
  await offline.locator("#dl-view-windows li").first().waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Download page, platform links, instructions, prompt lifecycle and no-script access passed.",
  );
} finally {
  await browser.close();
  server.close();
}
