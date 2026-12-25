import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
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
const { home, logo, faqs, posts, paths, plans } =
  await import("../build/render.mjs");
console.log("Public HTML", home.length);
import { pages } from "./pages.mjs";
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
  url: origin + "/",
  inLanguage: "fa-IR",
  publisher: { "@id": origin + "/#org" },
};
const org = {
  "@type": "Organization",
  "@id": origin + "/#org",
  name: "سمپا",
  url: origin + "/about.html",
  brand: { "@type": "Brand", name: brand },
  logo: origin + "/mark.svg",
  description: "مجموعهٔ سمپا به مالکیت سالار حقی، ارائه‌دهندهٔ سمپا مشاوره",
};
const data = pages(posts, paths, plans);
const about = data.find((page) => page.slug === "about");
const supportContact = about ? configuredSupportContact(process.env.CONSULT_PUBLIC_SUPPORT_EMAIL) : "";
const main = {
  slug: "",
  title: "مشاوره و برنامه‌ریزی کنکور",
  lead: "با سمپا مشاوره هدف مطالعهٔ روزانه تعیین کن، برنامهٔ هفتگی بگیر و نتیجهٔ آزمون‌هایت را با مشاور بررسی کن. برای دهم، یازدهم و دوازدهم تجربی، ریاضی و انسانی.",
  type: "WebPage",
};
const privacy = await readFile("public/privacy.html", "utf8");
data.push({
  slug: "privacy",
  type: "WebPage",
  title: "حریم خصوصی و مدیریت اطلاعات",
  lead: "چه داده‌هایی در سمپا مشاوره ذخیره می‌شوند، چه کسانی به آن‌ها دسترسی دارند و چطور می‌توان درخواست اصلاح یا حذف ثبت کرد؟",
  sections: [],
  body: privacy.slice(privacy.indexOf("<p>"), privacy.indexOf('<a href="/">')),
});
const loc = (p) => (p.slug ? "/" + p.slug + ".html" : "/");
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
function metadata(p) {
  const url = origin + loc(p),
    title = p.title + " | " + brand,
    desc =
      p.lead.length > 165
        ? p.lead.slice(0, 160).replace(/\s+\S*$/, "") + "…"
        : p.lead;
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
            itemListElement: reading.map(ref),
          },
        }
      : {}),
  };
  const graph = [org, site, page];
  if (!p.slug)
    graph.push(
      {
        "@type": "Service",
        name: "مشاوره تحصیلی و برنامه‌ریزی کنکور",
        serviceType: "مشاوره تحصیلی آنلاین",
        provider: { "@id": org["@id"] },
        url: origin + "/consulting.html",
        audience: {
          "@type": "EducationalAudience",
          educationalRole: "student",
        },
      },
      {
        "@type": "FAQPage",
        "@id": url + "#faq",
        mainEntity: faqs.map(([name, text]) => ({
          "@type": "Question",
          name,
          acceptedAnswer: { "@type": "Answer", text },
        })),
      },
    );
  else
    graph.push({
      "@type": "BreadcrumbList",
      itemListElement: [
        main,
        ...(article ? [data.find((d) => d.slug === "guides")] : []),
        p,
      ].map((x, i) => ({ ...ref(x), item: origin + loc(x), position: i + 1 })),
    });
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
const css = template.match(/<link rel="stylesheet"[^>]+>/g)?.join("") || "";
if (
  !css ||
  !home.includes("<h1") ||
  !template.includes('<div id="root"></div>')
)
  throw Error("Missing public HTML");
await writeFile(
  "dist/index.html",
  template
    .replace(/<title>.*?<\/title>/, () => metadata(main))
    .replace(
      '<div id="root"></div>',
      () => '<div id="root">' + home + "</div>",
    ),
);
for (const p of data) {
  const guide = p.type === "Article";
  const articleBody = (p.body || "") +
    p.sections.map(([t, b]) => "<h2>" + t + "</h2><p>" + b + "</p>").join("") +
    (Array.isArray(p.sources) && p.sources.length ? '<h2>' + esc(p.sourceLabel || 'منابع علمی') + '</h2><ul>' + p.sources.map((source) => '<li><a href="' + esc(source.url) + '">' + esc(source.title) + '</a></li>').join("") + '</ul>' : "");
  const readingLayout=readingContents(articleBody,p.slug === "about" ? "موضوعات پشتیبانی" : p.slug === "plans" ? "جزئیات شرایط" : "");
  const html =
    '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#33203f"><link rel="icon" href="/mark.svg"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" sizes="180x180" href="/icons/apple-touch-180.png">' +
    metadata(p) +
    css +
    '<link rel="stylesheet" href="/reading.css"></head><body class="reading" data-page="' + esc(p.slug) + '"><header>' +
    logo +
    (p.slug === "about" ? '<a class="btn primary" href="/#/login">ورود به پنل</a>' : p.slug === "plans" ? '<a class="btn primary" href="/#plans">مشاهدهٔ قیمت‌ها</a>' : '<a class="btn primary" href="/#/signup">درخواست مشاوره</a>') +
    '</header><main><nav aria-label="مسیر صفحه"><a href="/">سمپا مشاوره</a>' +
    (guide ? ' / <a href="/guides.html">مجلهٔ سمپا</a>' : "") +
    " / " +
    (guide ? "راهنمای مطالعه" : p.slug === "about" ? "پشتیبانی" : p.title) +
    "</nav><article><h1>" +
    (p.slug === "about" ? "درباره و پشتیبانی سمپا مشاوره" : p.title) +
    '</h1><p class="lead">' +
    p.lead +
    "</p>" +
    (p.indexable === false ? '<p class="lead">پیش‌نویس آموزشی تاریخ ' + esc(p.draftedAt || "") + '؛ در انتظار بازبینی تخصصی و تأیید انتشار.</p>' : "") +
    readingEditorial(p) + legalVersionNotice(p.slug) +
    (p.slug === "about" ? supportContact : "") + readingLayout.contents + readingLayout.body +
    "</article><section><h2>" +
    (p.slug === "guides" ? "راهنماهای مطالعه" : "بیشتر بخوان") +
    "</h2>" +
    data
      .filter(
        (x) =>
          x !== p && x.indexable !== false &&
          (guide || p.slug === "guides"
            ? reading.includes(x) || x.slug === "consulting" || x.slug === "exam-percentage"
            : !reading.includes(x)),
      )
      .map(link)
      .join("") +
    '</section></main><footer><a href="/">سمپا مشاوره</a><a href="/plans.html">مقایسه طرح‌ها</a><a href="/about.html">پشتیبانی</a><a href="/privacy.html">حریم خصوصی</a><a href="/terms.html">شرایط استفاده</a></footer></body></html>';
  // Never publish unreviewed content simply by deploying the source build.
  await writeFile((p.indexable === false ? "build/editorial-preview" : "dist") + loc(p), html);
}
await writeFile(
  "dist/sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [main, ...data].filter((p) => p.indexable !== false)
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
    [main, ...data].filter((p) => p.indexable !== false)
      .map((p) => "- [" + p.title + "](" + origin + loc(p) + ")")
      .join("\n") +
    "\n",
);

await writeFile("build/seo-inventory.json", JSON.stringify({ scope: "generated HTML only; no Search Console verification", pages: buildSeoInventory([main, ...data], origin) }, null, 2));
const { verifyPublicSeo } = await import("./verify.mjs");
const seoCheck = await verifyPublicSeo("dist", origin);
console.log(
  `SEO gate: ${seoCheck.publicPages} public pages and ${seoCheck.excludedPages} excluded page(s) checked.`,
);
