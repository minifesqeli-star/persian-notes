/* Fixture-only review of the actual authenticated coach case workspace bundle.
 * No accounts, real reports, messages or writes. */
import assert from "node:assert/strict";
import { readFile,mkdir,writeFile } from "node:fs/promises";
import {resolve,relative,extname,sep} from "node:path";
import {createRequire} from "node:module";
import {cell,newWeek,today,when,saturday,tasksFor,dayString,serial} from "../plan";
import type {RecordData,Report,Student,Version} from "../src/types";
import {score,type Result} from "../academic";
const {chromium}=createRequire(import.meta.url)("playwright");
const root=resolve(process.argv[2]||"dist"),out=resolve(process.env.COACH_CASE_QA_OUT||"build/ux-audit-coach");
await mkdir(out,{recursive:true});
const origin="https://coach-case-fixture.invalid",
 types:Record<string,string>={".html":"text/html; charset=utf-8",".js":"application/javascript",".css":"text/css",".svg":"image/svg+xml",".png":"image/png",".jpg":"image/jpeg",".webp":"image/webp",".woff":"font/woff",".woff2":"font/woff2",".ttf":"font/ttf"};
const student:Student={student:"fixture-student",coach:"fixture-coach",name:"دانش‌آموز نمونه با نام خانوادگی بلند و دو بخشی",grade:"دوازدهم تجربی",goal:"تقویت زیست",level:"متوسط",availability:"عصر",resources:"منابع نمونه",preferred:"",weekly:21,dailyMinutes:120,serviceState:"active",subjects:[{subject:"زیست‌شناسی",rating:"نیاز به تمرین",strong:"",weak:"مرور مبحث نمونه"},{subject:"فیزیک",rating:"نیاز به تمرین",strong:"",weak:"موضوع بدون گزارش"}]};
const now=new Date().toISOString();
const plan=newWeek(student.name,student.grade,"مشاور نمونه");plan.startDate=when(saturday(today()),7);plan.meta.title="برنامهٔ هفتگی نمونه";
plan.parts=[{id:"fixture-a",duration:45},{id:"fixture-b",duration:30},{id:"fixture-c",duration:60}];
plan.cells["0_0"]=cell.parse({subject:"ریاضی",topic:"فعالیت قفل‌شده",categoryId:"textbook",locked:true});
plan.blocked=[2];
const version:Version={_id:"fixture-v",plan,at:now};
const prior=structuredClone(plan);prior.startDate=when(today(),-7);prior.cells={};prior.blocked=[];
prior.cells["1_0"]=cell.parse({subject:"زیست‌شناسی",topic:"مرور مبحث نمونه",categoryId:"edu_test",testCount:12,duration:45});
prior.cells["2_0"]=cell.parse({subject:"شیمی",topic:"مبحث انجام‌شده",categoryId:"edu_test",testCount:10,duration:40});
prior.cells["3_0"]=cell.parse({subject:"ریاضی",topic:"تمرین ناتمام",categoryId:"edu_test",testCount:15,duration:45});
prior.cells["4_0"]=cell.parse({subject:"فیزیک",topic:"فعالیت بی‌گزارش",categoryId:"edu_test",testCount:10,duration:40});
const previous:Version={_id:"fixture-prior",plan:prior,at:now};
const priorTasks=tasksFor(prior);
const reports:Report[]=priorTasks.slice(0,3).map((t,i)=>({version:previous._id,key:t.key,done:i<2,minutes:i===2?15:35,tests:i===2?5:8,subject:t.subject,topic:t.topic,note:"",reason:"",at:now}));
const active:RecordData={current:version,versions:[version,previous],draft:{rev:1,plan},events:[{_id:"fixture-msg",kind:"message",author:student.student,body:"گزارش نمونه و درخواست راهنمایی برای برنامهٔ هفتهٔ آینده",at:now,seen:now}],reports,templates:[],planStatus:"published"};
const empty:RecordData={current:null,versions:[],draft:{rev:1,plan},events:[],reports:[],templates:[],planStatus:"waiting"};
const examQuestions=Array.from({length:12},(_,i)=>({subject:i<5?"زیست‌شناسی":i<10?"فیزیک":"شیمی",topic:i<5?"مرور مبحث نمونه":i<10?"مبحث آزمون بدون سابقه":"مبحث انجام‌شده",difficulty:"متوسط" as const,answer:1}));
const exam:Result={...score(examQuestions,[1,2,2,0,1,1,2,2,0,1,2,0]),title:"آزمون نمونه",_id:"fixture-exam",at:now,scoringRule:"four-choice-negative-third-v1"};

/* Audit only: exact compiled app, synthetic fixtures, no product source changes,
 * all non-GET traffic blocked. It records actual DOM/CSS and viewport geometry. */
