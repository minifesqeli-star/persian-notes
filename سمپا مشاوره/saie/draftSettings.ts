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

/** A value explicitly typed by the coach is a temporary target for this
 * draft, not an update to the student's profile. The profile form stores
 * dailyMinutes and weekly=7*dailyMinutes/60 as the same target; do not
 * mistakenly apply that duplicated default as a second independent ceiling.
 * Explicit day-specific limits, time windows and independently set weekly
 * ceilings still constrain the plan. A brief or placeholder is not consent
 * to override the recorded target. */
export function resolveCoachDraftTarget(p:Plan,scope:PlannerScope,registered:number,weekly:number,proposed:number,raw:string,fallback:number){
  const entered=latinDigits(raw).trim();
  const explicit=/^\d+$/.test(entered)&&valid(Number(entered));
  const result=resolveDraftCapacity(p,scope,explicit?0:registered,proposed,raw,fallback);
  const weeklyValid=Number.isFinite(weekly)&&weekly>0&&weekly<=168;
  const derived=weeklyValid&&(!valid(registered)||Math.abs(weekly*60-registered*7)<=4);
  const weeklyHours=explicit&&derived?result.limit*7/60:weeklyValid?weekly:0;
  return {...result,explicit,weeklyHours,profileOverride:explicit&&valid(registered)&&result.requested!==registered,weeklyOverride:explicit&&derived&&Math.abs(weeklyHours-weekly)>1e-8,independentWeekly:weeklyValid&&!derived};
}
