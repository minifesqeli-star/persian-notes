import {confirmedCoachRoster,normalizeCoachRosterName} from "./coachRoster";
import {readApprovedCoachProfile, reviewedCoachProfile, type ApprovedCoachProfile} from "./coachPublicProfile";

// Management explicitly supplied the five profiles, portraits and fields and
// requested publication. Apply that single approved roster update to existing
// accounts; never create accounts, allocate capacity, or revive withdrawn data.
export const ROSTER_PUBLICATION_VERSION="2026-12-28-owner-approved";
// The public roster endpoint confirmed these existing account IDs. Binding
// both UID and full name prevents a newly-created namesake inheriting a photo.
export const APPROVED_ROSTER_UIDS:Readonly<Record<string,string>>={
 "آرمین کهندل":"6b2aaa194f72377ff83ac5d4",
 "پرهام حاجی آقا":"6b2638246040b6c7f9d98c05",
 "سینا پیرزاد":"6b240a0ad35fe894ff0c82a5",
 "مهدیس مالکی":"6b240eedd35fe894ff0c82a7",
 "سارا اصولی":"6b240f58d35fe894ff0c82a9",
};
type Row={uid?:unknown;name?:unknown;active?:unknown;publicProfile?:unknown;publicProfileWithdrawnAt?:unknown;publicProfileRosterVersion?:unknown};
export function rosterPublicationCandidates(rows:readonly Row[],eligible:ReadonlySet<string>,at:string,bindings:Readonly<Record<string,string>>=APPROVED_ROSTER_UIDS):{uid:string;name:string;profile:ApprovedCoachProfile}[]{
 const names=new Map<string,number>();
 for(const row of rows)if(typeof row.name==="string"&&confirmedCoachRoster(row.name)){
  const name=normalizeCoachRosterName(row.name);
  names.set(name,(names.get(name)??0)+1);
 }
 const updates:{uid:string;name:string;profile:ApprovedCoachProfile}[]=[];
 for(const row of rows){
  if(row.active!==true||typeof row.uid!=="string"||!(/^[0-9a-f]{24}$/).test(row.uid)||!eligible.has(row.uid)||typeof row.name!=="string"||bindings[normalizeCoachRosterName(row.name)]!==row.uid||names.get(normalizeCoachRosterName(row.name))!==1||row.publicProfile||row.publicProfileWithdrawnAt||row.publicProfileRosterVersion)continue;
  const entry=confirmedCoachRoster(row.name);
  if(!entry?.photoPath||!entry.education)continue;
  const profile=reviewedCoachProfile({fields:[...entry.fields],education:entry.education,photoPath:entry.photoPath,
   ...(entry.declaredRank!==undefined?{rank:entry.declaredRank,rankContext:entry.rankContext??"طبق معرفی رسمی سمپا"}:{}),followUp:entry.followUp??""},true,at);
  updates.push({uid:row.uid,name:row.name,profile});
 }
 return updates;
}

