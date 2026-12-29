// Capture the one-use browser event before the download screen mounts.
import { useSyncExternalStore } from "react";

export type Device = "android" | "windows" | "ios";

export function detectDevice(agent: string, touches: number): Device | null {
  if (
    /iPad|iPhone|iPod/i.test(agent) ||
    (/Macintosh/i.test(agent) && touches > 1)
  )
    return "ios";
  if (/Android/i.test(agent)) return "android";
  if (/Windows/i.test(agent)) return "windows";
  return null;
}

type InstallPrompt = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};
type InstallState = "manual" | "ready" | "waiting" | "installed";
const listeners = new Set<() => void>();
let state: InstallState = "manual";
let pending: InstallPrompt | undefined;
function update(next: InstallState) {
  state = next;
  listeners.forEach((fn) => fn());
}
const getState = () => state;
function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}
export function useWebInstall() {
  return useSyncExternalStore(
    subscribe,
    getState,
    (): InstallState => "manual",
  );
}

if (typeof window !== "undefined" && location.pathname === "/download.html") {
  if (
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone
  ) {
    state = "installed";
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    if (state === "installed") return;
    event.preventDefault();
    pending = event as InstallPrompt;
    update("ready");
  });
  window.addEventListener("appinstalled", () => {
    pending = undefined;
    update("installed");
  });
}

export async function installWebApp() {
  const request = pending;
  if (!request || state !== "ready") return;
  pending = undefined;
  update("waiting");
  try {
    await request.prompt();
    await request.userChoice;
  } catch {
    // A dismissed or expired browser prompt leaves the manual steps available.
  } finally {
    if (!pending && getState() === "waiting") update("manual");
  }
}
