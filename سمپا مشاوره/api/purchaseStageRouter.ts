import { Router, type Request, type Response } from "express";
import { z } from "zod";
import type { createPurchaseStageService } from "./purchaseStageService";

type StageService=ReturnType<typeof createPurchaseStageService>;
type Scope={role:"student";studentId:string};
const id=z.string().trim().min(1).max(160);
const start=z.object({quoteId:id,displayedAmountToman:z.number().int().min(0).max(1_000_000_000),
  termsVersion:id,termsDigest:z.string().regex(/^[a-f0-9]{64}$/),confirmed:z.literal(true)}).strict();
const profile=z.object({orderId:id}).strict();
const assignment=z.object({orderId:id,coachId:id}).strict();
const readableErrors:Record<string,string>={
  QUOTE_UNAVAILABLE:"پیشنهاد در دسترس نیست؛ دوباره طرح‌ها را بررسی کن.",
  QUOTE_EXPIRED:"مهلت پیشنهاد پایان یافته؛ قیمت را دوباره بررسی کن.",
  PRICE_CHANGED:"مبلغ پیشنهاد تغییر کرده؛ دوباره بررسی کن.",
  TERMS_REQUIRED:"شرایط نسخه جاری را بررسی و تأیید کن.",
  BUYER_NOT_CONFIRMED:"اهلیت خرید هنوز تأیید نشده است.",
  CAPACITY_UNAVAILABLE:"ظرفیت قابل رزرو نیست؛ بعداً دوباره بررسی کن.",
  STUDENT_PURCHASE_UNRESOLVED:"سفارش قبلی هنوز تعیین تکلیف نشده است.",
  STALE_PURCHASE_VERSION:"وضعیت تغییر کرده؛ ابتدا دوباره آن را دریافت کن.",
  PROFILE_EVIDENCE_REQUIRED:"تکمیل پرونده هنوز ثبت نشده است.",
  PAYMENT_REQUIRED:"پرداخت هنوز تأیید نشده است.",
  PROFILE_REQUIRED:"ابتدا پرونده تحصیلی را کامل کن.",
  SELECTED_COACH_UNAVAILABLE:"مشاور انتخابی در حال حاضر ظرفیت ندارد.",
  ASSIGNMENT_CONFLICT:"تغییر مشاور به پیگیری جداگانه نیاز دارد.",
  ACTIVE_SERVICE_REFUND_REQUIRES_APPROVED_POLICY:"استرداد دوره آغازشده نیازمند بررسی طبق سیاست مصوب است.",
  REFUND_CONFLICT:"وضعیت درخواست استرداد نیازمند بررسی است.",
  ORDER_NOT_AWAITING_PAYMENT:"این سفارش در انتظار پرداخت نیست.",
  ZIBAL_FIXTURE_REVIEW_REQUIRED:"درخواست درگاه در انتظار بررسی است؛ پرداختی تأیید نشده است.",
  ZIBAL_FIXTURE_MAPPING_CONFLICT:"وضعیت درخواست تغییر کرده؛ دوباره بررسی کن.",
};
function errorResponse(res:Response,error:unknown) {
  if(error instanceof z.ZodError) return res.status(400).json({code:"INVALID_INPUT",message:"اطلاعات فرم را دوباره بررسی کن."});
  const code=error instanceof Error?error.message:"";
  if(code==="ORDER_NOT_FOUND")return res.status(404).json({code,message:"سفارش در دسترس نیست."});
  if(Object.hasOwn(readableErrors,code))return res.status(409).json({code,message:readableErrors[code]});
  return res.status(503).json({code:"STAGE_UNAVAILABLE",message:"وضعیت در دسترس نیست؛ بعداً دوباره بررسی کن."});
}
/**
 * HTTP boundary only for a locally instantiated synthetic application.
 * resolveStudent is a server-side fixture/session resolver, never request
 * body fields. No live app mounts this router; payment reconciliation is
 * intentionally absent from the student transport.
 */
export function createPurchaseStageRouter(
  service:StageService,
  resolveStudent:(req:Request)=>Promise<Scope|undefined>,
  requestPayment?:(scope:Scope,orderId:string)=>Promise<void>,
) {
  if(process.env.NODE_ENV!=="test")throw Error("SYNTHETIC_PURCHASE_STAGE_ONLY");
  const router=Router();
  type StudentClient=ReturnType<StageService["student"]>;
  function handle(run:(student:StudentClient,req:Request,scope:Scope)=>Promise<unknown>){
    return async(req:Request,res:Response)=>{
      res.setHeader("Cache-Control","no-store");
      if(process.env.NODE_ENV!=="test")return res.sendStatus(404);
      try {
        const scope=await resolveStudent(req);
        if(!scope || scope.role!=="student")return res.status(401).json({code:"STUDENT_CONTEXT_REQUIRED",message:"ابتدا وارد حساب دانش‌آموز شو."});
        return res.json(await run(service.student(scope),req,scope));
      }catch(error){return errorResponse(res,error);}
    };
  }
  router.get("/state",handle(student=>student.read()));
  router.post("/checkout",handle((student,req)=>student.begin(start.parse(req.body))));
  // Optional isolated provider request step; only the order identifier may
  // come from the form. Reconciliation stays server-only and is not mounted.
  if(requestPayment)router.post("/payment/request",handle(async(student,req,scope)=>{
    await requestPayment(scope,profile.parse(req.body).orderId);
    return student.read();
  }));
  router.post("/profile/complete",handle((student,req)=>student.completeProfile(profile.parse(req.body).orderId)));
  router.post("/refund/request",handle((student,req)=>student.requestRefund(profile.parse(req.body).orderId)));
  router.post("/coach/select",handle((student,req)=>{const input=assignment.parse(req.body);return student.selectCoach(input.orderId,input.coachId);}));
  return router;
}
