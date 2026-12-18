import { Plan, conflicts, sessions } from "./plan";
import type { Report } from "./src/types";
export function warnings(p: Plan, capacity: number, rows: Report[]) {
  const tasks = sessions(p),
    out: { key: string; reason: string }[] = [];
  const ranges = new Map<string, [number, number][]>();
  for (let day = 0; day < p.weeksCount * 7; day++) {
    const list = tasks.filter((t) => t.day === day),
      max = p.days?.[day]?.capacity || capacity;
    let minutes = 0,
      heavy = 0;
    for (const t of list) {
      const add = (reason: string) => out.push({ key: t.key, reason });
      if (conflicts(p, day, t.part)) add("تداخل زمانی · ساعت را تغییر بده");
      if (t.categoryId !== "rest") {
        minutes += t.duration;
        if (max && minutes > max && minutes - t.duration <= max)
          add("بیشتر از ظرفیت روز · بخشی را منتقل کن");
      }
      heavy =
        /ریاضی|حسابان|فیزیک|هندسه|گسسته/.test(t.subject) ||
        t.difficulty === "سخت"
          ? heavy + 1
          : 0;
      if (heavy === 3) add("سه پارت سنگین · یک فاصله در نظر بگیر");
      if (
        t.categoryId === "exam_time" &&
        !tasks.some(
          (a) =>
            a.categoryId === "exam_analysis" &&
            (a.day > day || (a.day === day && a.part > t.part)),
        )
      )
        add("برای تحلیل آزمون وقت بگذار");
      if (
        t.categoryId === "textbook" &&
        !t.offsets?.length &&
        !tasks.some(
          (a) =>
            a.subject === t.subject &&
            a.topic === t.topic &&
            a.categoryId.startsWith("review") &&
            a.day >= day,
        )
      )
        add("مرور این مبحث را بررسی کن");
      const span = t.testsRange
        ?.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)))
        .match(/\d+/g)
        ?.map(Number);
      if (span?.length === 2 && !t.categoryId.startsWith("review")) {
        const id = [t.subject, t.source, t.chapter].join("|"),
          old = ranges.get(id) || [];
        if (old.some(([a, b]) => span[0] <= b && span[1] >= a))
          add("هم‌پوشانی بازهٔ تست · منبع و شماره‌ها را بررسی کن");
        ranges.set(id, [...old, [span[0], span[1]]]);
      }
      const history = rows
        .filter((r) => r.subject === t.subject && r.tests > 0 && r.minutes > 0)
        .slice(0, 10);
      if (
        history.length >= 3 &&
        t.tests / t.duration >
          (1.3 * history.reduce((a, r) => a + r.tests, 0)) /
            history.reduce((a, r) => a + r.minutes, 0)
      )
        add("سرعت موردنیاز بیش از ۳۰٪ بالاتر از گزارش‌های اخیر است");
    }
  }
  return out;
}
