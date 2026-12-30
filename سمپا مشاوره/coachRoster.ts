import type { COACH_FIELDS } from "./coachPublicProfile";
type CoachField = typeof COACH_FIELDS[number];
type RosterEntry = {fields:readonly CoachField[];photoPath?:string;education?:string;declaredRank?:number;rankContext?:string;followUp?:string};

// Owner-confirmed service assignments, distinct from capacity or consent
// to publish a biography. Match complete display names, never initials,
// email addresses, inferred fields, or substrings.
const roster: Record<string,RosterEntry> = {
  "آرمین کهندل": {fields:["انسانی"],photoPath:"/coaches/armin-kohandel.webp",education:"دانشجوی فقه و حقوق تهران"},
  "پرهام حاجی آقا": {fields:["ریاضی","تجربی"],photoPath:"/coaches/parham-haji-agha.webp",education:"دانشجوی دندان‌پزشکی ارومیه",declaredRank:1186},
  "سینا پیرزاد": {fields:["ریاضی","تجربی"],photoPath:"/coaches/sina-pirzad.webp",education:"دانشجوی دندان‌پزشکی ارومیه",declaredRank:597},
  "مهدیس مالکی": {fields:["ریاضی","تجربی"],photoPath:"/coaches/mahdis-maleki.webp",education:"دانشجوی دندان‌پزشکی ارومیه",declaredRank:589,rankContext:"منطقه دو کنکور تجربی",followUp:"در مشاوره با صبر، مسئولیت‌پذیری و تعهد پیش می‌روم. ابتدا توانایی‌های هر دانش‌آموز را می‌شناسم و با پیگیری مستمر، در روزهای سخت هم همراهش هستم. تلاش می‌کنم تجربه‌های خودم را در مسیر مطالعه و کنکور با او به اشتراک بگذارم."},
  "سارا اصولی": {fields:["ریاضی","تجربی"],photoPath:"/coaches/sara-osouli.webp",education:"دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه",declaredRank:386,rankContext:"منطقه دو کنکور تجربی",followUp:"برای هر دانش‌آموز ابتدا شرایط تحصیلی‌اش را می‌شناسم، عملکرد آزمون‌ها و نقاط قوت و ضعفش را بررسی می‌کنم و راهکار متناسب می‌دهم. کمک می‌کنم روش درست مطالعه، شناخت اشتباهات و مدیریت زمان را یاد بگیرد و با استمرار و اعتمادبه‌نفس پیش برود."},
};
export const normalizeCoachRosterName = (name:string) => name.replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\u200c\u200d\s]+/g," ").trim();
export function confirmedCoachRoster(name:unknown):RosterEntry|undefined {
  return typeof name==="string"?roster[normalizeCoachRosterName(name)]:undefined;
}
export function coachServiceFields(name:unknown,approved?:readonly CoachField[]):readonly CoachField[]{
  return confirmedCoachRoster(name)?.fields??approved??[];
}
export function coachFieldLabel(field:CoachField):string{
  return field==="ریاضی"?"ریاضی‌فیزیک":field;
}
export function coachFieldText(fields:readonly CoachField[]):string{
  return fields.map(coachFieldLabel).join("، ");
}
export function selectedStudyField(grade:string):CoachField|undefined{
  const matches=(["انسانی","تجربی","ریاضی"] as const).filter(field=>grade.includes(field));
  return matches.length===1?matches[0]:undefined;
}
export function coachMatchesGrade(fields:readonly CoachField[],grade:string):boolean{
  const field=selectedStudyField(grade);
  return !field||fields.includes(field);
}
