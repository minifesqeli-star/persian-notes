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
  out = resolve(process.env.COACH_FIN_QA_OUT || "build/ux-audit-coach-finance");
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

const widths=[320,360,375,390,414,430,768,820,1024,1280,1366,1440,1920,2560];
const viewport=(w:number)=>({width:w,height:w<768?844:w<=1024?1024:900});
const sampled=(w:number,dark:boolean)=>[320,390,820,1366].includes(w)&&(!dark||[390,1366].includes(w));
const inspect=async(page:any,scope:string)=>page.evaluate(`(function(){const root=document.querySelector(${JSON.stringify(scope)});if(!root)throw new Error("scope not found "+${JSON.stringify(scope)});const round=n=>Math.round(n*10)/10;const get=e=>{const s=getComputedStyle(e),r=e.getBoundingClientRect();return {tag:e.tagName,cls:typeof e.className==="string"?e.className:"",text:(e.innerText||e.getAttribute("aria-label")||e.getAttribute("placeholder")||"").replace(/\\s+/g," ").trim().slice(0,150),name:e.getAttribute("aria-label"),x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height),font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,fg:s.color,bg:s.backgroundColor,pad:s.padding,gap:s.gap,radius:s.borderRadius,scroll:e.scrollWidth,client:e.clientWidth,transition:s.transitionDuration,outline:s.outlineStyle};};const data=[...root.querySelectorAll("button,a,input,select,textarea,summary,small,label,h1,h2,h3,h4,[role=img],[role=status],.record,.chip,.scmEntry,.saieAdminReviewHead,dt,dd,pre,.scmYAxis,.scmAxis")].filter(e=>{let r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none"&&(!e.closest("details:not([open])")||e.matches("summary")||e.closest("summary"));}).map(get);return {viewport:{width:innerWidth,height:innerHeight},root:get(root),docWidth:document.documentElement.scrollWidth,docHeight:document.documentElement.scrollHeight,visibleCount:data.length,targets:data.filter(x=>["BUTTON","A","INPUT","SELECT","TEXTAREA","SUMMARY"].includes(x.tag)&&(x.w<44||x.h<44)),small:data.filter(x=>parseFloat(x.font)<12),overflow:data.filter(x=>x.scroll>x.client+2&&x.client>0),elements:data.slice(0,170)};})()`);
async function capture(page:any,scope:string,state:string,w:number,dark:boolean,results:any[]){await page.waitForTimeout(70);await page.evaluate(()=>window.scrollTo(0,0));let m=await inspect(page,scope);results.push({state,width:w,dark,...m});await compareEach(page,state,w,dark);if([390,1366].includes(w)&&!dark&&["admin-overview","admin-students","admin-coaches","admin-finance","admin-resources","priced-coach-overview","priced-coach-ledger","wallet-coach-settlement","wallet-coach-wallet","wallet-coach-vault","wallet-coach-tools"].includes(state)){await page.screenshot({path:resolve(out,state+"-"+w+"-baseline.png"),fullPage:true,animations:"disabled"});}}
const proposals=[{"id":"UX-300","page":"مدیریت — نمای کلی","state":"admin-overview","component":"ناوبری ۵ بخشی","width":320,"dark":false,"target":".adminTabs","selector":".adminTabs button","description":"برچسب‌های ناوبری در عرض کوچک بیش از حد ریز می‌شوند؛ اندازه و شکست متن در کنار اهداف لمسی حفظ شود.","reason":"برای خوانایی فارسی و جلوگیری از رقابت دو برچسب طولانی، حداقل پیشنهادی ۱۲ پیکسل با امکان شکست طبیعی واژه؛ الزام WCAG برای اندازه فونت ثابت نیست.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html","priority":"P2","complexity":"کم","risk":"کم؛ بررسی ردیف ناوبری و ارتفاع ثابت","files":["src/admin.css"],"dependencies":[],"css":"@media(max-width:760px){.admin .adminTabs button{font-size:12px;line-height:1.5;white-space:normal;min-height:58px;overflow-wrap:normal;padding:5px 2px}}","status":"Pending Owner Approval"},{"id":"UX-301","page":"مدیریت — نمای کلی","state":"admin-overview","component":"واحد تومان در شاخص مالی","width":390,"dark":false,"target":".adminOverviewMetrics","selector":".adminOverviewMetrics .panel b small","description":"واحد مالی نسبت به مبلغ کوچک است و در نگاه سریع کم‌رنگ ادراک می‌شود؛ خوانایی واحد بدون بزرگ‌کردن همه کارت‌ها.","reason":"مبلغ و واحد رابطه معنایی دارند؛ افزایش اندازه واحد به ۱۲px و line-height 1.55، همراه با اندازه عدد ثابت.","reference":"https://www.nngroup.com/articles/visual-hierarchy-ux-definition/","priority":"P3","complexity":"کم","risk":"کم؛ بررسی شکستن خطوط مبلغ","files":["src/admin.css"],"dependencies":[],"css":"@media(max-width:760px){.admin .adminOverviewMetrics .panel b small{font-size:12px;line-height:1.55;white-space:nowrap}}","status":"Pending Owner Approval"},{"id":"UX-302","page":"مدیریت — دانش‌آموزان","state":"admin-student-filter","component":"چهار فیلتر چرخه عضویت","width":320,"dark":false,"target":".adminQuickRoster","selector":".adminQuickRoster button","description":"فیلترهای سریع در ۳۲۰ پیکسل متن فشرده دارند و nowrap مانع شکست مناسب عبارت «منتظر مشاور» است.","reason":"چهار دسته اصلی باقی بمانند؛ متن ۱۲ پیکسل و شکست طبیعی حداکثر دو خط، ارتفاع ردیف هماهنگ.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/reflow.html","priority":"P2","complexity":"کم","risk":"کم؛ افزایش ارتفاع ناچیز","files":["src/admin.css"],"dependencies":[],"css":"@media(max-width:760px){.admin .adminQuickRoster button{white-space:normal;font-size:12px;line-height:1.5;min-height:56px;align-content:center}}","status":"Pending Owner Approval"},{"id":"UX-303","page":"مدیریت — دانش‌آموزان","state":"admin-student-filter","component":"نشان وضعیت واقعی عضویت","width":390,"dark":true,"target":".adminStudents .adminStudentRecord","selector":".adminStudentStatus","description":"نشان عضویت در موبایل اهمیت عملی بالایی دارد؛ متن وضعیت کوتاه موجود ریز است.","reason":"اندازه ۱۲.۸px، شکستن طبیعی، بدون تغییر معنای وضعیت پرداخت/تخصیص؛ پالتی که قبلاً برای وضعیت استفاده می‌شود حفظ می‌گردد.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html","priority":"P2","complexity":"کم","risk":"کم؛ امکان افزایش ارتفاع یک ردیف","files":["src/admin.css"],"dependencies":[],"css":"@media(max-width:760px){.admin .adminStudentRecord .adminStudentStatus{font-size:12.8px;white-space:normal;line-height:1.5}}","status":"Pending Owner Approval"},{"id":"UX-304","page":"مدیریت — مشاوران","state":"admin-coach-performance","component":"عنوان شاخص عملکرد مشاور","width":390,"dark":false,"target":".adminCoachPerformance","selector":".adminCoachPerformanceRow dt","description":"عنوان برنامه/پاسخ اولیه/رضایت در گزارش عملکرد کوچکتر از متن عادی است، خوانایی برای مقایسه سه ستون کاهش می‌یابد.","reason":"برچسب ۱۲.۸px با line-height 1.55 و فاصله معنایی موجود؛ داده نامعلوم همچنان «—» یا «بدون رأی» نه صفر.","reference":"https://www.carbondesignsystem.com/building-blocks/core/components/data-table/guidelines","priority":"P2","complexity":"کم","risk":"کم؛ حفظ سه ستون و منع حدس شاخص","files":["src/admin.css"],"dependencies":[],"css":".admin .adminCoachPerformanceRow dt,.admin .adminCoachPerformanceRow small{font-size:12.8px;line-height:1.55}","status":"Pending Owner Approval"},{"id":"UX-305","page":"مدیریت — بررسی خرید V2","state":"admin-purchase-review","component":"فیلترهای سفارش","width":390,"dark":false,"target":".apr-orders","selector":".apr-orders button","description":"فیلتر منتخب تغییر ضخامت حاشیه دارد و هنگام تغییر انتخاب می‌تواند حرکت جزئی در چیدمان داخلی ایجاد کند.","reason":"حاشیه ثابت ۲px برای همه دکمه‌ها و همان رنگ بنفش منتخب؛ انتخاب از متن/ARIA موجود نیز مشخص است، عملیات مالی بدون تغییر.","reference":"https://www.w3.org/WAI/ARIA/apg/patterns/button/","priority":"P3","complexity":"کم","risk":"کم؛ کنترل کنتراست وضعیت منتخب و غیرمنتخب","files":["src/adminPurchaseReview.css"],"dependencies":[],"css":".adminPurchaseReview .apr-orders button{border:2px solid var(--line,#d5c7dc);box-sizing:border-box}.adminPurchaseReview .apr-orders button[aria-pressed=true]{border-color:#8e2c72}","status":"Pending Owner Approval"},{"id":"UX-306","page":"مدیریت — منابع و آزمون‌ها","state":"admin-saie-review","component":"سربرگ ورود نسخه و پیش‌نمایش پایگاه دانش","width":390,"dark":false,"target":".saieAdminImport","selector":".saieAdminImport > summary,.saieAdminReview details > summary","description":"سربرگ‌های «ورود نسخهٔ جدید» و «محتوای معتبرسنجی‌شدهٔ نسخه» در ۳۹۰px ارتفاع ۴۲ پیکسل دارند. نشانه باز/بسته موجود و صحیح است؛ اندازه هدف لمسی می‌تواند کمی راحت‌تر باشد.","reason":"ارتفاع ۴۸px هماهنگ با سربرگ اصلی SAIE. حفظ native details، نشان باز/بسته، وضعیت فعال و بازبینی مستقل؛ هیچ عملکردی تغییر نکند.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html","priority":"P3","complexity":"کم","risk":"کم؛ ۶px افزایش هر سربرگ.","files":["src/saieAdmin.css"],"dependencies":[],"css":".saieAdmin .saieAdminImport>summary,.saieAdmin .saieAdminReview details>summary{min-height:48px;align-items:center}","status":"Pending Owner Approval"},{"id":"UX-307","page":"مدیریت — پایگاه دانش","state":"admin-saie-detail","component":"پیش‌نمایش JSON نسخه","width":390,"dark":true,"target":".saieAdminReview","selector":".saieAdminReview pre","description":"متن JSON بررسی‌شده پیش از تأیید منشأ در ۱۱px نمایش داده می‌شود و خواندن شناسه و کلیدها دشوار است.","reason":"متن کد LTR در ۱۲.۸px، line-height 1.65، همان محدودیت اسکرول؛ محتوای کامل و ترتیب کلیدها دست‌نخورده. تأیید همچنان نیازمند بازبینی مستقل.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html","priority":"P2","complexity":"کم","risk":"کم؛ اسکرول عمودی بیشتر","files":["src/saieAdmin.css"],"dependencies":[],"css":".saieAdminBody pre{font-size:12.8px;line-height:1.65}","status":"Pending Owner Approval"},{"id":"UX-308","page":"مدیریت — منابع و آزمون‌ها","state":"admin-resources","component":"نشان وضعیت انتشار منابع","width":390,"dark":true,"target":".adminLibraryEntry","selector":".adminLibraryState","description":"وضعیت‌های منتشرشده/پیش‌نویس/بایگانی در اندازه ۰.۷۳rem هستند؛ در موبایل خوانایی به‌ویژه در فهرست متراکم کاهش می‌یابد.","reason":"۱۲.۸px و line-height 1.5، حفظ متن وضعیت و رنگ فعلی؛ نشانه وضعیت برای تصمیم قبل از انتشار مهم است.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html","priority":"P2","complexity":"کم","risk":"کم؛ پهنای ۴۰٪ و شکست متن","files":["src/adminLibrary.css"],"dependencies":[],"css":".adminLibraryState{font-size:12.8px!important;line-height:1.5;white-space:normal}","status":"Pending Owner Approval"},{"id":"UX-309","page":"امور مالی مشاور","state":"priced-coach-chart","component":"محور عددی نمودار قیمت SCM","width":320,"dark":false,"target":".scmQuote","selector":".scmYAxis","description":"برچسب محور قیمت واقعی در نمایشگر کوچک تا ۰.۶۶rem می‌رسد؛ خوانایی دامنه قیمت برای نمودار مهم است.","reason":"۱۲px و فاصله خوانا، بدون تغییر داده، مقیاس یا فرمول؛ عرض محور متناسب با ارقام واقعی و نمودار.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/resize-text.html","priority":"P2","complexity":"کم","risk":"کم؛ نمودار نباید از عرض دسترس کم شود","files":["src/scmMarket.css"],"dependencies":[],"css":".finHub:is([data-view='coach'],[data-view='admin']) .scmYAxis{font-size:12px;line-height:1.45;max-width:80px}@container finance (max-width:360px){.finHub:is([data-view='coach'],[data-view='admin']) .scmYAxis{max-width:62px;font-size:12px}}","status":"Pending Owner Approval"},{"id":"UX-310","page":"امور مالی مدیر — خلاصه","state":"admin-finance","component":"نوار ناوبری مالی","width":320,"dark":false,"target":".finTop","selector":".finTop nav button","description":"در ۳۲۰ پیکسل، خلاصه ۳۴، تسویه‌ها ۴۲ و ابزارها ۳۱ پیکسل پهنا دارند (ارتفاع ۴۴). در ۳۹۰ نیز خلاصه ۳۷ و ابزارها ۳۳ هستند؛ اهداف لمسی کوتاه‌تر از اندازه توصیه‌شده‌اند.","reason":"اهداف پیشنهادی ۴۴×۴۴px و برچسب ۱۲.۸px، حفظ یک ردیف در صورت امکان و شکست طبیعی متن؛ بدون حذف تسویه/تراکنش/ابزار. WCAG 2.5.8 حداقل ۲۴px با استثنای فاصله دارد؛ ۴۴ توصیه راحتی است.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html","priority":"P2","complexity":"کم","risk":"متوسط؛ بررسی چیدمان ۳۲۰ و ۳۹۰","files":["src/financeHub.css"],"dependencies":[],"css":"@container finance (max-width:500px){.finHub[data-view='admin'] .finTop{gap:4px;padding-inline:9px}.finHub[data-view='admin'] .finTop nav{display:grid;grid-template-columns:repeat(4,minmax(44px,1fr));gap:3px;flex:1;min-width:0}.desk .finHub[data-view='admin'] .finTop nav button{font-size:12.8px;min-height:44px;min-width:44px;white-space:normal}}","status":"Pending Owner Approval"},{"id":"UX-311","page":"امور مالی مشاور — رسید و سهم اشتراک","state":"priced-coach-receipt","component":"نام دانش‌آموز در سربرگ رسید","width":320,"dark":false,"target":"dialog.planDrawer:has(.finCoachReceipt) .drawerHead","selector":"dialog.planDrawer:has(.finCoachReceipt) .drawerHead small","description":"نام بلند دانش‌آموز در رسید مالی تک‌خطی و دارای ellipsis است؛ در نمونه مصنوعی ۳۲۰px، عرض محتوا ۱۹۹ و فضای قابل نمایش ۱۵۷ پیکسل، ۴۲ پیکسل بیرون از کادر متن است. تشخیص پرونده پیش از اقدام تسویه اهمیت دارد.","reason":"نمایش نام کامل در دو خط طبیعی، بدون تغییر مبلغ، انتخاب پرونده یا اجازه پرداخت. فقط سربرگ رسید مالی مشاور؛ سایر Drawerها دست‌نخورده.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/reflow.html","priority":"P1","complexity":"کم","risk":"کم؛ بررسی بسته شدن رسید و جلوگیری از پوشاندن دکمه","files":["src/FinanceHub.tsx","src/plannerDrawer.css"],"dependencies":[],"css":"dialog.planDrawer:has(.finCoachReceipt) .drawerHead small{white-space:normal;overflow-wrap:anywhere;text-overflow:clip;line-height:1.55}","status":"Pending Owner Approval"},{"id":"UX-312","page":"مدیریت — دانش‌آموزان / درخواست‌های باز","state":"admin-student-filter","component":"هدف لمسی سربرگ درخواست‌های باز","width":390,"dark":false,"target":".admin:has(.adminStudents) > details.panel","selector":".admin:has(.adminStudents) > details.panel > summary","description":"سربرگ درخواست‌های باز در فهرست دانش‌آموزان ۳۸px ارتفاع دارد؛ با وجود عرض کافی، می‌توان تعامل لمسی را راحت‌تر کرد.","reason":"هدف پیشنهادی ۴۴px و همان ساختار native details؛ بدون تغییر حقوق/درخواست یا بستن پرونده. حداقل ۲۴px WCAG رعایت شده؛ این بهبود توصیه راحتی است.","reference":"https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html","priority":"P2","complexity":"کم","risk":"کم؛ فقط فرم درخواست باز","files":["src/Admin.tsx","src/Office.tsx","src/admin.css"],"dependencies":[],"css":".admin:has(.adminStudents) > details.panel > summary{min-height:44px;align-items:center}","status":"Pending Owner Approval"},{"id":"UX-313","page":"مدیریت — دانش‌آموزان","state":"admin-student-filter","component":"راهنمای وضعیت چرخه خرید","width":390,"dark":false,"target":".adminStudents","selector":".adminStudents > .adminDensityNote","description":"متن تفکیک جریان خرید طولانی است و عبارت «فهرست زیر نمای حساب...» زبان طبیعی ندارد.","reason":"دو جمله کوتاه و مستقیم، بدون تغییر منطق یا پنهان‌کردن محدودیت مسیر قدیمی. کاربر مدیر بداند وضعیت سفارش جدید را کجا پیگیری کند.","reference":"https://www.nngroup.com/articles/concise-scannable-and-objective-how-to-write-for-the-web/","priority":"P3","complexity":"کم","risk":"کم؛ بررسی نام بخش دقیق و حفظ تفکیک مسیرها","files":["src/Admin.tsx"],"dependencies":[],"beforeText":"فهرست زیر نمای حساب و اشتراک‌های مسیر قبلی است؛ وضعیت سفارش مسیر جدید را در بخش خرید و شروع خدمت بررسی کن.","afterText":"این فهرست حساب‌ها و اشتراک‌های مسیر قبلی را نشان می‌دهد. سفارش‌های مسیر جدید را در بخش «خرید و شروع خدمت» بررسی کن.","status":"Pending Owner Approval","css":""}];
const registry:any[]=[],problems:any[]=[],composites:any[]=[];
async function measureProposal(page:any,p:any){
return page.evaluate(`(function(){const selector=${JSON.stringify(p.selector)},target=${JSON.stringify(p.target)};const visible=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&getComputedStyle(e).visibility!=='hidden';};const nodes=[...document.querySelectorAll(selector)].filter(visible);const root=[...document.querySelectorAll(target)].find(visible);if(!nodes.length||!root)return null;
const rgb=s=>{if(!s||!s.startsWith('rgb'))return null;const vals=s.match(/[\\d.]+/g)?.map(Number);return vals?.length>=3?[vals[0],vals[1],vals[2],vals[3]??1]:null};
const blend=(fg,bg)=>[0,1,2].map(i=>fg[i]*fg[3]+bg[i]*(1-fg[3])).concat(1);
const lum=c=>[.2126,.7152,.0722].reduce((sum,f,i)=>{const x=c[i]/255;return sum+f*(x<=.04045?x/12.92:((x+.055)/1.055)**2.4)},0);
const contrast=e=>{let layers=[],x=e;while(x){const s=getComputedStyle(x);if(s.backgroundImage!=='none')return null;const c=rgb(s.backgroundColor);if(c&&c[3]>0){layers.push(c);if(c[3]>=.999)break;}x=x.parentElement;}let bg=[255,255,255,1];for(let i=layers.length-1;i>=0;i--)bg=blend(layers[i],bg);const fg=rgb(getComputedStyle(e).color);if(!fg)return null;let a=lum(blend(fg,bg)),b=lum(bg);return Math.round(100*(Math.max(a,b)+.05)/(Math.min(a,b)+.05))/100;};
const detail=e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e),after=getComputedStyle(e,'::after');return {text:(e.innerText||e.getAttribute('aria-label')||e.getAttribute('placeholder')||'').trim().slice(0,200),width:r.width,height:r.height,x:r.x,y:r.y,fontSize:s.fontSize,lineHeight:s.lineHeight,padding:s.padding,border:s.borderWidth,whiteSpace:s.whiteSpace,color:s.color,background:s.backgroundColor,contrastSolid:contrast(e),scrollWidth:e.scrollWidth,clientWidth:e.clientWidth,pseudoAfter:{content:after.content,width:after.width,height:after.height,border:after.borderWidth,transform:after.transform},targetRole:e.getAttribute('role'),ariaLabel:e.getAttribute('aria-label'),ariaPressed:e.getAttribute('aria-pressed')};};
return {target:detail(root),elements:nodes.slice(0,12).map(detail),viewport:{width:innerWidth,height:innerHeight},scroll:{x:window.scrollX,y:window.scrollY},docWidth:document.documentElement.scrollWidth,docHeight:document.documentElement.scrollHeight,text:root.innerText.slice(0,300)};})()`);
}
async function changePreview(page:any,p:any){
 let style:any=null, oldText:string|null=null;
 if(p.css)style=await page.addStyleTag({content:p.css});
 if(p.beforeText){const e=page.locator(p.selector).first();oldText=await e.innerText();if(oldText.trim()!==p.beforeText){if(style)await style.evaluate((e:HTMLElement)=>e.remove());throw Error("copy baseline mismatch");}await e.evaluate((node:HTMLElement,text:string)=>node.textContent=text,p.afterText);}
 return async()=>{if(style)await style.evaluate((e:HTMLElement)=>e.remove());if(oldText!==null)await page.locator(p.selector).first().evaluate((node:HTMLElement,text:string)=>node.textContent=text,oldText)};
}
async function compareEach(page:any,state:string,w:number,dark:boolean){
 const list=proposals.filter(p=>p.state===state&&p.width===w&&p.dark===dark);
 for(const p of list){
 let restore:(()=>Promise<void>)|undefined;
 try{
  const target=page.locator(p.target).first();await target.waitFor({state:"visible",timeout:1500});
  // Keep the same absolute scroll position for this proposal in both captures.
  await page.locator(p.selector).first().evaluate((e:HTMLElement)=>e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
  await page.waitForTimeout(100);let before=await measureProposal(page,p);if(!before)throw Error("no measured selector");
  const beforeImage=p.id+"-before.png",afterImage=p.id+"-after.png";
  await page.screenshot({path:resolve(out,beforeImage),animations:"disabled"});
  restore=await changePreview(page,p);await page.waitForTimeout(90);
  await page.evaluate((y:number)=>window.scrollTo(0,y),before.scroll.y);let after=await measureProposal(page,p);if(!after)throw Error("missing after selector");
  await page.screenshot({path:resolve(out,afterImage),animations:"disabled"});
  let changed=JSON.stringify(before.elements.map((x:any)=>[x.fontSize,x.lineHeight,x.border,x.whiteSpace,x.pseudoAfter,x.width,x.height,x.text]))!==JSON.stringify(after.elements.map((x:any)=>[x.fontSize,x.lineHeight,x.border,x.whiteSpace,x.pseudoAfter,x.width,x.height,x.text]));
  if(!changed||after.docWidth>Math.max(before.docWidth,w)+1)throw Error(!changed?"proposal has no observed effect":"horizontal overflow regression");
  let region={x:Math.max(0,Math.floor(Math.min(before.target.x,after.target.x)-8)),y:Math.max(0,Math.floor(Math.min(before.target.y,after.target.y)-8)),right:Math.min(w,Math.ceil(Math.max(before.target.x+before.target.width,after.target.x+after.target.width)+8)),bottom:Math.min(before.viewport.height,Math.ceil(Math.max(before.target.y+before.target.height,after.target.y+after.target.height)+8))};
  registry.push({...p,viewport:before.viewport,beforeImage,afterImage,comparisonImage:p.id+"-compare.png",measurements:{before,after,region,contrastMethod:"solid RGB composite only; gradient, external image or unknown background excluded"},expectedImpact:"بهبود موضعی قابل بررسی؛ آزمون کاربر واقعی انجام نشده",status:"Pending Owner Approval"});
  console.log("PROPOSAL",p.id,JSON.stringify({before:before.elements[0],after:after.elements[0],beforeScroll:before.scroll,afterScroll:after.scroll}));
 }catch(e){problems.push({id:p.id,error:String(e)});console.log("PROPOSAL_ERROR",p.id,String(e));}
 finally{if(restore)await restore();}}
 // One honest page-wide composition of only successfully measured proposals for this state/viewport.
 const done=registry.filter(p=>p.state===state&&p.viewport.width===w&&p.dark===dark);
 if(done.length){
  const restore: (()=>Promise<void>)[]=[];let beforeFile=state+"-"+w+(dark?"-dark":"")+"-page-before.png",afterFile=state+"-"+w+(dark?"-dark":"")+"-page-after.png";
  try{await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:resolve(out,beforeFile),fullPage:true,animations:"disabled"});for(const p of done)restore.push(await changePreview(page,p));await page.evaluate(()=>window.scrollTo(0,0));await page.screenshot({path:resolve(out,afterFile),fullPage:true,animations:"disabled"});composites.push({state,viewport:{width:w,height:viewport(w).height},dark,ids:done.map(p=>p.id),beforeImage:beforeFile,afterImage:afterFile});}
  catch(e){problems.push({state,width:w,dark,error:"full page "+String(e)})}finally{for(const fn of restore.reverse())await fn();}
 }
}
async function finalizeAudit(results:any[],checks:any[]){
 await writeFile(resolve(out,"registry.json"),JSON.stringify(registry,null,2));await writeFile(resolve(out,"coverage.json"),JSON.stringify({base:"4959c3abb434e8afeb11b29d634e48378cfc8537",results,checks,proposalProblems:problems,composites},null,2));
 let lines=["# ممیزی اختصاصی مدیریت و امور مالی سمپا","نسخه واقعی کد 4959c3abb434e8afeb11b29d634e48378cfc8537 با حساب‌های مصنوعی. تصاویر Before بدون تغییر و After فقط از CSS/متن ایزوله در مرورگر Chromium تهیه شده‌اند؛ هیچ فایل محصول تغییر نکرد.","","## پیشنهادهای منتظر تصمیم مدیر"];
 for(const p of registry){let a=p.measurements.before.elements[0],b=p.measurements.after.elements[0];lines.push("### "+p.id+" | "+p.page+" | "+p.component,p.description,p.reason,"اندازه نمایشگر: "+p.viewport.width+" × "+p.viewport.height+"؛ "+(p.dark?"تاریک":"روشن"),"اندازه متن: "+a.fontSize+" ← "+b.fontSize+"؛ ارتفاع هدف: "+a.height.toFixed(1)+" ← "+b.height.toFixed(1)+"؛ کنتراست سطح تخت: "+(a.contrastSolid??"نامعلوم")+" ← "+(b.contrastSolid??"نامعلوم"),p.beforeText?"متن قبلی: "+p.beforeText+"\nمتن پیشنهاد: "+p.afterText:"","منبع: "+p.reference,"وضعیت: Pending Owner Approval؛ "+p.priority+"؛ "+p.complexity+"؛ ریسک: "+p.risk,"فایل: "+p.files.join("، "), "![Before/After]("+p.comparisonImage+")","");}
 let contextChecks=checks.filter(c=>!c.state);lines.push("## پوشش","تعداد رندرهای ثبت‌شده: "+results.length+"؛ تعداد وضعیت‌های خطا/ثبت‌نشده: "+checks.filter(c=>c.error).length+"؛ پیشنهادهای دارای شکست یا نبود تفاوت: "+problems.length+".","ابعاد CSS خواسته‌شده: "+widths.join("، ")+". پوشش دقیق هر وضعیت و عرض در coverage.json؛ شمارش خام معادل پوشش کامل همه مسیرها نیست.","اندازه ۴۴px هدف توصیه کاربردپذیری است؛ WCAG 2.5.8 حداقل ۲۴px با استثناهای فاصله دارد. اندازه قلم پیشنهادی ترجیح کاربردپذیری است، نه حداقل الزامی استاندارد.","کنتراست فقط رنگ‌های تخت مرکب؛ برای گرادیان یا پس‌زمینه تصویری مقدار نامعلوم. اندازه‌گیری چشمی جایگزین screen reader یا آزمایش حضوری نیست.","عدم پوشش: دستگاه فیزیکی واقعی، Safari و Firefox، صفحه‌خوان، شبکه واقعی، کیبورد نرم‌افزاری، پرداخت و عملیات مدیریتی واقعی. هیچ P0 یا انطباق کامل WCAG از این بررسی نتیجه‌گیری نمی‌شود.");
 await writeFile(resolve(out,"report.md"),lines.join("\n\n"));
 console.log("FINAL_AUDIT_COUNTS",JSON.stringify({results:results.length,checks:checks.length,errors:checks.filter(c=>c.error).length,proposals:registry.map(p=>p.id),problems,composites:composites.length}));
}

