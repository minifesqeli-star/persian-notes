import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { statSync } from "node:fs";
import { panelPreloadFiles,insertPanelPreload } from "./nativePreload.mjs";
await mkdir("build", { recursive: true });
await mkdir("build/editorial-preview", { recursive: true });
await build({
  entryPoints: ["seo/render.tsx"],
  bundle: true,
  format: "esm",
  platform: "node",
  jsx: "automatic",
  packages: "external",
  loader: { ".css": "empty" },
  outfile: "build/render.mjs",
});
const { home, detailPages, logo, footer, aboutSocial, homeSearch, posts, paths, plans, buyerQuestions } =
  await import("../build/render.mjs");
console.log("Public HTML", home.length);
import { searchMeta } from "./searchMeta.mjs";
import { pages } from "./pages.mjs";
import { llmsTariffFallback } from "./planComparison.mjs";
import { buildSeoInventory } from "./inventory.mjs";
import { readingEditorial, readingContents, legalVersionNotice } from "./readingMeta.mjs";
import { configuredSupportContact } from "./support.mjs";
const origin = "https://sampastudy.ir",
  brand = "سمپا مشاوره",
  image = origin + "/sampa-consulting.jpg";
const site = {
  "@type": "WebSite",
  "@id": origin + "/#site",
  name: brand,
  alternateName: "SamPa Study",
  url: origin + "/",
  inLanguage: "fa-IR",
  publisher: { "@id": origin + "/#org" },
};
const org = {
  "@type": "Organization",
  "@id": origin + "/#org",
  name: brand,
  alternateName: "SamPa Study",
  url: origin + "/",
  brand: { "@type": "Brand", name: brand },
  logo: origin + "/mark.svg",
  description: "مشاوره تحصیلی آنلاین، برنامه‌ریزی درسی و تحلیل آزمون برای دانش‌آموزان کنکور و امتحانات نهایی.",
};
const data = pages(posts, paths, plans);
const about = data.find((page) => page.slug === "about");
const supportContact = about ? configuredSupportContact(process.env.CONSULT_PUBLIC_SUPPORT_EMAIL) : "";
const main = {
  slug: "",
  ...homeSearch,
  type: "WebPage",
};
const privacy = await readFile("public/privacy.html", "utf8");
data.push({
  slug: "privacy",
  type: "WebPage",
  title: "حریم خصوصی و امنیت",
  lead: "نحوهٔ استفاده از اطلاعات حساب، دسترسی به پرونده، امنیت حساب، انتخاب‌های اختیاری و مسیر اصلاح یا حذف اطلاعات.",
  sections: [],
  body: privacy.slice(privacy.indexOf("<p>"), privacy.indexOf('<a href="/">')),
});
const loc = (p) => (p.slug ? "/" + p.slug + ".html" : "/");
const guideLabels = {
  "math-books": "انتخاب کتاب ریاضی کنکور",
  "exam-analysis": "تحلیل اشتباهات آزمون",
  "study-plan": "نمونه برنامهٔ هفتگی کنکور",
  "daily-test-count": "روزی چند تست بزنیم؟",
  "finals-konkur-plan": "برنامهٔ کنکور و امتحان نهایی",
  "study-report": "نمونه گزارش روزانهٔ مطالعه",
  "exam-percentage": "محاسبهٔ درصد با نمرهٔ منفی",
  "daily-study": "روزی چند ساعت درس بخوانیم؟",
  "parent-checklist": "چک‌لیست مشاوره برای والدین",
  consulting: "مراحل ثبت‌نام مشاوره",
};
const link = (p) => '<a href="' + loc(p) + '">' + p.title + "</a>";
const esc = (s) =>
  s.replaceAll("&", "&amp;").replaceAll('"', "&quot;").replaceAll("<", "&lt;");