const widths=[320,360,375,390,414,430,768,820,844,1024,1280,1366,1440,1920,2560];
const representative=new Set([320,390,820,1366]);
const stageSelectors:Record<string,string[]> = {
 roster:[".rosterHero h2",".rosterTabShort",".rosterTabFull",".pupilIdentity strong",".pupilMeta",".pupilMobileDetail",".pupilMobileSignal",".rosterFilterButton",".profileLink",".pupilPlan",".rosterSearch input"],
 caseDay:[".studentCover h2",".homeTabs button",".studyStats small",".studyStats b",".coachCaseDetails summary",".reportDesk button"],
 caseReports:[".studentCover h2",".homeTabs button",".reportDesk small",".reportDesk button"],
 caseFollow:[".studentCover h2",".homeTabs button",".reportDesk small",".reportDesk button"],
 caseSubjects:[".subjectFacts dt",".subjectFacts dd",".subjectAccuracy",".subjectBookIcon",".subjectHistoryFold summary"],
 caseHistory:[".archiveDayCount small",".archiveDayCount",".archiveDayIcon",".archiveVersionSelect select",".archiveFileActions button"],
 planner:[".chooseStudent",".editorCommands button",".planStudio button",".planStudio select",".planStudio input",".planStudio small",".planStudio svg"],
 tools:[".planDrawer button",".planDrawer small",".planDrawer summary"],
 evidence:[".planningPriorCounts strong",".planningPriorCounts small",".planningPriorMeasure",".planningPriorFold summary",".planningExamFold summary",".planningEvidenceRefined small"],
 assistantReady:[".assistantReadyHead small",".assistantReadyMetrics small",".assistantReadyMetrics strong",".assistantScopeOptions button",".assistantFocusChips button",".assistantScheduleSlots span",".assistantScheduleDay b",".assistantDayCapacity",".assistantDayMiniStats span",".assistantCompleteEvidence",".assistantExternalStatus",".saieStrategy>summary"],
 saie:[".saieStrategy>summary",".saieMode",".saieFieldGrid label",".saieFieldGrid select",".saieCheck",".saieCheck input",".saieCapacityRow label>span",".saieCapacityRow input",".saieSourceRow small",".saieSourceRow b",".saieGenerate",".saieStrategyBody>.assistantHistoryNote",".saiePrereqs summary",".saieManual summary"],
 saieEnabled:[".saieCheck",".saieCheck input",".saieGenerate"],
 saieManual:[".saieManualFields label",".saieManualFields input",".saieManualFields select",".saieManualFields button"],
 saieReview:[".assistantReviewStats span",".assistantReviewStats strong",".assistantProofChips small",".assistantProposalBody strong",".assistantProposalTopic",".assistantProposalLocation",".assistantInlineEdit",".assistantCompareMeta span",".assistantReviewFooter small",".assistantApply",".assistantDayBadge",".assistantDayActivityMeta span"],
 exams:[".coachAnalysisWorkspace h3",".coachAnalysisMeta",".coachEvidencePicker select",".studentExamResult summary",".examResultTitle small",".examResultPercent",".coachEvidenceTopicTop select",".coachEvidenceCounts dt",".coachEvidenceSample",".saieExamInsights>summary"],
 examSaie:[".saieExamInsights>summary",".saieExamMode",".saieExamTrend strong",".saieExamAction>div strong",".saieExamPriority",".saieExamAction>b",".saieExamAction>small",".saieExamLimits summary",".saieExamButtons button"],
};
const browser=await chromium.launch(),coverage:any[]=[],registry:any[]=[],skipped:any[]=[],composites:any[]=[];
const proposals=[
  {
    "id": "UX-200",
    "stage": "roster",
    "width": 320,
    "page": "فهرست دانش‌آموزان",
    "component": "تب‌های فیلتر موبایل",
    "selector": ".rosterFilters button",
    "css": ".desk .roster .rosterFilters button{font-size:12px;line-height:1.55;white-space:normal;text-wrap:balance;}",
    "gate": "font",
    "description": "برچسب پنج تب در عرض کم ریز می‌شود؛ خوانایی برچسب و احتمال بیرون‌زدگی باید کنترل شود.",
    "reason": "اندازهٔ برچسب را اندکی بیشتر کن و اجازهٔ شکستن متن را بده؛ همان پنج تب و ترتیب ثابت بماند.",
    "files": [
      "src/roster.css"
    ],
    "reference": "https://www.w3.org/WAI/WCAG22/Understanding/reflow",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ کنترل ارتفاع یکسان پنج تب",
    "dependencies": []
  },
  {
    "id": "UX-201",
    "stage": "roster",
    "width": 390,
    "page": "فهرست دانش‌آموزان",
    "component": "وضعیت کوتاه هر پرونده",
    "selector": ".pupilMobileDetail",
    "css": ".roster .pupilMobileDetail{font-size:13px;line-height:1.6;}",
    "gate": "font",
    "description": "وضعیت عملیاتی دانش‌آموز از مهم‌ترین داده‌های ردیف موبایل است؛ متن کوچک آن خواندن سریع را سخت‌تر می‌کند.",
    "reason": "در همان ردیف وضعیت، ۱۳ پیکسل و فاصلهٔ خط کمی بیشتر؛ نام و اقدام اصلی دست‌نخورده.",
    "files": [
      "src/roster.css"
    ],
    "reference": "https://developer.apple.com/design/human-interface-guidelines/accessibility",
    "priority": "P3",
    "complexity": "کم",
    "risk": "کم؛ کنترل متن طولانی",
    "dependencies": []
  },
  {
    "id": "UX-202",
    "stage": "caseSubjects",
    "width": 820,
    "page": "پرونده · عملکرد در درس‌ها",
    "component": "عنوان شاخص‌های هر درس",
    "selector": ".subjectFacts dt",
    "css": ".studyHome .subjectFacts dt{font-size:13px;line-height:1.65;}",
    "gate": "font",
    "description": "عنوان شاخص از مقدار عددی جداست، اما در اندازهٔ کوچک خواندن معنی عدد سخت‌تر می‌شود.",
    "reason": "افزایش سنجیدهٔ عنوان شاخص به ۱۳ پیکسل، بدون تغییر مقدار، آیکون، شبکه یا نمودار.",
    "files": [
      "src/studyHome.css"
    ],
    "reference": "https://www.nngroup.com/articles/usability-heuristics-complex-applications/",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ بررسی شکستن عنوان",
    "dependencies": []
  },
  {
    "id": "UX-203",
    "stage": "caseHistory",
    "width": 390,
    "page": "پرونده · تاریخچهٔ برنامه",
    "component": "برچسب شمارندهٔ فعالیت روز",
    "selector": ".archiveDayCount small",
    "css": ".studyHome .archiveDayCount small{font-size:12.5px;line-height:1.5;}",
    "gate": "font",
    "description": "برچسب واحد شمارنده در تاریخچه کوچک‌تر از سایر داده‌های ردیف است.",
    "reason": "کمی بزرگ‌تر کردن واحد شمارنده، بدون افزودن کارت یا تکرار متن.",
    "files": [
      "src/studyHome.css"
    ],
    "reference": "https://developer.apple.com/design/human-interface-guidelines/accessibility",
    "priority": "P3",
    "complexity": "کم",
    "risk": "کم؛ بررسی عرض شمارنده",
    "dependencies": []
  },
  {
    "id": "UX-204",
    "stage": "planner",
    "width": 390,
    "page": "برنامه‌ساز",
    "component": "شناسهٔ دانش‌آموز در نوار ابزار",
    "selector": ".chooseStudent .studentPickLabel small",
    "css": ".desk .planStudio .chooseStudent .studentPickLabel small{font-size:12px;line-height:1.5;}",
    "gate": "font",
    "description": "متادیتای کنار نام دانش‌آموز در نوار تک‌ردیفی بسیار کوچک است.",
    "reason": "کمی افزایش اندازهٔ متن فرعی؛ نوار اصلی یک‌ردیفی و دکمه‌های انتشار/ابزارها حفظ شوند.",
    "files": [
      "src/plannerToolbar.css"
    ],
    "reference": "https://www.w3.org/WAI/WCAG22/Understanding/reflow",
    "priority": "P2",
    "complexity": "کم",
    "risk": "متوسط؛ نام بلند و نوار ۳۲۰ باید جدا کنترل شوند",
    "dependencies": []
  },
  {
    "id": "UX-205",
    "stage": "evidence",
    "width": 390,
    "page": "برنامه‌ساز · تحلیل و عملکرد",
    "component": "برچسب شمارنده‌های گزارش پیشین",
    "selector": ".planningPriorCounts small",
    "css": ".planningEvidenceRefined .planningPriorCounts small{font-size:12.5px;line-height:1.55;}",
    "gate": "font",
    "description": "برچسب گزارش معتبر/ناتمام/بدون گزارش تعیین‌کنندهٔ مفهوم اعداد است، نه جزئیات تزئینی.",
    "reason": "۱۲٫۵ پیکسل و خوانایی بهتر در همان سه ستون؛ خود اعداد و معنی داده تغییری نکند.",
    "files": [
      "src/coachTools.css"
    ],
    "reference": "https://www.nngroup.com/articles/usability-heuristics-complex-applications/",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ کنترل هم‌ترازی ستون‌ها",
    "dependencies": []
  },
  {
    "id": "UX-206",
    "stage": "assistantReady",
    "width": 320,
    "page": "کمک‌مشاور · پیشنهاد آماده",
    "component": "برچسب شاخص‌های پیش‌نویس",
    "selector": ".assistantReadyMetrics small",
    "css": ".planDrawer .assistantReadyMetrics small{font-size:12.5px;line-height:1.55;}",
    "gate": "font",
    "description": "در عرض ۳۲۰، برچسب‌های ظرفیت و روزها بیش از اندازه کوچک می‌شوند و مفهوم عدد سخت خوانده می‌شود.",
    "reason": "حد پیشنهادی محلی ۱۲٫۵ پیکسل؛ اجازهٔ شکستن سالم برچسب‌ها در سه ستون، بدون افزایش حجم محتوا.",
    "files": [
      "src/planAssistant.css"
    ],
    "reference": "https://www.w3.org/WAI/WCAG22/Understanding/reflow",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ کنترل ارتفاع یکسان ستون‌ها",
    "dependencies": []
  },
  {
    "id": "UX-207",
    "stage": "assistantReady",
    "width": 390,
    "page": "کمک‌مشاور · نمای هفته",
    "component": "نوار پارت‌های تقویم فشرده",
    "selector": ".assistantScheduleCompact .assistantScheduleSlots span",
    "css": ".planDrawer .assistantScheduleCompact .assistantScheduleSlots span{font-size:11.5px;min-height:20px;line-height:1.4;}",
    "gate": "font",
    "description": "شماره‌های پارت در نمای فشرده کوچک و فاصلهٔ عمودی محدود است؛ خود نوار کنترل لمسی نیست.",
    "reason": "اندازهٔ عدد و ارتفاع نوار بیشتر شود تا وضعیت پارت خوانا بماند؛ تبدیل به دکمه یا نقض وضعیت قفل/ثبت‌شده لازم نیست.",
    "files": [
      "src/planAssistant.css"
    ],
    "reference": "https://m3.material.io/blog/material-density-web",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ کمی افزایش ارتفاع فشردهٔ هفته",
    "dependencies": []
  },
  {
    "id": "UX-208",
    "stage": "saie",
    "width": 390,
    "page": "کمک‌مشاور · راهبرد SAIE",
    "component": "چیدمان آیکون، تیتر و نشان حالت",
    "selector": ".saieStrategy > summary",
    "css": ".planDrawer .drawerContent .saieStrategy>summary{padding-block:9px;padding-inline-start:12px;padding-inline-end:28px;}",
    "gate": "alignment",
    "description": "استایل سراسری summary فاصلهٔ داخلی عنوان راهبرد را بازنویسی می‌کند؛ آیکون شروع و فضای سمت فلش باید واضح و متعادل باشند.",
    "reason": "فقط padding منطقی RTL عنوان: شروع ۱۲، پایان ۲۸ برای نشان و فلش؛ آیکون Solar و حالت Local حفظ شوند.",
    "files": [
      "src/saieStrategy.css",
      "src/plannerDrawer.css"
    ],
    "reference": "https://www.w3.org/International/questions/qa-html-dir.html",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ بررسی حالت باز/بسته در عرض پایین",
    "dependencies": []
  },
  {
    "id": "UX-209",
    "stage": "saie",
    "width": 390,
    "page": "کمک‌مشاور · راهبرد SAIE",
    "component": "دلیل غیرفعال بودن ساخت پیشنهاد",
    "selector": ".saieGenerate",
    "change": "goalHint",
    "gate": "hint",
    "description": "در حالت هدف تعیین‌نشده، اقدام ساخت پیشنهاد غیرفعال است؛ علت دقیق کنار دکمه نمایش داده نمی‌شود.",
    "reason": "متن کوتاه نزدیک اقدام: «برای ساخت پیشنهاد، هدف را انتخاب کن.» تنها در حالت هدف خالی؛ منطق فعال‌سازی همچنان ثابت.",
    "files": [
      "src/SaieStrategy.tsx",
      "src/saieStrategy.css"
    ],
    "reference": "https://www.nngroup.com/articles/usability-heuristics-complex-applications/",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ متن فقط هنگام علت واقعی نمایش داده شود",
    "dependencies": []
  },
  {
    "id": "UX-210",
    "stage": "saieEnabled",
    "width": 390,
    "page": "کمک‌مشاور · راهبرد SAIE",
    "component": "ناحیهٔ لمس هدف رقابتی",
    "selector": ".saieCheck",
    "css": ".planDrawer .saieStrategyBody>.saieCheck{min-height:44px;}",
    "gate": "target",
    "description": "ردیف قابل کلیکِ هدف رقابتی با ارتفاع کوچک‌تر از اهداف لمسی ترجیحی طراحی شده است.",
    "reason": "خود checkbox همان ۲۰ پیکسل بماند؛ ناحیهٔ label قابل لمس به ۴۴ پیکسل برسد. این الزام WCAG AA نقض‌شده نیست؛ بهبود توصیه‌ای است.",
    "files": [
      "src/saieStrategy.css"
    ],
    "reference": "https://www.w3.org/WAI/WCAG22/Understanding/target-size-enhanced",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ ۴ پیکسل افزایش در ردیف",
    "dependencies": []
  },
  {
    "id": "UX-211",
    "stage": "saieManual",
    "width": 390,
    "page": "کمک‌مشاور · ثبت حجم فعالیت",
    "component": "Placeholder تعداد تست (مقدار نامشخص)",
    "selector": "input[aria-label=\"تست فعالیت راهبردی\"]",
    "change": "placeholder",
    "gate": "placeholder",
    "description": "فیلد هنوز خالی است، اما ۰ به عنوان placeholder دیده می‌شود؛ صفر تست مقدار واقعی و متفاوت از حجم نامشخص است.",
    "reason": "placeholder پیشنهادی «تعیین کن»؛ خالی بودن مقدار و الزام اعتبارسنجی اولیه حفظ شود.",
    "files": [
      "src/SaieStrategy.tsx"
    ],
    "reference": "https://design-system.service.gov.uk/components/text-input/",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ هیچ تغییر مقدار یا اعتبارسنجی",
    "dependencies": []
  },
  {
    "id": "UX-212",
    "stage": "saieReview",
    "width": 390,
    "page": "کمک‌مشاور · بازبینی پیش‌نویس",
    "component": "تگ منشأ فعالیت",
    "selector": ".assistantProofChips small",
    "css": ".planDrawer .assistantProofChips small{font-size:12px;line-height:1.5;padding:3px 7px;}",
    "gate": "font",
    "description": "تگِ منبع/نوع شواهد در متن بسیار ریز پنهان می‌شود، درحالی‌که برای اعتماد به پیشنهاد مهم است.",
    "reason": "۱۲ پیکسل و فاصلهٔ مناسب کنار برچسب؛ همان متن/منشأ، بدون افزودن اطلاعات ساختگی.",
    "files": [
      "src/planAssistant.css"
    ],
    "reference": "https://m3.material.io/components/chips/guidelines",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ بررسی شکستن تگ‌ها",
    "dependencies": []
  },
  {
    "id": "UX-213",
    "stage": "examSaie",
    "width": 390,
    "page": "تحلیل آزمون · SAIE",
    "component": "نشان اولویت هر اقدام",
    "selector": ".saieExamPriority",
    "css": ".coachAnalysisWorkspace .saieExamPriority{font-size:12.5px;line-height:1.55;padding:3px 8px;}",
    "gate": "font",
    "description": "اولویت اصلاح بخشی از تصمیم‌گیری مشاور است ولی در نشان کوچک گم می‌شود.",
    "reason": "بزرگ‌تر کردن متن و padding نشان در همان ردیف؛ معنی اولویت اول/گام بعد/حفظ عملکرد ثابت.",
    "files": [
      "src/saieExam.css"
    ],
    "reference": "https://www.nngroup.com/articles/usability-heuristics-complex-applications/",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ بررسی شکست متن تیتر و نشان",
    "dependencies": []
  },
  {
    "id": "UX-214",
    "stage": "examSaie",
    "width": 1366,
    "page": "تحلیل آزمون · SAIE",
    "component": "معیار ارزیابی اقدام (جدا از دلیل)",
    "selector": ".saieExamAction>small:last-child",
    "css": ".coachAnalysisWorkspace .saieExamAction>small:last-child{padding-block-start:5px;border-block-start:1px dashed var(--line);font-size:13px;line-height:1.65;color:var(--ink);}",
    "gate": "criterion",
    "description": "دلیل و معیار ارزیابی در دو متن کوچک هم‌وزن کنار هم‌اند؛ معیار پیگیری عملی نیاز به تفکیک دیداری دارد.",
    "reason": "تنها یک جداکنندهٔ ظریف و متن معیار با اندازه و رنگ خواناتر؛ نه کارت یا متن جدید. دلیل و معیار واقعی همان بمانند.",
    "files": [
      "src/saieExam.css"
    ],
    "reference": "https://www.nngroup.com/articles/usability-heuristics-complex-applications/",
    "priority": "P2",
    "complexity": "کم",
    "risk": "کم؛ اندازه و کنتراست در تم تیره کنترل شود",
    "dependencies": []
  }
];
async function observe(page:any,stage:string,width:number,height:number,rootSelector:string){
 const locator=page.locator(rootSelector).first();await locator.waitFor({timeout:8500});await page.evaluate(()=>document.fonts.ready);
 const result=await page.evaluate(({rootSelector,selectors}:{rootSelector:string;selectors:string[]})=>{
   const round=(n:number)=>Math.round(n*100)/100;
   const box=(e:Element)=>{const r=e.getBoundingClientRect();return {x:round(r.x),y:round(r.y),w:round(r.width),h:round(r.height)}};
   const visible=(e:Element)=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);return r.width>0&&r.height>0&&s.visibility!=="hidden"&&s.display!=="none"&&!e.closest("[hidden]")};
   const rgba=(s:string)=>{const m=s.match(/[\d.]+/g);return m&&m.length>=3?[+m[0],+m[1],+m[2],m.length>3?+m[3]:1]:null};
   const blend=(a:number[],b:number[])=>[a[0]*a[3]+b[0]*(1-a[3]),a[1]*a[3]+b[1]*(1-a[3]),a[2]*a[3]+b[2]*(1-a[3]),1];
   const lum=(v:number[])=>v.slice(0,3).map(n=>n/255).map(n=>n<=.04045?n/12.92:((n+.055)/1.055)**2.4).reduce((a,n,i)=>a+n*[.2126,.7152,.0722][i],0);
   const contrast=(e:Element)=>{
     const path:Element[]=[];for(let p:Element|null=e;p;p=p.parentElement)path.unshift(p);
     let bg=[255,255,255,1],reliable=true;for(const p of path){const s=getComputedStyle(p);if(s.backgroundImage!=="none"||Number(s.opacity)<1)reliable=false;const c=rgba(s.backgroundColor);if(c)bg=blend(c,bg);}
     const fg=rgba(getComputedStyle(e).color);if(!fg||!reliable)return null;const a=lum(blend(fg,bg)),b=lum(bg);return round((Math.max(a,b)+.05)/(Math.min(a,b)+.05));
   };
   const summarize=(e:Element)=>{const s=getComputedStyle(e),b=box(e),el=e as HTMLElement;return {tag:e.tagName.toLowerCase(),classes:typeof e.className==="string"?e.className:"",role:e.getAttribute("role"),text:(el.innerText||e.getAttribute("aria-label")||e.getAttribute("title")||"").replace(/\s+/g," ").trim().slice(0,180),name:e.getAttribute("aria-label")||null,box:b,font:s.fontSize,line:s.lineHeight,weight:s.fontWeight,family:s.fontFamily,color:s.color,background:s.backgroundColor,contrast:contrast(e),padding:s.padding,gap:s.gap,radius:s.borderRadius,display:s.display,direction:s.direction,overflow:el.scrollWidth>el.clientWidth+1&&el.clientWidth>0,clientWidth:el.clientWidth,scrollWidth:el.scrollWidth,transition:s.transitionDuration,outline:s.outlineStyle,focusable:el.tabIndex>=0}};
   const root=document.querySelector(rootSelector);
   if(!root)return {error:"root missing"};
   const measurements:Record<string,unknown[]>={};
   for(const selector of selectors){const es=[...root.querySelectorAll(selector),...(root.matches(selector)?[root]:[])].filter(visible);measurements[selector]=es.slice(0,12).map(summarize);}
   const controls=[...root.querySelectorAll("button,input,select,textarea,summary,[role=button],a[href]")].filter(visible);
   const targets=controls.map(summarize);
   const all=[...new Set([...root.querySelectorAll("h1,h2,h3,h4,h5,p,small,label,button,input,select,summary,b,strong,svg")])].filter(visible).slice(0,600).map(summarize);
   const counts=(key:string)=>{const r:Record<string,number>={};for(const x of all){const v=String((x as any)[key]);r[v]=(r[v]||0)+1;}return r;};
   return {root:box(root),dir:document.documentElement.dir,document:{innerWidth,scrollWidth:document.documentElement.scrollWidth,innerHeight,scrollY:window.scrollY},measurements,targets:targets.length,smallTargets:targets.filter(x=>x.box.w<24||x.box.h<24),targetUnder44:targets.filter(x=>x.box.h<44).slice(0,16),textSizes:counts("font"),lineSizes:counts("line"),fontWeights:counts("weight"),fontFamilies:counts("family"),motionDuration:counts("transition"),colors:counts("color"),iconSizes:all.filter(x=>x.tag==="svg").map(x=>x.box.w+"×"+x.box.h),radiusScale:counts("radius"),paddingScale:counts("padding"),gapScale:counts("gap"),copyInventory:[...new Map(all.filter(x=>x.text&&x.tag!=="svg").map(x=>[x.tag+"|"+x.text+"|"+x.font,x])).values()].slice(0,400).map(x=>({text:x.text,tag:x.tag,classes:x.classes,font:x.font,line:x.line,weight:x.weight})),lowContrast:all.filter(x=>x.text&&x.contrast!==null&&x.contrast<4.5&&parseFloat(x.font)<24).slice(0,16),overflow:all.filter(x=>x.overflow).slice(0,16)};
 },{rootSelector,selectors:stageSelectors[stage]||[]});
 if(representative.has(width))await page.screenshot({path:resolve(out,"baseline-"+width+"-"+stage+".png"),animations:"disabled"});
 return result;
}

