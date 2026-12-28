import type {MongoClient,Filter} from "mongodb";
import type {SupportTicket,TicketActor,SubjectTicketProjection,OperatorTicketProjection} from "../supportTicketV2";
type Row={_id:string;fixture:string;value:SupportTicket};
const validRef=(v:unknown):v is string=>typeof v==="string"&&/^[A-Za-z0-9_-]{8,128}$/.test(v);
/** Synthetic storage only. Never imported by the live support API. */
export function createSupportTicketFixture(client:MongoClient,fixtureId:string) {
  function guard(){if(process.env.NODE_ENV!=="test"||!/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(fixtureId))throw Error("SYNTHETIC_SUPPORT_SCOPE_REQUIRED");}
  guard();
  const records=client.db("sampa_consult_synthetic").collection<Row>("support_ticket_fixtures");
  const key=(id:string)=>{if(!validRef(id))throw Error("INVALID_TICKET_REFERENCE");return JSON.stringify([fixtureId,id]);};
  const subject=(subjectRef:string):Filter<Row>=>{if(!validRef(subjectRef))throw Error("SUBJECT_REQUIRED");return {fixture:fixtureId,"value.subjectRef":subjectRef};};
  const operator=(actor:TicketActor):Filter<Row>=>{
    if(!validRef(actor.id)||!["support","independent"].includes(actor.role))throw Error("OPERATOR_REQUIRED");
    return actor.role==="independent"?{fixture:fixtureId}:{fixture:fixtureId,"value.category":{$nin:["privacy","conduct"]},"value.history.kind":{$ne:"appealed"}};
  };
  return {
    async insert(ticket:SupportTicket){guard();await records.insertOne({_id:key(ticket.id),fixture:fixtureId,value:ticket});},
    async readForSubject(subjectRef:string,ticketId:string){
      guard();return (await records.findOne({...subject(subjectRef),_id:key(ticketId)}))?.value;
    },
    async readForOperator(actor:TicketActor,ticketId:string){
      guard();return (await records.findOne({...operator(actor),_id:key(ticketId)}))?.value;
    },
    async listForSubject(subjectRef:string){
      guard();const rows=await records.find<{value:SubjectTicketProjection}>(subject(subjectRef),{projection:{
        _id:0,"value.id":1,"value.subjectRef":1,"value.category":1,"value.status":1,"value.updatedAt":1,"value.publicResponse":1,"value.version":1,
      }}).sort({"value.updatedAt":-1}).limit(100).toArray();return rows.map(r=>r.value);
    },
    async queueFor(actor:TicketActor){
      guard();const rows=await records.find<{value:OperatorTicketProjection}>(operator(actor),{projection:{
        _id:0,"value.id":1,"value.category":1,"value.status":1,"value.createdAt":1,"value.updatedAt":1,"value.dueAt":1,"value.version":1,"value.owner.role":1,"value.history.kind":1,
      }}).sort({"value.updatedAt":-1}).limit(100).toArray();return rows.map(r=>r.value);
    },
    async compareAndSet(before:SupportTicket,next:SupportTicket){
      guard();
      if(before.id!==next.id||before.subjectRef!==next.subjectRef||before.category!==next.category||
        next.version!==before.version+1||before.createdAt!==next.createdAt)throw Error("INVALID_TICKET_TRANSITION");
      const result=await records.updateOne({_id:key(before.id),fixture:fixtureId,"value.version":before.version,
        "value.subjectRef":before.subjectRef},{$set:{value:next}},{ignoreUndefined:true});
      return result.matchedCount===1;
    },
  };
}
