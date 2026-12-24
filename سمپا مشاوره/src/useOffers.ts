import { useEffect, useState } from "react";
import { api, fa } from "./ui";

export type PublicOffer = {
  tier: string;
  amount: number;
  days: number;
  firstMonth?: number | null;
};
const key = "consult.offers";
type Saved = { rows: PublicOffer[]; at: number };
function saved(): Saved | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) || "null");
    return Array.isArray(v?.rows) && v.rows.length && Number.isFinite(v.at)
      ? v
      : null;
  } catch {
    return null;
  }
}
/**
 * Keeps "still loading", "could not load" and "not on sale" apart. An older
 * price is shown only with its date and can never be bought from.
 */
export function useOffers() {
  const [state, set] = useState<"loading" | "ready" | "stale" | "error">(
      "loading",
    ),
    [data, keep] = useState<Saved | null>(null),
    [attempt, retry] = useState(0);
  useEffect(() => {
    let active = true;
    set("loading");
    api("offers")
      .then((rows: PublicOffer[]) => {
        if (!active) return;
        const next = { rows, at: Date.now() };
        keep(next);
        set("ready");
        try {
          localStorage.setItem(key, JSON.stringify(next));
        } catch {}
      })
      .catch(() => {
        if (!active) return;
        const old = saved();
        keep(old);
        set(old ? "stale" : "error");
      });
    return () => {
      active = false;
    };
  }, [attempt]);
  useEffect(() => {
    const again = () => retry((n) => n + 1);
    window.addEventListener("online", again);
    return () => window.removeEventListener("online", again);
  }, []);
  const find = (tier: string) => data?.rows.find((o) => o.tier === tier);
  return {
    state,
    retry: () => retry((n) => n + 1),
    find,
    updated: data
      ? new Date(data.at).toLocaleDateString("fa-IR", {
          timeZone: "Asia/Tehran",
        })
      : "",
    text(tier: string) {
      const o = find(tier);
      if (o) return fa(o.firstMonth ?? o.amount) + " تومان";
      return state === "loading"
        ? "در حال دریافت قیمت…"
        : state === "ready"
          ? "فعلاً عرضه نمی‌شود"
          : "قیمت دریافت نشد";
    },
  };
}
