/** Owner-approved engineering policy, not a universal learning rate. */
export const studyVolumeBands = { weak: [40,75], average:[75,120], strong:[120,200] } as const;
export type KnownLevel=keyof typeof studyVolumeBands;
export const floorFive=(n:number)=>Math.max(0,5*Math.floor(n/5));
export const ceilFive=(n:number)=>5*Math.ceil(n/5);
export const courseKey=(s:string)=>s.trim().replace(/[يى]/g,"ی").replace(/ك/g,"ک").replace(/[\s\u200c_-]/g,"").replace(/[۰-۹٠-٩0-9]+$/,"").toLowerCase();
export function referenceRate(subject:string) {
  const s=courseKey(subject);
  if(/^(زیست|biology)/.test(s))return {batch:45,min:120,max:150};
  if(/^(فیزیک|physics)/.test(s))return {batch:30,min:90,max:120};
  if(/^(شیمی|chemistry)/.test(s))return {batch:35,min:120,max:150};
  if(/^(ریاضی|math)/.test(s)&&!s.startsWith("ریاضیوآمار"))return {batch:30,min:120,max:150};
}
export function questionRate(subject:string,timed:boolean,weak:boolean) {
  const reference=referenceRate(subject);
  if(reference)return reference.max/reference.batch;
  // Other courses are explicitly labelled estimates; no claim of approved rate.
  const calculation=/ریاضی|حسابان|فیزیک|هندسه|شیمی|آمار|اقتصاد|گسسته/.test(subject);
  return (calculation?(timed?3.5:4):(timed?2.5:3))+(weak ? .5 : 0);
}
export const minimumTestMinutes=(subject:string,tests:number)=>{const r=referenceRate(subject);return r?ceilFive(tests*r.min/r.batch):0};
export const durationFor=(tests:number,rate:number)=>ceilFive(tests*rate);
export function quantityFor(minutes:number, rate:number) { return floorFive(Math.floor(minutes/rate)); }

// Normal book, review, written or instructional blocks need meaningful time.
export const studyBlockMinimum=(dailyTarget:number)=>dailyTarget<=20?15:20;
