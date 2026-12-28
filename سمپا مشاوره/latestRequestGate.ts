/** A local generation token: a later refresh/navigation invalidates all
 * earlier observations. A failed obsolete refresh must not replace newer UI. */
export function createLatestRequestGate(){
 let generation=0;
 return {
  begin(){return ++generation;},
  isCurrent(revision:number){return revision===generation;},
  invalidate(){generation++;},
 };
}
