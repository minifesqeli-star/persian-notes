import type {MongoClient} from "mongodb";
import {legacyPurchaseBucket,summarizeLegacyPurchases,type LegacyBucket} from "../legacyPurchasePreflight";
type Metadata=Parameters<typeof legacyPurchaseBucket>[0];
/** Synthetic-only projected cursor; never reads customer identity into the
 * report and never writes to the legacy collection. Not a real-size migration. */
export async function inspectLegacyPurchaseFixture(client:MongoClient,fixtureId:string,now:number) {
  if(process.env.NODE_ENV!=="test"||!/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(fixtureId))
    throw Error("SYNTHETIC_LEGACY_SCOPE_REQUIRED");
  if(!Number.isSafeInteger(now)||now<0)throw Error("INVALID_PREFLIGHT_TIME");
  const collection=client.db("sampa_consult_synthetic").collection<Metadata>("legacy_purchase_"+fixtureId);
  const cursor=collection.find({}, {projection:{_id:0,schemaVersion:1,paid:1,amount:1,until:1,tier:1}});
  const seed=summarizeLegacyPurchases([],now);
  const count:Record<LegacyBucket,number>={...seed.count};let total=0;
  try {for await(const row of cursor){count[legacyPurchaseBucket(row,now)]++;total++;}}finally{await cursor.close();}
  return {...seed,total,count};
}
