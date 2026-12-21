import { useId, useMemo, useState } from "react";
import { AltArrowLeftIcon, WalletIcon } from "@solar-icons/react/bold-duotone";
import { fa } from "./ui";
import { fixed, money, type Data } from "./Economy";
import {
  marketTrend,
  displayRate,
  toman,
  type MarketPoint,
} from "./marketModel";
import "./scmMarket.css";

const clock = (date: number | string) =>
  new Date(date).toLocaleTimeString("fa-IR", {
    timeZone: "Asia/Tehran",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
const day = (date: number) =>
  new Date(date).toLocaleDateString("fa-IR", {
    timeZone: "Asia/Tehran",
    day: "numeric",
    month: "short",
  });
export type LiveMarket = { stamp?: string; stale: boolean };
function PriceTrend({
  history,
  stamp,
}: {
  history: MarketPoint[];
  stamp?: string;
}) {
  const [days, range] = useState(30),
    [cursor, inspect] = useState<number>();
  const id = useId().replace(/:/g, "");
  const asOf = stamp ? Date.parse(stamp) : Date.now();
  const { points, growth } = useMemo(
    () => marketTrend(history, days, asOf),
    [history, days, asOf],
  );
  const first = points[0],
    last = points.at(-1);
  const selected = cursor === undefined ? undefined : points[cursor];
  const point = selected || last;
  const line = points.map((p) => p.x + "," + p.y).join(" ");
  function scrub(clientX: number, bounds: DOMRect) {
    const x = ((clientX - bounds.left) / bounds.width) * 500;
    let closest = 0;
    for (let i = 1; i < points.length; i++)
      if (Math.abs(points[i].x - x) < Math.abs(points[closest].x - x))
        closest = i;
    inspect(closest);
  }
  return (
    <div className="scmTrend">
      <div className="scmTrendHead">
        <span>روند قیمت</span>
        {growth !== null && (
          <bdi dir="ltr" data-down={growth < 0n}>
            {growth > 0n ? "+" : ""}
            {fa(Number(growth) / 100)}٪
          </bdi>
        )}
        <div role="group" aria-label="بازهٔ نمودار قیمت">
          {[7, 30, 90, 0].map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => {
                range(n);
                inspect(undefined);
              }}
              aria-pressed={days === n}
            >
              {n ? fa(n) + " روز" : "همه"}
            </button>
          ))}
        </div>
      </div>
      {first && point && last ? (
        <>
          <div
            className="scmGraph"
            dir="ltr"
            onPointerLeave={(e) => {
              if (e.pointerType === "mouse") inspect(undefined);
            }}
            onPointerDown={(e) =>
              scrub(e.clientX, e.currentTarget.getBoundingClientRect())
            }
            onPointerMove={(e) =>
              scrub(e.clientX, e.currentTarget.getBoundingClientRect())
            }
          >
            <svg
              viewBox="0 0 500 144"
              preserveAspectRatio="none"
              role="img"
              aria-label="نمودار قیمت هر سمپا کوین به تومان"
            >
              <defs>
                <linearGradient id={"fill" + id} x1="0" x2="0" y1="0" y2="1">
                  <stop stopColor="currentColor" stopOpacity=".29" />
                  <stop offset="1" stopColor="currentColor" stopOpacity="0" />
                </linearGradient>
              </defs>
              <path
                d="M9 14H491 M9 70H491 M9 126H491"
                stroke="#fff"
                strokeOpacity=".17"
                strokeDasharray="4 5"
              />
              {points.length > 1 && (
                <>
                  <polygon
                    fill={"url(#fill" + id + ")"}
                    points={first.x + ",144 " + line + " " + last.x + ",144"}
                  />
                  <polyline
                    stroke="currentColor"
                    strokeLinejoin="round"
                    strokeWidth="2.6"
                    vectorEffect="non-scaling-stroke"
                    fill="none"
                    points={line}
                  />
                </>
              )}
              {selected && (
                <line
                  x1={selected.x}
                  x2={selected.x}
                  y1="0"
                  y2="144"
                  stroke="white"
                  strokeOpacity=".6"
                  strokeDasharray="3 3"
                />
              )}
            </svg>
            <i style={{ left: point.x / 5 + "%", top: point.y / 1.44 + "%" }} />
            {points.length > 1 && (
              <input
                type="range"
                min="0"
                max={points.length - 1}
                aria-label="مرور قیمت‌های ثبت‌شده"
                value={selected ? cursor : points.length - 1}
                aria-valuetext={
                  day(point.time) +
                  " " +
                  clock(point.time) +
                  "، " +
                  displayRate(point.rate) +
                  " تومان"
                }
                onChange={(e) => inspect(+e.target.value)}
                onBlur={() => inspect(undefined)}
              />
            )}
          </div>
          <div className="scmAxis" dir="ltr">
            {selected ? (
              <span dir="rtl">
                {day(point.time)} · {clock(point.time)} ·{" "}
                {displayRate(point.rate)} تومان
              </span>
            ) : points.length === 1 ? (
              <span dir="rtl">اولین نرخ در این بازه · {day(first.time)}</span>
            ) : (
              <>
                <span dir="rtl">
                  {day(first.time)} · {displayRate(first.rate)}
                </span>
                <span dir="rtl">
                  {day(last.time)} · {displayRate(last.rate)}
                </span>
              </>
            )}
          </div>
        </>
      ) : (
        <div className="scmQuiet">
          در این بازه نرخ تأییدشده‌ای ثبت نشده است.
        </div>
      )}
    </div>
  );
}
export function SCMMarket({
  d,
  live,
  settle,
  busy,
  failed,
}: {
  d?: Data;
  live: LiveMarket;
  settle: () => void;
  busy: boolean;
  failed: boolean;
}) {
  const s = d?.scm,
    w = s?.wallet,
    price = s?.price;
  const active = w && s.v ? BigInt(w.active) : undefined;
  const locked = BigInt(w?.locked ?? 0);
  const value = active != null && price ? toman(active, price) : null;
  const paused = failed
    ? "اطلاعات مالی در دسترس نیست."
    : !d && busy
      ? "دریافت اطلاعات…"
      : !s
        ? "سمپا کوین برای این حساب فعال نیست."
        : !s.v
          ? "خزانه هنوز راه‌اندازی نشده است."
          : !w
            ? "کیف پول برای این حساب فعال نیست."
            : "هنوز نرخی برای بازخرید ثبت نشده است.";
  return (
    <section className="finHero scmMarket" aria-label="موجودی و قیمت سمپا کوین">
      <div className="scmHolding">
        <h2>
          <WalletIcon /> موجودی آزاد من
        </h2>
        <div className="finValue" dir="ltr">
          <bdi>{active == null ? "—" : fixed(String(active))}</bdi>{" "}
          <small>SCM</small>
        </div>
        <span className="scmWorth">
          {value === null ? paused : "معادل " + money(value) + " تومان"}
        </span>
        {!!locked && (
          <span className="scmLock">
            {fixed(String(locked))} SCM در انتظار تسویه
          </span>
        )}
        {w && s.v && (
          <button type="button" onClick={settle}>
            تسویه به تومان <AltArrowLeftIcon />
          </button>
        )}
      </div>
      <div className="scmQuote">
        <div className="scmRate">
          <h3>
            قیمت هر <bdi>SCM</bdi>
          </h3>
          {price && (
            <small className="scmLive" data-stale={live.stale}>
              {live.stale ? "آخرین نرخ ذخیره‌شده" : "زنده"}{" "}
              {live.stamp && clock(live.stamp)}
            </small>
          )}
        </div>
        <div className="scmUnit">
          {price ? displayRate(price) : "—"} <small>تومان</small>
        </div>
        {s?.v && <PriceTrend history={s.prices} stamp={live.stamp} />}
      </div>
    </section>
  );
}
