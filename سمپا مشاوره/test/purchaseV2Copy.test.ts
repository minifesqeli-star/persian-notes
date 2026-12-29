import test from "node:test";
import assert from "node:assert/strict";
import { purchaseV2Copy } from "../seo/purchaseV2Copy.mjs";

test("purchase-first presentation describes payment, profile and assignment as distinct events", () => {
  assert.match(purchaseV2Copy.faq[1], /بعد از تأیید پرداخت، پروندهٔ تحصیلی را تکمیل کن/);
  assert.match(purchaseV2Copy.faq[1], /دورهٔ ۳۰روزه از تخصیص معتبر مشاور/);
  assert.match(purchaseV2Copy.checkout.paidProfile, /اعتبار ۳۰روزه هنوز آغاز نشده/);
  assert.match(purchaseV2Copy.checkout.paidUnassigned, /دورهٔ مشاوره هنوز آغاز نشده/);
  assert.match(purchaseV2Copy.checkout.pending, /نتیجه پرداخت از زیبال بررسی می‌شود/);
  assert.match(purchaseV2Copy.checkout.pending, /امکان خرید دوباره باز می‌شود/);
  assert.match(purchaseV2Copy.checkout.activated, /تاریخ شروع و پایان/);
});
test("purchase-first presentation preserves consumer rights without implying completed refunds", () => {
  assert.match(purchaseV2Copy.checkout.noAssignment, /درخواست بازپرداخت کامل/);
  assert.match(purchaseV2Copy.checkout.refundRequested, /وجه مسترد شده محسوب نمی‌شود/);
  assert.match(purchaseV2Copy.checkout.guardian, /به‌صورت جداگانه/);
  assert.match(purchaseV2Copy.checkout.guardian, /صرف پذیرش شرایط از سوی دانش‌آموز کافی نیست/);
  const terms = purchaseV2Copy.terms.sections.flat().join("\n");
  assert.match(terms, /متن کامل|شرایط خرید پیش از پرداخت/);
  assert.match(terms, /حداقل هفت روز کاری/);
  assert.match(terms, /مبلغ واقعی پرداختی/);
  assert.match(terms, /تمدید خودکار وجود ندارد/);
  assert.match(terms, /حق مراجعه به مراجع صالح محفوظ است/);
  assert.doesNotMatch(terms, /تأیید نهایی حقوقی|مجوز قانونی صادر شده|پرداخت موجب آغاز دوره/);
});
