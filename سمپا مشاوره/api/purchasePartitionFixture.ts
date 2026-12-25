import type { MongoClient, ClientSession } from "mongodb";
import type { PurchaseAggregateV2, PurchaseRepositoryV2 } from "../purchaseAggregateV2";
import type { OrderServiceV2 } from "../orderServiceV2";
import type { CapacityHold } from "../capacityV2";
import { joinPurchasePartitions, splitPurchasePartitions, purchasePartitionDelta, type PurchaseHeader } from "../purchasePartitions";

// Isolated replica-set fixture for the normalized transaction storage shape.
// NOT imported by a production router or exposed through a network endpoint.
type StateDocument = { _id:string; header:PurchaseHeader };
type OrderDocument = { _id:string; fixture:string; value:OrderServiceV2 };
type HoldDocument = { _id:string; fixture:string; value:CapacityHold };
export function partitionFixtureRepository(client:MongoClient, fixtureId:string): PurchaseRepositoryV2 & {seed(initial:PurchaseAggregateV2):Promise<void>} {
  const guard=()=>{
    if(process.env.NODE_ENV!=="test"||!/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(fixtureId))
      throw Error("SYNTHETIC_PARTITION_SCOPE_REQUIRED");
  };
  guard();
  const database=client.db("sampa_consult_synthetic");
  const states=database.collection<StateDocument>("purchase_partition_fixture_state");
  const orders=database.collection<OrderDocument>("purchase_partition_fixture_orders");
  const holds=database.collection<HoldDocument>("purchase_partition_fixture_holds");
  const id=(value:string)=>JSON.stringify([fixtureId,value]);
  // Explicit snapshot transaction: reads never mix header and rows from
  // different successful transitions. Replica-set support is a prerequisite.
  async function snapshot(session:ClientSession) {
    const state=await states.findOne({_id:fixtureId},{session});
    if(!state) throw Error("MISSING_PARTITION_FIXTURE");
    const os=await orders.find({fixture:fixtureId},{session}).toArray();
    const hs=await holds.find({fixture:fixtureId},{session}).toArray();
    return joinPurchasePartitions(state.header,os.map(x=>x.value),hs.map(x=>x.value));
  }
  async function transact<T>(run:(session:ClientSession)=>Promise<T>):Promise<T> {
    guard();
    const session=client.startSession();
    try {
      return await session.withTransaction(()=>run(session),{
        readConcern:{level:"snapshot"},writeConcern:{w:"majority"},
      });
    } finally {await session.endSession();}
  }
  return {
    async seed(initial) {
      guard();
      const partition=splitPurchasePartitions(initial);
      if(initial.version!==0||partition.orders.length||partition.holds.length) throw Error("EMPTY_PARTITION_FIXTURE_REQUIRED");
      await orders.createIndex({fixture:1,"value.id":1},{unique:true});
      await orders.createIndex({fixture:1,"value.quote.id":1},{unique:true});
      await holds.createIndex({fixture:1,"value.id":1},{unique:true});
      await holds.createIndex({fixture:1,"value.orderId":1},{unique:true});
      await states.insertOne({_id:fixtureId,header:partition.header});
    },
    async read() { return transact(snapshot); },
    async compareAndSet(expectedVersion,next) {
      return transact(async session=>{
        const before=await snapshot(session);
        if(before.version!==expectedVersion) return false;
        const delta=purchasePartitionDelta(before,next);
        const updated=await states.updateOne({_id:fixtureId,"header.version":expectedVersion},{$set:{header:delta.header}},{session});
        if(updated.matchedCount!==1) return false;
        const oldOrders=new Set(before.orders.map(x=>x.id)),oldHolds=new Set(before.capacity.holds.map(x=>x.id));
        for(const value of delta.orders) {
          const document={_id:id(value.id),fixture:fixtureId,value};
          if(!oldOrders.has(value.id)) await orders.insertOne(document,{session});
          else if((await orders.replaceOne({_id:document._id,fixture:fixtureId},document,{session})).matchedCount!==1)
            throw Error("ORDER_PARTITION_MISSING");
        }
        for(const value of delta.holds) {
          const document={_id:id(value.id),fixture:fixtureId,value};
          if(!oldHolds.has(value.id)) await holds.insertOne(document,{session});
          else if((await holds.replaceOne({_id:document._id,fixture:fixtureId},document,{session})).matchedCount!==1)
            throw Error("HOLD_PARTITION_MISSING");
        }
        return true;
      });
    },
  };
}
