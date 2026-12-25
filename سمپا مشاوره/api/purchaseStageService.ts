import { beginPurchase, completePurchaseProfile, activatePurchase, persistPurchaseTransition, confirmPurchase, failPurchase, requestPurchaseRefund, confirmPurchaseRefund, type PurchaseRepositoryV2 } from "../purchaseAggregateV2";
import { readStudentPurchase } from "../purchaseReadModel";
import type { OrderServiceV2, ServerQuote, VerifiedPaymentEvidence } from "../orderServiceV2";

type StudentScope = Readonly<{role:"student"; studentId:string}>;
type QuoteAcceptance = Readonly<{quoteId:string; displayedAmountToman:number; termsVersion:string; termsDigest:string; confirmed:boolean}>;
type Outcome = {kind:"verified"; evidence:VerifiedPaymentEvidence} |
  {kind:"failed"|"cancelled"; evidence:{orderId:string; quoteId:string; outcome:"failed"|"cancelled"; decisionId:string; confirmedAt:number}};
type StageDependencies = {
  repository:PurchaseRepositoryV2;
  now:()=>number;
  nextId:(kind:"order"|"hold"|"assignment"|"capacity"|"refund")=>string;
  // All of these sources belong to the isolated server fixture. None may
  // be populated directly from the student's request body.
  quoteFor:(studentId:string,quoteId:string)=>Promise<ServerQuote|undefined>;
  eligibilityFor:(studentId:string,quote:ServerQuote)=>Promise<string|undefined>;
  profileFor:(studentId:string,order:OrderServiceV2)=>Promise<{studentId:string;revisionId:string;completedAt:number}|undefined>;
  verifiedOutcomeFor:(orderId:string)=>Promise<Outcome|undefined>;
  verifiedRefundFor?:(orderId:string)=>Promise<{orderId:string;requestId:string;refundId:string;amountToman:number;confirmedAt:number}|undefined>;
};
function need(value:unknown,code:string):asserts value {if(!value)throw Error(code);}
const validId=(v:unknown):v is string=>typeof v==="string"&&v.trim().length>0&&v.length<=160;
function testScope(){need(process.env.NODE_ENV==="test","SYNTHETIC_PURCHASE_STAGE_ONLY");}

/**
 * Test-only application service, not an HTTP router. A future adapter must
 * bind student scope from its verified server session. Production must not
 * import this factory; no payment provider or live database is connected.
 */
