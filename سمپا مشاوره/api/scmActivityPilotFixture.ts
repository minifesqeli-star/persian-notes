import type {MongoClient} from "mongodb";
import {createPilot,awardPilotActivity,pilotInvariant,pilotSummary,type PilotState,type PilotPolicy,type PilotEvidence} from "../economy/scmActivityPilot";
type StoredAward=Omit<PilotState["awards"][number],"microScm">&{microScm:string};
type StoredState={unallocated:string;wallets:Record<string,string>;awards:StoredAward[]};
type RecordDoc={_id:string;version:number;state:StoredState};
function need(v:unknown,code:string):asserts v{if(!v)throw Error(code);}
function encode(state:PilotState):StoredState{
 need(pilotInvariant(state),"PILOT_INVARIANT");
 return {unallocated:String(state.unallocated),
  wallets:Object.fromEntries(Object.entries(state.wallets).map(([m,v])=>[m,String(v)])),
  awards:state.awards.map(a=>({...a,microScm:String(a.microScm)}))};
}
function decode(state:StoredState):PilotState{
 const value={unallocated:BigInt(state.unallocated),
  wallets:Object.fromEntries(Object.entries(state.wallets).map(([m,v])=>[m,BigInt(v)])),
  awards:state.awards.map(a=>({...a,microScm:BigInt(a.microScm)}))};
 need(pilotInvariant(value),"PILOT_INVARIANT");return value;
}
/** Isolated synthetic single-document ledger fixture, never imported from
 * production. A future real ledger/transaction would require approved
 * accounting and independently verified service events. */
export function createScmActivityPilotFixture(client:MongoClient,fixtureId:string){
 function guard(){need(process.env.NODE_ENV==="test"&&/^fixture-[A-Za-z0-9_-]{1,80}$/.test(fixtureId),"SYNTHETIC_SCM_LEDGER_ONLY");}
 guard();
 const collection=client.db("sampa_consult_synthetic").collection<RecordDoc>("scm_activity_pilot_fixture");
 return {
  async seed(){guard();await collection.insertOne({_id:fixtureId,version:0,state:encode(createPilot())});},
  async read(){guard();const row=await collection.findOne({_id:fixtureId});need(row,"PILOT_FIXTURE_MISSING");return {version:row.version,state:decode(row.state)};},
  async allocate(policy:PilotPolicy,evidence:PilotEvidence){
   guard();
   for(let retry=0;retry<5;retry++){
    const row=await collection.findOne({_id:fixtureId});need(row,"PILOT_FIXTURE_MISSING");
    const before=decode(row.state),next=awardPilotActivity(before,policy,evidence);
    if(before===next)return {version:row.version,summary:pilotSummary(before),replayed:true};
    const updated=await collection.updateOne({_id:fixtureId,version:row.version},{$set:{state:encode(next)},$inc:{version:1}});
    if(updated.matchedCount===1)return {version:row.version+1,summary:pilotSummary(next),replayed:false};
   }
   throw Error("PILOT_STALE_VERSION");
  },
 };
}
