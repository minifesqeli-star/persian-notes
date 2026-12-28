import { test } from "node:test";
import assert from "node:assert/strict";
import { csv, totals, normalize, type Order } from "../src/adminData";
import {
  summarize,
  filterOrders,
  available,
  requested,
  paid,
} from "../src/financeModel";

test("ledger totals exclude unpaid and distinguish outstanding from settled", () => {
  const row = {
    student: "1",
    coach: "2",
    number: "1",
    tier: "base" as const,
    _id: "3",
    amount: 110,
    payout: 40,
    paid: true,
    at: "2026-01-02",
  };
  assert.deepEqual(
    totals([row, { ...row, settled: "2026-01-03" }, { ...row, paid: false }]),
    { income: 220, payout: 80, due: 40, net: 140 },
  );
  assert.equal(normalize("علي ۲"), normalize("علی2"));
  assert.ok(csv([["  =1", 'a"b']]).includes('"\'  =1","a""b"'));
});

test("settlement queue and filters keep pending requests out of available income", () => {
  const base: Order = {
    _id: "a",
    number: "S101",
    student: "1",
    coach: "2",
    tier: "smart",
    paid: true,
    amount: 300,
    payout: 100,
    at: new Date().toISOString(),
  };
  const rows = [
    base,
    { ...base, _id: "b", requested: base.at, payout: 50 },
    {
      ...base,
      _id: "c",
      requested: base.at,
      settled: base.at,
      receipt: "TR-56",
      payout: 70,
      at: "2020-01-01",
    },
    { ...base, _id: "d", amount: 0, payout: 0 },
    { ...base, _id: "e", paid: false },
  ];
  assert.deepEqual(summarize(rows), {
    income: 900,
    payout: 220,
    net: 680,
    due: 150,
    available: 100,
    pending: 50,
    settled: 70,
    count: 3,
    requests: 1,
  });
  const ids = (status = "", query = "", days = 0) =>
    filterOrders(rows, {
      settlement: true,
      status,
      query,
      days,
      student: () => "علی کریمی",
      coach: () => "سام",
    }).map((o) => o._id);
  assert.deepEqual(ids(available, "علي كريمي"), ["a"]);
  assert.deepEqual(ids(requested), ["b"]);
  assert.deepEqual(ids(paid, "tr-۵۶"), ["c"]);
  assert.deepEqual(ids("تسویه‌نشده"), ["a", "b"]);
  assert.deepEqual(ids("", "", 30), ["a", "b"]);
});

test("late duplicate debit is recorded for review, not counted as service income",()=>{
 const row:Order={student:"1",coach:"2",number:"1",tier:"base",_id:"a",amount:110,payout:40,paid:true,at:"2026-01-02"};
 const duplicate:Order={...row,_id:"b",number:"2",payout:0,paymentState:"duplicate-review",ref:"zibal_123"};
 assert.deepEqual(totals([row,duplicate]),{income:110,payout:40,due:40,net:70});
 assert.equal(summarize([row,duplicate]).count,1);
});
