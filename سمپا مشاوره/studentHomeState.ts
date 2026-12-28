import { serial, today } from "./plan";
import { todayTrack } from "./studyTrack";
import type { RecordData } from "./src/types";

export function studentHomeState(
  data: Pick<RecordData, "current" | "reports" | "planStatus">,
  date = today(),
) {
  const { current, planStatus } = data;
  if (!current) return {
    status: planStatus === "scheduled" ? "انتشار برنامه زمان‌بندی شده"
      : planStatus === "writing" ? "مشاور در حال آماده‌کردن برنامه است"
      : "هنوز برنامه‌ای منتشر نشده",
    action: "وضعیت برنامه",
    target: "plan",
  } as const;
  const day = todayTrack(current, data.reports, date);
  if (!day) return {
    status: serial(date) < serial(current.plan.startDate)
      ? "برنامه هنوز شروع نشده"
      : "زمان برنامهٔ فعلی به پایان رسیده",
    action: "مشاهدهٔ برنامه",
    target: "plan",
  } as const;
  if (!day.count) return {
    status: day.blocked ? "امروز روز بدون مطالعه در برنامه است" : "امروز فعالیت مطالعاتی در برنامه نیست",
    action: "مشاهدهٔ امروز",
    target: "today",
  } as const;
  return {
    status: day.finished ? "همهٔ فعالیت‌های امروز تکمیل شده" : "فعالیت‌های امروز آماده‌اند",
    action: day.finished ? "مرور فعالیت‌های امروز" : "فعالیت بعدی امروز",
    target: "today",
    done: day.done,
    count: day.count,
  } as const;
}
