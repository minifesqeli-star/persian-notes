import { test } from "node:test";
import assert from "node:assert/strict";
import { recordedTicketStatus, ticketReference } from "../src/ticketStatus";
test("legacy ticket status reports only observed resolution evidence", () => {
  assert.equal(recordedTicketStatus({}),"در انتظار بررسی");
  assert.equal(recordedTicketStatus({result:"نتیجه نمونه"}),"نتیجه ثبت شده");
  assert.equal(recordedTicketStatus({closed:"2026-12-25T00:00:00Z"}),"بسته‌شده؛ نتیجه ثبت شد");
  assert.equal(recordedTicketStatus({closed:"not-a-date"}),"در انتظار بررسی");
  assert.equal(ticketReference("a".repeat(24)),"a".repeat(24));
  assert.equal(ticketReference("missing"),undefined);
});
