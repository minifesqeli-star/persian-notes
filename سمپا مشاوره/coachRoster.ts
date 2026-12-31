import type { COACH_FIELDS } from "./coachPublicProfile";
type CoachField = typeof COACH_FIELDS[number];
type RosterEntry = {fields:readonly CoachField[];photoPath?:string;education?:string;declaredRank?:number;rankContext?:string;followUp?:string};

// Owner-confirmed service assignments, distinct from capacity or consent
// to publish a biography. Match complete display names, never initials,
// email addresses, inferred fields, or substrings.
const roster: Record<string,RosterEntry> = {
  "آرمین کهندل": {fields:["انسانی"],photoPath:"/coaches/armin-kohandel.webp",education:"دانشجوی فقه و حقوق تهران"},
  "پرهام حاجی آقا": {fields:["ریاضی","تجربی"],photoPath:"/coaches/parham-haji-agha.webp",education:"دانشجوی دندان‌پزشکی ارومیه",declaredRank:1186,followUp:"پرهام حاجی‌آقا هستم؛ دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه، ورودی ۱۴۰۴، با تجربه‌ای مشابه مسیری که شما درگیرشین.\n\nبا درک و همراهیتون توی مسیر و نشون دادن راه درست، در کنار تلاش خودتون، این مسیر رو تموم می‌کنیم تا به آرزوهاتون برسید و اهداف زیر رو دنبال می‌کنیم:\n\n• بررسی و شناخت نقاط ضعف و تقویت اون‌ها.\n• شخصی‌سازی برنامه مطابق برنامه زندگی و روند مطلوب شما.\n• در نظر گرفتن علایق و شرایط شما در شخصی‌سازی برنامه."},
  "سینا پیرزاد": {fields:["ریاضی","تجربی"],photoPath:"/coaches/sina-pirzad.webp",education:"دانشجوی دندان‌پزشکی ارومیه",declaredRank:597,followUp:"سلام! من سینا هستم؛ دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه.\n\nمن هم مثل شما روزی مسیر کنکور رو تجربه کردم و با چالش‌ها، استرس‌ها و دغدغه‌های این دوران آشنا هستم. حالا قراره در سمپا مشاوره در کنار شما باشم تا این مسیر رو با برنامه‌ریزی بهتر، شناخت نقاط ضعف و قوت و پیگیری منظم، راحت‌تر و هدفمندتر طی کنیم.\n\nدر سمپا مشاوره، به‌عنوان مشاور تحصیلی در کنار شما هستم تا:\n• شرایط تحصیلی و سطح علمی شما رو بررسی کنیم.\n• برای مطالعه، برنامه‌ای متناسب با شرایط و اهدافتون تنظیم کنیم.\n• روند پیشرفتتون رو به‌صورت مستمر پیگیری کنیم.\n• نقاط ضعف و مشکلات مطالعاتی رو شناسایی و برای رفعشون تلاش کنیم.\n• در طول مسیر همراهتون باشیم و برای مشکلات و چالش‌های احتمالی راه‌حل پیدا کنیم.\n\nقرار نیست این مسیر رو به‌تنهایی طی کنید!\nهدف من اینه که در کنار هم، قدم‌به‌قدم پیش بریم و تا جای ممکن از زمانی که برای کنکور می‌ذارید، بهترین نتیجه رو بگیریم.\n\nبه امید موفقیت همگی شما"},
  "مهدیس مالکی": {fields:["ریاضی","تجربی"],photoPath:"/coaches/mahdis-maleki.webp",education:"دانشجوی دندان‌پزشکی ارومیه",declaredRank:589,rankContext:"منطقه دو کنکور تجربی",followUp:"سلام، من مهدیس هستم؛ دانشجوی دندانپزشکی و رتبه ۵۸۹ منطقه دو کنکور تجربی. خودم این مسیر رو با تمام سختی‌ها و چالش‌هاش پشت سر گذاشتم و می‌دونم کنکوری بودن چقدر می‌تونه پر از دغدغه و فراز و نشیب باشه.\n\nفردی صبور، مسئولیت‌پذیر، پیگیر و متعهد هستم و ارتباط مؤثر با دیگران و همراهی باهاشون برام اهمیت زیادی داره.\n\nباور دارم مشاوره فقط برنامه‌ریزی درسی نیست؛ بلکه شناخت توانایی‌های هر دانش‌آموز، پیگیری مستمر و همراهی با اون در روزهای سخت مسیر هم بخش مهمی از این کاره.\n\nهدفم اینه که با انتقال تجربه‌های خودم، همراهی مؤثر و قابل اعتماد برای دانش‌آموزان مجموعه سمپا باشم و بهشون در رسیدن به اهدافشون کمک کنم."},
  "سارا اصولی": {fields:["ریاضی","تجربی"],photoPath:"/coaches/sara-osouli.webp",education:"دانشجوی دندان‌پزشکی ارومیه",declaredRank:386,rankContext:"منطقه دو کنکور تجربی",followUp:"سلام! من دانشجوی دندان‌پزشکی دانشگاه علوم پزشکی ارومیه هستم. با رتبه ۳۸۶ منطقه دو، مسیر کنکور تجربی رو پشت سر گذاشتم و حالا می‌خوام تجربیاتم رو در اختیار داوطلبانی بذارم که برای رسیدن به هدفشون تلاش می‌کنن.\n\nچطور کمکت کنم؟\n\nبا شناخت شرایط تحصیلی، بررسی عملکرد در آزمون‌ها، تحلیل نقاط ضعف و قوت و ارائه راهکارهای متناسب با شرایطت، کمکت می‌کنم مسیر مطالعه‌ات رو هدفمندتر پیش ببری.\n\nبرای من مهمه که فقط یک برنامه در اختیارت نذارم؛ بلکه یاد بگیری چطور درست مطالعه کنی، اشتباهاتت رو بشناسی و از زمانت بهترین استفاده رو ببری.\n\nهدفمون فقط رسیدن به رتبه بهتر نیست؛ هدف اینه که با آگاهی، استمرار و اعتمادبه‌نفس به نتیجه‌ای که براش تلاش می‌کنی برسی."},
};
export const normalizeCoachRosterName = (name:string) => name.replace(/ي/g,"ی").replace(/ك/g,"ک").replace(/[\u200c\u200d\s]+/g," ").trim();
export function confirmedCoachRoster(name:unknown):RosterEntry|undefined {
  return typeof name==="string"?roster[normalizeCoachRosterName(name)]:undefined;
}
export function coachServiceFields(name:unknown,approved?:readonly CoachField[]):readonly CoachField[]{
  return confirmedCoachRoster(name)?.fields??approved??[];
}
export function coachFieldLabel(field:CoachField):string{
  return field==="ریاضی"?"ریاضی‌فیزیک":field;
}
export function coachFieldText(fields:readonly CoachField[]):string{
  return fields.map(coachFieldLabel).join("، ");
}
export function selectedStudyField(grade:string):CoachField|undefined{
  const matches=(["انسانی","تجربی","ریاضی"] as const).filter(field=>grade.includes(field));
  return matches.length===1?matches[0]:undefined;
}
export function coachMatchesGrade(fields:readonly CoachField[],grade:string):boolean{
  const field=selectedStudyField(grade);
  return !field||fields.includes(field);
}
