/** Draft first-party UTM taxonomy; creates strings only, never tracks or sends any data. */
const sourceMedium = {
  instagram:"social", telegram:"social", divar:"classified", search:"organic", referral:"referral",
} as const;
const campaigns = ["education-30days","exam-comparison","website-intro","parent-guide"] as const;
const destinations = ["/","/plans.html","/consulting.html","/guides.html","/exam-analysis.html","/exam-percentage.html","/parent-checklist.html"] as const;
export function campaignLink(source:string,campaign:string,destination:string) {
  if (!Object.hasOwn(sourceMedium,source)) throw Error("Unknown source");
  if (!(campaigns as readonly string[]).includes(campaign)) throw Error("Unknown campaign");
  if (!(destinations as readonly string[]).includes(destination)) throw Error("Unknown public destination");
  const url = new URL(destination,"https://sampastudy.ir");
  url.searchParams.set("utm_source",source);
  url.searchParams.set("utm_medium",sourceMedium[source as keyof typeof sourceMedium]);
  url.searchParams.set("utm_campaign",campaign);
  return url.href;
}
