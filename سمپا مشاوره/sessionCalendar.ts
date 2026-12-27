import jalali from "jalaali-js";

const zone = "Asia/Tehran";
const localParts = new Intl.DateTimeFormat("en-GB-u-ca-gregory-nu-latn", {
  timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23"
});
const wallParts = (ms: number) => {
  const values = Object.fromEntries(localParts.formatToParts(ms).map(p=>[p.type,+p.value]));
  return Date.UTC(values.year,values.month-1,values.day,values.hour,values.minute,values.second);
};
export const sessionMonths = ["فروردین","اردیبهشت","خرداد","تیر","مرداد","شهریور","مهر","آبان","آذر","دی","بهمن","اسفند"];
export function tehranJalaliDay(now = Date.now()) {
  const d = new Date(wallParts(now));
  return jalali.toJalaali(d.getUTCFullYear(), d.getUTCMonth()+1, d.getUTCDate());
}
export function normalizeSessionDigits(value: string) {
  return value.replace(/[۰-۹٠-٩]/g,c=>String(c.charCodeAt(0)-(c.charCodeAt(0)>=0x6f0?0x6f0:0x660)));
}
export function sessionInstant(year: string,month: string,day: string,hour: string,minute: string) {
  const strings=[year,month,day,hour,minute].map(normalizeSessionDigits);
  if (!strings.every(s=>/^\d{1,4}$/.test(s))) throw new Error("تاریخ و ساعت جلسه را کامل وارد کن.");
  const [y,m,d,h,mi]=strings.map(Number);
  if(y<1300||y>1500||!jalali.isValidJalaaliDate(y,m,d)||h<0||h>23||mi<0||mi>59) throw new Error("تاریخ یا ساعت جلسه معتبر نیست.");
  const {gy,gm,gd}=jalali.toGregorian(y,m,d);
  const wall=Date.UTC(gy,gm-1,gd,h,mi);
  // Probe offsets either side of the proposed wall time. This also handles
  // historical DST without assuming the browser's own timezone.
  const offsets=new Set([-86400000,0,86400000].map(delta=>wallParts(wall+delta)-(wall+delta)));
  const matches=[...offsets].map(offset=>wall-offset).filter(ms=>wallParts(ms)===wall);
  if(matches.length!==1)throw new Error("این ساعت در تقویم زمانی ایران مبهم یا نامعتبر است؛ ساعت دیگری انتخاب کن.");
  return new Date(matches[0]).toISOString();
}
export function sessionGroups<T extends {date?:string;at:string}>(events:T[],now=Date.now()) {
  const stamp=(e:T)=>e.date?Date.parse(e.date):NaN;
  const upcoming=events.filter(e=>stamp(e)>=now).sort((a,b)=>stamp(a)-stamp(b));
  const past=events.filter(e=>stamp(e)<now).sort((a,b)=>stamp(b)-stamp(a));
  const unknown=events.filter(e=>!Number.isFinite(stamp(e))).sort((a,b)=>Date.parse(b.at)-Date.parse(a.at));
  return {upcoming,past,unknown};
}