// Candidate for the one-time owner-approved introduction refresh. It only
// updates untouched profiles seeded by the previous roster publication. Manual
// approval, drafts, withdrawal and duplicate names take precedence.
export const ROSTER_BIO_UPDATE_VERSION="2026-12-30-owner-approved-full-introductions";
const SHORT_BIO_UPDATE_VERSION="2026-12-30-owner-approved-introductions";
const previousShortBios:Readonly<Record<string,string>>={
  "مهدیس مالکی": "در مشاوره با صبر، مسئولیت‌پذیری و تعهد پیش می‌روم. ابتدا توانایی‌های هر دانش‌آموز را می‌شناسم و با پیگیری مستمر، در روزهای سخت هم همراهش هستم. تلاش می‌کنم تجربه‌های خودم را در مسیر مطالعه و کنکور با او به اشتراک بگذارم.",
  "سارا اصولی": "برای هر دانش‌آموز ابتدا شرایط تحصیلی‌اش را می‌شناسم، عملکرد آزمون‌ها و نقاط قوت و ضعفش را بررسی می‌کنم و راهکار متناسب می‌دهم. کمک می‌کنم روش درست مطالعه، شناخت اشتباهات و مدیریت زمان را یاد بگیرد و با استمرار و اعتمادبه‌نفس پیش برود."
};
type BioRow=Row&{publicProfileDraft?:unknown};
export function rosterBioRefreshCandidates(rows:readonly BioRow[],eligible:ReadonlySet<string>,at:string){
 const targets=["سارا اصولی","مهدیس مالکی"] as const;
 const result:{uid:string;name:string;previous:ApprovedCoachProfile;previousVersion:string;profile:ApprovedCoachProfile}[]=[];
 for(const name of targets){
  const matching=rows.filter(row=>typeof row.name==="string"&&normalizeCoachRosterName(row.name)===name);
  if(matching.length!==1)continue;
  const row=matching[0],entry=confirmedCoachRoster(name),uid=APPROVED_ROSTER_UIDS[name];
  if(row.name!==name||row.uid!==uid||row.active!==true||!eligible.has(uid)||row.publicProfileWithdrawnAt||row.publicProfileDraft||![ROSTER_PUBLICATION_VERSION,SHORT_BIO_UPDATE_VERSION].includes(String(row.publicProfileRosterVersion))||!entry?.photoPath||!entry.education||!entry.followUp||!entry.rankContext||entry.declaredRank===undefined)continue;
  const old=readApprovedCoachProfile(row.publicProfile);
  if(!old||old.photoPath!==entry.photoPath||old.rank!==entry.declaredRank||old.fields.length!==entry.fields.length||!entry.fields.every(field=>old.fields.includes(field)))continue;
  const original=row.publicProfileRosterVersion===ROSTER_PUBLICATION_VERSION&&old.education==="دانشجوی دندان‌پزشکی ارومیه"&&old.rankContext==="طبق معرفی رسمی سمپا"&&old.followUp==="";
  const shortened=(old.education===entry.education||(name==="سارا اصولی"&&old.education==="دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه"))&&old.rankContext===entry.rankContext&&old.followUp===previousShortBios[name];
  if(!original&&!shortened)continue;
  // Refuse unknown/manual profile properties rather than silently dropping them.
  if(Object.keys(row.publicProfile as object).some(k=>!Object.prototype.hasOwnProperty.call(old,k)))continue;
  const profile=reviewedCoachProfile({...old,education:entry.education,rankContext:entry.rankContext,followUp:entry.followUp},true,at);
  result.push({uid,name,previous:old,previousVersion:String(row.publicProfileRosterVersion),profile});
 }
 return result;
}

// 31 December: new first-person introductions for the two named advisors;
// shorten Sara's public education label without altering her approved bio.
// Only previously owner-seeded exact profiles migrate; a manual edit, draft,
// withdrawal, duplicate identity or inactive/blocked account always wins.
export const ROSTER_DEC31_UPDATE_VERSION="2026-12-31-owner-approved-introductions";
export function rosterDec31RefreshCandidates(rows:readonly BioRow[],eligible:ReadonlySet<string>,at:string){
 const result:{uid:string;name:string;previous:ApprovedCoachProfile;previousVersion:string;profile:ApprovedCoachProfile}[]=[];
 for(const name of ["سینا پیرزاد","پرهام حاجی آقا","سارا اصولی"] as const){
  const matching=rows.filter(row=>typeof row.name==="string"&&normalizeCoachRosterName(row.name)===name);
  if(matching.length!==1)continue;
  const row=matching[0],entry=confirmedCoachRoster(name),uid=APPROVED_ROSTER_UIDS[name];
  if(row.name!==name||row.uid!==uid||row.active!==true||!eligible.has(uid)||row.publicProfileWithdrawnAt||row.publicProfileDraft||!entry?.photoPath||!entry.education||!entry.followUp||entry.declaredRank===undefined)continue;
  const old=readApprovedCoachProfile(row.publicProfile);
  if(!old||old.photoPath!==entry.photoPath||old.rank!==entry.declaredRank||old.fields.length!==entry.fields.length||!entry.fields.every(field=>old.fields.includes(field)))continue;
  if(Object.keys(row.publicProfile as object).some(k=>!Object.prototype.hasOwnProperty.call(old,k)))continue;
  const wasSaraFull=name==="سارا اصولی"&&row.publicProfileRosterVersion===ROSTER_BIO_UPDATE_VERSION&&old.education==="دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه"&&old.rankContext===entry.rankContext&&old.followUp===entry.followUp;
  const wasBlank=(name==="سینا پیرزاد"||name==="پرهام حاجی آقا")&&row.publicProfileRosterVersion===ROSTER_PUBLICATION_VERSION&&old.education===entry.education&&old.rankContext==="طبق معرفی رسمی سمپا"&&old.followUp==="";
  if(!wasSaraFull&&!wasBlank)continue;
  const profile=reviewedCoachProfile({...old,education:entry.education,followUp:entry.followUp},true,at);
  result.push({uid,name,previous:old,previousVersion:String(row.publicProfileRosterVersion),profile});
 }
 return result;
}
