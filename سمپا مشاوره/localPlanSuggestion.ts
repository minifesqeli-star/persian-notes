import { Plan, limit, times } from "./plan";
import { loadDay } from "./scheduling";
import { proposals, propose, type Suggestion } from "./suggestions";
import { enforcePlanningCapacity, planningCapacity } from "./advisorPlanningContext";

export type ManualStudyTask = { subject: string; topic: string; minutes: number; tests: number };
const capacityOn = (p: Plan, day: number, fallback: number) => p.days?.[day]?.capacity ?? fallback;
const validCapacity = (v: number) => Number.isInteger(v) && v > 0 && v <= 1440;
function unchangedExistingTimes(before: Plan, after: Plan) {
  for (const key of Object.keys(before.cells)) {
    const [day, part] = key.split("_").map(Number);
    const a = times(before, day)[part], b = times(after, day)[part];
    if (!a || !b || a.start !== b.start || a.end !== b.end) return false;
  }
  return true;
}
/** A local proposal is never applied or published automatically. */
export function validateLocalPlanSuggestion(p: Plan, suggestion: Suggestion, capacity: number, weeklyHours?: number, fixedStarts?:ReadonlyMap<string,string>) {
  if (suggestion.op !== "add") throw Error("نوع پیشنهاد محلی هنوز پشتیبانی نمی‌شود.");
  const [day] = suggestion.key.split("_").map(Number);
  const max = capacityOn(p, day, capacity);
  if (!validCapacity(max)) throw Error("ظرفیت روز مطالعه مشخص نشده است.");
  const next = propose(p, proposals.parse([suggestion]), capacity, fixedStarts);
  if (loadDay(next, day) > max || !unchangedExistingTimes(p, next))
    throw Error("ظرفیت یا زمان پارت‌های موجود اجازه این پیشنهاد را نمی‌دهد.");
  if(weeklyHours!==undefined)enforcePlanningCapacity(p,next,planningCapacity({dailyMinutes:capacity,weekly:weeklyHours}));
  return next;
}
export function localPlanSuggestion(p: Plan, input: ManualStudyTask, capacity: number, fromDay = 0, weeklyHours?:number, strategy:"balanced"|"early"="balanced"): Suggestion | null {
  // Validate user-entered work; do not infer minutes/tests or invent content.
  proposals.parse([{ op: "add", key: "0_0", subject: input.subject.trim(), topic: input.topic.trim(),
    tests: input.tests, duration: input.minutes }]);
  const days = Array.from({ length: p.weeksCount * 7 }, (_, day) => ({
    day, max: capacityOn(p, day, capacity),
  })).filter(({ day, max }) => day >= fromDay && !p.blocked.includes(day) && validCapacity(max));
  if (!days.length) throw Error("ابتدا ظرفیت روزهای مطالعه را مشخص کن.");
  days.sort((a,b) => strategy==="early"?a.day-b.day:loadDay(p,a.day)/a.max - loadDay(p,b.day)/b.max || a.day-b.day);
  for (const { day, max } of days) {
    if (loadDay(p, day) + input.minutes > max) continue;
    for (let part = 0; part < limit(p, day); part++) {
      const key = day + "_" + part;
      if (p.cells[key]) continue;
      const suggestion: Suggestion = { op: "add", key, subject: input.subject.trim(), topic: input.topic.trim(),
        tests: input.tests, duration: input.minutes };
      try {
        validateLocalPlanSuggestion(p, suggestion, capacity, weeklyHours);
        return suggestion;
      } catch { /* Try a different available slot; never relax a hard constraint. */ }
    }
  }
  return null;
}


/** Sequentially assemble a bounded local draft. Unplaced work remains visible;
 * nothing is written or published, and hard constraints are never relaxed. */
export function localPlanBatch(p: Plan, tasks: ManualStudyTask[], capacity: number, weeklyHours?:number) {
  if (!tasks.length || tasks.length > 5) throw Error("بین یک تا پنج فعالیت وارد کن.");
  let draft = p;
  const items: Suggestion[] = [];
  const unplaced: { index: number; subject: string; topic: string }[] = [];
  for (const [index, task] of tasks.entries()) {
    const suggestion = localPlanSuggestion(draft, task, capacity,0,weeklyHours);
    if (!suggestion) {
      unplaced.push({ index, subject: task.subject.trim(), topic: task.topic.trim() });
      continue;
    }
    draft = validateLocalPlanSuggestion(draft, suggestion, capacity,weeklyHours);
    items.push(suggestion);
  }
  return { items, unplaced };
}
export function validateLocalPlanBatch(p: Plan, items: Suggestion[], capacity: number, weeklyHours?:number) {
  if (!items.length || items.length > 5) throw Error("تعداد پیشنهاد محلی نامعتبر است.");
  return items.reduce((draft, item) => validateLocalPlanSuggestion(draft, item, capacity,weeklyHours), p);
}
