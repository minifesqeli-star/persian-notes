import {isSettingsRoute} from "./settingsRoutes";
import type {CoachServiceState} from "./coachServiceState";
type DeskCase={student:string;coach:string;closed?:boolean;serviceState?:CoachServiceState};
/** Active cases take priority when no explicit student was selected. A deliberate
 * history selection is retained; this changes navigation, not authorization. */
export function selectDeskCase<T extends DeskCase>(cases:readonly T[],coach:boolean,sid?:string):T|undefined {
  const selected=sid?cases.find(c=>c.student===sid):undefined;
  if(selected)return selected;
  if(!coach)return cases[0];
  return cases.find(c=>!c.closed&&c.serviceState==="active")??cases.find(c=>!c.closed&&c.serviceState===undefined)??cases.find(c=>!c.closed)??cases[0];
}
type Requested={page?:unknown;sid?:unknown};
const casePages=new Set(["خانه","گزارش‌ها","برنامه","گفت‌وگو","آزمون"]);
/** Browser history/URL is a convenience hint, not an authorization source.
 * Only the already server-scoped roster and role hints choose the visible pane. */
export function resolveDeskDestination(input:{
  role:string;coach:boolean;cases:readonly DeskCase[];requested?:Requested;
  paymentReturn?:boolean;planRequest?:boolean;offerSelected?:boolean;subscriptionLocked?:boolean;
}):{page:string;sid:string} {
  const {role,coach,cases,requested}=input;
  const admin=role==="admin";
  const first=selectDeskCase(cases,coach);
  const fallback=()=>({page:admin?"مدیریت":coach?"دانش‌آموزان":first?"خانه":"پرونده",sid:!admin&&!coach&&first?first.student:""});
  const selected=typeof requested?.sid==="string"&&requested.sid
    ? cases.find(c=>c.student===requested.sid) : first;
  const explicitlyInvalid=!!requested?.sid && (typeof requested.sid!=="string"||!selected);
  if (!admin&&!coach&&input.paymentReturn) return {page:"امور مالی",sid:first?.student||""};
  if (!admin&&!coach&&input.subscriptionLocked) return {page:requested?.page==="پشتیبانی"&&!explicitlyInvalid?"پشتیبانی":"امور مالی",sid:first?.student||""};
  if (!admin&&!coach&&input.planRequest&&first?.coach&&!first.closed) return {page:"برنامه",sid:first.student};
  if (requested && !explicitlyInvalid) {
    const savedPage=requested.page==="اقتصاد سمپا"?"امور مالی":requested.page;
    if(savedPage==="مدیریت"&&admin) return {page:savedPage,sid:""};
    if(savedPage==="دانش‌آموزان"&&coach) return {page:savedPage,sid:""};
    if(savedPage==="پرونده"&&!coach) return {page:savedPage,sid:selected?.student||""};
    if(savedPage==="پشتیبانی"&&admin)return fallback();
    if(isSettingsRoute(savedPage))return {page:savedPage,sid:selected?.student||""};
    if(savedPage==="امور مالی") return {page:savedPage,sid:selected?.student||""};
    if(typeof savedPage==="string"&&casePages.has(savedPage)&&selected) {
      if(savedPage==="خانه"|| (!!selected.coach&&!selected.closed))
        return {page:savedPage,sid:selected.student};
    }
  }
  if(!admin&&!coach&&first&&input.offerSelected) return {page:"امور مالی",sid:first.student};
  return fallback();
}

export function normalizeAdminSection(value:unknown) {
  return typeof value==="number"&&Number.isInteger(value)&&value>=0&&value<5?value:0;
}
