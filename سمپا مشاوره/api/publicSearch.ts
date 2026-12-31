import { setTimeout as delay } from "node:timers/promises";
import { readFile } from "node:fs/promises";
import { readPublicCoaches, readPublishedCoach } from "../publicCoach";
import { coachFieldLabel } from "../coachRoster";
import { plans } from "../src/publicContent";
import { readPublicOffers, type PublicOffer } from "../src/publicOfferState";
import { publicPlanTiers } from "../src/publicPlanPreview";

const escape = (text: string) =>
  text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const money = (amount: number) => amount.toLocaleString("fa-IR");
const graphTag =
  /(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/;

// Only the same public fields used in the visible HTML. React keeps them
// read-only during a refresh or if a renderer cannot reach the API.
function withSnapshot(html: string, key: "offers" | "roster", rows: unknown[]) {
  const json = JSON.stringify(rows).replaceAll("<", "\\u003c");
  return html.replace(
    "</head>",
    () =>
      '<script type="application/json" id="public-' +
      key +
      '">' +
      json +
      "</script></head>",
  );
}

function price(offer: PublicOffer) {
  const duration = money(offer.days) + " روز";
  const first = offer.firstMonth;
  return (
    '<div class="sp-first-price"><strong>' +
    money(first ?? offer.amount) +
    "</strong><span>تومان</span><small>" +
    (first ? "ماه اول" : duration) +
    "</small></div>" +
    (first
      ? '<small class="sp-renew">تمدید ' +
        duration +
        "ه · " +
        money(offer.amount) +
        " تومان</small>"
      : "")
  );
}

// The same advertised amount, currency and period for both public pages.
export function publicOfferSchema(offer: PublicOffer, url: string) {
  const plan = plans[publicPlanTiers.indexOf(offer.tier)];
  return {
    "@type": "Offer",
    name: plan.name,
    description:
      (offer.firstMonth ? "ماه اول" : "هزینه دوره") +
      " · " + money(offer.days) + " روز" +
      (offer.firstMonth ? " · تمدید " + money(offer.amount) + " تومان" : ""),
    price: (offer.firstMonth ?? offer.amount) * 10,
    priceCurrency: "IRR",
    url,
  };
}

// Only advertised prices after the same validation, tax and first-month policy
// as /api/offers. This presentation cannot select a plan or create an order.
export function withPublicPrices(html: string, raw: unknown) {
  const offers = readPublicOffers(raw);
  const schema: object[] = [];
  const visible = html.replace(
    /<span class="sp-no-price" data-price-tier="(base|smart|all)">[\s\S]*?<\/span>/g,
    (_, tier) => {
      const offer = offers.find((row) => row.tier === tier);
      if (!offer) return '<span class="sp-no-price">تعرفهٔ فعال ندارد</span>';
      schema.push(publicOfferSchema(offer, "https://sampastudy.ir/#name-" + tier));
      return price(offer);
    },
  );
  if (!schema.length) return visible;
  return withSnapshot(visible, "offers", offers).replace(
    graphTag,
    (_, open, json, close) => {
      const data = JSON.parse(json);
      const service = data["@graph"].find(
        (item: Record<string, unknown>) => item["@type"] === "Service",
      );
      if (service) service.offers = schema;
      return open + JSON.stringify(data).replaceAll("<", "\\u003c") + close;
    },
  );
}

// Use only the approved public projection. Do not copy biographies, account
// names, approval records or raw database objects into the document.
export function withPublicRoster(html: string, raw: unknown) {
  const rows = readPublicCoaches(raw).map((c) => {
    const approved = readPublishedCoach(c);
    return {
      name: c.name,
      fields: c.serviceFields?.map(coachFieldLabel).join("، "),
      education: approved?.profile.education,
      uid: approved?.uid,
    };
  });
  if (!rows.length) return html;
  const cards = rows.map(
    ({ name, fields, education, uid }) =>
      '<article class="sp-coach"><h2 dir="auto">' +
      escape(name) +
      "</h2>" +
      (fields ? "<p>" + escape(fields) + "</p>" : "") +
      (education ? "<p>" + escape(education) + "</p>" : "") +
      (uid
        ? '<a href="/coach/' + uid + '">معرفی ' + escape(name) + "</a>"
        : "") +
      "</article>",
  );
  return withSnapshot(html, "roster", rows).replace(
    '<div data-public-roster="">',
    () => '<div class="sp-coaches">' + cards.join("") + "</div><div>",
  );
}

// Every visitor receives the same document. No stored snapshot can outlive
// a price or eligibility change. On errors/malformed data/timeout use the
// numeric-claim-free generated fallback rather than a stale result.
export async function freshPublicSnapshot(
  document: string,
  read: () => Promise<unknown>,
  decorate: (document: string, raw: unknown) => string,
) {
  const timeout = new AbortController();
  try {
    const data = await Promise.race([
      read(),
      delay(1200, undefined, { signal: timeout.signal, ref: false }),
    ]);
    return data === undefined ? document : decorate(document, data);
  } catch {
    return document;
  } finally {
    timeout.abort();
  }
}

export async function publicDocument(
  name: "index" | "coaches",
  read: () => Promise<unknown>,
) {
  const html = await readFile(
    new URL("../dist/" + name + ".html", import.meta.url),
    "utf8",
  );
  return freshPublicSnapshot(html, read, name === "index" ? withPublicPrices : withPublicRoster);
}
