import { z } from "zod";
export const COACH_FIELDS=["تجربی","ریاضی","انسانی"] as const;
const publicText=(max:number)=>z.string().trim().max(max).refine(value=>{
  const ascii=value.replace(/[۰-۹٠-٩]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".includes(c)?"۰۱۲۳۴۵۶۷۸۹".indexOf(c):"٠١٢٣٤٥٦٧٨٩".indexOf(c)));
  return !/@|https?:\/\/|(?:0?9\d{9})/.test(ascii.replace(/[\s()-]/g,""));
},"اطلاعات تماس یا لینک خصوصی در معرفی عمومی وارد نکنید.");
export const coachProfileDraft = z.object({
  fields:z.array(z.enum(COACH_FIELDS)).min(1).max(3).refine(v=>new Set(v).size===v.length),
  education:publicText(140).default(""),
  photoPath:z.string().regex(/^\/coaches\/[a-zA-Z0-9_-]{1,80}\.(?:webp|png|jpg|jpeg)$/).optional(),
  rank:z.number().int().positive().max(9999999).optional(),
  rankContext:publicText(140).default(""),
  followUp:publicText(2000).default(""),
}).refine(value=>value.rank===undefined||value.rankContext.length>0,"برای رتبه، سال/رشته یا دامنهٔ رتبه را مشخص کنید.");
export type CoachProfileDraft=z.infer<typeof coachProfileDraft>;
export type ApprovedCoachProfile=CoachProfileDraft & {approvedAt:string};
export function readApprovedCoachProfile(value:unknown):ApprovedCoachProfile|undefined {
  if(!value||typeof value!=="object")return undefined;
  const raw=value as Record<string,unknown>;
  if(typeof raw.approvedAt!=="string"||!Number.isFinite(Date.parse(raw.approvedAt)))return undefined;
  const checked=coachProfileDraft.safeParse(raw);
  if(!checked.success)return undefined;
  return {...checked.data,approvedAt:new Date(raw.approvedAt).toISOString()};
}
export function reviewedCoachProfile(draft:unknown,confirmed:boolean,approvedAt:string):ApprovedCoachProfile {
  if(!confirmed)throw Error("بازبینی و تأیید پروفایل عمومی الزامی است.");
  const approved=readApprovedCoachProfile({...coachProfileDraft.parse(draft),approvedAt});
  if(!approved)throw Error("زمان تأیید معتبر نیست.");
  return approved;
}
