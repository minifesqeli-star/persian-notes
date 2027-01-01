import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { HomeOverview } from "../src/HomeOverview";
import { Landing } from "../src/Landing";
import PublicDetails from "../src/PublicDetails";
import {
  legacyTarget,
  publicPage,
  sectionKeys,
  type PublicPage,
} from "../src/publicRoutes";
import { plans } from "../src/publicContent";

function render(page: PublicPage = "home") {
  return renderToStaticMarkup(
    React.createElement(Landing, { page, Details: PublicDetails }),
  );
}

test("homepage gives returning users a direct login path and newcomers a plans link", () => {
  const html = render();
  const header =
    html.match(/<header id="site-header"[\s\S]*?<\/header>/)?.[0] ?? "";
  assert.match(header, /href="\/app\/login\/">ورود به پنل<\/a>/);
  assert.match(header, /href="\/plans\.html">طرح‌ها<\/a>/);
});

test("the public introduction has responsive artwork and a direct path to coaching and pricing", () => {
  const home = render();
  const intro =
    home.match(/<section class="sp-intro"[\s\S]*?<\/section>/)?.[0] ?? "";
  assert.match(intro, /<h1 id="study-title">/);
  for (const width of [560, 980, 1484]) {
    assert.ok(intro.includes(`/study-hero-titles-${width}.webp ${width}w`));
  }
  assert.match(intro, /width="980" height="700"/);
  assert.doesNotMatch(intro, /loading="lazy"|<video|<iframe/);
  for (const id of ["week-heading", "plans"]) {
    assert.ok(intro.includes('href="#' + id + '"'));
    assert.ok(home.indexOf('id="' + id + '"') > home.indexOf(intro));
  }
  assert.ok(
    home.indexOf('id="plans-heading"') < home.indexOf('class="sp-plans"'),
  );
  for (const page of sectionKeys)
    assert.doesNotMatch(render(page), /study-hero-/);
});