const faNum=(n:number)=>String(n).replace(/\d/g,d=>"۰۱۲۳۴۵۶۷۸۹"[+d]);
async function elementMetric(target:any){
 return target.evaluate((e:HTMLElement)=>{
  const n=(v:number)=>Math.round(v*100)/100,r=e.getBoundingClientRect(),s=getComputedStyle(e);
  const c=(v:string)=>{const a=v.match(/[\d.]+/g);return a&&a.length>=3?[+a[0],+a[1],+a[2],a.length===4?+a[3]:1]:null};
  const blend=(a:number[],b:number[])=>[a[0]*a[3]+b[0]*(1-a[3]),a[1]*a[3]+b[1]*(1-a[3]),a[2]*a[3]+b[2]*(1-a[3]),1];
  const lum=(v:number[])=>v.slice(0,3).map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,b,i)=>a+b*[.2126,.7152,.0722][i],0);
  let bg=[255,255,255,1],reliable=true;const chain=[];for(let p:HTMLElement|null=e;p;p=p.parentElement)chain.unshift(p);
  for(const p of chain){const t=getComputedStyle(p);if(t.backgroundImage!=="none"||Number(t.opacity)<1)reliable=false;const rgba=c(t.backgroundColor);if(rgba)bg=blend(rgba,bg);}
  const fg=c(s.color),contrast=reliable&&fg?n((Math.max(lum(blend(fg,bg)),lum(bg))+.05)/(Math.min(lum(blend(fg,bg)),lum(bg))+.05)):null;
  const svg=e.querySelector("svg"),sr=svg?.getBoundingClientRect();
  const after=getComputedStyle(e,"::after"),parent=e.parentElement?.getBoundingClientRect();
  return {rect:{x:n(r.x),y:n(r.y),width:n(r.width),height:n(r.height)},fontSize:s.fontSize,lineHeight:s.lineHeight,fontWeight:s.fontWeight,fontFamily:s.fontFamily,padding:s.padding,paddingInlineStart:s.paddingInlineStart,paddingInlineEnd:s.paddingInlineEnd,gap:s.gap,borderRadius:s.borderRadius,borderTopWidth:s.borderTopWidth,color:s.color,background:s.backgroundColor,contrast,display:s.display,direction:s.direction,text:e.innerText?.replace(/\s+/g," ").trim().slice(0,500)||e.getAttribute("aria-label")||"",placeholder:e.getAttribute("placeholder"),value:e instanceof HTMLInputElement?e.value:null,disabled:e instanceof HTMLButtonElement||e instanceof HTMLInputElement||e instanceof HTMLSelectElement?e.disabled:null,clientWidth:e.clientWidth,scrollWidth:e.scrollWidth,overflow:e.clientWidth>0&&e.scrollWidth>e.clientWidth+1,parent:parent?{width:n(parent.width),height:n(parent.height)}:null,icon:sr?{width:n(sr.width),height:n(sr.height),startGap:n(s.direction==="rtl"?r.right-sr.right:sr.left-r.left)}:null,pseudoAfter:{content:after.content,left:after.left,width:after.width,display:after.display}};
 });
}
async function scrollSnapshot(page:any){
 return page.evaluate(()=>({windowX:scrollX,windowY:scrollY,containers:[...document.querySelectorAll("body *")].filter((e:any)=>e.scrollHeight>e.clientHeight+1||e.scrollWidth>e.clientWidth+1).map((e:any)=>({e,top:e.scrollTop,left:e.scrollLeft})).map((x:any,i:number)=>{const id=x.e.getAttribute("data-ux-audit-scroll")||("audit-"+i);x.e.setAttribute("data-ux-audit-scroll",id);return {id,top:x.top,left:x.left}})}));
}
async function restoreScroll(page:any,state:any){
 await page.evaluate((s:any)=>{window.scrollTo(s.windowX,s.windowY);for(const x of s.containers){const e=document.querySelector('[data-ux-audit-scroll="'+x.id+'"]') as HTMLElement|null;if(e){e.scrollTop=x.top;e.scrollLeft=x.left;}}},state);
}
async function layoutState(page:any){
 return page.evaluate(()=>{const d=document.querySelector(".planDrawer[open]") as HTMLElement|null;const p=document.querySelector(".planStudio") as HTMLElement|null;const student=p?.querySelector(".chooseStudent")?.getBoundingClientRect(),commands=p?.querySelector(".editorCommands")?.getBoundingClientRect();return {width:innerWidth,scrollWidth:document.documentElement.scrollWidth,windowScrollY:scrollY,drawerWidth:d?.clientWidth??null,drawerScrollWidth:d?.scrollWidth??null,drawerScrollTop:d?.querySelector(".drawerContent")?.scrollTop??null,toolbarCenterDelta:student&&commands?Math.abs(student.y+student.height/2-commands.y-commands.height/2):null}})
}
async function installPreview(page:any,def:any,target:any){
 const style=def.css?await page.addStyleTag({content:def.css}):null;
 if(def.change==="placeholder")await target.evaluate((e:HTMLElement)=>e.setAttribute("placeholder","تعیین کن"));
 if(def.change==="goalHint")await target.evaluate((e:HTMLElement)=>{const hint=document.createElement("small");hint.id="ux-audit-goal-hint";hint.textContent="برای ساخت پیشنهاد، هدف را انتخاب کن.";hint.className="assistantHistoryNote";hint.style.cssText="font-size:13px;line-height:1.55;color:var(--muted);";e.before(hint);e.setAttribute("aria-describedby",hint.id);});
 return async (old:any)=>{
   if(style)await style.evaluate((e:HTMLElement)=>e.remove());
   if(def.change==="placeholder")await target.evaluate((e:HTMLElement,v:string|null)=>{if(v===null)e.removeAttribute("placeholder");else e.setAttribute("placeholder",v)},old.placeholder);
   if(def.change==="goalHint")await target.evaluate((e:HTMLElement)=>{document.querySelector("#ux-audit-goal-hint")?.remove();e.removeAttribute("aria-describedby")});
 };
}
async function auditStage(page:any,stage:string,width:number,height:number){
 const upcoming=(proposals as any[]).filter(d=>d.stage===stage&&d.width===width);if(!upcoming.length)return;
 const accepted:any[]=[];
 for(const d of upcoming){
  const target=page.locator(d.selector+":visible").first();
  if(!await target.count()){skipped.push({id:d.id,stage,width,reason:"کنترل در حالت واقعی نمونه قابل مشاهده نبود."});continue;}
  // Align target within the same scroller, then freeze exact scroll offsets.
  await target.evaluate((e:HTMLElement)=>e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));await page.waitForTimeout(60);
  const old=await elementMetric(target),scroll=await scrollSnapshot(page),beforeLayout=await layoutState(page);
  if(d.gate==="goalHint"&&!old.disabled){skipped.push({id:d.id,stage,width,reason:"ساخت پیشنهاد در این حالت غیرفعال نبود."});continue;}
  if(d.gate==="hint"&&!old.disabled){skipped.push({id:d.id,stage,width,reason:"حالت مورد انتظار غیرفعال نبود."});continue;}
  const pathBefore=d.id+"-before.png",pathAfter=d.id+"-after.png";
  await page.screenshot({path:resolve(out,pathBefore),animations:"disabled"});
  let clean:((old:any)=>Promise<void>)|undefined;
  try{
   clean=await installPreview(page,d,target);await page.evaluate(()=>document.fonts.ready);await restoreScroll(page,scroll);await page.waitForTimeout(60);
   const next=await elementMetric(target),afterLayout=await layoutState(page),afterScroll=await scrollSnapshot(page);
   const scrollSame=scroll.containers.every((x:any)=>{const y=afterScroll.containers.find((v:any)=>v.id===x.id);return !y||(Math.abs(x.top-y.top)<=1&&Math.abs(x.left-y.left)<=1);})&&Math.abs(beforeLayout.windowScrollY-afterLayout.windowScrollY)<=1&&(beforeLayout.drawerScrollTop===null||afterLayout.drawerScrollTop===null||Math.abs(beforeLayout.drawerScrollTop-afterLayout.drawerScrollTop)<=1);
   const noNewOverflow=afterLayout.scrollWidth<=Math.max(beforeLayout.scrollWidth,afterLayout.width)+1&&(afterLayout.drawerWidth===null||afterLayout.drawerScrollWidth===null||afterLayout.drawerScrollWidth<=Math.max(beforeLayout.drawerScrollWidth||0,afterLayout.drawerWidth)+1);
   const visible=(b:any)=>b.rect.y+b.rect.height>0&&b.rect.y<height&&b.rect.x+b.rect.width>0&&b.rect.x<width;
   const hintMetric=d.change==="goalHint"?await elementMetric(page.locator("#ux-audit-goal-hint")):null;
   const better=d.gate==="font"?parseFloat(next.fontSize)>parseFloat(old.fontSize)+.3&&!(!old.overflow&&next.overflow):d.gate==="alignment"?Math.abs(parseFloat(next.paddingInlineStart)-parseFloat(old.paddingInlineStart))>=5:d.gate==="hint"?!!hintMetric&&hintMetric.text==="برای ساخت پیشنهاد، هدف را انتخاب کن."&&hintMetric.rect.y+hintMetric.rect.height>0&&hintMetric.rect.y<height:d.gate==="target"?next.rect.height>=44&&next.rect.height>old.rect.height+1:d.gate==="placeholder"?old.placeholder==="۰"&&next.placeholder==="تعیین کن"&&old.value===next.value:d.gate==="criterion"?parseFloat(next.fontSize)>parseFloat(old.fontSize)&&parseFloat(next.borderTopWidth)>parseFloat(old.borderTopWidth):false;
   if(!better||!scrollSame||!noNewOverflow||!visible(old)||!visible(next)||d.id==="UX-204"&&beforeLayout.toolbarCenterDelta!==null&&afterLayout.toolbarCenterDelta!==null&&afterLayout.toolbarCenterDelta>10){skipped.push({id:d.id,stage,width,reason:"پیشنهاد در رندر واقعی معیار بهبود/ثبات را پاس نکرد.",better,scrollSame,noNewOverflow,before:old,after:next,layout:{before:beforeLayout,after:afterLayout}});continue;}
   await page.screenshot({path:resolve(out,pathAfter),animations:"disabled"});
   const crop={x:Math.max(0,Math.floor(Math.min(old.rect.x,next.rect.x)-28)),y:Math.max(0,Math.floor(Math.min(old.rect.y,next.rect.y)-48)),right:Math.min(width,Math.ceil(Math.max(old.rect.x+old.rect.width,next.rect.x+next.rect.width)+28)),bottom:Math.min(height,Math.ceil(Math.max(old.rect.y+old.rect.height,next.rect.y+next.rect.height)+48))};
   // Keep enough surrounding context for a small text change to be legible.
   const cc={x:Math.max(0,Math.min(crop.x,width-250)),y:Math.max(0,Math.min(crop.y,height-150)),right:Math.min(width,Math.max(crop.right,crop.x+250)),bottom:Math.min(height,Math.max(crop.bottom,crop.y+150))};
   const row={...d,viewport:{width,height},beforeImage:pathBefore,afterImage:pathAfter,comparisonImage:d.id+"-comparison.png",description:d.description,reason:d.reason,measurements:{before:old,after:next,layoutBefore:beforeLayout,layoutAfter:afterLayout,scrollSame,noNewOverflow,...(hintMetric?{hint:hintMetric}:{})},crop:cc,status:"Pending Owner Approval",sourceCommit:"4959c3abb434e8afeb11b29d634e48378cfc8537",temporaryChange:""};
   row.temporaryChange=d.css|| (d.change==="placeholder"?'DOM preview: setAttribute("placeholder","تعیین کن")':d.change==="goalHint"?'DOM preview: insert small#ux-audit-goal-hint before .saieGenerate when goal is empty; text «برای ساخت پیشنهاد، هدف را انتخاب کن.»; link via aria-describedby':'');
   registry.push(row);accepted.push({d,old,target});
  }catch(e){skipped.push({id:d.id,stage,width,reason:String(e)});}
  finally{if(clean)await clean(old).catch(()=>{});await restoreScroll(page,scroll).catch(()=>{});}
 }
 if(accepted.length===1){const x=accepted[0];composites.push({stage,viewport:{width,height},ids:[x.d.id],beforeImage:x.d.id+"-before.png",afterImage:x.d.id+"-after.png",note:"single proposal in this viewport"});}
 if(accepted.length>1){
   // Same viewport/state; temporary combination only, no implicit approval.
   const first=accepted[0];await first.target.evaluate((e:HTMLElement)=>e.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));const scroll=await scrollSnapshot(page);
   const ids=accepted.map(x=>x.d.id),before="combined-"+stage+"-"+width+"-before.png",after="combined-"+stage+"-"+width+"-after.png";
   const beforeLayout=await layoutState(page);await page.screenshot({path:resolve(out,before),animations:"disabled"});const undo=[];
   try{for(const x of accepted)undo.push({x,fn:await installPreview(page,x.d,x.target)});await restoreScroll(page,scroll);await page.screenshot({path:resolve(out,after),animations:"disabled"});const combinedLayout=await layoutState(page);if(Math.abs(beforeLayout.windowScrollY-combinedLayout.windowScrollY)<=1&&combinedLayout.scrollWidth<=Math.max(width,beforeLayout.scrollWidth)+1)composites.push({stage,viewport:{width,height},ids,beforeImage:before,afterImage:after,scrollBefore:scroll.windowY,scrollAfter:combinedLayout.windowScrollY,layoutBefore:beforeLayout,layoutAfter:combinedLayout});else skipped.push({stage,width,ids,reason:"ترکیب پیشنهادی ثبات عرض/پیمایش را نداشت."});}
   finally{for(const u of undo.reverse())await u.fn(u.x.old).catch(()=>{});await restoreScroll(page,scroll).catch(()=>{});}
 }
}

