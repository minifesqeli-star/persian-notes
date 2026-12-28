import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { CheckoutModal } from "../src/CheckoutModal";
import { previewPublicPlan } from "../src/publicPlanPreview";
import type { PublicOffer } from "../src/publicOfferState";

const offers: PublicOffer[] = [
  { tier: "base", amount: 1990000, days: 30, firstMonth: 1190000 },
  { tier: "smart", amount: 2490000, days: 30, firstMonth: null },
];

test("public preview uses the advertised introductory and renewal prices", () => {
  assert.deepEqual(previewPublicPlan(offers, "base"), {
    tier: "base", days: 30, advertisedAmount: 1190000,
    introductory: true, renewalAmount: 1990000,
  });
  assert.deepEqual(previewPublicPlan(offers, "smart"), {
    tier: "smart", days: 30, advertisedAmount: 2490000,
    introductory: false, renewalAmount: 2490000,
  });
  assert.equal(previewPublicPlan(offers, "all"), null);
});

test("public plan modal builds an informative, no-data account entry screen", () => {
  const html = renderToStaticMarkup(createElement(CheckoutModal, {
    initialTier: "base", offers, onClose() {}, onContinue() {},
  }));
  assert.match(html, /<dialog\b[^>]*aria-modal="true"/);
  assert.match(html, /aria-labelledby="sp-co-title"/);
  assert.match(html, /aria-describedby="sp-co-note"/);
  assert.match(html, /بررسی طرح پیش از ثبت‌نام/);
  assert.match(html, /id="sp-co-note"/);
  assert.match(html, /حساب‌های واجد شرایط/);
  assert.doesNotMatch(html, /sp-co-preview-info|اینجا هیچ سفارشی|پس از تکمیل پرونده و تخصیص مشاور/);
  assert.match(html, /ساخت حساب و ادامه/);
  assert.match(html, /حساب دارم؛ وارد شو/);
  assert.match(html, /شرایط استفاده و پرداخت/);
  assert.match(html, /حریم خصوصی/);
  assert.match(html, /نامعتبر|تعرفهٔ فعال ندارد/);
  assert.doesNotMatch(html, /<form\b|<input\b|<select\b|شبیه‌سازی|کد سفارش|کد پیگیری|پرداخت موفق/);
});

test("a plan without an active price cannot be selected for account continuation", () => {
  const html = renderToStaticMarkup(createElement(CheckoutModal, {
    initialTier: "all", offers, onClose() {}, onContinue() {},
  }));
  assert.match(html, /برای این طرح تعرفهٔ فعالی در دسترس نیست/);
  assert.match(html, /disabled=""[^>]*>ساخت حساب و ادامه/);
  assert.match(html, /disabled=""[^>]*>حساب دارم؛ وارد شو/);
});
