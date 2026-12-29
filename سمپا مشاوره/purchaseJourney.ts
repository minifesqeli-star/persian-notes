import { readServiceV2, type OrderServiceV2 } from "./orderServiceV2";

export type JourneyAction = "browse-plans" | "check-payment" | "complete-profile" | "choose-counselor" | "open-dashboard" | "support";
export type JourneyState = "registered" | ReturnType<typeof readServiceV2>["state"];
export const journeySteps = ["انتخاب طرح", "تکمیل پرونده", "انتخاب مشاور", "شروع مشاوره"] as const;
type JourneyView = {
  state: JourneyState; currentStep: number; profileUnlocked: boolean; counselorUnlocked: boolean;
  title: string; description: string; action: JourneyAction; actionLabel: string;
};
export function purchaseJourney(order: OrderServiceV2 | undefined, now: number): JourneyView {
  const state: JourneyState = order ? readServiceV2(order, now).state : "registered";
  const base = { state, profileUnlocked: false, counselorUnlocked: false };
  switch (state) {
    case "registered":
      return {...base,currentStep:0,title:"حسابت آماده است",description:"برای دریافت مشاوره ابتدا طرح مناسب را انتخاب کن. تکمیل اطلاعات تحصیلی پس از تأیید خرید باز می‌شود.",action:"browse-plans",actionLabel:"مشاهده طرح‌ها"};
    case "awaiting-payment":
      return {...base,currentStep:0,title:"در انتظار تأیید پرداخت",description:"نتیجه پرداخت از درگاه دریافت می‌شود.",action:"check-payment",actionLabel:"بررسی وضعیت پرداخت"};
    case "payment-expired":
      return {...base,currentStep:0,title:"مهلت پرداخت پایان یافت",description:"می‌توانی طرح را دوباره انتخاب کنی.",action:"browse-plans",actionLabel:"انتخاب طرح"};
    case "duplicate-review":
      return {...base,currentStep:0,title:"پرداخت تکراری ثبت شد",description:"برای پیگیری استرداد با پشتیبانی در ارتباط باش.",action:"support",actionLabel:"پیگیری از پشتیبانی"};
    case "failed":
    case "cancelled":
      return {...base,currentStep:0,title:state==="failed"?"پرداخت ناموفق":"پرداخت لغوشده",description:"خدمت آغاز نشده است. می‌توانی دوباره طرح‌ها را بررسی کنی.",action:"browse-plans",actionLabel:"بازگشت به طرح‌ها"};
    case "refund-pending":
      return {...base,currentStep:0,title:"درخواست استرداد در حال بررسی",description:"تا روشن‌شدن وضعیت استرداد، درخواست خرید یا انتخاب مشاور تازه ثبت نکن.",action:"support",actionLabel:"پیگیری از پشتیبانی"};
    case "refunded":
      return {...base,currentStep:0,title:"استرداد تأیید شده است",description:"این سفارش دیگر دوره فعال ندارد.",action:"browse-plans",actionLabel:"مشاهده طرح‌ها"};
    case "profile-pending":
      return {...base,currentStep:1,profileUnlocked:true,title:order?.payment.state==="complimentary"?"اشتراک رایگان ثبت شد":"پرداخت تأیید شد",description:"اطلاعات تحصیلی ضروری را کامل کن تا انتخاب مشاور باز شود. دوره ۳۰روزه هنوز آغاز نشده است.",action:"complete-profile",actionLabel:"تکمیل پرونده"};
    case "advisor-pending":
      return {...base,currentStep:2,profileUnlocked:true,counselorUnlocked:true,title:"پرونده آماده است",description:"مشاور مجاز و دارای ظرفیت رشته‌ات را انتخاب کن. شروع دوره پس از تخصیص معتبر ثبت می‌شود.",action:"choose-counselor",actionLabel:"انتخاب مشاور"};
    case "active":
      return {...base,currentStep:3,profileUnlocked:true,title:"مشاوره فعال است",description:order?.payment.state === "refund-pending" ? "دوره هنوز فعال است و درخواست استرداد در حال بررسی است. برای پیگیری از پشتیبانی استفاده کن." : "برنامه، گزارش‌ها و ارتباط با مشاور در پنل دوره فعال در دسترس هستند.",action:"open-dashboard",actionLabel:"ورود به پنل مشاوره"};
    case "expired":
      return {...base,currentStep:0,title:"دوره مشاوره پایان یافته",description:"برای ادامه خدمت، طرح تمدید را بررسی کن. سابقه پرونده محفوظ است.",action:"browse-plans",actionLabel:"بررسی تمدید"};
  }
}
