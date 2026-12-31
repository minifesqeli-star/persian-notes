/**
 * Ephemeral, scoped reads for the already-authorized current case only.
 * Never use for identity, authorization, billing, purchase, or writes.
 * A scope is discarded when the selected case, role, session or overview changes.
 * A completed write/explicit recheck uses force and supersedes pending observations.
 */
export const PANEL_NAV_FRESH_MS = 8_000;
type Entry = { value?: unknown; at?: number; flight?: Promise<unknown>; generation: number };
export class PanelReadCache {
  private entries = new Map<string, Entry>();
  private active = true;
  constructor(private readonly sessionCurrent: () => boolean, private readonly now = Date.now) {}
  private allowed(path: string) {
    return path==="catalog" || /^(study|exams)\/[A-Za-z0-9_-]{1,128}$/.test(path);
  }
  private valid() { return this.active && this.sessionCurrent(); }
  peek<T>(path: string): T | undefined {
    if (!this.valid() || !this.allowed(path)) return;
    const entry = this.entries.get(path);
    if (!entry || entry.at === undefined || this.now() - entry.at >= PANEL_NAV_FRESH_MS) return;
    return entry.value as T;
  }
  invalidate() { this.active = false; this.entries.clear(); }
  async read<T>(path: string, fetchFresh: () => Promise<T>, force = false): Promise<T> {
    if (!this.valid() || !this.allowed(path)) throw Error("نشست یا پرونده تغییر کرده است.");
    let entry = this.entries.get(path);
    if (!entry) {
      entry = { generation: 0 };
      this.entries.set(path, entry);
    }
    const cached = force ? undefined : this.peek<T>(path);
    if (cached !== undefined) return cached;
    if (!force && entry.flight) return entry.flight as Promise<T>;
    // Never let an earlier read erase the result of a later write/recheck.
    const generation = ++entry.generation;
    if (force) { entry.value = undefined; entry.at = undefined; }
    const flight = (async () => {
      try {
        const value = await fetchFresh();
        if (!this.valid() || this.entries.get(path)!==entry || entry.generation !== generation) throw Error("درخواست قبلی جایگزین شد.");
        entry.value = value;
        entry.at = this.now();
        return value;
      } catch (error) {
        if (entry.generation === generation) { entry.value = undefined; entry.at = undefined; }
        const status=(error as {status?:number})?.status;
        if(status===401||status===403) this.entries.clear();
        throw error;
      } finally {
        if (entry.generation === generation) entry.flight = undefined;
      }
    })();
    entry.flight = flight;
    return flight;
  }
}

/** Both reads are still required and independently server-authorized. Commit no
 * partial identity/overview if either fails or the session changes meanwhile. */
export async function readPanelIdentity<T, U>(identity: () => Promise<T>, overview: () => Promise<U>) {
  return Promise.all([identity(), overview()] as const);
}

// The entry module can issue the two mandatory server reads while the Desk
// module downloads. This is a one-shot handoff, not an auth result cache.
let startup:{token:string;controller:AbortController;at:number;pair:Promise<unknown>}|undefined;
export function beginPanelStartup<T,U>(token:string,identity:(signal:AbortSignal)=>Promise<T>,overview:(signal:AbortSignal)=>Promise<U>){
  startup?.controller.abort();
  const controller=new AbortController();
  const pair=readPanelIdentity(()=>identity(controller.signal),()=>overview(controller.signal));
  void pair.catch(()=>{});
  startup={token,controller,at:Date.now(),pair};
}
export function takePanelStartup<T,U>(token:string|null):Promise<readonly[T,U]>|undefined{
  const pending=startup;startup=undefined;
  if(!pending)return;
  if(!token||pending.token!==token||Date.now()-pending.at>8_000){pending.controller.abort();return;}
  return pending.pair as Promise<readonly[T,U]>;
}
