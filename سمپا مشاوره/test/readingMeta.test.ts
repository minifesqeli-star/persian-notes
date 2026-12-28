import test from "node:test";
import assert from "node:assert/strict";
import {readingEditorial,readingContents,legalVersionNotice} from "../seo/readingMeta.mjs";
test("editorial metadata distinguishes unknown review date from draft timestamp",()=>{
  const existing=readingEditorial({type:"Article"});
  assert.doesNotMatch(existing,/تاریخ آخرین بازبینی: ثبت نشده|نویسنده و بازبین نام‌برده: ثبت نشده/);
  assert.match(readingEditorial({type:"Article",indexable:false}),/تاریخ آخرین بازبینی: ثبت نشده/);
  assert.doesNotMatch(existing,/<time/);
  assert.match(readingEditorial({type:"Article",draftedAt:"2026-12-25",indexable:false,sources:[{}]}),/<time datetime="2026-12-25">/);
  assert.equal(readingEditorial({type:"WebPage"}),"");
});
test("contents anchors preserve original heading and body text; legal notice never claims approval",()=>{
  const source="<p>متن کامل</p><h2>عنوان یک</h2><p>شرایط اصلی</p>";
  const result=readingContents(source);
  assert.equal(result.body.replace(' id="reading-section-1"',''),source);
  assert.match(result.contents,/href="#reading-section-1"/);
  assert.match(legalVersionNotice("terms"),/مبلغ و شرایط دقیق هر سفارش قبل از پرداخت در پنل نمایش داده می‌شود/);
  assert.doesNotMatch(legalVersionNotice("terms"),/تأیید نشده|تأیید شده است|متن پیشنهادی|تصویب حقوقی|منتشر نشده/);
  assert.equal(legalVersionNotice("about"),"");
});

test("public compact metadata shows publisher and honest source status; draft metadata remains explicit",()=>{
  const existing=readingEditorial({type:"Article"});
  assert.match(existing,/ناشر: سمپا مشاوره/);
  assert.doesNotMatch(existing,/نویسنده و بازبین نام‌برده: ثبت نشده‌اند/);
  assert.match(readingEditorial({type:"Article",indexable:false}),/نویسنده و بازبین نام‌برده: ثبت نشده‌اند/);
  assert.match(existing,/در این راهنما منبع مستقلی ذکر نشده است/);
  assert.match(existing,/reading-editorial-meta/);
  const collapsed=readingContents("<h2>عنوان</h2><p>متن</p>","فهرست مطالب");
  assert.match(collapsed.contents,/<details[^>]*>/);
  assert.doesNotMatch(collapsed.contents,/<details[^>]*\sopen(?:\s|>)/);
  assert.match(collapsed.contents,/<summary>فهرست مطالب<\/summary>/);
  assert.match(legalVersionNotice("privacy"),/نحوهٔ فعلی استفاده از اطلاعات/);
  assert.doesNotMatch(legalVersionNotice("privacy"),/پیش‌نویس|تأیید نشده|تصویب حقوقی/);
  assert.match(legalVersionNotice("terms"),/مبلغ و شرایط دقیق هر سفارش قبل از پرداخت در پنل نمایش داده می‌شود/);
  assert.doesNotMatch(legalVersionNotice("terms"),/تأیید نشده|تأیید شده است|متن پیشنهادی|تصویب حقوقی|منتشر نشده/);
});
