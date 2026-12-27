import { scopeDays, type PlannerScope } from "../plannerScope";
import type { Plan } from "../plan";
import type { LocalExam } from "./studyPack";
import { latinDigits } from "./studyClock";

/** A provider on the case is a suggestion, not proof the student attends. */
export function confirmedTarget(exam: LocalExam | undefined, acknowledgement: string, key: string | undefined) {
  return exam && key && acknowledgement === key ? exam : undefined;
}

const valid = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n > 0 && n <= 1440;

/** Normalize convenience inputs without increasing a registered capacity.
 * Day-specific caps are still individually enforced by the solver. */
export function resolveDraftCapacity(p: Plan, scope: PlannerScope, registered: number, proposed: number, raw: string, fallback: number) {
  const relevant = scopeDays(p, scope).filter(d => !p.blocked.includes(d));
  const dayCaps = relevant.map(d => p.days?.[d]?.capacity).filter(valid);
  const ceiling = Math.min(valid(registered) ? registered : 1440, dayCaps.length === relevant.length && dayCaps.length ? Math.max(...dayCaps) : 1440);
  const text = latinDigits(raw).trim();
  const requested = text ? Number(text) : valid(proposed) ? proposed : valid(registered) ? registered : dayCaps.length === relevant.length && dayCaps.length ? Math.max(...dayCaps) : fallback;
  const isValid = (!text || /^\d+$/.test(text)) && valid(requested);
  return { valid: isValid, requested, limit: isValid ? Math.min(requested, ceiling) : 0, ceiling, clamped: isValid && requested > ceiling };
}
