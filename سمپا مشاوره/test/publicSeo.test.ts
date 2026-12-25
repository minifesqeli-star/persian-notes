import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { verifyPublicSeo } from "../seo/verify.mjs";

const site = "https://sampastudy.ir";
const home = (canonical = site + "/", robots = "index,follow", title = "سمپا", description = "مشاوره") =>
  `<!doctype html><html lang="fa" dir="rtl"><head><title>${title}</title><meta name="description" content="${description}"><meta name="robots" content="${robots}"><link rel="canonical" href="${canonical}"><meta property="og:url" content="${canonical}"><meta property="og:title" content="${title}"><meta property="og:description" content="${description}"><meta property="og:image" content="${site}/cover.jpg"><script type="application/ld+json">{"@context":"https://schema.org","@graph":[{"@type":"WebPage","@id":"${canonical}#page","url":"${canonical}","inLanguage":"fa-IR","name":"${title}","description":"${description}"}]}</script></head><body><h1>${title}</h1></body></html>`;

async function fixture(fn: (dir: string) => Promise<void>) {
  const dir = await mkdtemp(join(tmpdir(), "sampa-seo-"));
  try {
    await writeFile(join(dir, "index.html"), home());
    await writeFile(join(dir, "cover.jpg"), "fixture");
    await writeFile(join(dir, "offline.html"), '<html><head><meta name="robots" content="noindex,follow"></head><body>Offline</body></html>');
    await writeFile(join(dir, "robots.txt"), `User-agent: *\nDisallow: /api/\nSitemap: ${site}/sitemap.xml\n`);
    await writeFile(join(dir, "sitemap.xml"), `<urlset><url><loc>${site}/</loc></url></urlset>`);
    await writeFile(join(dir, "llms.txt"), `# Sampa\n- [Home](${site}/)\n`);
    await fn(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}
test("public SEO output accepts indexed home and excluded offline page", async () => {
  await fixture(async (dir) => assert.deepEqual(await verifyPublicSeo(dir), { publicPages: 1, excludedPages: 1 }));
});
test("SEO gate rejects mismatched canonical and unintended noindex", async () => {
  await fixture(async (dir) => {
    await writeFile(join(dir, "index.html"), home(site + "/wrong.html"));
    await assert.rejects(verifyPublicSeo(dir), /Canonical differs/);
    await writeFile(join(dir, "index.html"), home(site + "/", "noindex"));
    await assert.rejects(verifyPublicSeo(dir), /Public page is noindex/);
  });
});
test("SEO gate rejects duplicate sitemap or offline inclusion", async () => {
  await fixture(async (dir) => {
    await writeFile(join(dir, "sitemap.xml"), `<urlset><url><loc>${site}/</loc></url><url><loc>${site}/</loc></url></urlset>`);
    await assert.rejects(verifyPublicSeo(dir), /Duplicate sitemap/);
    await writeFile(join(dir, "sitemap.xml"), `<urlset><url><loc>${site}/</loc></url><url><loc>${site}/offline.html</loc></url></urlset>`);
    await assert.rejects(verifyPublicSeo(dir), /Offline page/);
  });
});

test("SEO gate catches broken internal links and missing in-page targets",async()=>{
  await fixture(async(dir)=>{
    await writeFile(join(dir,"index.html"),home().replace("</body>",'<a href="/missing.html">missing</a></body>'));
    await assert.rejects(verifyPublicSeo(dir),/missing or non-indexed page/);
    await writeFile(join(dir,"index.html"),home().replace("</body>",'<a href="#missing">missing</a></body>'));
    await assert.rejects(verifyPublicSeo(dir),/Missing public fragment/);
  });
});
test("SEO gate rejects an orphan indexed page and accepts it after adding an internal link",async()=>{
  await fixture(async(dir)=>{
    const guide=home(site+"/guide.html", "index,follow", "راهنما", "راهنمای مطالعه");
    await writeFile(join(dir,"guide.html"),guide);
    await writeFile(join(dir,"sitemap.xml"),`<urlset><url><loc>${site}/</loc></url><url><loc>${site}/guide.html</loc></url></urlset>`);
    await writeFile(join(dir,"llms.txt"),`# Sampa\n- [Home](${site}/)\n- [Guide](${site}/guide.html)\n`);
    await assert.rejects(verifyPublicSeo(dir),/Orphan indexed page/);
    await writeFile(join(dir,"index.html"),home().replace("</body>",'<a href="/guide.html">راهنما</a></body>'));
    assert.equal((await verifyPublicSeo(dir)).publicPages,2);
  });
});

test("SEO gate catches inconsistent preview and page schema", async () => {
  await fixture(async dir => {
    await writeFile(join(dir,"index.html"),home().replace('property="og:title" content="سمپا"','property="og:title" content="دیگر"'));
    await assert.rejects(verifyPublicSeo(dir), /OG metadata differs/);
    await writeFile(join(dir,"index.html"),home().replace('"inLanguage":"fa-IR"','"inLanguage":"en"'));
    await assert.rejects(verifyPublicSeo(dir), /Schema language differs/);
  });
});
