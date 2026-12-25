/** Largest observed shift session in a bounded lab window; not field CLS. */
export function observedShiftWindow(entries) {
  const relevant=entries.filter(e=>!e.hadRecentInput && Number.isFinite(e.startTime) &&
    e.startTime>=0 && Number.isFinite(e.value) && e.value>=0).sort((a,b)=>a.startTime-b.startTime);
  let first=-Infinity,previous=-Infinity,current=0,largest=0;
  for(const entry of relevant) {
    if(entry.startTime-previous>=1000 || entry.startTime-first>=5000) {
      first=entry.startTime; current=0;
    }
    current+=entry.value;
    previous=entry.startTime;
    largest=Math.max(largest,current);
  }
  return largest;
}
export function localPerformanceSnapshot(observed) {
  const lcp=observed.lcp.filter(v=>Number.isFinite(v)&&v>=0).at(-1);
  return {
    scope:"bounded local build observation; not field CWV",
    observedLargestPaintMs:observed.supported.includes("largest-contentful-paint")?(lcp??null):null,
    observedLayoutShiftWindow:observed.supported.includes("layout-shift")?observedShiftWindow(observed.shifts):null,
    observedLongTasks:observed.supported.includes("longtask")?observed.longtasks.filter(v=>Number.isFinite(v)&&v>=50).length:null,
    inp:null, fieldP75:null,
  };
}
