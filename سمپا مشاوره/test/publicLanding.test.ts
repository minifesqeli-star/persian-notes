import { test } from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Landing } from "../src/Landing";

test("homepage gives returning users a direct login path and newcomers a plans link", () => {
  const html = renderToStaticMarkup(React.createElement(Landing));
  const header = html.match(/<header id="site-header"[\s\S]*?<\/header>/)?.[0] ?? "";
  assert.match(header, /href="#\/login">ورود به پنل<\/a>/);
  assert.match(header, /href="#plans">مشاهدهٔ طرح‌ها<\/a>/);
});

test("homepage distinguishes example data from live student records and dates", () => {
  const html = renderToStaticMarkup(React.createElement(Landing));
  assert.match(html, /داده‌های نمونه/);
  assert.match(html, /آشنایی تعاملی با پنل دانش‌آموز/);
  assert.match(html, /روز منتخب/);
  assert.doesNotMatch(html, /aria-current="date"/);
  assert.doesNotMatch(html, /نمونهٔ زنده|برنامهٔ هفتهٔ جاری/);
  assert.match(html, /اعداد و تاریخ‌ها نمونه‌اند و به پروندهٔ واقعی دانش‌آموزان تعلق ندارند/);
});

test("hero explains the human service and metrics do not promise service beyond the active period",()=>{
  const html=renderToStaticMarkup(React.createElement(Landing));
  assert.match(html,/برنامه‌ریزی هفتگی، پیگیری روزانه و تحلیل آزمون با مشاور انسانی/);
  assert.match(html,/مقایسه طرح‌های مشاوره/);
  assert.match(html,/پذیرش بر اساس ظرفیت رشته/);
  assert.match(html,/در دورهٔ فعال پس از تخصیص/);
  assert.doesNotMatch(html,/همراه تا روز کنکور/);
});
