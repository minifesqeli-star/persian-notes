import { useEffect, useState } from "react";
import { api, fa } from "./ui";
import { parseDate, serial, today } from "../plan";
export function Countdown({ open }: { open: () => void }) {
  const [next, set] = useState<{ title: string; days: number }>();
  useEffect(() => {
    let active = true;
    api("catalog")
      .then((items: { title: string; kind: string; date: string }[]) => {
        const now = serial(today());
        const exams = items
          .filter((x) => x.kind === "آزمون")
          .flatMap((x) => {
            try {
              const days = serial(parseDate(x.date)) - now;
              return days < 0 ? [] : [{ title: x.title, days }];
            } catch {
              return [];
            }
          })
          .sort((a, b) => a.days - b.days);
        if (active) set(exams[0]);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);
  return next ? (
    <button className="updateLine" onClick={open}>
      <b>آزمون پیش رو • {next.title}</b>
      <small>{next.days ? fa(next.days) + " روز دیگر" : "امروز"}</small>
    </button>
  ) : null;
}
