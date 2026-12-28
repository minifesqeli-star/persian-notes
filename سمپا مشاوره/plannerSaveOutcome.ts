export type PlannerSaveOutcome = { kind:"confirmed" } | { kind:"stale" } | { kind:"failed"; error:Error };

/** A successful server write is never downgraded to a failed write solely
 * because its follow-up view refresh failed. A failed/uncertain write is not
 * automatically re-published. */
export async function finishPlannerSave<T>(write:()=>Promise<T>, remember:(result:T)=>void, refresh?:()=>Promise<unknown>):Promise<PlannerSaveOutcome> {
  let result:T;
  try { result = await write(); }
  catch(e) { return {kind:"failed",error:e instanceof Error ? e : Error(String(e))}; }
  try {
    remember(result);
    if (refresh) await refresh();
    return {kind:"confirmed"};
  } catch {
    return {kind:"stale"};
  }
}