const ref = (p) => ({
  "@type": "ListItem",
  position: data.indexOf(p) + 1,
  url: origin + loc(p),
  name: p.title,
});
const reading = data.filter((p) => p.type === "Article" && p.indexable !== false);
const related = {
  "study-plan": ["daily-study","daily-test-count","finals-konkur-plan","study-report","consulting"],
  "daily-study": ["study-plan","daily-test-count","study-report","finals-konkur-plan"],
  "daily-test-count": ["study-plan","daily-study","exam-analysis","finals-konkur-plan","study-report"],
  "finals-konkur-plan": ["study-plan","daily-study","daily-test-count","study-report","consulting"],
  "study-report": ["study-plan","daily-study","exam-analysis","daily-test-count","consulting"],
  "exam-analysis": ["exam-percentage","daily-test-count","study-plan","study-report","consulting"],
  "exam-percentage": ["exam-analysis","daily-test-count","study-plan","guides"],
  "math-books": ["study-plan","daily-test-count","finals-konkur-plan","exam-analysis"],
  "parent-checklist": ["coaches","plans","consulting","study-report","exam-analysis"],
};
const compactReading = new Set(["guides","math-books","study-plan","daily-study","exam-analysis","parent-checklist","daily-test-count","finals-konkur-plan","study-report","consulting","terms","privacy"]);
const themeControl = '<button type="button" class="reading-theme" data-reading-theme aria-label="تغییر به حالت تیره" aria-pressed="false" hidden><svg class="reading-moon" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path fill="currentColor" fill-opacity=".5" d="M20.9 16A9.5 9.5 0 0 1 8.1 3.1 9.5 9.5 0 1 0 20.9 16Z"/><path stroke="currentColor" stroke-linecap="round" stroke-width="1.5" d="M16 3v5m-2.5-2.5h5m3 4v3m-1.5-1.5h3"/></svg><svg class="reading-sun" width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="12" cy="12" r="5" fill="currentColor" fill-opacity=".7"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>';

function metadata(p) {
  const url = origin + loc(p);
  const {title, description:desc} = searchMeta(p, brand);
  const article = p.type === "Article";
  const page = {
    "@type": p.type,
    "@id": url + "#page",
    url,
    name: p.title,
    description: desc,
    inLanguage: "fa-IR",
    isPartOf: { "@id": site["@id"] },
    publisher: { "@id": org["@id"] },
    image,
    ...(article
      ? {
          headline: p.title,
          author: { "@id": org["@id"] },
          mainEntityOfPage: url,
        }
      : {}),
    ...(p.slug === "guides"
      ? {
          mainEntity: {
            "@type": "ItemList",
            itemListElement: reading.map((entry,i)=>({...ref(entry),position:i+1})),
          },
        }
      : {}),
  };
  const graph = [org, site, page];
  if (["","features","student-panel","download"].includes(p.slug)) {
    const software = {
      "@type": "SoftwareApplication",
      "@id": origin + "/#application",
      name: "پنل دانش‌آموز سمپا مشاوره",
      url: origin + "/student-panel.html",
      applicationCategory: "EducationalApplication",
      operatingSystem: "Web",
      installUrl: origin + "/download.html",
      inLanguage: "fa-IR",
      publisher: { "@id": org["@id"] },
      screenshot: origin + "/sample-answer-sheet.png",
      featureList: ["برنامهٔ هفتگی", "ثبت گزارش مطالعه", "گفت‌وگو با مشاور", "ثبت پاسخ‌نامه و تحلیل آزمون"],
    };
    graph.push(software);
    page.about = {"@id": software["@id"]};
  }
  if (p.slug === "faq") {
    page["@type"] = "FAQPage";
    page.mainEntity = buyerQuestions.map(([name, text]) => ({
      "@type": "Question", name, acceptedAnswer: { "@type": "Answer", text },
    }));
  }
  if (!p.slug || p.slug === "plans")
    graph.push(
      {
        "@type": "Service",
        "@id": origin + "/#consulting",
        name: "مشاوره تحصیلی و برنامه‌ریزی کنکور",
        serviceType: "مشاوره تحصیلی آنلاین",
        provider: { "@id": org["@id"] },
        url: origin + "/consulting.html",
        audience: {
          "@type": "EducationalAudience",
          educationalRole: "student",
        },
      },
    );
  if (p.slug === "plans") page.about = {"@id":origin+"/#consulting"};
  if (p.slug)
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        main,
        ...(article ? [data.find((d) => d.slug === "guides")] : []),
        p,
      ].map((x, i) => ({ ...ref(x), item: origin + loc(x), position: i + 1 })),
    });
  // FAQ content is visible normally; the purchase-mode-specific answer is
  // resolved after load. Avoid emitting a conflicting static FAQ claim.
  const tags = {
    description: desc,
    robots: p.indexable === false
      ? "noindex,nofollow" : "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1",
    "og:title": title,
    "og:description": desc,
    "og:locale": "fa_IR",
    "og:site_name": brand,
    "og:type": article ? "article" : "website",
    "og:url": url,
    "og:image": image,
    "og:image:secure_url": image,
    "og:image:type": "image/jpeg",
    "og:image:width": "1200",
    "og:image:height": "630",
    "og:image:alt":
      "سمپا مشاوره کنکور و برنامه‌ریزی درسی با مشاور اختصاصی، برنامه هفتگی و تحلیل آزمون",
    "twitter:card": "summary_large_image",
    "twitter:title": title,
    "twitter:description": desc,
    "twitter:image": image,
    "twitter:image:alt": "سمپا مشاوره کنکور و برنامه‌ریزی درسی",
  };
  return (
    "<title>" +
    esc(title) +
    '</title><link rel="canonical" href="' +
    url +
    '">' +
    Object.entries(tags)
      .map(
        ([k, v]) =>
          "<meta " +
          (k.startsWith("og:") ? "property" : "name") +
          '="' +
          k +
          '" content="' +
          esc(v) +
          '">',
      )
      .join("\n") +
    '<script type="application/ld+json">' +
    JSON.stringify({
      "@context": "https://schema.org",
      "@graph": graph,
    }).replaceAll("<", "\\u003c") +
    "</script>"
  );
}
const template = await readFile("dist/index.html", "utf8");
// Native WebView already opens this unauthenticated, no-account-data document
// while credentials are entered. Compile/fetch only the content-hashed shell
// and Desk imports, never execute a module, call an API or persist credentials.
const builtManifest=JSON.parse(await readFile("dist/.vite/manifest.json","utf8"));
const nativePreload=panelPreloadFiles(builtManifest,file=>{
  try{return statSync("dist/"+file).size;}catch{return 0;}
});
if(!nativePreload.files.length)throw Error("Missing native panel preload assets");
const offline=await readFile("dist/offline.html","utf8");
await writeFile("dist/offline.html",insertPanelPreload(offline,nativePreload.files));

