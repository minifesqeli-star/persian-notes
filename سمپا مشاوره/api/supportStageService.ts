import {receiveSupportTicket,assignSupportTicket,respondSupportTicket,appealSupportTicket,subjectTicketSummary,operatorTicketSummary,type TicketActor,type TicketCategory,type SupportTicket} from "../supportTicketV2";
import type {createSupportTicketFixture} from "./supportTicketFixture";
type Store=ReturnType<typeof createSupportTicketFixture>;
type Subject={role:"student";subjectRef:string};
const validRef=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(v);
function need(v:unknown,code:string):asserts v{if(!v)throw Error(code);}
function guard(){need(process.env.NODE_ENV==="test","SYNTHETIC_SUPPORT_SCOPE_REQUIRED");}
/** Test-only workflow with scopes bound at the server adapter. No actual
 * messages, SLA promises, support operators or legal policies are activated. */
export function createSupportStageService(d:{store:Store;now:()=>number;nextId:()=>string;approvedTargetFor:(category:TicketCategory)=>number|undefined}){
  guard();
  function time(){const now=d.now();need(Number.isSafeInteger(now)&&now>=0,"INVALID_TIME");return now;}
  const receipt=(ticket:SupportTicket,subjectRef:string)=>({...subjectTicketSummary(ticket,subjectRef),version:ticket.version});
  const summary=(ticket:SupportTicket,actor:TicketActor)=>({...operatorTicketSummary(ticket,actor,time()),version:ticket.version});
  async function commit(before:SupportTicket,next:SupportTicket){need(await d.store.compareAndSet(before,next),"STALE_VERSION");return next;}
  return {
    subject(actor:Subject){
      guard();need(actor?.role==="student"&&validRef(actor.subjectRef),"SUBJECT_REQUIRED");const ref=actor.subjectRef;
      return {
        async receive(input:{category:TicketCategory;description:string}){
          guard();const ticket=receiveSupportTicket({id:d.nextId(),subjectRef:ref,category:input.category,description:input.description,
            now:time(),approvedResponseTargetMs:d.approvedTargetFor(input.category)});
          await d.store.insert(ticket);return receipt(ticket,ref);
        },
        async list(){guard();return (await d.store.listForSubject(ref)).map(t=>({...subjectTicketSummary(t,ref),version:t.version}));},
        async appeal(ticketId:string,expectedVersion:number){
          guard();const before=await d.store.readForSubject(ref,ticketId);need(before,"TICKET_NOT_FOUND");
          return receipt(await commit(before,appealSupportTicket(before,ref,expectedVersion,time())),ref);
        }
      };
    },
    operator(actor:TicketActor){
      guard();need(actor&&validRef(actor.id)&&["support","independent"].includes(actor.role),"OPERATOR_REQUIRED");
      const scope={...actor};
      async function read(ticketId:string){const ticket=await d.store.readForOperator(scope,ticketId);need(ticket,"TICKET_NOT_FOUND");return ticket;}
      return {
        async queue(){guard();return (await d.store.queueFor(scope)).map(t=>({...operatorTicketSummary(t,scope,time()),version:t.version}));},
        async assign(ticketId:string,expectedVersion:number){
          guard();const before=await read(ticketId);
          return summary(await commit(before,assignSupportTicket(before,scope,expectedVersion,time())),scope);
        },
        async details(ticketId:string){
          guard();const ticket=await read(ticketId);
          need(ticket.owner?.id===scope.id&&ticket.owner.role===scope.role&&["reviewing","waiting"].includes(ticket.status),"OWNER_REQUIRED");
          return {...summary(ticket,scope),description:ticket.description};
        },
        async respond(ticketId:string,expectedVersion:number,response:string,next:"waiting"|"resolved"){
          guard();const before=await read(ticketId);
          return summary(await commit(before,respondSupportTicket(before,scope,expectedVersion,time(),response,next)),scope);
        }
      };
    }
  };
}