async function diagnostic(page:any,stage:string,width:number,height:number,recorded:any){
 const scroll=await scrollSnapshot(page);const priorFont=await page.evaluate(()=>document.documentElement.style.fontSize);
 try{
  const result=await page.evaluate(()=>{
    const root=document.documentElement,old=root.style.fontSize,current=parseFloat(getComputedStyle(root).fontSize);root.style.fontSize=current*2+"px";
    const dialog=document.querySelector(".planDrawer[open]") as HTMLElement|null;
    return {old,current,scaled:getComputedStyle(root).fontSize,viewport:innerWidth,scrollWidth:document.documentElement.scrollWidth,drawerWidth:dialog?.clientWidth??null,drawerScrollWidth:dialog?.scrollWidth??null};
  });
  (recorded.diagnostics??={})[stage+"-text200"]={...result,kind:"root font enlargement 200% (not physical browser zoom)"};
  if(width===390&&stage==="saie")await page.screenshot({path:resolve(out,"diagnostic-"+width+"-"+stage+"-text200.png"),animations:"disabled"});
  await page.evaluate((v:string)=>document.documentElement.style.fontSize=v,result.old);await restoreScroll(page,scroll);
  const target=page.locator(stage==="roster"?".rosterSearch input":stage==="planner"?".editorCommands button":stage==="saie"?".saieFieldGrid select":".saieExamButtons button").filter({visible:true}).first();
  if(await target.count()){
   await target.focus();await page.keyboard.press("Tab");
   const focus=await page.evaluate(()=>{const e=document.activeElement as HTMLElement|null;if(!e)return null;const r=e.getBoundingClientRect(),s=getComputedStyle(e);const center=document.elementFromPoint(Math.max(0,Math.min(innerWidth-1,r.x+r.width/2)),Math.max(0,Math.min(innerHeight-1,r.y+r.height/2)));return {tag:e.tagName,text:e.getAttribute("aria-label")||e.innerText?.trim().slice(0,80),focusVisible:e.matches(":focus-visible"),outline:s.outlineStyle,outlineWidth:s.outlineWidth,rect:{x:r.x,y:r.y,w:r.width,h:r.height},visibleHit:center===e||e.contains(center)};});
   (recorded.diagnostics??={})[stage+"-keyboard"]=focus;
  }
 }catch(e){(recorded.diagnostics??={})[stage+"-diagnostic-error"]=String(e);}
 finally{await page.evaluate((v:string)=>{document.documentElement.style.fontSize=v;(document.activeElement as HTMLElement|null)?.blur?.()},priorFont).catch(()=>{});await restoreScroll(page,scroll).catch(()=>{})}
}

