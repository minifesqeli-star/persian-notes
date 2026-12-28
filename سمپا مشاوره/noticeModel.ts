import type { Pulse } from "./src/Insights";
type NoticeKind="message"|"exam"|"meeting-created"|"report"|"score"|"published"|"meeting-upcoming";
export type Notice = { key:string; at:string; label:string; page:string; id:string; kind:NoticeKind };
/** Build only in-panel notification summaries from the existing scoped pulse.
 * No storage, push delivery, marketing event, new collection or message body. */
export function buildNotices(rows:readonly Pulse[],coach:boolean):Notice[] {
  const unique=new Map<string,Notice>();
  for (const row of rows) {
    if (!row.student) continue;
    function add(at:string|undefined,kind:NoticeKind,label:string,page:string) {
      if(!at||!Number.isFinite(Date.parse(at))) return;
      const normalized=new Date(at).toISOString();
      const key=JSON.stringify([row.student,kind,normalized]);
      unique.set(key,{key,at:normalized,label:(coach&&row.name?row.name+" • ":"")+label,page,id:row.student,kind});
    }
    const event=row.event;
    if(event?.kind==="analysis"||event?.kind==="exam") add(event.at,"exam","پیام آزمون","گفت‌وگو");
    else if(event?.kind==="message") add(event.at,"message","پیام تازه","گفت‌وگو");
    else if(event?.kind==="meeting") add(event.at,"meeting-created","ثبت جلسه","گفت‌وگو");
    if(coach) {
      add(row.latest,"report","گزارش مطالعه","گزارش‌ها");
      add(row.score?.at,"score","نتیجه آزمون","آزمون");
    } else add(row.published,"published","انتشار برنامه","برنامه");
    add(row.meeting,"meeting-upcoming","جلسه پیش رو","گفت‌وگو");
  }
  return [...unique.values()].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
}
