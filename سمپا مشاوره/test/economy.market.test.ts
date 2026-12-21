import { test } from "node:test";
import assert from "node:assert/strict";
import { genesis, quoteRedemption, valuation } from "../economy/coin";
import {
  changeBps,
  decimalSCM,
  displayRate,
  marketTrend,
  parseSCM,
  toman,
} from "../src/marketModel";

test("SCM amounts accept local digits, round trip exact micro units and reject ambiguous input", () => {
  for (const raw of ["۲٫۵", "٢٫٥", "2.5", " 2,50 "])
    assert.equal(parseSCM(raw), 2500000n);
  for (const tokens of [0n, 1n, 333333n, 1010000n, 10000000000n])
    assert.equal(parseSCM(decimalSCM(tokens)), tokens);
  for (const raw of [
    "",
    " ",
    ".",
    "1.0000001",
    "1.2.3",
    "-1",
    "۱e۳",
    "1٬000",
    "100000",
  ])
    assert.equal(parseSCM(raw), null);
});

test("SCM preview matches the treasury even when the displayed unit rate is rounded", () => {
  for (const cash of [1n, 1250375n, 99999999999999999n]) {
    const v = { ...genesis(), active: 800000000n, locked: 200000000n, cash };
    const rate = valuation(v)!;
    for (const n of [1n, 2500000n, 777777777n, v.active])
      assert.equal(toman(n, rate), quoteRedemption(v, n));
  }
  const thirds = { numerator: "2", denominator: "3" };
  assert.equal(displayRate(thirds), "۰٫۶۶۶۷");
  assert.equal(toman(1500000000n, thirds), 1000n);
  assert.equal(displayRate(null), "—");
  assert.equal(
    displayRate({ numerator: "1", denominator: "100000" }),
    "کمتر از ۰٫۰۰۰۱",
  );
});

test("SCM trend uses only confirmed points in the selected window and current pricing cycle", () => {
  const end = Date.parse("2026-03-19T12:00Z");
  const point = (days: number, value: number | null) => ({
    at: new Date(end - days * 86400000).toISOString(),
    price:
      value == null ? null : { numerator: String(value), denominator: "10" },
  });
  const series = [
    point(0, 125),
    point(1, 110),
    point(8, 100),
    point(10, null),
    point(11, 900),
  ];
  const all = marketTrend(series, 0, end);
  assert.equal(all.points.length, 3);
  assert.equal(all.growth, 2500n);
  assert.equal(all.points[0].x, 9);
  assert.equal(all.points[2].x, 491);
  assert.ok(all.points[2].y < all.points[0].y);
  assert.equal(marketTrend(series, 7, end).growth, 1363n);
  assert.equal(
    marketTrend([point(1, 90), point(2, 100)], 7, end).growth,
    -1000n,
  );
  assert.equal(
    marketTrend([point(1, 100), point(2, 100)], 7, end).points[0].y,
    70,
  );
  assert.equal(marketTrend([point(1, 100)], 7, end).growth, null);
  assert.equal(
    marketTrend([point(0, null), point(1, 100)], 7, end).points.length,
    0,
  );
  assert.equal(changeBps(point(1, 0).price!, point(0, 10).price!), null);
});
