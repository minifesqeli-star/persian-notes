import { serial } from "../plan";
import type { SaieGrade, SaieField } from "../saieIntegrationProfile";
import { library, normalize } from "./library";
import { academicYear, version as calendarVersion, scheduleDocuments, exams } from "../data/saie/calendar-v1405.json";
import { calVersion, curriculumVersion, academicYear as observedYear, observations } from "../data/saie/observed-scopes-v1405.json";
import { books as examBookCandidates } from "../data/saie/current-textbook-catalogue-candidates.json";
import { version as libraryVersion } from "../data/saie/curriculum-v1405.json";

export const providers = { maz: "ماز", kanoon: "قلم‌چی" };
export type Provider = keyof typeof providers;
export const schoolYear = academicYear;
export const localVersion = calendarVersion;
export const asciiDigits = (s: string) =>
  s.replace(/[۰-۹٠-٩]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩".indexOf(d) % 10));
const digits = (s: string) => s.replace(/\d/g, (c) => "۰۱۲۳۴۵۶۷۸۹"[+c]);
export function dateLabel(iso: string) {
  const [year, month, day] = iso.split("-").map(Number);
  return digits(
    day +
      " " +
      [
        "",
        "فروردین",
        "اردیبهشت",
        "خرداد",
        "تیر",
        "مرداد",
        "شهریور",
        "مهر",
        "آبان",
        "آذر",
        "دی",
        "بهمن",
        "اسفند",
      ][month] +
      " " +
      year,
  );
}
export function identifyProvider(s: string): Provider | "" {
  const v = normalize(s);
  if (/بدون(?:آزمون|ماز|قلمچی|کانون)|ندار|نیست|لغو/.test(v)) return "";
  const maz = /ماز|maz/.test(v),
    kanoon = /قلمچی|کانون|kanoon/.test(v);
  return maz === kanoon ? "" : maz ? "maz" : "kanoon";
}
export type ResourcePick = {
  subject: string;
  unit: string;
  origin: string;
  bookId: string;
};
const compatible =
  calVersion === calendarVersion &&
  curriculumVersion === libraryVersion &&
  observedYear === schoolYear;
const documents = new Map(
  scheduleDocuments
    .filter((d) => d.contentStatus === "verified")
    .map((d) => [d.id, d]),
);
function ranges(
  provider: Provider,
  profile: string,
  date: string,
): ResourcePick[] {
  if (!compatible) return [];
  return observations
    .filter(
      (r) =>
        r.provider === provider &&
        r.profileId === profile &&
        r.jalaliDate === date,
    )
    .flatMap((r) => {
      const doc = documents.get(r.documentId);
      const book = library.find((b) => b.id === r.candidateBookId);
      if (
        !doc ||
        !book ||
        doc.provider !== provider ||
        book.grade !== r.schoolGrade
      )
        return [];
      const units = [
        ...(r.chapterOrdinals ?? []).map((n) => "فصل " + n),
        ...r.pageRanges.map((x) => "صفحهٔ " + x.start + " تا " + x.end),
      ];
      return units.map((unit) => ({
        bookId: book.id,
        subject: book.subject,
        unit: digits("پایه " + book.grade + " · " + unit),
        origin: digits(
          providers[provider] +
            " · " +
            dateLabel(date) +
            " · صفحهٔ " +
            r.pdfPageNumber +
            " برنامه",
        ),
      }));
    });
}
// Calendar evidence is a date, never a page-to-topic or edition assertion.
export function availableExams(
  grade: SaieGrade | "",
  field: SaieField | "",
  provider: Provider | "",
  start: number,
) {
  const profile = grade + "-" + field;
  if (!provider || !field || !grade || grade === "graduate") return [];
  return exams
    .flatMap((e) => {
      if (
        e.status !== "verified" ||
        e.dateCertainty !== "scheduled" ||
        e.provider !== provider ||
        !e.date ||
        !e.jalaliDate ||
        !e.profiles.includes(profile)
      )
        return [];
      const [year, month, day] = e.jalaliDate.split("-").map(Number);
      const target = serial({ year, month, day });
      if (target <= start) return [];
      const references = ranges(provider, profile, e.jalaliDate);
      const document = [...documents.values()].find(
        (d) =>
          d.provider === provider &&
          d.profiles?.includes(profile) &&
          d.documentRole === "main",
      );
      return [
        {
          id: e.id,
          provider,
          date: e.date,
          jalaliDate: e.jalaliDate,
          day: target,
          label: dateLabel(e.jalaliDate),
          references,
          href: document?.url,
        },
      ];
    })
    .sort((a, b) => a.day - b.day);
}
export type LocalExam = ReturnType<typeof availableExams>[number];
// Resolve only an unambiguous date in the selected provider's future schedule.
// An explicitly requested missing date must never silently select another exam.
export function requestedExam(exams: LocalExam[], text: string) {
  const v = asciiDigits(text).replace(/ي/g, "ی");
  const iso = v.match(
    /(?:^|[^0-9])(14[0-9]{2})[/-](\d{1,2})[/-](\d{1,2})(?![0-9])/,
  );
  const named = v.match(
    /(?:^|[^0-9])(\d{1,2})\s*(فروردین|اردیبهشت|خرداد|تیر|مرداد|شهریور|مهر|آبان|آذر|دی|بهمن|اسفند)(?:\s*ماه)?(?:\s*(14[0-9]{2}))?(?![آ-ی])/,
  );
  if (!iso && !named) return undefined;
  const matches = exams.filter((e) =>
    iso
      ? e.jalaliDate ===
        [iso[1], iso[2].padStart(2, "0"), iso[3].padStart(2, "0")].join("-")
      : asciiDigits(e.label) ===
        [
          String(Number(named![1])),
          named![2],
          named![3] || e.jalaliDate.slice(0, 4),
        ].join(" "),
  );
  return matches.length === 1 ? matches[0] : null;
}
export function schoolBooks(grade: SaieGrade | "", field: SaieField | "") {
  return library
    .filter(
      (b) =>
        field &&
        b.fields.includes(field) &&
        grade &&
        (grade === "graduate" || b.grade <= grade),
    )
    .sort((a, b) => b.grade - a.grade);
}
export function examBooks(grade: SaieGrade | "", field: SaieField | "") {
  return examBookCandidates
    .filter(
      (b) =>
        field &&
        b.fields.includes(field) &&
        grade &&
        (grade === "graduate" || b.grade <= grade),
    )
    .sort((a, b) => b.grade - a.grade);
}
