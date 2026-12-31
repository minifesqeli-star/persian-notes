import { test } from "node:test";
import assert from "node:assert/strict";
import { supportContactBlock, configuredSupportContact } from "../seo/support.mjs";
test("an unconfigured support contact is honest and does not invent a ticket or address", () => {
  const content = supportContactBlock(undefined);
  assert.match(content, /ایمیل پشتیبانی در حال حاضر در دسترس نیست/);
  assert.match(content, /درخواستت رو از بخش پرونده ثبت کن/);
  assert.doesNotMatch(content, /mailto:|<form/);
});
test("an explicitly configured business email is linked without collecting student data", () => {
  const content = supportContactBlock("support@example.test");
  assert.match(content, /href="mailto:support@example.test"/);
  assert.doesNotMatch(content, /<form|\?subject|\?body/);
});
test("invalid contact values fail the build instead of becoming a live link", () => {
  for (const bad of ['support@example.test?body=hidden', 'support@example.test\nother@example.test', 'not-an-email', 'x"@example.test'])
    assert.throws(() => supportContactBlock(bad));
});


test("the owner-confirmed public contact is the default; an explicit blank disables it", () => {
  const publicBlock=configuredSupportContact(undefined);
  assert.match(publicBlock, /href="mailto:sampaforstudy@gmail.com"/);
  assert.match(publicBlock, /رمز عبور، کد تأیید، اطلاعات کارت و مدارک هویتی رو نفرست/);
  assert.doesNotMatch(publicBlock, /پیش‌نویس|نهایی نشده|هنوز در سایت اعلام نشده/);
  assert.doesNotMatch(configuredSupportContact(""), /mailto:/);
});
