import type { PlanInterval } from '../../models/Plan.js';

/* ════════════════════════════════════════════════════════════════════════
   Billing dates — ONE implementation of «قیمت × مدت» arithmetic.

   The old code did `endDate.setMonth(endDate.getMonth() + 1)` inline in four
   places (purchase, renew, admin grant) and that silently rolls over wrong for
   short months: 31 Jan + 1 month became 3 Mar (a 31-day period that starts a
   new month 3 days late), so repeated renewals drifted the period forward.
   Here every interval clamps to the last day of the target month instead:
   31 Jan + 1 month = 28/29 Feb.
   ════════════════════════════════════════════════════════════════════════ */

/** Days in a given month (1-based month). */
function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/** Add whole months without overflowing into the following month. */
export function addMonths(from: Date, months: number): Date {
  const d = new Date(from.getTime());
  const day = d.getUTCDate();
  const targetMonth = d.getUTCMonth() + months;
  const year = d.getUTCFullYear() + Math.floor(targetMonth / 12);
  const monthIndex = ((targetMonth % 12) + 12) % 12;
  d.setUTCFullYear(year, monthIndex, Math.min(day, daysInMonth(year, monthIndex)));
  return d;
}

/** Add whole years (29 Feb → 28 Feb on non-leap years). */
export function addYears(from: Date, years: number): Date {
  return addMonths(from, years * 12);
}

/**
 * The end of a billing period that starts at `from`.
 * `lifetime` keeps the existing 100-year convention (never expires in
 * practice) — it is not a new policy, it is what the schema already shipped.
 */
export function addInterval(from: Date, interval: PlanInterval): Date {
  switch (interval) {
    case 'monthly':
      return addMonths(from, 1);
    case 'quarterly':
      return addMonths(from, 3);
    case 'yearly':
      return addYears(from, 1);
    case 'lifetime':
      return addYears(from, 100);
    default:
      return addMonths(from, 1);
  }
}

/** Whole days from now until `date` (never negative). */
export function daysLeft(date: Date | string): number {
  const end = new Date(date).getTime();
  if (!Number.isFinite(end)) return 0;
  return Math.max(0, Math.ceil((end - Date.now()) / 86_400_000));
}

/** Start of the current month in server-local time (the convention the
 *  existing usage aggregations already use). */
export function startOfMonth(now = new Date()): Date {
  const d = new Date(now.getTime());
  d.setDate(1);
  d.setHours(0, 0, 0, 0);
  return d;
}