function renderReport(){
 const covered=coverage.map(x=>({w:x.viewport.width,h:x.viewport.height,stages:Object.entries(x.stages).filter(([,v]:[string,any])=>!v.error).length,failed:Object.entries(x.stages).filter(([,v]:[string,any])=>v.error).map(([k])=>k),failure:x.failure,blocked:x.blockedWrites.length,unknown:x.unknown.length,js:x.errors.length}));
 const lines=["# ممیزی تخصصی رابط مشاور و SAIE","", "منبع دقیق: 4959c3abb434e8afeb11b29d634e48378cfc8537. مرورگر Chromium واقعی، دادهٔ مصنوعی، مسیرهای API در محیط آزمون محدود به خواندن؛ هیچ تغییر سورس محصول یا انتشار انجام نشده است. تمام پیشنهادها Pending Owner Approval هستند.","", "## پوشش رندر", "", "| عرض × ارتفاع CSS | مرحلهٔ واقعی | مراحل ناموفق | درخواست نوشتن مسدود | خطای JS |","|---|---:|---|---:|---:|",...covered.map(x=>`| ${x.w}×${x.h} | ${x.stages} | ${x.failure?"مسیر کامل نشد":x.failed.join("، ")||"—"} | ${x.blocked} | ${x.js} |`),"","پوشش دقیق، پیام خطا و اندازه‌گیری همهٔ اجزای مشاهده‌شده در coverage.json؛ مقیاس‌های محاسبه‌شدهٔ فونت، وزن، خط، فاصله، رادیوس، رنگ و اندازهٔ آیکون در token-inventory.json و نمونه متن‌های واقعی رابط مصنوعی در copy-inventory.json. این بررسی جای آزمون واقعی دستگاه، screen reader یا پژوهش با کاربران را نمی‌گیرد.","","## قواعد و روش","", "WCAG 2.2: حداقل هدف لمسی ۲۴ CSS px با استثناهای فاصله/کنترل جایگزین؛ ۴۴×۴۴ معیار Enhanced و توصیهٔ طراحی است، نه الزام عمومی AA. کنتراست متن معمولی ۴٫۵:۱؛ اندازه‌گیری رنگ فقط در شبکهٔ بک‌گراند ساده و بدون گرادیان/opacity گزارش می‌شود. در متن فارسی اندازهٔ کوچک به‌خودی‌خود شکست WCAG نیست؛ پیشنهادهای خوانایی در بافت همین محصول و با حفظ فونت فعلی‌اند. Reflow در ۳۲۰ و جدا کردن جهت زمان/عدد در RTL بررسی می‌شود.","","- [WCAG Target Size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum)","- [WCAG Contrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum)","- [WCAG Reflow](https://www.w3.org/WAI/WCAG22/Understanding/reflow)","- [W3C RTL](https://www.w3.org/International/questions/qa-html-dir.html)","- [NN/g complex applications](https://www.nngroup.com/articles/usability-heuristics-complex-applications/)","- [GOV.UK text inputs](https://design-system.service.gov.uk/components/text-input/)","", "## پیشنهادهای شماره‌گذاری‌شده و مقایسه تصویری",""];
 for(const x of registry){const b=x.measurements.before,a=x.measurements.after;lines.push("### "+x.id+" | "+x.page+" · "+x.component,"",x.description,"",x.reason,"", "اولویت "+x.priority+"؛ پیچیدگی "+x.complexity+"؛ ریسک: "+x.risk,"",`عرض ${x.viewport.width} × ${x.viewport.height}؛ فونت ${b.fontSize} ← ${a.fontSize}؛ ارتفاع ${b.rect.height}px ← ${a.rect.height}px؛ فاصلهٔ خط ${b.lineHeight} ← ${a.lineHeight}؛ padding ${b.padding} ← ${a.padding}؛ نسبت کنتراست CSS ${b.contrast??"نامطمئن"} ← ${a.contrast??"نامطمئن"}.`, "", ...(x.change==="placeholder"?["متن فعلی: «"+b.placeholder+"»؛ متن پیشنهادی: «"+a.placeholder+"». مقدار واقعی فیلد بدون تغییر."]:x.change==="goalHint"?["فعلی: بدون راهنمای صریح کنار دکمهٔ غیرفعال؛ پیشنهادی: «برای ساخت پیشنهاد، هدف را انتخاب کن.»"]:[]), "", "[Before]("+x.beforeImage+") | [After]("+x.afterImage+") | [مقایسه بزرگ‌نمایی]("+x.comparisonImage+")","", "فایل‌ها: "+x.files.join("، ")+"؛ selector: `"+x.selector+"`؛ [مرجع]("+x.reference+")","");}
 lines.push("## ترکیب پیشنهادی در همان نما","",...composites.map(x=>x.ids.join("، ")+" — ["+x.stage+" before]("+x.beforeImage+") / [after]("+x.afterImage+")"),"", "## محدودیت", "", "پیشنهادهایی که در رندر واقعی بهبود قابل سنجش یا حفظ scroll/عرض نداشتند در رجیستری نهایی وارد نشدند. دلایل در coverage.json ثبت شده‌اند. هیچ ادعای بهبود نرخ تبدیل یا رضایت مطرح نیست. اثر تم تیره، بزرگنمایی ۲۰۰٪، keyboard واقعی موبایل، تمام وضعیت‌های خطا و screen reader خارج گواهی کامل است؛ بازبینی مستقل لازم است.", "", "یافتهٔ عملکردی جدا: functional-exam-priority.json، فقط بازتولید مصنوعی منطق حاضر و مسیر اصلاح ممکن، نه پیشنهاد ظاهری یا تغییر محصول.");
 return lines.join("\n");
}

