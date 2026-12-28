import { createRequire } from "node:module";
import { once } from "node:events";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import type { Express } from "express";
import { db } from "../api/db";

// Called exclusively with the disposable Mongo replica owned by finance2.integration.test.ts.
export async function financeBrowser(
  app: Express,
  admin: string,
  coach: string,
  member: string,
) {
  if (process.env.NODE_ENV !== "test") throw Error("test only");
  const { chromium } = createRequire(import.meta.url)("playwright");
  await db("coaches").insertOne({
    uid: member,
    name: "مشاور نمونه",
    email: "advisor@example.org",
    capacity: 4,
    active: true,
    bio: "مشاوره",
  });
  const browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
  });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  assert(address && typeof address !== "string");
  const origin = "http://127.0.0.1:" + address.port;
  await mkdir("build/finance2", { recursive: true });
  try {
    for (const [role, auth] of [
      ["admin", admin],
      ["coach", coach],
    ])
      for (const width of [390, 320, 820, 1366]) {
        const page = await browser.newPage({
          viewport: { width, height: width > 400 ? 940 : 810 },
          hasTouch: width < 1000,
          reducedMotion: "reduce",
          serviceWorkers: "block",
        });
        page.setDefaultTimeout(10500);
        const errors: string[] = [];
        page.on("pageerror", (e: Error) => errors.push(e.message));
        await page.route("**/*", (route: any) =>
          route
            .request()
            .url()
            .startsWith(origin + "/")
            ? route.continue()
            : route.abort(),
        );
        await page.addInitScript(
          (token: string) =>
            sessionStorage.setItem("sampa.consult.token", token),
          auth.slice(7),
        );
        try {
          await page.goto(origin + "/#/panel");
          const isCoach = role === "coach";
          await page
            .locator(
              isCoach
                ? ".mobile-tabs:visible,.body aside:visible"
                : ".adminTabs",
            )
            .getByRole("button", { name: "امور مالی", exact: true })
            .first()
            .click();
          await page.locator(".f2hero").waitFor();
          await page.evaluate(() => document.fonts.ready);
          const nav = page.locator(".f2layout>nav button");
          const labels = await nav.allTextContents();
          assert(labels.length >= (isCoach ? 5 : 14));
          assert.equal(labels.includes("مالیات"), !isCoach);
          for (const [i, name] of labels.entries()) {
            console.log("Checking", role, width, name);
            await nav.nth(i).click();
            const body = page.locator(".f2body");
            await body.waitFor();
            assert.equal(
              await page.evaluate(
                () => document.documentElement.scrollWidth > innerWidth + 1,
              ),
              false,
              role + " " + width + " " + name,
            );
            assert.equal(
              await body.evaluate(
                (e: HTMLElement) => e.scrollWidth > e.clientWidth + 2,
              ),
              false,
              "body " + width + " " + name,
            );
            if (i === 0 || name === "صورت‌حساب‌ها" || name === "مالیات")
              await page.screenshot({
                path: "build/finance2/" + role + "-" + width + "-" + i + ".png",
                animations: "disabled",
                fullPage: true,
              });
            if (name === "مالیات") {
              await body.getByText("شبیه‌سازی مالیات", { exact: true }).click();
              const form = page.locator(".f2form");
              assert(await form.isVisible());
              assert.equal(
                await form.evaluate(
                  (e: HTMLElement) => e.scrollWidth > e.clientWidth + 2,
                ),
                false,
              );
              for (const [key, n] of Object.entries({
                list: "2490000",
                base: "2490000",
                sales: "49800000",
                cost: "0",
                compensation: "0",
              })) {
                await form.locator('input[name="' + key + '"]').fill(n);
              }
              await form.locator('button[type="submit"]').click();
              const estimate = form.locator('[role="status"]');
              await estimate.waitFor();
              assert.match(await estimate.innerText(), /۲۲۶٬۳۶۴/);
              await page.keyboard.press("Escape");
            }
            if (name === "صورت‌حساب‌ها") {
              const download = page.waitForEvent("download");
              await body
                .getByText("صورت‌حساب PDF", { exact: true })
                .first()
                .click();
              assert.match((await download).suggestedFilename(), /\.pdf$/);
            }
            if (name === "خروجی حسابداری") {
              const download = page.waitForEvent("download");
              await body.getByText("CSV", { exact: true }).click();
              assert.match((await download).suggestedFilename(), /\.csv$/);
            }
          }
          assert.deepEqual(errors, []);
          console.log("PASS Finance 2.0", role, width, labels.length);
        } catch (e) {
          console.log(
            (await page.locator("body").innerText()).slice(0, 480),
            errors,
          );
          await page.screenshot({ path: "build/finance2/error.png" });
          throw e;
        } finally {
          await page.close();
        }
      }
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}
