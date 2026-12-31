import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { Router, type Request } from "express";
import { ownerPolicyV2, ownerPolicyV2Text } from "../legalPolicyV2";
import { purchaseV2Copy } from "../seo/purchaseV2Copy.mjs";
import { planComparison } from "../seo/planComparison.mjs";
import { plans } from "../src/publicContent";

/** A presentation-only resolver. The caller MUST return a contract only
 * after the same independent server-owned release decision that permits V2
 * checkout. This module is not a legal approval, order or feature gate. */
export type ReleasedPublicTerms = Readonly<{version:string; content:string; contentDigest:string}>;
type DocumentName = "terms" | "plans" | "consulting";
type ResolveTerms = (req: Request) => Promise<ReleasedPublicTerms | undefined>;
type ReadDocument = (name: DocumentName) => Promise<string>;
const documentNames: DocumentName[] = ["terms", "plans", "consulting"];
const sha = (s:string) => createHash("sha256").update(s,"utf8").digest("hex");
const esc = (s:string) => s.replaceAll("&","&amp;").replaceAll("<","&lt;").replaceAll(">","&gt;").replaceAll('"',"&quot;").replaceAll("'","&#39;");
const allowedCopyLink = new Set(["/about.html#direct-support","/privacy.html","/plans.html","/#plans"]);

/* Verify content integrity, not independent approval: the resolver supplies
 * that authority. A wrong/unknown reviewed policy can never select this
 * copy. Do not inspect or reflect the supplier suffix in public pages: the
 * full contract is shown by the authenticated checkout before acceptance. */
function matchesReleasedPolicy(terms:ReleasedPublicTerms|undefined): terms is ReleasedPublicTerms {
  return !!terms && terms.version === ownerPolicyV2.version &&
    typeof terms.content === "string" &&
    terms.content.startsWith(ownerPolicyV2Text+"\n\nاطلاعات ارائه‌دهنده و راه شکایت\n") &&
    typeof terms.contentDigest === "string" &&
    /^[a-f0-9]{64}$/.test(terms.contentDigest) && terms.contentDigest === sha(terms.content);
}

/** Only allow the fixed internal links in curated copy; every text
 * fragment and every other tag is escaped. No contract or user text is HTML. */
