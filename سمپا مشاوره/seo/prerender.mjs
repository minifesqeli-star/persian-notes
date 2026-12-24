import { build } from "esbuild";
import { mkdir, readFile, writeFile } from "node:fs/promises";
await mkdir("build", { recursive: true });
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
const reading = data.filter((p) => p.type === "Article");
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
    robots:
      "index,follow,max-image-preview:large,max-snippet:-1,max-video-preview:-1",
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
  const html =
    '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="theme-color" content="#33203f"><link rel="icon" href="/mark.svg">' +
    metadata(p) +
    css +
    '<link rel="stylesheet" href="/reading.css"></head><body class="reading"><header>' +
    logo +
    '<a class="btn primary" href="/#/signup">درخواست مشاوره</a></header><main><nav aria-label="مسیر صفحه"><a href="/">سمپا مشاوره</a>' +
    (guide ? ' / <a href="/guides.html">مجلهٔ سمپا</a>' : "") +
    " / " +
    (guide ? "راهنمای مطالعه" : p.title) +
    "</nav><article><h1>" +
    p.title +
    '</h1><p class="lead">' +
    p.lead +
    "</p>" +
    (p.body || "") +
    p.sections.map(([t, b]) => "<h2>" + t + "</h2><p>" + b + "</p>").join("") +
    "</article><section><h2>" +
    (p.slug === "guides" ? "راهنماهای مطالعه" : "بیشتر بخوان") +
    "</h2>" +
    data
      .filter(
        (x) =>
          x !== p &&
          (guide || p.slug === "guides"
            ? reading.includes(x) || x.slug === "consulting"
            : !reading.includes(x)),
      )
      .map(link)
      .join("") +
    '</section></main><footer><a href="/">سمپا مشاوره</a><a href="/plans.html">مقایسه طرح‌ها</a><a href="/support.html">پشتیبانی</a><a href="/privacy.html">حریم خصوصی</a><a href="/terms.html">شرایط استفاده</a></footer>' +
    (p.script ? '<script src="' + p.script + '" defer></script>' : "") +
    "</body></html>";
  await writeFile("dist" + loc(p), html);
}
// Served with a real 404 status. It stays out of the index and the sitemap.
await writeFile(
  "dist/404.html",
  '<!doctype html><html lang="fa" dir="rtl"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>صفحه پیدا نشد | سمپا مشاوره</title><link rel="icon" href="/mark.svg">' +
    css +
    '<link rel="stylesheet" href="/reading.css"></head><body class="reading"><header>' +
    logo +
    '</header><main><h1>این صفحه پیدا نشد</h1><p>نشانی تغییر کرده یا درست وارد نشده است.</p><section><a href="/">صفحهٔ اصلی</a><a href="/plans.html">مقایسهٔ طرح‌ها</a><a href="/support.html">پشتیبانی</a></section></main></body></html>',
);
await writeFile(
  "dist/sitemap.xml",
  '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    [main, ...data]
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
    [main, ...data]
      .map((p) => "- [" + p.title + "](" + origin + loc(p) + ")")
      .join("\n") +
    "\n",
);
