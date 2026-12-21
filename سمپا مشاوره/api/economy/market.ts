// Notify only after commit. Other API workers see the persisted revision on
// timeout. No wallet, identity or price is ever sent through this channel.
const listeners = new Set<() => void>();
let generation = 0;
export const marketGeneration = () => generation;
export function marketChanged() {
  generation++;
  for (const wake of listeners) wake();
}
export function waitForMarket(start: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    function wake() {
      clearTimeout(timer);
      signal.removeEventListener("abort", wake);
      listeners.delete(wake);
      resolve();
    }
    const timer = setTimeout(wake, 15000);
    if (start !== generation || signal.aborted) return wake();
    listeners.add(wake);
    signal.addEventListener("abort", wake, { once: true });
  });
}
