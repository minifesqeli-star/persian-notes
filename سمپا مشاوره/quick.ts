import { cell } from "./plan";
export const latin = (s: string) =>
  s.replace(/[۰-۹]/g, (c) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(c)));
export function quick(input: string, subjects: string[], books: string[] = []) {
  let text = latin(input.trim())
    .replace(/[،,]+(?=\s|$)/g, " ")
    .replace(/\s+/g, " ");
  const take = (re: RegExp) => {
    const m = text.match(re);
    if (!m) return "";
    text = text.replace(m[0], " ").trim();
    return m[0].trim();
  };
  const subject =
    subjects
      .concat("زیست", "زبان", "زمین")
      .sort((a, b) => b.length - a.length)
      .find((v) => text === v || text.startsWith(v + " ")) ||
    text.split(" ")[0];
  text = text.slice(subject.length).trim();
  const grade = take(/دوازدهم|یازدهم|دهم/),
    chapter = take(/فصل\s*\S+/),
    duration = take(/\d+\s*دقیقه/).match(/\d+/)?.[0];
  const source = [
    ...books,
    "خیلی سبز",
    "نشر الگو",
    "گاج",
    "مبتکران",
    "مهر و ماه",
  ]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length)
    .find((t) => text.includes(t));
  if (source) text = text.replace(source, "");
  const pages = take(/صفحه(?:‌ها)?\s*\d+(?:\s*(تا|-)\s*\d+)?/).replace(
    /^[^0-9]*/,
    "",
  );
  const testsRange = take(/تست\s*\d+\s*(تا|-)\s*\d+/)
    .slice(3)
    .trim();
  const [a, b] = testsRange.match(/\d+/g)?.map(Number) || [];
  if (b < a) throw Error("شمارهٔ پایان تست کوچک‌تر از شروع است");
  const testCount =
    a !== undefined
      ? String(b - a + 1)
      : take(/\d+\s*تست/).match(/\d+/)?.[0] || "";
  const categoryId = take(/زمان‌دار/)
    ? "timed_test"
    : take(/مرور/)
      ? "review_book"
      : testCount
        ? "edu_test"
        : "textbook";
  return cell.parse({
    subject,
    grade,
    chapter,
    duration,
    source,
    pages,
    testsRange,
    testCount,
    categoryId,
    topic: text.trim().replace(/\s+/g, " "),
  });
}

export const subjects = [
  "زیست‌شناسی",
  "شیمی",
  "فیزیک",
  "ریاضی",
  "زمین‌شناسی",
  "حسابان",
  "هندسه",
  "گسسته",
  "آمار",
  "فارسی",
  "عربی",
  "دینی",
  "زبان انگلیسی",
  "تاریخ",
  "جغرافیا",
  "اقتصاد",
  "فلسفه",
  "منطق",
  "جامعه‌شناسی",
  "روان‌شناسی",
  "سلامت",
];
