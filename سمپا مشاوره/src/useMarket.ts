import { useEffect, useRef, useState } from "react";
import { api } from "./ui";

// One in-flight watch while visible. On a committed change, reload the wallet,
// price history, permissions and balances together in a fresh DB snapshot.
export function useMarket(
  revision: number | undefined,
  asOf: string | undefined,
  refresh: () => Promise<void>,
) {
  const [stamp, setStamp] = useState<string>();
  const [stale, flag] = useState(false);
  const reload = useRef(refresh);
  reload.current = refresh;
  useEffect(() => {
    if (revision === undefined) return;
    setStamp(asOf);
    flag(!navigator.onLine);
    let stopped = false;
    let inflight: AbortController | undefined;
    let next: number | undefined;
    function cancel() {
      window.clearTimeout(next);
      inflight?.abort();
      inflight = undefined;
    }
    function restart() {
      cancel();
      if (document.hidden || !navigator.onLine) {
        flag(true);
        return;
      }
      void watch(true);
    }
    async function watch(immediate = false) {
      if (stopped || document.hidden || !navigator.onLine) return;
      const controller = new AbortController();
      inflight = controller;
      const timer = window.setTimeout(() => controller.abort(), 23000);
      try {
        const tick = await api(
          "economy/market/watch" + (immediate ? "" : "?after=" + revision),
          undefined,
          controller.signal,
        );
        if (stopped || controller !== inflight) return;
        if (tick.revision !== revision) {
          flag(true);
          await reload.current();
        } else {
          flag(false);
          setStamp(tick.asOf);
        }
        if (!stopped && controller === inflight)
          next = window.setTimeout(watch, 250);
      } catch {
        if (!stopped && controller === inflight) {
          flag(true);
          next = window.setTimeout(restart, 4000);
        }
      } finally {
        window.clearTimeout(timer);
      }
    }
    if (document.hidden || !navigator.onLine) flag(true);
    else void watch();
    document.addEventListener("visibilitychange", restart);
    window.addEventListener("online", restart);
    window.addEventListener("offline", restart);
    return () => {
      stopped = true;
      cancel();
      document.removeEventListener("visibilitychange", restart);
      window.removeEventListener("online", restart);
      window.removeEventListener("offline", restart);
    };
  }, [revision, asOf]);
  return { stamp: stamp ?? asOf, stale };
}