test("the public footer keeps guidance, policies and verification accessible", () => {
  for (const page of ["home", ...sectionKeys] as const) {
    const html = render(page);
    const footer = html.match(/<footer class="sp-footer">[\s\S]*?<\/footer>/)?.[0] ?? "";
    assert.match(html, /id="page-top"/);
    assert.equal((footer.match(/<nav /g) ?? []).length, 2);
    for (const path of [
      "/features.html#how", "/plans.html", "/consulting.html",
      "/about.html", "/terms.html", "/privacy.html", "https://sampanote.ir", "#page-top",
      "https://www.instagram.com/sampastudy/", "https://t.me/sampastudy", "https://ble.ir/sampastudy",
    ]) {
      assert.ok(footer.includes('href="' + path + '"'), page + " " + path);
    }
    assert.match(footer, /href="https:\/\/trustseal\.enamad\.ir\/\?id=9400097/);
    assert.match(footer, /<small>ارتباط با ما<\/small>/);
    for (const [icon, label] of [["instagram","اینستاگرام"], ["telegram","تلگرام"], ["bale","بله"]]) {
      assert.ok(footer.includes('aria-label="' + label + '"'));
      assert.ok(footer.includes('href="/social.svg#' + icon + '"'));
    }
    assert.match(footer, /استعلام نشان اعتماد/);
    assert.match(footer, /بازگشت به بالا/);
  }
});

test("home presents the service and three plans. The tools and directory have their own links", () => {
  const html = render();
  assert.match(html, /مشاوره و برنامه‌ریزی/);
  assert.match(
    html,
    /مشاور اختصاصی.*برنامهٔ هفتگی.*پیگیری روزانه و تحلیل آزمون/,
  );
  assert.equal((html.match(/<article /g) ?? []).length, 3);
  assert.equal((html.match(/aria-expanded="true"/g) ?? []).length, 1);
  for (const plan of plans) {
    assert.ok(html.includes(plan.name));
    for (const benefit of plan.highlights) assert.ok(html.includes(benefit));
  }
  for (const path of [...sectionKeys, "guides", "plans"])
    assert.ok(html.includes('href="/' + path + '.html"'));
  assert.doesNotMatch(
    html,
    /sp-desk-stage|sp-bento-card|sp-showcase-frame|sp-faq-item|sp-coach-grid|همراه تا روز کنکور/,
  );
});

test("home explains a week, getting started and common concerns after the plans", () => {
  const html = render();
  const start = html.indexOf('class="sp-week-guide"');
  assert.ok(start > html.indexOf('class="sp-compare"'));
  const overview = html.slice(start, html.indexOf("</main>"));
  for (const phrase of [
    "تماس و برنامهٔ هفتگی",
    "مسیر روز",
    "بررسی نتیجهٔ آزمون",
    "دهم تا دوازدهم",
    "تمدید خودکار نیست",
  ]) {
    assert.ok(overview.includes(phrase), phrase);
  }
  for (const path of [
    "features.html",
    "coaches.html",
    "faq.html",
    "study-plan.html",
    "terms.html",
    "about.html#direct-support",
  ]) {
    assert.ok(overview.includes('href="/' + path + '"'), path);
  }
  assert.equal((overview.match(/<details>/g) ?? []).length, 3);
  assert.match(overview, /href="#plans"/);
  assert.doesNotMatch(overview, /<iframe|<video|role="tablist"|<form/);
  for (const section of sectionKeys)
    assert.doesNotMatch(render(section), /class="sp-week-guide"/);
});

test("home only prescribes the checkout order confirmed by the service", () => {
  function steps(purchaseFirst?: boolean) {
    const html = renderToStaticMarkup(
      React.createElement(HomeOverview, { purchaseFirst }),
    );
    return html.match(/<ol>(.*?)<\/ol>/)?.[1] ?? "";
  }
  assert.match(
    steps(true),
    /انتخاب کن.*پس از تأیید پرداخت.*مشاورت را انتخاب کن/,
  );
  assert.match(
    steps(false),
    /پرونده‌ات را تکمیل کن.*درخواست مشاوره بده.*بعد از تعیین مشاور.*پرداخت کن/,
  );
  assert.match(steps(), /مراحل پنل را دنبال کن/);
  assert.doesNotMatch(steps(), /پس از تأیید پرداخت|بعد از تعیین مشاور، مبلغ/);
});

test("sample panel distinguishes example data from live student records and dates", () => {
  const html = render("student-panel");
  assert.match(html, /داده‌های نمونه/);
  assert.match(html, /آشنایی تعاملی با پنل دانش‌آموز/);
  assert.match(html, /روز منتخب/);
  assert.doesNotMatch(html, /aria-current="date"/);
  assert.doesNotMatch(html, /نمونهٔ زنده|برنامهٔ هفتهٔ جاری/);
  assert.match(
    html,
    /اعداد و تاریخ‌ها نمونه‌اند و به پروندهٔ واقعی دانش‌آموزان تعلق ندارند/,
  );
});

test("features retain capacity and active period limitations", () => {
  const html = render("features");
  assert.match(html, /پذیرش بر اساس ظرفیت رشته/);
  assert.match(html, /در دورهٔ فعال پس از تخصیص/);
  assert.doesNotMatch(html, /همراه تا روز کنکور/);
});

test("all dedicated pages render independently and link to plans", () => {
  for (const key of sectionKeys) {
    const html = render(key);
    assert.equal(publicPage("/" + key + ".html"), key);
    assert.equal((html.match(/<h1[ >]/g) ?? []).length, 1);
    assert.ok(html.includes('href="/#plans"'));
    assert.doesNotMatch(html, /class="sp-plans"/);
  }
  assert.match(render("coaches"), /مشاوران تحصیلی سمپا/);
  assert.match(render("faq"), /شروع مشاوره و هزینه‌ها/);
});

test("old bookmarks retain query parameters without intercepting login or plan links", () => {
  for (const [hash, path] of Object.entries({
    services: "features",
    preview: "student-panel",
    read: "guides",
    coaches: "coaches",
    faq: "faq",
  }))
    assert.equal(
      legacyTarget("#" + hash, "?ref=123"),
      "/" + path + ".html?ref=123",
    );
  assert.equal(legacyTarget("#how", "?ref=123"), "/features.html?ref=123#how");
  for (const hash of ["#/login", "#/signup", "#plans", "#unknown"])
    assert.equal(legacyTarget(hash, ""), undefined);
});
