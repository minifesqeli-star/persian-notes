export function recordedTicketStatus(ticket: { closed?: string | Date; result?: string }) {
  const closed = ticket.closed instanceof Date ? ticket.closed.valueOf()
    : typeof ticket.closed === "string" ? Date.parse(ticket.closed) : NaN;
  if (Number.isFinite(closed)) return "بسته‌شده؛ نتیجه ثبت شد";
  // Older API responses may only contain the result; do not claim settlement/refund.
  if (typeof ticket.result === "string" && ticket.result.trim()) return "نتیجه ثبت شده";
  return "در انتظار بررسی";
}
export function ticketReference(value: unknown) {
  return typeof value === "string" && /^[a-f0-9]{24}$/.test(value) ? value : undefined;
}
