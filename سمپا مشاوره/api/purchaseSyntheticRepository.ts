import type { Collection } from "mongodb";
import type { PurchaseAggregateV2, PurchaseRepositoryV2 } from "../purchaseAggregateV2";
type FixtureDocument = { _id: string; version: number; aggregate: PurchaseAggregateV2 };
const fixtureDatabase = "sampa_consult_synthetic";
const fixtureCollection = "purchase_v2_fixtures";

// Only for isolated automated database acceptance. It is not a production
// persistence adapter and is not imported by the HTTP router.
export function assertSyntheticPurchaseScope(mode: string | undefined, database: string, collection: string, fixtureId: string) {
  if (mode !== "test" || database !== fixtureDatabase || collection !== fixtureCollection ||
      !/^fixture-[a-zA-Z0-9_-]{1,80}$/.test(fixtureId))
    throw Error("SYNTHETIC_PURCHASE_SCOPE_REQUIRED");
}
export function syntheticPurchaseRepository(collection: Collection<FixtureDocument>, fixtureId: string): PurchaseRepositoryV2 & {
  seed(initial: PurchaseAggregateV2): Promise<void>;
} {
  const scope = () => assertSyntheticPurchaseScope(process.env.NODE_ENV, collection.dbName, collection.collectionName, fixtureId);
  scope();
  return {
    async seed(initial) {
      scope();
      if (initial.version !== 0 || initial.orders.length !== 0 || initial.capacity.holds.length !== 0)
        throw Error("EMPTY_SYNTHETIC_SEED_REQUIRED");
      await collection.insertOne({ _id: fixtureId, version: initial.version, aggregate: initial });
    },
    async read() {
      scope();
      const doc = await collection.findOne({ _id: fixtureId });
      if (!doc || !Number.isSafeInteger(doc.version) || doc.version < 0 ||
          doc.aggregate?.version !== doc.version || !Array.isArray(doc.aggregate?.orders) ||
          !Array.isArray(doc.aggregate?.capacity?.holds))
        throw Error("INVALID_SYNTHETIC_PURCHASE_STATE");
      return doc.aggregate;
    },
    async compareAndSet(expectedVersion, next) {
      scope();
      if (!Number.isSafeInteger(expectedVersion) || expectedVersion < 0 || next.version !== expectedVersion + 1)
        throw Error("INVALID_PURCHASE_VERSION");
      const result = await collection.replaceOne(
        { _id: fixtureId, version: expectedVersion },
        { version: next.version, aggregate: next },
        { upsert: false },
      );
      return result.matchedCount === 1;
    },
  };
}