export function createPurchaseStageService(d:StageDependencies) {
  testScope();
  function time() {const now=d.now();need(Number.isSafeInteger(now)&&now>=0,"INVALID_STAGE_CLOCK");return now;}
  function id(kind:Parameters<StageDependencies["nextId"]>[0]){const value=d.nextId(kind);need(validId(value),"INVALID_STAGE_ID");return value;}
  function studentScope(actor:StudentScope){testScope();need(actor?.role==="student"&&validId(actor.studentId),"STUDENT_SCOPE_REQUIRED");return actor.studentId;}
  async function ownOrder(studentId:string,orderId:string) {
    need(validId(orderId),"ORDER_NOT_FOUND");
    const state=await d.repository.read();
    const order=state.orders.find(o=>o.id===orderId&&o.studentId===studentId);
    need(order,"ORDER_NOT_FOUND");
    return {state,order};
  }
  async function view(studentId:string){return readStudentPurchase(await d.repository.read(),studentId,time());}
  return {
    student(actor:StudentScope) {
      const studentId=studentScope(actor);
      return {
        async read(){testScope();return view(studentId);},
        async begin(input:QuoteAcceptance) {
          testScope();
          need(validId(input?.quoteId)&&input.confirmed===true,"TERMS_REQUIRED");
          const quote=await d.quoteFor(studentId,input.quoteId);
          need(quote&&quote.id===input.quoteId&&quote.studentId===studentId,"QUOTE_UNAVAILABLE");
          const eligibility=await d.eligibilityFor(studentId,quote);
          need(validId(eligibility),"BUYER_NOT_CONFIRMED");
          const now=time();
          const state=await d.repository.read();
          const orderId=id("order");
          const next=await persistPurchaseTransition(d.repository,state.version,s=>beginPurchase(s,{
            id:orderId,studentId,quote,now,expectedAmountToman:input.displayedAmountToman,
            buyerEligibilityDecisionId:eligibility,
            terms:{version:input.termsVersion,contentDigest:input.termsDigest,acceptedAt:now},
            reservation:{id:id("hold"),field:quote.field,reservedUntil:Math.min(quote.expiresAt,now+600000)},
          }));
          return readStudentPurchase(next,studentId,now);
        },
        async completeProfile(orderId:string) {
          testScope();
          const {state,order}=await ownOrder(studentId,orderId);
          const evidence=await d.profileFor(studentId,order);
          need(evidence&&evidence.studentId===studentId&&evidence.completedAt<=time(),"PROFILE_EVIDENCE_REQUIRED");
          const next=await persistPurchaseTransition(d.repository,state.version,s=>completePurchaseProfile(s,order.id,evidence));
          return readStudentPurchase(next,studentId,time());
        },
        // Synthetic cancellation/refund review only. Actual legal policy
        // and provider activation remain outside this stage.
        async requestRefund(orderId:string) {
          testScope();
          const {state,order}=await ownOrder(studentId,orderId);
          const now=time();
          if(order.payment.state==="refund-pending"||order.payment.state==="refunded")
            return readStudentPurchase(state,studentId,now);
          const next=await persistPurchaseTransition(d.repository,state.version,s=>requestPurchaseRefund(s,{
            orderId:order.id,requestId:id("refund"),requestedAt:now,
          }));
          return readStudentPurchase(next,studentId,now);
        },
        async selectCoach(orderId:string,coachId:string) {
          testScope();
          need(validId(coachId),"SELECTED_COACH_UNAVAILABLE");
          const {state,order}=await ownOrder(studentId,orderId);
          const now=time();
          // Exact selection retries do not restart the subscription. Other
          // changes require the separately approved service-change process.
          if(order.activation) {
            need(order.activation.coachId===coachId,"ASSIGNMENT_CONFLICT");
            return readStudentPurchase(state,studentId,now);
          }
          const next=await persistPurchaseTransition(d.repository,state.version,s=>activatePurchase(s,{
            orderId:order.id,selectedCoachId:coachId,assignmentId:id("assignment"),commitId:id("capacity"),now,
          }));
          return readStudentPurchase(next,studentId,now);
        },
      };
    },
    // Not exposed through the student interface. Only the server fixture's
    // independently supplied verified outcome may advance payment state.
    async reconcileFixtureRefund(orderId:string) {
      testScope();
      const state=await d.repository.read();
      const order=state.orders.find(o=>o.id===orderId);
      need(order,"ORDER_NOT_FOUND");
      const evidence=await d.verifiedRefundFor?.(orderId);
      need(evidence&&evidence.orderId===orderId&&evidence.confirmedAt<=time(),"VERIFIED_REFUND_REQUIRED");
      await persistPurchaseTransition(d.repository,state.version,s=>confirmPurchaseRefund(s,evidence));
    },
    async reconcileFixtureOutcome(orderId:string) {
      testScope();
      const state=await d.repository.read();
      const order=state.orders.find(o=>o.id===orderId);
      need(order,"ORDER_NOT_FOUND");
      const outcome=await d.verifiedOutcomeFor(orderId);
      need(outcome&&outcome.evidence.orderId===orderId&&outcome.evidence.quoteId===order.quote.id,"VERIFIED_OUTCOME_REQUIRED");
      if(outcome.kind==="verified") {
        need(outcome.evidence.verifiedAt<=time(),"FUTURE_OUTCOME");
        await persistPurchaseTransition(d.repository,state.version,s=>confirmPurchase(s,outcome.evidence));
      }else{
        need(outcome.evidence.outcome===outcome.kind&&outcome.evidence.confirmedAt<=time(),"INVALID_OUTCOME");
        await persistPurchaseTransition(d.repository,state.version,s=>failPurchase(s,outcome.evidence));
      }
    },
  };
}
