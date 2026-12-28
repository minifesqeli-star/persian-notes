import type {Report,RecordData} from "./types";
export type ReportLineageVersion={_id:string;at?:string;inherited?:Record<string,string>};
export type ReportOrigin=Pick<Report,"version"|"key"|"recorded"|"at">;
export type AnalyticsReport={report:Report;originVersion:string;recordedAt:string|null;provenance:"direct"|"inherited"|"origin-missing"|"invalid"};
const id=(version:string,key:string)=>JSON.stringify([version,key]);
const time=(v:string|undefined)=>{const t=Date.parse(v??"");return Number.isFinite(t)?t:Number.NEGATIVE_INFINITY};
// Only explicit inheritance establishes identity. Independent re-use of a
// task key, topic or subject is not a reason to remove genuine study.
export function resolveReportAnalytics(rows:readonly Report[],lineage:readonly ReportLineageVersion[],origins:readonly ReportOrigin[]=[]):AnalyticsReport[]{
 const versions=new Map(lineage.map(v=>[v._id,v]));
 const byId=new Map<string,ReportOrigin>([...origins,...rows].map(r=>[id(r.version,r.key),r]));
 type Candidate={report:Report;depth:number;originVersion:string;invalid:boolean};
 const groups=new Map<string,Candidate>();
 const newer=(a:Candidate,b:Candidate)=>{
  if(a.depth!==b.depth)return a.depth>b.depth;
  const va=time(versions.get(a.report.version)?.at),vb=time(versions.get(b.report.version)?.at);
  if(va!==vb)return va>vb;
  const ta=time(a.report.at),tb=time(b.report.at);
  return ta!==tb?ta>tb:a.report.version>b.report.version;
 };
 for(const report of rows){
  let origin=report.version,depth=0,invalid=false;
  const seen=new Set([origin]);
  for(;;){const source=versions.get(origin)?.inherited?.[report.key];if(!source)break;if(seen.has(source)){invalid=true;break;}seen.add(source);origin=source;depth++;}
  if(invalid){origin=report.version;depth=0;}
  const candidate={report,depth,originVersion:origin,invalid},key=id(origin,report.key),old=groups.get(key);
  if(!old||newer(candidate,old))groups.set(key,candidate);
 }
 return [...groups.values()].map(({report,depth,originVersion,invalid})=>{
  const original=byId.get(id(originVersion,report.key)),date=original?.recorded||original?.at;
  return {report,originVersion,recordedAt:!invalid&&date&&Number.isFinite(Date.parse(date))?date:null,provenance:invalid?"invalid":depth?(original?"inherited":"origin-missing"):"direct"};
 });
}
export function reportAnalytics(data:RecordData){return resolveReportAnalytics(data.reports,[...data.versions,...(data.current?[data.current]:[]),...(data.reportLineage??[])],data.reportOrigins??[]);}
export function analyticsMetricRows(data:RecordData):Report[]{return reportAnalytics(data).flatMap(({report,recordedAt})=>recordedAt?[{...report,recorded:recordedAt}]:[]);}
