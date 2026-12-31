// Run after npm run build with NODE_ENV=test and a local Chromium installation.
import assert from "node:assert/strict";
import { once } from "node:events";
import { createRequire } from "node:module";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import request from "supertest";
import { reviewedCoachProfile } from "../coachPublicProfile";

if (process.env.NODE_ENV !== "test") throw Error("Run only in test mode");
const { chromium } = createRequire(import.meta.url)("playwright");
const mongo = await MongoMemoryServer.create();
try {
  await mongoose.connect(mongo.getUri());
  const { app } = await import("../api/app");
  const { db } = await import("../api/db");
  const { User } = await import("../../server/src/models/User.js");
  const user = await User.create({
    name: "مشاور نمونه",
    email: "sample-test@example.invalid",
    passwordHash: "synthetic",
  });
  const uid = String(user._id);
  const publicProfile = reviewedCoachProfile(
    { fields: ["تجربی"], education: "تحصیلات نمونه" },
    true,
    "2026-12-25T00:00:00Z",
  );
  await db("coaches").insertOne({
    uid,
    name: "مشاور نمونه",
    bio: "HIDDEN",
    active: true,
    publicProfile,
  });
  await db("offers").insertOne({
    enabled: true,
    tier: "base",
    amount: 1990000,
    days: 30,
  });
  const agent = request(app);
  const home = await agent
    .get("/")
    .expect(200)
    .expect("Cache-Control", /no-store/);
  const offer = (
    await agent
      .get("/api/offers")
      .expect(200)
      .expect("X-Robots-Tag", /noindex/)
  ).body[0];
  const amount = offer.firstMonth ?? offer.amount;
  assert.ok(
    home.text.includes(
      'class="sp-first-price"><strong>' +
        amount.toLocaleString("fa-IR") +
        "</strong>",
    ),
  );
  const graph = JSON.parse(
    home.text.match(
      /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
    )![1],
  )["@graph"];
  const service = graph.find((item) => item["@type"] === "Service");
  assert.equal(service.offers[0].priceCurrency, "IRR");
  assert.equal(service.offers[0].price, amount * 10);
  const directory = await agent
    .get("/coaches.html")
    .expect(200)
    .expect("Cache-Control", /no-store/);
  assert.ok(directory.text.includes('href="/coach/' + uid + '"'));
  assert.doesNotMatch(
    directory.text,
    /HIDDEN|sample-test@example.invalid|approvedAt/,
  );
  await db("coaches").updateOne({ uid }, { $set: { active: false } });
  await db("offers").updateOne({ tier: "base" }, { $set: { enabled: false } });
  assert.ok(!(await agent.get("/coaches.html").expect(200)).text.includes(uid));
  assert.doesNotMatch(
    (await agent.get("/").expect(200)).text,
    /"priceCurrency":"IRR"|class="sp-first-price"/,
  );
  for (const path of ["/app/", "/app/login/", "/app/signup/"]) {
    const page = await agent
      .get(path)
      .expect(200)
      .expect("X-Robots-Tag", /noindex/)
      .expect("Cache-Control", /no-store/);
    assert.match(page.text, /name="robots" content="noindex/);
  }
  await agent.get("/index.html").expect(301).expect("Location", "/");
  await agent
    .get("/unknown.html")
    .expect(404)
    .expect("X-Robots-Tag", /noindex/);
  await agent
    .get("/app/unknown")
    .expect(404)
    .expect("X-Robots-Tag", /noindex/);
  const sitemap = await agent.get("/sitemap.xml").expect(200);
  const urls = [...sitemap.text.matchAll(/<loc>(.*?)<\/loc>/g)].map(
    (m) => new URL(m[1]).pathname,
  );
  assert.equal(urls.length, 21);
  for (const ua of ["Googlebot", "OAI-SearchBot", "PerplexityBot"]) {
    for (const url of urls) {
      const page = await agent.get(url).set("User-Agent", ua).expect(200);
      assert.doesNotMatch(page.headers["x-robots-tag"] ?? "", /noindex/i, url);
      assert.doesNotMatch(
        page.text,
        /<meta name="robots" content="[^"]*noindex/i,
        url,
      );
      assert.equal(page.text.match(/<h1\b/g)?.length, 1, url);
    }
  }
  const server = app.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const origin = "http://127.0.0.1:" + server.address().port;
    const browser = await chromium.launch({
      executablePath: process.env.CHROMIUM_PATH || undefined,
    });
    try {
      const page = await browser.newPage({ serviceWorkers: "block" });
      page.setDefaultTimeout(8000);
      await page.route("**/*", (route) =>
        new URL(route.request().url()).origin === origin
          ? route.continue()
          : route.abort(),
      );
      // Even if scripts run with API access blocked, public HTML survives
      // the React render. The server snapshot never enables a purchase.
      await db("coaches").updateOne({ uid }, { $set: { active: true } });
      await db("offers").updateOne(
        { tier: "base" },
        { $set: { enabled: true } },
      );
      await page.route(origin + "/api/**", (route) => route.abort());
      await page.goto(origin + "/coaches.html");
      await page.getByText("دریافت فهرست مشاورها موقتاً ممکن نشد.").waitFor();
      assert.equal(
        await page.locator('a[href="/coach/' + uid + '"]').count(),
        1,
      );
      await page.goto(origin + "/");
      await page.locator(".sp-catalog-alert").waitFor({ state: "attached" });
      assert.equal(
        await page.locator(".sp-first-price strong").first().textContent(),
        amount.toLocaleString("fa-IR"),
      );
      assert.equal(
        await page.locator(".sp-plan-actions button:enabled").count(),
        0,
      );
      await page.unroute(origin + "/api/**");
      await page.locator(".sp-header-login").click();
      await page.waitForURL(origin + "/app/login/");
      await page.locator(".av-wide .av-scene>svg").waitFor();
      await page.locator('.av-active [data-action="to-signup"]').click();
      await page.waitForURL(origin + "/app/signup/");
      await page.reload();
      await page.locator('.av-active [data-action="to-login"]').click();
      await page.waitForURL(origin + "/app/login/");
      await page.locator(".av-active .av-brand").click();
      await page.waitForURL(origin + "/");
      await page.goto(origin + "/#/signup");
      await page.locator('.av-active [data-action="to-login"]').waitFor();
    } finally {
      await browser.close();
    }
  } finally {
    server.close();
  }
  console.log(
    "Passed local HTTP checks for 21 public URLs × 3 search agents, prices, eligibility, noindex, 404, and auth navigation",
  );
} finally {
  await mongoose.disconnect();
  await mongo.stop();
}
