import { readFile, readdir, stat } from "node:fs/promises";
import { resolve, relative, sep } from "node:path";
import assert from "node:assert/strict";

const ROOT = "https://sampastudy.ir";
const htmlDecode = (value) => value
  .replaceAll("&quot;", '"')
  .replaceAll("&#39;", "'")
  .replaceAll("&lt;", "<")
  .replaceAll("&gt;", ">")
  .replaceAll("&amp;", "&");

/* The local, generated HTML is our input; these checks do not crawl user data
   or call Search Console. They catch release regressions in controlled output. */
function attributes(tag) {
  const entries = [...tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/g)];
  return Object.fromEntries(entries.map(([, key, dq, sq, raw]) =>
    [key.toLowerCase(), htmlDecode(dq ?? sq ?? raw ?? "")],
  ));
}

function tags(html, kind) {
  return [...html.matchAll(new RegExp(`<${kind}\\b[^>]*>`, "gi"))].map(([tag]) => attributes(tag));
}

// This project uses one allowlist for search and a separate training opt-out.
export function verifyCrawlerPolicy(robots) {
  const groups = new Map();
  let agents = [], inRules = false;
  for (const raw of robots.split("\n")) {
    const line = raw.split("#")[0].trim();
    const pair = line.match(/^(user-agent|allow|disallow):\s*(.+)$/i);
    if (!pair) continue;
    const [, directive, value] = pair;
    if (directive.toLowerCase() === "user-agent") {
      if (inRules) agents = [];
      inRules = false;
      agents.push(value.toLowerCase());
      continue;
    }
    inRules = true;
    for (const agent of agents) {
      if (!groups.has(agent)) groups.set(agent, []);
      groups.get(agent).push(directive.toLowerCase() + ":" + value);
    }
  }
  for (const bot of ["*", "googlebot", "oai-searchbot", "perplexitybot"]) {
    assert.deepEqual(groups.get(bot)?.sort(), ["allow:/","disallow:/api$","disallow:/api/","disallow:/app$","disallow:/app/"],
      "Unexpected search access for " + bot);
  }
  assert.deepEqual(groups.get("gptbot"),["disallow:/"], "Training crawler must be excluded");
}

