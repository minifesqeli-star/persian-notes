// Transcribed from the supplied V3 excerpt. Unspecified billing units require publication.
export const units = ["item", "hour", "question"] as const;
export type Rate = {
  code: string;
  title: string;
  cp: string;
  unit: (typeof units)[number] | "pending";
  rule: string;
  exclusion: string;
};
const source: [string, string, string][] = [
  ["C01", "شناخت اولیه", "105"],
  ["C02", "ارزیابی علمی", "70"],
  ["C03", "معرفی منابع", "30"],
  ["C04", "برنامه هفتگی اختصاصی", "160"],
  ["C05", "بازبینی برنامه", "30"],
  ["C06", "بازطراحی برنامه", "95"],
  ["C07", "بررسی گزارش شبانه", "10"],
  ["C08", "بازخورد تخصصی اضافه", "20"],
  ["C09", "تماس پایه", "47"],
  ["C10", "تماس متوسط", "70"],
  ["C11", "تماس پیشرفته", "93"],
  ["C12", "جلسه رفع اشکال", "140"],
  ["C13", "جلسه والدین", "70"],
  ["C14", "تحلیل عمومی آزمون", "45"],
  ["C15", "مقایسه روند آزمون", "70"],
  ["C16", "تحلیل هر سؤال غلط یا نزده", "5"],
  ["C17", "استخراج الگوی خطا", "50"],
  ["C18", "راهکار اصلاحی", "50"],
  ["C19", "تحلیل آزمون آمادگی", "75"],
  ["C20", "گزارش ماهانه", "60"],
  ["A01", "سرنخ واجد شرایط", "5"],
  ["A02", "تماس معرفی", "12"],
  ["A03", "جلسه معرفی", "25"],
  ["A04", "تبلیغات مدرسه، ساعتی", "45"],
  ["A05", "توزیع پوستر، ساعتی", "35"],
  ["A06", "مذاکره با مدرسه", "60"],
  ["A07", "همکاری مؤثر", "100"],
  ["A08", "جذب موفق پایه", "60"],
  ["A09", "جذب موفق متوسط", "90"],
  ["A10", "جذب موفق پیشرفته", "120"],
  ["A11", "پیگیری مؤثر تمدید", "15"],
  ["T01", "Frontend", "150"],
  ["T02", "Backend", "160"],
  ["T03", "API", "160"],
  ["T04", "Database", "170"],
  ["T05", "Architecture", "175"],
  ["T06", "Security", "175"],
  ["T07", "Telegram Bot", "155"],
  ["T08", "Financial Technology", "175"],
  ["T09", "Exam Technology", "175"],
  ["T10", "Minor Bug", "25"],
  ["T11", "Medium Bug", "55"],
  ["T12", "Complex Bug", "100"],
  ["T13", "Testing", "120"],
  ["T14", "Code Review", "140"],
  ["T15", "Documentation", "115"],
  ["T16", "Optimization", "165"],
  ["T17", "Maintenance", "145"],
  ["T18", "Crisis Handling", "175"],
  ["T19", "Deployment", "75"],
  ["T20", "Backup", "60"],
  ["T21", "UI/UX", "145"],
  ["G01", "Resize", "10"],
  ["G02", "Template Story", "15"],
  ["G03", "Custom Story", "30"],
  ["G04", "Template Cover", "15"],
  ["G05", "Custom Cover", "30"],
  ["G06", "Telegram Post", "25"],
  ["G08", "Single Poster", "50"],
  ["G09", "Double-sided Poster", "70"],
  ["G10", "Logotype", "80"],
  ["G11", "Mascot", "80"],
  ["G12", "Visual Identity", "80"],
  ["M01", "Scientific Research", "120"],
  ["M02", "Verification", "70"],
  ["M03", "Educational Script", "90"],
  ["M04", "Advertising Script", "130"],
  ["M05", "Caption", "40"],
  ["M07", "Simple Editing", "30"],
  ["M08", "Professional Editing", "55"],
  ["M09", "Motion Graphics", "40"],
  ["M10", "Animation", "45"],
  ["M11", "Audio", "30"],
  ["M12", "Subtitle", "20"],
  ["M13", "Professional Teaser", "80"],
  ["M14", "Story Reel", "80"],
  ["M15", "Complete Scientific Reel", "80"],
];
export const rates: Rate[] = source.map(([code, title, cp]) => ({
  code,
  title,
  cp,
  unit: ["A04", "A05"].includes(code)
    ? "hour"
    : code === "C16"
      ? "question"
      : /^(C0[4-7]|C14|A(08|09|10))$/.test(code)
        ? "item"
        : "pending",
  rule: "",
  exclusion: "",
}));
