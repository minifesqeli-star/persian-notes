type Shift = {startTime:number;value:number;hadRecentInput:boolean};
export declare function observedShiftWindow(entries:Shift[]):number;
export declare function localPerformanceSnapshot(observed:{lcp:number[];supported:string[];shifts:Shift[];longtasks:number[]}):{
 scope:string; observedLargestPaintMs:number|null;observedLayoutShiftWindow:number|null;observedLongTasks:number|null;inp:null;fieldP75:null
};