export async function verifyPublicSeo(dir = "dist", origin = ROOT, { requirePrivacyNotice = false, strictSearch = false } = {}) {
  const root = resolve(dir);
  const names = (await readdir(root)).filter((name) => name.endsWith(".html")).sort();
  const sitemap = await readFile(resolve(root, "sitemap.xml"), "utf8");
  const locations = [...sitemap.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/g)].map((m) => htmlDecode(m[1]));
  assert(locations.length > 0, "Sitemap must contain public pages");
  assert.equal(new Set(locations).size, locations.length, "Duplicate sitemap location");
  const mapped = new Map();
  for (const loc of locations) {
    const url = new URL(loc);
    assert.equal(url.origin, origin, `Unexpected sitemap origin: ${loc}`);
    assert(!url.search && !url.hash, `Sitemap must not include query/hash: ${loc}`);
    assert(!url.pathname.startsWith("/api/"), `API must not be indexed: ${loc}`);
    const path = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
    assert(path.endsWith(".html"), `Expected local HTML page: ${loc}`);
    assert(path !== "offline.html", "Offline page must not be in sitemap");
    const file = resolve(root, path);
    assert(relative(root, file) && !relative(root, file).startsWith(".." + sep), `Invalid generated path: ${loc}`);
    assert((await stat(file)).isFile(), `Sitemap page missing: ${path}`);
    assert(!mapped.has(path), `Two sitemap URLs point to ${path}`);
    mapped.set(path, loc);
  }
  assert.equal(mapped.get("index.html"), origin + "/", "Homepage canonical must use /");

  const pageHtml = new Map();
  const uniqueTitles = new Set(), uniqueDescriptions = new Set(), uniqueHeadings = new Set();
  for (const name of names) {
    const html = await readFile(resolve(root, name), "utf8");
    pageHtml.set(name, html);
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
    assert(head, `Missing head: ${name}`);
    const meta = tags(head, "meta");
    const robots = meta.find((m) => m.name === "robots")?.content ?? "";
    if (!mapped.has(name)) {
      assert(/\bnoindex\b/i.test(robots), `Unlisted HTML must be noindex: ${name}`);
      continue;
    }

    assert(!/\bnoindex\b/i.test(robots), `Public page is noindex: ${name}`);
    assert(!meta.some(m=>m.name?.toLowerCase()==="keywords"), `Google ignores meta keywords: ${name}`);
    const canonical = tags(head, "link").filter((m) => m.rel === "canonical");
    assert.equal(canonical.length, 1, `Expected one canonical: ${name}`);
    assert.equal(canonical[0].href, mapped.get(name), `Canonical differs from sitemap: ${name}`);
    const descriptions = meta.filter((m) => m.name === "description");
    assert.equal(descriptions.length, 1, `Expected one description: ${name}`);
    assert(descriptions[0].content?.trim(), `Empty description: ${name}`);
    const description = descriptions[0].content.trim().replace(/\s+/g," ");
    assert(!uniqueDescriptions.has(description), `Duplicate public description: ${name}`);
    uniqueDescriptions.add(description);
    assert.equal((html.match(/<h1\b/gi) ?? []).length, 1, `Expected one H1: ${name}`);
    const heading = htmlDecode(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]?.replace(/<[^>]+>/g, " ").trim() ?? "").replace(/\s+/g," ");
    assert(heading && !uniqueHeadings.has(heading), `Missing or duplicate public heading: ${name}`);
    uniqueHeadings.add(heading);
    const rootHtml = tags(html, "html")[0];
    assert(rootHtml?.lang?.startsWith("fa") && rootHtml.dir === "rtl", `Expected Persian RTL: ${name}`);
    const og = meta.filter((m) => m.property === "og:url");
    assert.equal(og.length, 1, `Expected one og:url: ${name}`);
    assert.equal(og[0].content, mapped.get(name), `OG URL differs: ${name}`);
    const title = head.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
    assert(title, `Missing page title: ${name}`);
    const normalizedTitle = htmlDecode(title).replace(/\s+/g," ");
    if (strictSearch) {
      assert.equal((head.match(/<title>/gi) ?? []).length, 1, "Duplicate title: " + name);
      assert([...normalizedTitle].length < 60, "Title must be under 60 characters: " + name);
      const length = [...description].length;
      assert(length >= 120 && length <= 155, "Description must contain 120–155 characters: " + name);
      assert.equal(meta.filter(m => m.name === "robots").length, 1, "Expected one robots directive: " + name);
      assert(!meta.some(m => /^(robots|googlebot|bingbot)$/i.test(m.name ?? "") &&
        /\b(none|noindex|nofollow)\b/i.test(m.content)), "Public crawler exclusion: " + name);
      const body = html.split(/<body\b[^>]*>/i)[1] ?? "";
      const main = body.match(/<main\b[^>]*>([\s\S]*?)<\/main>/i)?.[1] ?? "";
      assert(main.includes("<h1") && main.replace(/<[^>]*>/g,"").trim().length>90,
        "Missing prerendered content: " + name);
      assert(tags(body,"a").some(link=>link.href?.startsWith("/")), "No crawlable links: " + name);
      for (const image of tags(body, "img")) {
        assert(image.alt?.trim() || (image.alt === "" && image["aria-hidden"] === "true"), "Missing image alternative: " + name);
        const source = new URL(image.src, mapped.get(name));
        if (source.origin === origin) assert((await stat(resolve(root, source.pathname.slice(1)))).isFile(), "Missing image: "+source.pathname);
      }
    }
    assert(!uniqueTitles.has(normalizedTitle), `Duplicate public title: ${name}`);
    uniqueTitles.add(normalizedTitle);
    for (const [property, value] of [["og:title", normalizedTitle], ["og:description", description]]) {
      const match = meta.filter(m => m.property === property);
      assert.equal(match.length, 1, `Expected one ${property}: ${name}`);
      assert.equal(match[0].content?.trim().replace(/\s+/g," "), value, `OG metadata differs: ${name}`);
    }
    const image = meta.find(m=>m.property==="og:image")?.content;
    assert(image, `Missing OG image: ${name}`);
    assert.equal(new URL(image).origin, origin, `OG image origin differs: ${name}`);
    const imageFile=resolve(root, decodeURIComponent(new URL(image).pathname.slice(1)));
    assert(relative(root,imageFile) && !relative(root,imageFile).startsWith(".."+sep), `Invalid OG image path: ${name}`);
    assert((await stat(imageFile)).isFile(), `OG image missing: ${name}`);
    let jsonLdCount = 0;
    for (const m of head.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (attributes(m[1]).type !== "application/ld+json") continue;
      const data = JSON.parse(m[2]);
      assert.equal(data["@context"], "https://schema.org", `Invalid schema context: ${name}`);
      assert(Array.isArray(data["@graph"]) && data["@graph"].length, `Empty structured data: ${name}`);
      const page = data["@graph"].find(node => node && node["@id"] === mapped.get(name) + "#page");
      assert(page && ["WebPage","AboutPage","CollectionPage","Article","FAQPage"].includes(page["@type"]), `Missing page schema: ${name}`);
      assert.equal(page.url, mapped.get(name), `Schema URL differs: ${name}`);
      assert.equal(page.inLanguage, "fa-IR", `Schema language differs: ${name}`);
      assert(page.name && page.description, `Schema page metadata missing: ${name}`);
      if (strictSearch) {
        const graph = data["@graph"];
        assert.equal(page.description, description, "Description differs from JSON-LD: " + name);
        assert(graph.some(n => n["@type"] === "Organization" && n["@id"] === origin+"/#org"), "Missing organization: "+name);
        if (["index.html","features.html","student-panel.html","download.html"].includes(name)) {
          const app = graph.find(n => n["@type"] === "SoftwareApplication");
          assert(app && app.publisher["@id"] === origin+"/#org" && app.url === origin+"/student-panel.html", "Missing application: "+name);
          assert((await stat(resolve(root,new URL(app.screenshot).pathname.slice(1)))).isFile(), "Missing app screenshot");
        }
        if (name === "faq.html") {
          const body = html.split("</head>")[1];
          assert(page["@type"] === "FAQPage" && page.mainEntity.length > 0, "Missing FAQ schema");
          for (const q of page.mainEntity) assert(body.includes(q.name) && body.includes(q.acceptedAnswer.text), "Invisible FAQ answer");
        }
      }
      if (page["@type"] === "Article") {
        assert.equal(page.mainEntityOfPage, mapped.get(name), `Article canonical differs: ${name}`);
        assert(page.headline && page.author?.["@id"], `Article attribution missing: ${name}`);
      }
      jsonLdCount++;
    }
    assert(jsonLdCount >= 1, `Missing JSON-LD: ${name}`);
  }
  // The public privacy notice describes current processing, not a draft launch
  // gate. Public terms explain order acceptance, without claiming legal approval.
  if (requirePrivacyNotice) {
  const privacy = pageHtml.get("privacy.html");
  assert(privacy, "Missing public privacy notice");
  assert(privacy.includes("<h1>حریم خصوصی و امنیت</h1>"), "Missing privacy heading");
  assert.doesNotMatch(privacy, /privacy-2026-12-25-draft|نسخهٔ حقوقی نهایی تأیید نشده است/);
  for (const label of ["نگهداری اطلاعات", "اصلاح و حذف اطلاعات", "دانش‌آموزان زیر سن قانونی", "مدل بیرونی به‌صورت پیش‌فرض فعال نیست"])
    assert(privacy.includes(label), "Missing privacy notice section: " + label);
  assert(privacy.includes('href="/about.html#direct-support"'), "Privacy support route missing");
  const about=pageHtml.get("about.html");
  const social=about?.match(/<section class="about-social"[\s\S]*?<\/section>/)?.[0];
  assert(social?.includes("ارتباط با ما") && social.includes("@sampastudy"), "Missing About social contacts");
  for (const icon of ["instagram", "telegram", "bale"])
    assert(social.includes("/social.svg#" + icon), "Missing About icon: " + icon);
  assert(about&&about.includes('id="direct-support"')&&about.includes("تغییر برنامهٔ درسی"),"Public contact/about content missing");
  for(const label of ["درخواست‌های من","تغییر مشاور","همراهی مطمئن در مسیر موفقیت","حریم خصوصی و اطلاعات حساب","دربارهٔ مجموعهٔ سمپا"])
    assert(about.includes(label),"Public about route omitted: "+label);
  assert.doesNotMatch(about,/حساب کاربری سمپا نوت از حساب سمپا مشاوره جداست\.|نارضایتی از مشاوره یا رفتار نامناسب/,"About exposes retired public copy");
  assert(about.includes("مشاوران سمپا متعهد به رفتار حرفه‌ای، احترام و همراهی مسئولانه")&&about.includes("بدون واسطه و مستقیم با مدیریت")&&about.includes('href="#direct-support"')&&about.includes("از یک بزرگسال مورد اعتمادت کمک بگیر"),"Direct support and safeguarding guidance must remain available");
  assert(about.includes('href="/app/login/"')&&about.includes('href="/terms.html"')&&about.includes('href="/privacy.html"'),"Public support navigation missing");
  assert(about.indexOf("تغییر برنامهٔ درسی")<about.indexOf("دربارهٔ مجموعهٔ سمپا"),"About must begin with student support rather than ownership");
  assert.doesNotMatch(about,/پیش‌نویس آموزشی|متن هنوز نهایی نشده|متن نهایی نشده|نسخهٔ حقوقی نهایی تأیید نشده|هنوز در سایت اعلام نشده/,"About exposes placeholder copy");
  const terms=pageHtml.get("terms.html");
  assert(terms&&terms.includes("مبلغ و شرایط دقیق هر سفارش قبل از پرداخت در پنل نمایش داده می‌شود"),"Public terms notice missing");
  assert.doesNotMatch(terms,/نسخهٔ حقوقی نهایی تأیید نشده|متن پیشنهادی مسیر جدید|تاریخ تصویب حقوقی نهایی|مسیر جدید هنوز منتشر نشده|نسخهٔ حقوقی نهایی تأیید شده است/,"Public terms exposes workflow or unsupported legal assurance");

  assert(pageHtml.get("faq.html")?.includes("شروع مشاوره و هزینه‌ها"), "Current signup and payment FAQ missing");
  // Production-facing copy must never turn example metrics into student data,
  // or expose internal editorial placeholders in public articles.
  const home = pageHtml.get("index.html");
  for(const slug of ["daily-test-count","finals-konkur-plan","study-report"]) {
    const guide=pageHtml.get(slug+".html");
    assert(guide&&mapped.has(slug+".html")&&guide.includes("<table>")&&guide.includes("studyGuideTable"), "Missing indexed planning guide: "+slug);
    assert(guide.includes("href=\"/study-plan.html\""), "Planning guide must link to weekly plan: "+slug);
  }
  assert(home.includes('id="plans"') && !home.includes("sp-desk-stage"), "Home must provide plans without mounting the demo");
  for (const slug of ["student-panel", "features", "coaches", "faq", "guides", "download"]) {
    assert(home.includes('href="/' + slug + '.html"'), "Missing home link: " + slug);
  }
  const sample = pageHtml.get("student-panel.html");
  assert(sample?.includes("آشنایی با پنل دانش‌آموز") && sample.includes("داده‌های نمونه"), "Example panel disclosure is missing");
  assert(sample.includes("به پروندهٔ واقعی دانش‌آموزان تعلق ندارند"), "Example data must not be presented as a real student record");
  assert.doesNotMatch(sample, /پیش‌نمایش امکانات پنل|پیش‌نمایش پنل دانش‌آموز|داده نمایشی/);
  for (const [name] of mapped) {
    assert.doesNotMatch(pageHtml.get(name), /نویسنده و بازبین نام‌برده: ثبت نشده‌اند|تاریخ آخرین بازبینی: ثبت نشده\.|پیش‌نویس آموزشی تاریخ/, "An internal editorial placeholder leaked into " + name);
  }
  }
  // Crawl links inside generated public HTML, not the live site. This enforces
  // a reachable public page graph and catches broken page/fragment links.
  const neighbors = new Map();
  for (const [name, loc] of mapped) {
    const html = pageHtml.get(name);
    const links = tags(html, "a");
    const outgoing = new Set();
    for (const link of links) {
      if (strictSearch) assert(link.href && !link.href.includes("#/"), "Public navigation needs a real URL: " + name);
      if (!link.href) continue;
      const url = new URL(link.href, loc);
      if (url.protocol === "mailto:" || url.protocol === "tel:") continue;
      assert(["https:", "http:"].includes(url.protocol), `Unexpected public anchor protocol: ${name}`);
      if (url.origin !== origin) continue;
      const target = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
      assert(!url.pathname.startsWith("/api/"), `Public anchor targets API: ${name}`);
      const file = resolve(root, target);
      assert(relative(root,file) && !relative(root,file).startsWith(".."+sep), `Invalid public link: ${name}`);
      if (["app/login/", "app/signup/"].includes(target)) {
        const entry = await readFile(resolve(file,"index.html"), "utf8");
        assert(tags(entry,"meta").some(m=>m.name==="robots" && /\bnoindex\b/.test(m.content)), "Account entry must be noindex");
        continue;
      }
      if (target.endsWith(".html")) {
        assert(mapped.has(target), `Public page links to missing or non-indexed page: ${name} -> ${target}`);
        outgoing.add(target);
        if (url.hash) {
          const hash = decodeURIComponent(url.hash.slice(1));
          if (hash.startsWith("/")) {
            assert(target === "index.html" && ["/login","/signup"].includes(hash), `Unknown app fragment: ${name}`);
          } else {
            const ids = [...pageHtml.get(target).matchAll(/\bid\s*=\s*(?:"([^"]+)"|'([^']+)')/gi)]
              .map((m) => htmlDecode(m[1] ?? m[2]));
            assert(ids.includes(hash), `Missing public fragment: ${name} -> ${target}#${hash}`);
          }
        }
      } else {
        const exists = await stat(file).then((s) => s.isFile()).catch(() => false);
        assert(exists, `Missing public linked asset: ${name} -> ${target}`);
      }
    }
    neighbors.set(name,outgoing);
  }
  const reachable = new Set(), queue = ["index.html"];
  while (queue.length) {
    const current = queue.pop();
    if (reachable.has(current)) continue;
    reachable.add(current);
    for (const next of neighbors.get(current) || []) if (!reachable.has(next)) queue.push(next);
  }
  for (const name of mapped.keys()) assert(reachable.has(name), `Orphan indexed page: ${name}`);

  const robots = await readFile(resolve(root, "robots.txt"), "utf8");
  if (strictSearch) verifyCrawlerPolicy(robots);
  assert(robots.includes("Sitemap: " + origin + "/sitemap.xml"), "robots.txt missing canonical sitemap");
  assert(/^Disallow:\s*\/api\//m.test(robots), "robots.txt must exclude API crawling");
  const llms = await readFile(resolve(root, "llms.txt"), "utf8");
  for (const loc of mapped.values()) assert(llms.includes(loc), `Public page missing from llms.txt: ${loc}`);
  return { publicPages: mapped.size, excludedPages: names.length - mapped.size };
}