const css = template.match(/<link rel="stylesheet"[^>]+>/g)?.join("") || "";
if (
  !css ||
  !home.includes("<h1") ||
  !template.includes('<div id="root"></div>')
)
  throw Error("Missing public HTML");
// Keep account entry points outside the public sitemap and its canonical graph.
for (const [mode, label] of [["login", "ورود"], ["signup", "ثبت‌نام"], ["", "پنل"]]) {
  const dir = mode ? "dist/app/" + mode : "dist/app";
  await mkdir(dir, {recursive:true});
  await writeFile(dir + "/index.html", template
    .replace(/<title>.*?<\/title>/, '<title>' + label + ' | ' + brand + '</title><meta name="robots" content="noindex,nofollow">')
    .replace('<div id="root"></div>', '<div id="root"><main class="av-boot">' +
      '<a href="/" aria-label="خانهٔ سمپا"><img src="/mark.svg" width="72" height="62" alt="سمپا مشاوره"></a>' +
      '<noscript><h1>' + label + ' در سمپا مشاوره</h1><a href="/">خانهٔ سمپا</a></noscript></main></div>'));
}
for(const p of [{...main, html: home}, ...detailPages])await writeFile(
  p.slug ? "dist"+loc(p) : "dist/index.html",
  template
    .replace(/<title>.*?<\/title>/, () => metadata(p))
    .replace(
      '<div id="root"></div>',
      () => '<div id="root">' + p.html + "</div>",
    ),
);
for (const p of data) {
  const guide = p.type === "Article";
  const articleBody = (p.body || "") +
    p.sections.map(([t, b]) => "<h2>" + t + "</h2><p>" + b + "</p>").join("") +
    (Array.isArray(p.sources) && p.sources.length ? '<h2>' + esc(p.sourceLabel || 'منابع علمی') + '</h2><ul>' + p.sources.map((source) => '<li><a href="' + esc(source.url) + '">' + esc(source.title) + '</a></li>').join("") + '</ul>' : "");
  const readingLayout=readingContents(articleBody,p.slug === "about" ? "موضوعات پشتیبانی" : p.slug === "plans" ? "جزئیات شرایط" : (compactReading.has(p.slug) || p.slug === "exam-percentage") ? "فهرست مطالب" : "");
  const html =
    '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#33203f"><link rel="icon" href="/mark.svg"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-180.png">' +
    metadata(p) +
    css +
    '<script src="/reading-theme.js"></script><link rel="stylesheet" href="/reading.css"><link rel="stylesheet" href="/reading-shell.css"></head><body class="reading" id="page-top" data-page="' + esc(p.slug) + '"' + (compactReading.has(p.slug) ? ' data-reading-compact="true"' : "") + '><header>' +
    logo + '<div class="reading-header-actions">' + themeControl +
    (p.slug === "about" ? '<a class="btn primary" href="/app/login/">ورود به پنل</a>' : p.slug === "plans" ? '<a class="btn primary" href="#current-prices">مشاهدهٔ قیمت‌ها</a>' : '<a class="btn primary" href="/app/signup/">درخواست مشاوره</a>') +
    '</div></header><main><nav aria-label="مسیر صفحه"><a href="/">سمپا مشاوره</a>' +
    (guide ? ' / <a href="/guides.html">مجلهٔ سمپا</a>' : "") +
    " / " +
    (guide ? "راهنمای مطالعه" : p.slug === "guides" ? "مجله" : p.slug === "about" ? "پشتیبانی" : p.title) +
    "</nav><article><h1>" +
    (p.slug === "about" ? "درباره و پشتیبانی سمپا مشاوره" : p.slug === "guides" ? "مجلهٔ سمپا" : p.title) +
    '</h1><p class="lead">' +
    (p.slug === "guides" ? "راهنمای مطالعه و تحلیل آزمون" : p.lead) +
    "</p>" +
    (p.indexable === false ? '<p class="lead">پیش‌نویس آموزشی تاریخ ' + esc(p.draftedAt || "") + '؛ در انتظار بازبینی تخصصی و تأیید انتشار.</p>' : "") +
    readingEditorial(p) + legalVersionNotice(p.slug) +
    (p.slug === "about" ? aboutSocial + supportContact : "") + readingLayout.contents + readingLayout.body +
    "</article>" + (p.slug === "guides" ? '<section class="reading-directory" aria-label="راهنماها و ابزارها"><ul>' : '<section class="reading-related"><h2>بیشتر بخوان</h2>') +
    (related[p.slug]
      ? related[p.slug].map(slug => {const target=[...data,...detailPages].find(x=>x.slug===slug);if(!target||target.indexable===false)throw Error("Missing indexed related guide: "+slug);return target;})
      : data.filter(x => x !== p && x.indexable !== false && (guide || p.slug === "guides" ? reading.includes(x) || x.slug === "consulting" || x.slug === "exam-percentage" : !reading.includes(x))))
      .filter(x => x.indexable !== false)
      .map(x => {
        if(p.slug!=="guides")return link(x);
        const excerpt=posts[paths.indexOf(x.slug)]?.[1] || (x.originalExample ? x.description : "");
        return "<li>" + link({...x, title:guideLabels[x.slug] ?? x.title}) + (excerpt?'<details class="guide-summary"><summary aria-label="خلاصهٔ '+esc(guideLabels[x.slug] ?? x.title)+'">خلاصه</summary><p>'+esc(excerpt)+'</p></details>':"")+"</li>";
      })
      .join("") + (p.slug === "guides" ? "</ul>" : "") +
    '</section></main>' + footer + '</body></html>';
  // Never publish unreviewed content simply by deploying the source build.
  await writeFile((p.indexable === false ? "build/editorial-preview" : "dist") + loc(p), html);
}
await writeFile(
  "dist/sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [main, ...detailPages, ...data].filter((p) => p.indexable !== false)
      .map((p) => "<url><loc>" + origin + loc(p) + "</loc></url>")
      .join("\n") +
    "\n</urlset>\n",
);
await writeFile(
  "dist/llms.txt",
  "# " +
    brand +
    "\n\n> " +
    main.lead +
    "\n\n## صفحات عمومی\n\n" +
    [main, ...detailPages, ...data].filter((p) => p.indexable !== false)
      .map((p) => "- [" + p.title + "](" + origin + loc(p) + ")")
      .join("\n") +
    "\n" + llmsTariffFallback,
);

await writeFile("build/seo-inventory.json", JSON.stringify({ scope: "generated HTML only; no Search Console verification", pages: buildSeoInventory([main, ...detailPages, ...data], origin) }, null, 2));
const { verifyPublicSeo } = await import("./verify.mjs");
const seoCheck = await verifyPublicSeo("dist", origin, { requirePrivacyNotice: true, strictSearch: true });
console.log(
  `SEO gate: ${seoCheck.publicPages} public pages and ${seoCheck.excludedPages} excluded page(s) checked.`,
);
