export const EXAM_SOURCES = ["ماز","قلم‌چی","مدرسه","سایر","نامشخص"] as const;
export const EXAM_DIFFICULTIES = ["آسان","متوسط","سخت","نامشخص"] as const;
export const EXTERNAL_SCORE_RULE = "four-choice-negative-third-v1" as const;
export function isExamDate(value:string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const stamp=Date.parse(value+"T00:00:00Z");
  return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0,10)===value;
}
export function normalizeAnswerString(value:string) {
  return value.replace(/[۰-۹٠-٩]/g,c=>String("۰۱۲۳۴۵۶۷۸۹".includes(c)
    ?"۰۱۲۳۴۵۶۷۸۹".indexOf(c):"٠١٢٣٤٥٦٧٨٩".indexOf(c))).replace(/\s/g,"");
}
export function previewExternalAnswers(answersText:string,keyText:string) {
  const answers=normalizeAnswerString(answersText),key=normalizeAnswerString(keyText);
  if (!/^[0-4]{1,200}$/.test(answers)) throw Error("پاسخ‌ها باید شامل ۱ تا ۲۰۰ گزینهٔ ۰ تا ۴ باشند.");
  if (!/^[1-4]{1,200}$/.test(key)) throw Error("کلید باید شامل ۱ تا ۲۰۰ گزینهٔ ۱ تا ۴ باشد.");
  if (key.length!==answers.length) throw Error("تعداد پاسخ‌ها با کلید برابر نیست.");
  let correct=0,wrong=0,blank=0;
  for(let i=0;i<key.length;i++) {
    if (answers[i]==="0") blank++;
    else if (answers[i]===key[i]) correct++;
    else wrong++;
  }
  return {answers,key,correct,wrong,blank,total:key.length,percent:Math.round((correct-wrong/3)/key.length*10000)/100};
}
