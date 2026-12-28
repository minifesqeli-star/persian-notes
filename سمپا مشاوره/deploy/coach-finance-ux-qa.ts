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
  out = resolve(process.env.COACH_FIN_QA_OUT || "build/coach-finance-qa");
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
const browser = await chromium.launch(),
  results: unknown[] = [];
try {
  for (const [name, width, height] of [
    ["desktop", 1366, 900],
    ["tablet", 820, 1180],
    ["phone", 390, 844],
    ["compact", 320, 720],
  ] as const) {
    for (const mode of ["cash", "wallet", "empty", "priced", "rank", "nohistory", "zero", "readiness"] as const) {
      const chartOnly = mode === "priced" || mode === "rank" || mode === "nohistory" || mode === "zero";
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: "reduce",
        serviceWorkers: "block",
      });
      const errors: string[] = [],
        unknown: string[] = [];
      let mutations = 0;
      try {
        await context.addInitScript(() =>
          sessionStorage.setItem("sampa.consult.token", "fixture-only"),
        );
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
                economy: mode === "wallet" || mode === "readiness" || chartOnly,
                cases: students,
              });
            if (u.pathname === "/api/billing/earnings")
              return json({ orders: mode === "empty" ? [] : orders });
            if (u.pathname === "/api/economy") return json(mode==="readiness"?{...economy,scm:{...economy.scm,v:0}}:chartOnly ? snapshot(mode) : economy);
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
        const page = await context.newPage();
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
        const shot = async (label: string) => {
          assert.equal(
            await page.evaluate(
              () => document.documentElement.scrollWidth > innerWidth + 1,
            ),
            false,
          );
          await page.screenshot({
            path: resolve(out, mode + "-" + name + "-" + label + ".png"),
            fullPage: true,
            animations: "disabled",
          });
        };
        if (mode === "wallet" || chartOnly) await hub.locator(".scmMarket").waitFor();
        if(mode==="readiness"){await hub.getByText(/خزانه هنوز راه‌اندازی نشده است/).waitFor();assert.match(await hub.locator(".scmNone").innerText(),/امتیاز فعالیت معادل سکه یا حقوق نیست/);if(process.env.PANEL_DENSITY_ASSERT==="1"){assert.equal(await hub.locator(".scmReadinessFacts strong").count(),1);assert.match(await hub.locator(".scmReadinessFacts").innerText(),/سقف عرضهٔ برنامه‌ریزی‌شده/);}await shot("overview");await page.getByRole("button",{name:"پوستهٔ تیره"}).click();await shot("dark");assert.equal(mutations,0);assert.deepEqual(errors,[]);assert.deepEqual(unknown,[]);results.push({mode,name,width,mutations,errors,unknown});continue;}
        await shot("overview");
        if (check) {
          assert.equal(await hub.getAttribute("data-view"), "coach");
          const layout = await hub.locator(".finIncome").evaluate((el:HTMLElement)=>{const s=getComputedStyle(el),summary=el.querySelector("summary")!,b=summary.querySelector("b")!,r=summary.getBoundingClientRect(),v=b.getBoundingClientRect();return {background:s.backgroundColor,border:s.borderTopWidth,inside:v.left>=r.left-1&&v.right<=r.right+1};});
          assert.equal(layout.border,"0px");assert.equal(layout.background,"rgba(0, 0, 0, 0)");assert.ok(layout.inside);
          if(mode==="wallet"){const wallet=await hub.locator(".scmMarket").boundingBox(),income=await hub.locator(".finIncome").boundingBox();assert.ok(wallet.y<income.y,"Wallet placed before earnings");}
          const pending=hub.locator(".finQueue");if(await pending.count()){assert.equal(await pending.evaluate((e:HTMLElement)=>getComputedStyle(e).borderRadius),"0px");}

          assert.equal(
            await hub.locator(".finIncome > summary b").innerText(),
            (mode === "empty" ? 0 : 410000).toLocaleString("fa-IR") + " تومان",
          );
          assert.equal(
            await hub
              .locator(".finTop nav button[aria-current]")
              .evaluate(
                (el: HTMLElement) => getComputedStyle(el).backgroundImage,
              ),
            "none",
          );
        }
        if (chartOnly) {
          if (check) {
            const wallet = await hub.locator(".scmMarket").boundingBox();
            const income = await hub.locator(".finIncome").boundingBox();
            const share = hub.getByRole("region", { name: "سهم استخراج اعضا" });
            assert.ok(wallet && income && wallet.y < income.y);
            await share.waitFor();
            assert.doesNotMatch(await share.innerText(), /نام خصوصی نمونه/);
            const graph = hub.getByRole("img", { name: "نمودار قیمت هر سمپا کوین به تومان" });
            if (mode === "priced" || mode === "rank") {
              await graph.waitFor();
              assert.equal(await hub.locator(".scmGraph polyline").count(), 1);
              assert.equal(await hub.locator(".scmYAxis span").count(), 2);
              assert.match(await hub.locator(".scmYAxis").innerText(), /۲۰۰/);
              assert.match(await hub.locator(".scmYAxis").innerText(), /۱۰۰/);
              const range = hub.getByRole("combobox", { name: "بازهٔ نمودار قیمت" });
              await range.selectOption("7");
              assert.equal(await hub.locator(".scmGraph polyline").count(), 0);
              await range.selectOption("30");
              const scrub = hub.getByRole("slider", { name: "مرور قیمت‌های ثبت‌شده" });
              await scrub.focus();
              await scrub.press("Home");
              assert.match(await scrub.getAttribute("aria-valuetext"), /۱۰۰/);
              await scrub.blur();
              await share.locator(".scmRing").waitFor();
              if (mode === "priced") {
                assert.equal(await share.locator(".scmEntry").count(), 2);
                assert.match(await share.innerText(), /۲۵٪/);
                await share.getByRole("button", { name: /استخراج من،/ }).click();
                assert.match(await share.locator(".scmCenter").innerText(), /استخراج من/);
              } else {
                assert.equal(await share.locator(".scmEntry").count(), 3);
                assert.match(await share.innerText(), /مقایسه بر اساس تعداد افراد/);
                assert.ok((await share.locator(".scmEntry bdi").allTextContents()).every((value: string) => value.includes("نفر") && !value.includes("SCM")));
              }
              await share.getByRole("combobox", { name: "بازهٔ استخراج" }).selectOption("fixture-period");
              await share.getByRole("combobox", { name: "بازهٔ استخراج" }).selectOption("");
              await shot("chart-interaction");
            } else if (mode === "nohistory") {
              assert.equal(await graph.count(), 0);
              assert.match(await hub.locator(".scmQuote").innerText(), /بدون سابقه در این بازه/);
              assert.match(await share.innerText(), /هنوز دادهٔ سهم اعضا ثبت نشده/);
              assert.equal(await share.locator(".scmRing").count(), 0);
            } else {
              assert.equal(await graph.count(), 0);
              assert.match(await hub.locator(".scmQuote").innerText(), /هنوز نرخی تعیین نشده/);
              assert.match(await share.innerText(), /هنوز استخراجی ثبت نشده/);
              assert.equal(await share.locator(".scmRing").count(), 0);
            }
          }
          const theme = page.getByRole("button", { name: "پوستهٔ تیره" });
          await theme.click();
          await shot("dark");
          assert.equal(mutations, 0);
          assert.deepEqual(errors, []);
          assert.deepEqual(unknown, []);
          results.push({ mode, name, width, mutations, errors, unknown });
          continue;
        }
        await hub
          .getByRole("button", { name: "تراکنش‌ها", exact: true })
          .click();
        assert.equal(
          await hub.locator(".finOrder").count(),
          mode === "empty" ? 0 : 3,
        );
        await shot("ledger");
        const search = hub.getByRole("searchbox", {
          name: "جست‌وجو در سوابق مالی",
        });
        if (check) {
          assert.equal(
            await search.getAttribute("placeholder"),
            "نام دانش‌آموز یا طرح",
          );
          assert.equal(
            await search.evaluate(
              (el: HTMLElement) => getComputedStyle(el).textAlign,
            ),
            "right",
          );
        }
        await search.fill("نام خانوادگی بلند");
        assert.equal(
          await hub.locator(".finOrder").count(),
          mode === "empty" ? 0 : 1,
        );
        await search.fill("");
        await hub.getByRole("button", { name: "فیلترهای تراکنش" }).click();
        const status = hub.getByRole("combobox", { name: "وضعیت تراکنش" });
        await status.selectOption("درخواست تسویه");
        assert.equal(
          await hub.locator(".finOrder").count(),
          mode === "empty" ? 0 : 1,
        );
        await shot("filtered");
        await hub.getByRole("button", { name: "حذف فیلترها" }).click();
        if (mode !== "empty") {
          await hub.locator(".finOrder").first().click();
          const dialog = page.getByRole("dialog");
          await dialog.waitFor();
          assert.match(await dialog.innerText(), /سهم من/);
          assert.match(await dialog.innerText(), /۴۱۰٬۰۰۰/);
          assert.equal(
            await dialog.getByRole("button", { name: "درخواست تسویه" }).count(),
            1,
          );
          await shot("receipt");
          await page.keyboard.press("Escape");
          await dialog.waitFor({ state: "hidden" });
        }
        await hub
          .getByRole("button", { name: "تسویه‌ها", exact: true })
          .click();
        if (mode === "wallet") {
          await hub.getByRole("region", { name: "تسویهٔ سمپا کوین" }).waitFor();
          const amountInput = hub.getByRole("textbox", { name: "تعداد سمپا کوین برای تبدیل به تومان" });
          if (check) assert.equal(await amountInput.evaluate((el: HTMLElement) => getComputedStyle(el, "::placeholder").textAlign), "right");
          await hub.getByRole("button", { name: "همه", exact: true }).click();
          assert.equal(
            await hub.getByRole("button", { name: "بررسی تسویه" }).isDisabled(),
            true,
          );
          assert.match(await hub.innerText(), /هنوز قیمتی تعیین نشده/);
          await shot("scm");
          await hub
            .getByRole("button", { name: "سهم اشتراک", exact: true })
            .click();
          assert.equal(await hub.locator(".finOrder").count(), 3);
          await hub.getByRole("button", { name: "ابزارها" }).click();
          await page.getByRole("dialog").waitFor();
          await shot("tools");
          await page
            .getByRole("dialog")
            .getByRole("button", { name: "گزارش دوره", exact: true })
            .click();
          await hub
            .getByRole("heading", { name: "گزارش دوره", exact: true })
            .waitFor();
          await shot("report");
          for (const [tool, label] of [
            ["فعالیت‌ها", "activity"],
            ["نرخ‌نامه", "rates"],
            ["صورت‌حساب", "statement"],
            ["هزینه‌ها", "costs"],
            ["کیف پول", "wallet"],
            ["خزانه", "vault"],
          ]) {
            await hub.getByRole("button", { name: "ابزارها" }).click();
            const toolDialog = page.getByRole("dialog");
            await toolDialog.waitFor();
            await toolDialog.getByRole("button", { name: tool, exact: true }).click();
            await hub.getByRole("heading", { name: tool, exact: true }).waitFor();
            if (tool === "نرخ‌نامه") {
              const rate = hub.getByRole("textbox", { name: "جست‌وجوی نرخ" });
              assert.equal(await rate.getAttribute("placeholder"), "نام یا کد فعالیت");
              if (check) assert.equal(await rate.evaluate((el: HTMLElement) => getComputedStyle(el).textAlign), "right");
              await rate.fill("نشانی که وجود ندارد");
              assert.equal(await hub.locator(".ecoLine").count(), 0);
              await rate.fill("");
              assert.equal(await hub.locator(".ecoLine").count(), 1);
            }
            await shot(label);
          }
        }
        await hub.getByRole("button", { name: "خلاصه", exact: true }).click();
        const theme = page.getByRole("button", { name: "پوستهٔ تیره" });
        if (await theme.count()) {
          await theme.click();
          await shot("dark");
        } else throw Error("Dark theme toggle missing");
        assert.equal(mutations, 0);
        assert.deepEqual(errors, []);
        assert.deepEqual(unknown, []);
        results.push({ mode, name, width, mutations, errors, unknown });
      } catch (e) {
        results.push({
          mode,
          name,
          error: String(e),
          errors,
          unknown,
          mutations,
        });
        throw e;
      } finally {
        await context.close();
      }
    }
  }
} finally {
  await browser.close();
  await writeFile(
    resolve(out, "evidence.json"),
    JSON.stringify(results, null, 2),
  );
}
console.log("Coach finance synthetic UI fixture:", JSON.stringify(results));
