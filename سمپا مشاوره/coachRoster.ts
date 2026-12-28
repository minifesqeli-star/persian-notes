import type { COACH_FIELDS } from "./coachPublicProfile";
type CoachField = typeof COACH_FIELDS[number];
type RosterEntry = {fields:readonly CoachField[];photoPath?:string;education?:string;declaredRank?:number};

// Owner-confirmed service assignments, distinct from capacity or consent
// to publish a biography. Match complete display names, never initials,
// email addresses, inferred fields, or substrings.
const roster: Record<string,RosterEntry> = {
  "آرمین کهندل": {fields:["انسانی"],photoPath:"/coaches/armin-kohandel.webp"},
  "پرهام حاجی آقا": {fields:["ریاضی","تجربی"],education:"دانشجوی دندان‌پزشکی",declaredRank:1186},
  "سینا پیرزاد": {fields:["ریاضی","تجربی"],education:"دانشجوی دندان‌پزشکی",declaredRank:597},
  "مهدیس مالکی": {fields:["ریاضی","تجربی"],education:"دانشجوی دندان‌پزشکی",declaredRank:589},
  "سارا اصولی": {fields:["ریاضی","تجربی"],education:"دانشجوی دندان‌پزشکی",declaredRank:386},
};
const normalize = (name:string) => name.replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\u200c\u200d\s]+/g," ").trim();
export function confirmedCoachRoster(name:unknown):RosterEntry|undefined {
  return typeof name==="string"?roster[normalize(name)]:undefined;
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