function renderCopyText(text:string) {
  let html="", pos=0;
  for(const match of text.matchAll(/<a href="([^"]+)">([^<]+)<\/a>/g)) {
    const at=match.index!;
    html+=esc(text.slice(pos,at));
    html+=allowedCopyLink.has(match[1])
      ? '<a href="'+esc(match[1])+'">'+esc(match[2])+'</a>'
      : esc(match[0]);
    pos=at+match[0].length;
  }
  return html+esc(text.slice(pos));
}
function sectionsHtml(sections:ReadonlyArray<ReadonlyArray<string>>) {
  const links:string[]=[], paragraphs:string[]=[];
  sections.forEach(([title,text],i)=>{
    const id="reading-section-"+(i+1);
    links.push('<li><a href="#'+id+'">'+esc(title)+'</a></li>');
    paragraphs.push('<h2 id="'+id+'">'+esc(title)+'</h2><p>'+renderCopyText(text)+'</p>');
  });
  return {
    contents: '<details class="reading-contents" aria-label="فهرست مطالب"><summary>فهرست مطالب</summary><ol>'+links.join("")+'</ol></details>',
    body: paragraphs.join(""),
  };
}
// Update the old-flow metadata in the generated document alongside the body.
function metadataDescription(html:string, name:DocumentName, description:string) {
  const safe=esc(description);
  let updated=html.replace(/(<meta\s+(?:name|property)="(?:description|og:description|twitter:description)"\s+content=")[^"]*(")/g,(_,start,end)=>start+safe+end);
  updated=updated.replace(/(<script type="application\/ld\+json">)([\s\S]*?)(<\/script>)/,(_,start,json,end)=>{
    const data=JSON.parse(json);
    if(!Array.isArray(data?.["@graph"])) throw Error("PUBLIC_PURCHASE_PAGE_SCHEMA_REQUIRED");
    const page=data["@graph"].find((n:unknown)=>typeof n==="object"&&n!==null&&
      (n as Record<string,unknown>).url==="https://sampastudy.ir/"+name+".html"&&
      (n as Record<string,unknown>)["@type"]==="WebPage");
    if(!page)throw Error("PUBLIC_PURCHASE_PAGE_SCHEMA_REQUIRED");
    page.description=description;
    return start+JSON.stringify(data).replaceAll("<","\\u003c")+end;
  });
  return updated;
}
/** Replace only the generated article. Header, logo, linked styles,
 * canonical URL, nav and footer remain the existing brand page. */
export function renderPurchaseV2PublicDocument(
  html:string, name:DocumentName, terms:ReleasedPublicTerms|undefined
): string|undefined {
  if(!matchesReleasedPolicy(terms))return undefined;
  const article=html.match(/<article>([\s\S]*?)<\/article>/);
  if(!article||!/<h1>[^<]+<\/h1>/.test(article[1]))return undefined;
  const heading=article[1].match(/<h1>[^<]+<\/h1>/)![0];
  const copy=name==="terms"?purchaseV2Copy.terms:name==="consulting"?purchaseV2Copy.consulting:purchaseV2Copy.plans;
  const lead=name==="plans"?"سه طرح مشاوره با دورهٔ ۳۰روزه را مقایسه کن. پس از پرداخت تأییدشده، پرونده تکمیل می‌شود و دوره از تخصیص معتبر مشاور آغاز خواهد شد.":
    name==="terms"?purchaseV2Copy.terms.lead:purchaseV2Copy.consulting.lead;
  const rendered=sectionsHtml(copy.sections);
  const notice=name==="terms"
    ? '<aside class="reading-editorial reading-legal-status" aria-label="شرایط خرید جاری" data-terms-version="'+esc(terms.version)+'" data-terms-digest="'+esc(terms.contentDigest)+'"><p>شرایط کامل و نسخه‌دار هر سفارش قبل از پذیرش خرید در پنل ارائه می‌شود. شرایط پذیرفته‌شدهٔ سفارش‌های قبلی و حقوق مربوط به آن‌ها محفوظ است. برای چاپ یا ذخیرهٔ این صفحه از گزینهٔ چاپ مرورگر استفاده کن.</p></aside>'
    : "";
  const comparison=name==="plans"?planComparison(plans):"";
  const body="<article>"+heading+'<p class="lead">'+esc(lead)+"</p>"+notice+rendered.contents+comparison+rendered.body+"</article>";
  const description=name==="terms"
    ? "این صفحه خلاصهٔ شرایط خرید طرح‌های سمپا، آغاز دوره پس از تخصیص مشاور، نحوه پرداخت، انصراف و پیگیری درخواست بازپرداخت را توضیح می‌دهد."
    : name==="consulting"
      ? "ابتدا حساب بساز و طرح مناسب رشته‌ات را انتخاب کن. پس از تأیید پرداخت، پرونده را کامل کن. دورهٔ مشاوره کنکور از تخصیص معتبر مشاور شروع می‌شود."
      : lead;
  return metadataDescription(html.replace(article[0],()=>body),name,description);
}
const defaultRead:ReadDocument = (name) => readFile(new URL("../dist/"+name+".html",import.meta.url),"utf8");
/** Mount before static files, using the SAME trusted resolver as the public
 * availability indicator. Undefined, bad content, or unavailable build
 * assets fall through to the unchanged generated legacy public documents. */
export function createPurchaseV2PublicDocuments(
  resolveTerms:ResolveTerms,
  readDocument:ReadDocument=defaultRead,
  decoratePlans?: (html:string)=>Promise<string>,
) {
  const router=Router();
  for(const name of documentNames) router.get("/"+name+".html",async(req,res,next)=>{
    try {
      const terms=await resolveTerms(req);
      if(!matchesReleasedPolicy(terms))return next();
      const html=await readDocument(name);
      const updated=renderPurchaseV2PublicDocument(html,name,terms);
      if(!updated)return next();
      // Never cache a public-mode response across release-state changes.
      let document=updated;
      // Pricing is only a public read-only decoration AFTER the existing
      // independent V2 policy decision. A price failure must not discard the
      // approved V2 copy or divert the user into the legacy purchase flow.
      if(name==="plans"&&decoratePlans)try{document=await decoratePlans(document)}catch{}
      res.set("Cache-Control","private, no-store");
      res.type("html").send(document);
    }catch { next(); }
  });
  return router;
}
