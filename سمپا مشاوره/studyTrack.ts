import { serial, tasksFor, times, when } from "./plan";
import { reportFor } from "./revisions";
import type { Report, Version } from "./src/types";

// Day totals use the task's scheduled day. The weekly study chart uses the
// recording date instead, so catching up does not shift a previous day's plan.
export function studyTrack(version: Version, reports: Report[]) {
  const plan = version.plan;
  const tasks = tasksFor(plan);
  return Array.from({ length: plan.weeksCount * 7 }, (_, day) =>
    trackDay(version, reports, day, tasks),
  );
}

// The home view must never substitute the first or last scheduled day for today.
export function todayTrack(
  version: Version,
  reports: Report[],
  date: Version["plan"]["startDate"],
) {
  const day = serial(date) - serial(version.plan.startDate);
  if (day < 0 || day >= version.plan.weeksCount * 7) return undefined;
  return trackDay(version, reports, day, tasksFor(version.plan));
}

function trackDay(
  version: Version,
  reports: Report[],
  day: number,
  tasks: ReturnType<typeof tasksFor>,
) {
  const plan = version.plan;
  const slots = times(plan, day);
  let number = 0;
  const steps = tasks
    .filter((task) => task.day === day)
    .map((task) => {
      const rest = task.categoryId === "rest";
      const report = reportFor(reports, version, task.key);
      return {
        task,
        report,
        rest,
        number: rest ? 0 : ++number,
        range: task.part < 0 ? "" : slots[task.part].range,
      };
    });
  const study = steps.filter((step) => !step.rest);
  const done = study.filter((step) => step.report?.done).length;
  const next = study.find((step) => !step.report?.done);
  return {
    date: when(plan.startDate, day),
    blocked: plan.blocked.includes(day),
    steps,
    done,
    count: study.length,
    next: next?.task.key,
    finished: study.length > 0 && done === study.length,
    minutes: study.reduce((sum, s) => sum + (s.report?.minutes || 0), 0),
    tests: study.reduce((sum, s) => sum + (s.report?.tests || 0), 0),
    left: study.reduce(
      (sum, s) =>
        sum +
        (s.report?.done
          ? 0
          : Math.max(0, s.task.tests - (s.report?.tests || 0))),
      0,
    ),
  };
}