const browser=await chromium.launch(),results:any[]=[],checks:any[]=[];
try{for(const width of widths)for(const dark of [false,true])for(const mode of (sampled(width,dark)?["priced","wallet","empty","nohistory","zero","readiness","rank","network"]:["priced"])){
 const {height}=viewport(width),name=String(width),chartOnly=["priced","rank","nohistory","zero"].includes(mode);const context=await browser.newContext({viewport:{width,height},reducedMotion:"reduce",serviceWorkers:"block"});const errors:string[]=[],unknown:string[]=[];let mutations=0,page:any;
       try {
        await context.addInitScript({content:`sessionStorage.setItem("sampa.consult.token","fixture-only");localStorage.setItem("consult.theme",${JSON.stringify(dark?"dark":"light")});`});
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
                economy: mode === "wallet" || mode === "readiness" || mode==="network" || chartOnly,
                cases: students,
              });
            if (u.pathname === "/api/billing/earnings")
              return json({ orders: mode === "empty" ? [] : orders });
            if(u.pathname==="/api/economy"&&mode==="network")return json({error:"ارتباط آزمایشی قطع شده"},503);if (u.pathname === "/api/economy") return json(mode==="readiness"?{...economy,scm:{...economy.scm,v:0}}:chartOnly ? snapshot(mode) : economy);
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
        page = await context.newPage();page.setDefaultTimeout(3500);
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

 const state=async(label:string,fn:()=>Promise<void>)=>{try{await fn();await capture(page,await page.getByRole("dialog").isVisible()?"dialog":".finHub",mode+"-coach-"+label,width,dark,results);}catch(e){checks.push({width,dark,mode,state:label,error:String(e)});console.log("STATE_ERROR",width,dark,mode,label,String(e))}};
 await state("overview",async()=>{if(mode==="wallet"||chartOnly)await hub.locator(".scmMarket").waitFor();if(mode==="readiness")await hub.locator(".scmNone").waitFor();if(mode==="network")await hub.locator(".finError").waitFor()});
 if(mode==="priced"||mode==="rank")await state("chart",async()=>{await hub.getByRole("combobox",{name:"بازهٔ نمودار قیمت"}).selectOption("30");let s=hub.getByRole("slider",{name:"مرور قیمت‌های ثبت‌شده"});await s.focus();await s.press("Home");await s.blur()});
 if(["priced","wallet","empty"].includes(mode)){
 await state("ledger",async()=>{await hub.getByRole("button",{name:"تراکنش‌ها",exact:true}).click()});
 if(mode!=="empty")await state("receipt",async()=>{await hub.locator(".finOrder").first().click();await page.getByRole("dialog").waitFor()});if(await page.getByRole("dialog").isVisible()){await page.keyboard.press("Escape");await page.getByRole("dialog").waitFor({state:"hidden"})}
 await state("settlement",async()=>{await hub.getByRole("button",{name:"تسویه‌ها",exact:true}).click()});
 if(mode==="wallet"){
 await state("tools",async()=>{await hub.getByRole("button",{name:"ابزارها"}).click();await page.getByRole("dialog").waitFor()});
 await page.keyboard.press("Escape");
 for(const [tool,label] of [["گزارش دوره","report"],["فعالیت‌ها","activity"],["نرخ‌نامه","rates"],["صورت‌حساب","statement"],["هزینه‌ها","costs"],["کیف پول","wallet"],["خزانه","vault"]])await state(label,async()=>{await hub.getByRole("button",{name:"ابزارها"}).click();await page.getByRole("dialog").getByRole("button",{name:tool,exact:true}).click();await hub.getByRole("heading",{name:tool,exact:true}).waitFor()})
 }}
 checks.push({width,dark,mode,errors,unknown,mutations});console.log("AUDIT_CONTEXT",width,dark,mode,JSON.stringify({errors,unknown,mutations}));console.log("FIN",width,dark,mode,JSON.stringify(results.filter(x=>x.width===width&&x.dark===dark&&x.state.startsWith(mode)).map(x=>({state:x.state,target:x.targets.slice(0,4),overflow:x.overflow.slice(0,3),small:x.small.slice(0,3)}))));
 }catch(e){checks.push({width,dark,mode,error:String(e),errors,unknown,mutations});console.log("CONTEXT_ERROR",width,dark,mode,String(e));}finally{await context.close()}
}}finally{await browser.close();await finalizeAudit(results,checks)}
