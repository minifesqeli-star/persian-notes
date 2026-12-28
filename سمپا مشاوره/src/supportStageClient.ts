import {z} from "zod";
const reference=z.string().regex(/^[A-Za-z0-9_-]{8,128}$/);
const time=z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const category=z.enum(["technical","billing","counseling","privacy","conduct"]);
const status=z.enum(["received","reviewing","waiting","resolved","appealed"]);
const summary=z.object({id:reference,category,status,updatedAt:time,version:time}).strict();
const subject=summary.extend({response:z.string().max(1200).nullable()}).strict();
const operator=summary.extend({createdAt:time,assigned:z.boolean(),dueAt:time.nullable(),overdue:z.boolean()}).strict();
const assignedDetail=operator.extend({description:z.string().min(1).max(1200)}).strict();
type Transport=(input:{method:"GET"|"POST";path:string;body?:unknown})=>Promise<{status:number;body:unknown}>;
export class SupportStageRequestError extends Error{
 constructor(public readonly code:string,message:string){super(message);this.name="SupportStageRequestError";}
}
export function createSupportStageClient(transport:Transport){
 async function request<T>(method:"GET"|"POST",path:string,validator:z.ZodType<T>,body?:unknown):Promise<T>{
  const r=await transport({method,path,...(body===undefined?{}:{body})});
  if(r.status<200||r.status>=300){
   const problem=r.body&&typeof r.body==="object"?r.body as Record<string,unknown>:{};
   throw new SupportStageRequestError(typeof problem.code==="string"?problem.code:"SUPPORT_STAGE_UNAVAILABLE",
     typeof problem.message==="string"?problem.message:"دریافت وضعیت درخواست ممکن نشد.");
  }
  const parsed=validator.safeParse(r.body);
  if(!parsed.success)throw new SupportStageRequestError("INVALID_RESPONSE","وضعیت دریافت‌شده معتبر نیست.");
  return parsed.data;
 }
 return {
  subject:{
   list:()=>request("GET","/subject/list",subject.array()),
   receive:(v:{category:z.infer<typeof category>;description:string})=>request("POST","/subject/receive",subject,v),
   appeal:(ticketId:string,expectedVersion:number)=>request("POST","/subject/appeal",subject,{ticketId,expectedVersion}),
  },
  operator:{
   queue:()=>request("GET","/operator/queue",operator.array()),
   assign:(ticketId:string,expectedVersion:number)=>request("POST","/operator/assign",operator,{ticketId,expectedVersion}),
   details:(ticketId:string)=>request("POST","/operator/details",assignedDetail,{ticketId}),
   respond:(ticketId:string,expectedVersion:number,response:string,next:"waiting"|"resolved")=>request("POST","/operator/respond",operator,{ticketId,expectedVersion,response,next}),
  }
 };
}
