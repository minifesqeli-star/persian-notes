import type {metrics} from "./studyMetrics";
export type TrendPeriod=7|30|60;
export type TrendDay={offset:number;date:Date;minutes:number|null;tests:number|null};
export type TrendStats=ReturnType<typeof metrics>;
const DAY=86400000;
export function trendDays(m:TrendStats,now:number):TrendDay[]{
 return m.totals.map((v,offset)=>({offset,date:new Date(now-offset*DAY),minutes:m.reported[offset]?v:null,tests:m.reported[offset]?m.testTotals[offset]:null}));
}
export function rangeDays(days:TrendDay[],period:TrendPeriod,prior:boolean){
 const start=prior&&period!==60?period:0;
 return days.slice(start,start+period);
}
export function rangeSum(days:TrendDay[]){
 const reported=days.filter(d=>d.minutes!==null).length;
 return {reported,minutes:reported?days.reduce((s,d)=>s+(d.minutes??0),0):null};
}
export function trendGroups(days:TrendDay[],period:TrendPeriod){
 const size=period===7?1:7;
 return Array.from({length:Math.ceil(days.length/size)},(_,i)=>days.slice(i*size,i*size+size));
}
export function trendAxis(groups:TrendDay[][],period:TrendPeriod){
 const full=period===7?1:7, step=period===7?60:300;
 const max=Math.max(1,...groups.filter(d=>d.length===full).map(d=>rangeSum(d).minutes??0));
 return Math.ceil(max/step)*step;
}
export function heatLevel(n:number|null){return n===null?"missing":n===0?"zero":n<=60?"h1":n<=120?"h2":n<=180?"h3":"h4"}