function syntheticContext(){return {version:"saie-context-v1",mode:"local",calendar:{academicYear:"1405-1406",asOf:"2026-12-26"},selection:{grade:12,field:"experimental",level:"average",goal:null},serviceLevel:2,profile:{version:"synthetic-profile",academic:{grade:12,field:"experimental"},capacity:{weeklyUpperBoundMinutes:1260},history:{window:{},totals:{reportCoveragePct:75,completionAmongReportedPct:67}},subjects:[{subject:"زیست‌شناسی",rating:"نیاز به تمرین",weakNotePresent:true,strongNotePresent:false}],limitations:[],examSummary:{status:"ready",unavailable:0,records:1}},latestExam:{status:"ready",score:{wrong:5,blank:3},actions:[],limitations:[]},knowledge:null,limitations:["منبع تقویم تأییدشده برای نمونهٔ مصنوعی تعریف نشده است."]}}
try{
 for(const width of widths){
   const height=width===844?390:width<=430?844:width<=1024?960:width>=1920?1080:900;
   const context=await browser.newContext({viewport:{width,height},...(width===844?{hasTouch:true}:{}),reducedMotion:"reduce",serviceWorkers:"block",acceptDownloads:true});
   const errors:string[]=[],unknown:string[]=[],blockedWrites:string[]=[],external:string[]=[];
   const recorded:any={viewport:{width,height},stages:{},errors,unknown,blockedWrites,external};
   try{
    await context.addInitScript("globalThis.__name = (fn) => fn; sessionStorage.setItem(\"sampa.consult.token\",\"fixture-only\");");
    await context.route("**/*",async (route:any)=>{
     const u=new URL(route.request().url()),method=route.request().method();
     if(u.origin!==origin){external.push(u.origin);return route.abort();}
     const json=(value:unknown,status=200)=>route.fulfill({status,contentType:"application/json",body:JSON.stringify(value)});
     if(u.pathname.startsWith("/api/")){
      if(method!=="GET"){blockedWrites.push(method+" "+u.pathname);return json({error:"Read-only audit fixture"},409);}
      if(u.pathname==="/api/auth/me")return json({user:{id:student.coach,name:"مشاور نمونه",role:"coach"}});
      if(u.pathname==="/api/desk")return json({coach:{uid:student.coach,name:"مشاور نمونه",bio:"نمونه",capacity:10,active:true,email:"fixture@example.invalid"},economy:false,cases:[student]});
      if(u.pathname===("/api/study/"+student.student))return json(active);
      if(u.pathname.startsWith("/api/study/"+student.student+"/history/"))return json(u.pathname.endsWith(previous._id)?previous:version);
      if(u.pathname===("/api/live/"+student.student+"/watch"))return route.fulfill({status:200,contentType:"text/event-stream",body:""});
      if(u.pathname===("/api/advisor/"+student.student+"/availability"))return json({eligible:false,consented:false,available:false,planningAvailable:false,examAvailable:false});
      if(u.pathname===("/api/advisor/"+student.student+"/saie-context"))return json(syntheticContext());
      if(u.pathname===("/api/exams/"+student.student))return json({results:[exam],files:[],level:2});
      if(u.pathname==="/api/catalog")return json([]);
      if(u.pathname.includes("pulse"))return json([{student:student.student,name:student.name,assigned:true,pending:1,remaining:5,latest:now}]);
      if(u.pathname.startsWith("/api/exams/"))return json({results:[]});
      unknown.push(u.pathname);return json([],200);
     }
     if(method!=="GET")return route.abort();
     const f=resolve(root,u.pathname==="/"? "index.html": "."+decodeURIComponent(u.pathname));
     if(f===root||relative(root,f).startsWith(".."+sep))return route.abort();
     const bytes=await readFile(f).catch(()=>null);return bytes?route.fulfill({status:200,contentType:types[extname(f)]||"application/octet-stream",body:bytes}):route.fulfill({status:404,body:"not found"});
    });
    const page=await context.newPage();page.setDefaultTimeout(8500);page.on("pageerror",(e:Error)=>errors.push(e.message));
    const capture=async(stage:string,selector:string)=>{try{recorded.stages[stage]=await observe(page,stage,width,height,selector);if(representative.has(width))await auditStage(page,stage,width,height);if([390,1366].includes(width)&&["roster","planner","saie","examSaie"].includes(stage))await diagnostic(page,stage,width,height,recorded);}catch(e){recorded.stages[stage]={error:String(e)};}};
    await page.goto(origin+"/#/panel",{waitUntil:"load"});const profile=page.locator(".roster .profileLink").first();await profile.waitFor({timeout:12000});
    await capture("roster",".roster");await profile.click();
    const home=page.locator(".studyHome .reportDesk");await home.waitFor();
    const tabs=home.locator(".homeTabs button");
    for(const [index,stage] of ["caseDay","caseReports","caseFollow","caseSubjects","caseHistory"].entries()){
      await tabs.nth(index).click();await capture(stage,".studyHome");
    }
    const nav=async(desktop:string,mobile:string)=>{const n=width<=760?page.locator(".mobile-tabs"):page.locator(".body aside");const b=n.getByRole("button",{name:width<=760?mobile:desktop,exact:true});if(width<=760&&!(await b.isVisible()))await n.getByRole("button",{name:"بیشتر",exact:true}).click();await b.click();};
    await nav("برنامه‌ساز","برنامه");const planner=page.locator(".planStudio");await planner.waitFor();await capture("planner",".planStudio");
    const tools=planner.getByRole("button",{name:"ابزارها",exact:true});await tools.click();let drawer=page.locator(".planDrawer[open]");await drawer.waitFor();await capture("tools",".planDrawer[open]");
    const evidenceButton=drawer.getByRole("button",{name:/تحلیل و عملکرد/});if(await evidenceButton.count()){await evidenceButton.click();await capture("evidence",".planDrawer[open]");await page.keyboard.press("Escape");if(await drawer.isVisible())await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});await tools.click();drawer=page.locator(".planDrawer[open]");await drawer.waitFor();}
    await drawer.getByRole("button",{name:/دستیار برنامه‌ساز/}).click();const ready=drawer.locator(".assistantReady");await ready.locator(".assistantReadyMetrics").waitFor();await capture("assistantReady",".planDrawer[open]");
    const strategy=drawer.locator(".saieStrategy");await strategy.locator(":scope > summary").click();await strategy.getByRole("button",{name:"ساخت پیشنهاد راهبردی"}).waitFor();await strategy.locator(".saieSourceRow").last().scrollIntoViewIfNeeded();await capture("saie",".saieStrategy");
    await strategy.locator(".saieManual > summary").click();await strategy.locator(".saieManualFields").scrollIntoViewIfNeeded();await capture("saieManual",".saieStrategy");
    await strategy.getByLabel("هدف راهبرد").selectOption("konkur");await capture("saieEnabled",".saieStrategy");
    await strategy.getByRole("button",{name:"ساخت پیشنهاد راهبردی"}).click();await drawer.getByRole("heading",{name:"بازبینی پیشنهادها",exact:true}).waitFor();await capture("saieReview",".assistantReview");
    await page.keyboard.press("Escape");if(await drawer.isVisible())await page.keyboard.press("Escape");await drawer.waitFor({state:"detached"});
    await nav("آزمون","آزمون");const examPage=page.locator(".examsPage");await examPage.waitFor();const evidencePanel=examPage.locator(".examEvidencePanel").first();const exams=page.locator(".coachAnalysisWorkspace");await exams.waitFor({state:"attached"});await evidencePanel.waitFor({state:"visible"});for(let attempt=0;attempt<3&&!(await exams.isVisible());attempt++){const opened=await evidencePanel.evaluate((e:HTMLDetailsElement)=>e.open);if(!opened){await evidencePanel.locator(":scope > summary").scrollIntoViewIfNeeded();await evidencePanel.locator(":scope > summary").click();}await page.waitForTimeout(200);if(opened&&!(await exams.isVisible()))break;}if(!(await exams.isVisible())){console.log("EXAM ANCESTORS",await exams.evaluate((el:HTMLElement)=>{const a=[];for(let e:HTMLElement|null=el;e;e=e.parentElement){let s=getComputedStyle(e);const r=e.getBoundingClientRect();a.push({tag:e.tagName,class:e.className,open:(e as HTMLDetailsElement).open,display:s.display,visibility:s.visibility,contentVisibility:s.contentVisibility,rect:{w:r.width,h:r.height}});}return a;}));}await exams.waitFor();await capture("exams",".coachAnalysisWorkspace");
    const local=examPage.locator(".saieExamInsights");if(await local.count()){await local.locator(":scope > summary").click();await local.locator(".saieExamBody").waitFor();await local.scrollIntoViewIfNeeded();await capture("examSaie",".saieExamInsights");if([390,1366].includes(width)){const theme=page.getByRole("button",{name:"پوستهٔ تیره"});if(await theme.count()){await theme.click();stageSelectors.examSaieDark=stageSelectors.examSaie;await capture("examSaieDark",".saieExamInsights");}}}
   }catch(e){recorded.failure=String(e);}
   finally{coverage.push(recorded);await context.close();}
   console.log("Coach UX viewport",width,Object.fromEntries(Object.entries(recorded.stages).map(([k,v]:[string,any])=>[k,v.error?"error":{controls:v.targets,scroll:v.document?.scrollWidth,small:v.smallTargets?.length}])),"failure",recorded.failure||"none","writes",blockedWrites.length,"unexpected",unknown.length,"errors",errors.length);
 }
}finally{await browser.close();}
const inventory=coverage.filter(x=>representative.has(x.viewport.width)).map(x=>({viewport:x.viewport,stages:Object.fromEntries(Object.entries(x.stages).filter(([,v]:[string,any])=>!v.error).map(([k,v]:[string,any])=>[k,{fonts:v.textSizes,lines:v.lineSizes,weights:v.fontWeights,families:v.fontFamilies,colors:v.colors,icons:v.iconSizes,padding:v.paddingScale,gaps:v.gapScale,radii:v.radiusScale,motion:v.motionDuration}]))}));
await writeFile(resolve(out,"token-inventory.json"),JSON.stringify({source:"4959c3abb434e8afeb11b29d634e48378cfc8537",note:"Actual computed CSS in observed representative fixture states; not global token overrides.",inventory},null,2));
const copyInventory=coverage.filter(x=>representative.has(x.viewport.width)).map(x=>({viewport:x.viewport,stages:Object.fromEntries(Object.entries(x.stages).filter(([,v]:[string,any])=>!v.error).map(([k,v]:[string,any])=>[k,v.copyInventory||[]]))}));
await writeFile(resolve(out,"copy-inventory.json"),JSON.stringify({synthetic:true,note:"Synthetic visible text inventory (up to 180 chars per sample, duplicates removed within stage, max 400 per state); not complete unvisited states.",copyInventory},null,2));
for(const x of coverage)for(const v of Object.values(x.stages) as any[])delete v.copyInventory;
await writeFile(resolve(out,"coverage.json"),JSON.stringify({source:"4959c3abb434e8afeb11b29d634e48378cfc8537",synthetic:true,coverage,skipped,composites},null,2));
registry.sort((a,b)=>a.id.localeCompare(b.id));await writeFile(resolve(out,"registry.json"),JSON.stringify(registry,null,2));
await writeFile(resolve(out,"report.md"),renderReport());
const compact=coverage.filter(x=>representative.has(x.viewport.width)).map(x=>({viewport:x.viewport,stages:Object.fromEntries(Object.entries(x.stages).map(([k,v]:[string,any])=>[k,v.error?{error:v.error}:Object.fromEntries(Object.entries(v.measurements||{}).map(([s,m]:[string,any])=>[s,m.slice(0,1).map((a:any)=>({font:a.font,line:a.line,box:a.box,contrast:a.contrast,overflow:a.overflow,text:a.text}))]))]))}));
console.log("REPRESENTATIVE MEASUREMENTS",JSON.stringify(compact));
