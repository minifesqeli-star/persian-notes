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

export async function verifyPublicSeo(dir = "dist", origin = ROOT) {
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

  for (const name of names) {
    const html = await readFile(resolve(root, name), "utf8");
    const head = html.match(/<head\b[^>]*>([\s\S]*?)<\/head>/i)?.[1] ?? "";
    assert(head, `Missing head: ${name}`);
    const meta = tags(head, "meta");
    const robots = meta.find((m) => m.name === "robots")?.content ?? "";
    if (!mapped.has(name)) {
      assert(/\bnoindex\b/i.test(robots), `Unlisted HTML must be noindex: ${name}`);
      continue;
    }

    assert(!/\bnoindex\b/i.test(robots), `Public page is noindex: ${name}`);
    const canonical = tags(head, "link").filter((m) => m.rel === "canonical");
    assert.equal(canonical.length, 1, `Expected one canonical: ${name}`);
    assert.equal(canonical[0].href, mapped.get(name), `Canonical differs from sitemap: ${name}`);
    const descriptions = meta.filter((m) => m.name === "description");
    assert.equal(descriptions.length, 1, `Expected one description: ${name}`);
    assert(descriptions[0].content?.trim(), `Empty description: ${name}`);
    assert.equal((html.match(/<h1\b/gi) ?? []).length, 1, `Expected one H1: ${name}`);
    const rootHtml = tags(html, "html")[0];
    assert(rootHtml?.lang?.startsWith("fa") && rootHtml.dir === "rtl", `Expected Persian RTL: ${name}`);
    const og = meta.filter((m) => m.property === "og:url");
    assert.equal(og.length, 1, `Expected one og:url: ${name}`);
    assert.equal(og[0].content, mapped.get(name), `OG URL differs: ${name}`);
    const title = head.match(/<title>([\s\S]*?)<\/title>/i)?.[1]?.trim();
    assert(title, `Missing page title: ${name}`);
    let jsonLdCount = 0;
    for (const m of head.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      if (attributes(m[1]).type !== "application/ld+json") continue;
      const data = JSON.parse(m[2]);
      assert.equal(data["@context"], "https://schema.org", `Invalid schema context: ${name}`);
      assert(Array.isArray(data["@graph"]) && data["@graph"].length, `Empty structured data: ${name}`);
      jsonLdCount++;
    }
    assert(jsonLdCount >= 1, `Missing JSON-LD: ${name}`);
  }
  const robots = await readFile(resolve(root, "robots.txt"), "utf8");
  assert(robots.includes("Sitemap: " + origin + "/sitemap.xml"), "robots.txt missing canonical sitemap");
  assert(/^Disallow:\s*\/api\//m.test(robots), "robots.txt must exclude API crawling");
  const llms = await readFile(resolve(root, "llms.txt"), "utf8");
  for (const loc of mapped.values()) assert(llms.includes(loc), `Public page missing from llms.txt: ${loc}`);
  return { publicPages: mapped.size, excludedPages: names.length - mapped.size };
}
