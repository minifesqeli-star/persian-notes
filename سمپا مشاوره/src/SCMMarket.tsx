import { useId, useMemo, useState } from "react";
import { AltArrowDownIcon, WalletIcon } from "@solar-icons/react/bold-duotone";
import { fa } from "./ui";
import { referenceRatebookReadiness } from "../economy/scmReadiness";
import { fixed, money, type Data } from "./Economy";
import {
  marketTrend,
  displayRate,
  toman,
  type MarketPoint,
  type Rate,
} from "./marketModel";
import "./scmMarket.css";
import "./panelDensity.css";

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
  rate,
  showAxis = false,
}: {
  history: MarketPoint[];
  rate: Rate;
  stamp?: string;
  showAxis?: boolean;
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
  const compare = (a: Rate, b: Rate) =>
    BigInt(a.numerator) * BigInt(b.denominator) - BigInt(b.numerator) * BigInt(a.denominator);
  const extrema = points.reduce<{ low: Rate; high: Rate } | undefined>((acc, p) => {
    if (!acc) return { low: p.rate, high: p.rate };
    return {
      low: compare(p.rate, acc.low) < 0n ? p.rate : acc.low,
      high: compare(p.rate, acc.high) > 0n ? p.rate : acc.high,
    };
  }, undefined);
  const flat = extrema && compare(extrema.low, extrema.high) === 0n;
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
        <div className="scmUnit">
          {displayRate(rate)} <small>تومان</small>
        </div>
        {growth !== null && (
          <bdi dir="ltr" data-down={growth < 0n} aria-label={"تغییر قیمت در بازه: " + fa(Number(growth) / 100) + " درصد"}>
            {growth > 0n ? "+" : ""}
            {fa(Number(growth) / 100)}٪
          </bdi>
        )}
        <label className="scmWindow">
          <select
            aria-label="بازهٔ نمودار قیمت"
            value={days}
            onChange={(e) => {
              range(+e.target.value);
              inspect(undefined);
            }}
          >
            {[7, 30, 90, 0].map((n) => (
              <option key={n} value={n}>
                {n ? fa(n) + " روز" : "همه"}
              </option>
            ))}
          </select>
          <AltArrowDownIcon aria-hidden />
        </label>
      </div>
      {first && point && last ? (
        <>
          <div className={showAxis ? "scmPlot" : undefined}>
            {showAxis && extrema && (
              <div className="scmYAxis" aria-label="محدودهٔ قیمت به تومان" data-flat={!!flat}>
                <span>{displayRate(extrema.high)}</span>
                {!flat && <span>{displayRate(extrema.low)}</span>}
              </div>
            )}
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
                strokeOpacity=".10"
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
          </div>
          <div className="scmAxis" dir="ltr">
            {selected ? (
              <span dir="rtl">
                {day(point.time)} · {clock(point.time)} ·{" "}
                {displayRate(point.rate)} تومان
              </span>
            ) : points.length === 1 ? (
              <span dir="rtl">اولین نرخ · {day(first.time)}</span>
            ) : (
              <>
                <span dir="rtl">{day(first.time)}</span>
                <span dir="rtl">{day(last.time)}</span>
              </>
            )}
          </div>
        </>
      ) : (
        <div className="scmQuiet">بدون سابقه در این بازه</div>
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
  coachSummary = false,
}: {
  d?: Data;
  live: LiveMarket;
  settle: () => void;
  busy: boolean;
  failed: boolean;
  coachSummary?: boolean;
}) {
  const s = d?.scm,
    w = s?.wallet,
    price = s?.price;
  const active = w && s.v ? BigInt(w.active) : undefined;
  const locked = BigInt(w?.locked ?? 0);
  const value = active != null && price ? toman(active, price) : null;
  const display = active == null ? "—" : fixed(String(active));
  if (failed) return null;
  if (!s?.v)
    return (
      <div className="scmNone" role="status">
        <WalletIcon aria-hidden />
        <div>
          {!d && busy
            ? "دریافت موجودی…"
            : !s
              ? "کیف پول SCM فعال نیست."
              : "خزانه هنوز راه‌اندازی نشده است."}
          {d && <div className="scmReadinessFacts"><small>عرضه ثابت مدل</small><strong><bdi>{money(referenceRatebookReadiness().totalWholeScm)} SCM</bdi></strong><small>موجودی و ارزش نقدی: پس از تأیید خزانه. امتیاز فعالیت معادل سکه یا حقوق نیست.</small></div>}
        </div>
      </div>
    );
  return (
    <section className="finHero scmMarket" aria-label="موجودی و قیمت سمپا کوین">
      <div className="scmHolding">
        <h2>موجودی آزاد</h2>
        <div className="finValue" dir="ltr">
          <bdi className={display.length > 7 ? "scmPrecise" : undefined}>
            {display}
          </bdi>{" "}
          <small>SCM</small>
        </div>
        <span className="scmWorth">
          {!w
            ? "کیف پول غیرفعال است"
            : value === null
              ? "در انتظار نرخ خزانه"
              : money(value) + " تومان"}
        </span>
        {!!locked && (
          <span className="scmLock">{fixed(String(locked))} SCM قفل‌شده</span>
        )}
        {w && s.v && (
          <button type="button" onClick={settle}>
            تسویه به تومان
          </button>
        )}
      </div>
      {price && (
        <div className="scmQuote">
          <div className="scmRate">
            <h3>
              قیمت هر <bdi>SCM</bdi>
            </h3>
            <small
              className="scmLive"
              data-stale={live.stale}
              title={live.stamp && "آخرین بررسی " + clock(live.stamp)}
            >
              {live.stale
                ? "آخرین نرخ " + (live.stamp ? clock(live.stamp) : "")
                : "زنده"}
            </small>
          </div>
          <PriceTrend rate={price} history={s.prices ?? []} stamp={live.stamp} showAxis={coachSummary} />
        </div>
      )}
      {!price && coachSummary && (
        <div className="scmQuote scmPriceUnavailable">
          <div className="scmRate"><h3>روند قیمت SCM</h3></div>
          <p role="status" className="scmQuiet">هنوز نرخی تعیین نشده است.</p>
        </div>
      )}
    </section>
  );
}
