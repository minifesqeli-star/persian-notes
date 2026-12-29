import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { withPublicPrices, withPublicRoster } from "../api/publicSearch";
import { reviewedCoachProfile } from "../coachPublicProfile";
import { verifyCrawlerPolicy } from "../seo/verify.mjs";

const shell =
  '<script type="application/ld+json">{"@graph":[{"@type":"Service"}]}</script>' +
  '<span class="sp-no-price" data-price-tier="base">offline</span>' +
  '<span class="sp-no-price" data-price-tier="all">offline</span>';

test("public HTML and offers schema agree on introductory toman and IRR prices", () => {
  const available = {
    tier: "base",
    amount: 1990000,
    firstMonth: 1190000,
    days: 30,
  };
  const page = withPublicPrices(shell, [available]);
  assert.match(page, /۱٬۱۹۰٬۰۰۰/);
  assert.match(page, /تمدید ۳۰ روزه · ۱٬۹۹۰٬۰۰۰ تومان/);
  const graph = JSON.parse(page.match(/<script[^>]*>(.*?)<\/script>/)![1])[
    "@graph"
  ];
  assert.equal(graph[0].offers.length, 1);
  assert.equal(graph[0].offers[0].priceCurrency, "IRR");
  assert.equal(graph[0].offers[0].price, available.firstMonth * 10);
  assert.doesNotMatch(withPublicPrices(shell, []), /"offers"|ماه اول/);
  assert.throws(() => withPublicPrices(shell, [available, available]));
  assert.throws(() => withPublicPrices(shell, [{ ...available, amount: -1 }]));
});

test("prerendered directory escapes public fields and only links reviewed profiles", () => {
  const approved = reviewedCoachProfile(
    { fields: ["تجربی"], education: "تحصیلات نمونه" },
    true,
    "2026-12-25T00:00:00Z",
  );
  const uid = "a".repeat(24),
    other = "b".repeat(24);
  const page = withPublicRoster(
    '<head></head><div data-public-roster=""></div>',
    [
      { uid, name: "مشاور <نمونه>", publicProfile: approved, bio: "HIDDEN" },
      { uid: other, name: "نمونه دوم", bio: "PRIVATE" },
      { uid: "c".repeat(24), name: "private@example.invalid" },
    ],
  );
  assert.match(page, /مشاور &lt;نمونه&gt;/);
  assert.ok(page.includes('href="/coach/' + uid + '"'));
  assert.doesNotMatch(page, /HIDDEN|PRIVATE|private@|<نمونه>|approvedAt/);
  assert.ok(!page.includes(other));
  const snapshot = JSON.parse(
    page.match(/id="public-roster">([^<]+)<\/script>/)![1],
  );
  assert.equal(snapshot[0].name, "مشاور <نمونه>");
  assert.equal(snapshot[0].uid, uid);
  assert.equal(snapshot[1].uid, undefined);
});

test("search agents can crawl public pages but not the private app or API", async () => {
  const robots = await readFile(
    new URL("../public/robots.txt", import.meta.url),
    "utf8",
  );
  verifyCrawlerPolicy(robots);
  for (const broken of [
    robots.replace("Allow: /", "Disallow: /"),
    robots.replace("Disallow: /app/", ""),
    robots.replace("User-agent: GPTBot", "User-agent: OAI-SearchBot"),
  ])
    assert.throws(() => verifyCrawlerPolicy(broken));
});
