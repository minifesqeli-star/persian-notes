import { coachServiceFields } from "./coachRoster";
import { readApprovedCoachProfile, type ApprovedCoachProfile, type CoachProfileDraft } from "./coachPublicProfile";
function publicName(raw:unknown):string|undefined {
  if(typeof raw!=="string")return undefined;
  const name=raw.replace(/\s+/g," ").trim();
  const ascii=name.replace(/[۰-۹٠-٩]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".includes(c)?"۰۱۲۳۴۵۶۷۸۹".indexOf(c):"٠١٢٣٤٥٦٧٨٩".indexOf(c)));
  return name&&name.length<=140&&!/@|https?:|www\.|\d{7,}/i.test(ascii.replace(/[\s()+-]/g,""))?name:undefined;
}
export type PublicCoach = {
  uid: string;
  name: string;
  bio: string;
  profile?: ApprovedCoachProfile;
  serviceFields?: ReturnType<typeof coachServiceFields>;
};

// The coach's displayed name is public, but login identifiers are not.
// Keep this projection shared by the API and the page so an older server
// response cannot accidentally render an email address as a coach's name.
export function readPublicCoaches(raw: unknown): PublicCoach[] {
  if (!Array.isArray(raw)) throw new Error("Invalid coaches response");
  const result: PublicCoach[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const { uid, name, bio, publicProfile, profile } = item as Record<string, unknown>;
    const displayName=publicName(name);
    if (
      typeof uid !== "string" ||
      !/^[0-9a-f]{24}$/.test(uid) ||
      seen.has(uid) ||
      !displayName
    ) continue;
    seen.add(uid);
    const reviewed=readApprovedCoachProfile(publicProfile??profile);
    const serviceFields=coachServiceFields(displayName,reviewed?.fields);
    result.push({ uid, name: displayName, bio: typeof bio === "string" ? bio : "", ...(reviewed?{profile:reviewed}:{}), ...(serviceFields.length?{serviceFields}:{}) });
  }
  return result;
}

/** Public detail pages require the explicit administrator-reviewed profile.
 * Legacy bio, account attributes, approval timestamps and private drafts are
 * deliberately excluded even if provided by a caller. */
export type PublishedCoachProfile = { uid: string; name: string; profile: CoachProfileDraft };
export function readPublishedCoach(raw: unknown): PublishedCoachProfile | undefined {
  const coach = readPublicCoaches([raw])[0];
  if (!coach?.profile) return undefined;
  const name=coach.name;
  const {fields,education,photoPath,rank,rankContext,followUp}=coach.profile;
  return {uid:coach.uid,name,profile:{fields:coachServiceFields(name,fields).slice(),education,...(photoPath?{photoPath}:{}),...(rank!==undefined?{rank}:{}),rankContext,followUp}};
}
export function publicCoachProfileHref(coach: unknown): string | undefined {
  const published=readPublishedCoach(coach);
  return published ? "/coach/"+published.uid : undefined;
}
