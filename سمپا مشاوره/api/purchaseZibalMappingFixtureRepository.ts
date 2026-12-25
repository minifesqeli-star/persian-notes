import type { Collection } from "mongodb";
import {
  assertZibalFixtureAttempt, assertZibalFixtureTransition, fixtureTrackId,
  type ZibalFixtureAttempt, type ZibalFixtureMappingRepository,
} from "./purchaseZibalMapping";

export type ZibalFixtureMappingDocument = { _id: string; fixture: string; value: ZibalFixtureAttempt };
const database = "sampa_consult_synthetic";
const collectionName = "purchase_v2_zibal_fixture_attempts";
function need(value: unknown, code: string): asserts value { if (!value) throw Error(code); }
export function assertZibalFixtureMappingScope(mode: string | undefined, db: string, name: string, fixture: string) {
  need(mode === "test" && db === database && name === collectionName &&
    /^fixture-[a-zA-Z0-9_-]{1,80}$/.test(fixture), "SYNTHETIC_ZIBAL_MAPPING_SCOPE_REQUIRED");
}
export function zibalFixtureMappingRepository(collection: Collection<ZibalFixtureMappingDocument>, fixture: string):
  ZibalFixtureMappingRepository & { prepare(): Promise<void> } {
  const scope = () => assertZibalFixtureMappingScope(process.env.NODE_ENV, collection.dbName, collection.collectionName, fixture);
  scope();
  let prepared = false;
  const ready = () => { scope(); need(prepared, "SYNTHETIC_ZIBAL_MAPPING_PREPARE_REQUIRED"); };
  const key = (orderId: string) => JSON.stringify([fixture, orderId]);
  function read(doc: ZibalFixtureMappingDocument | null) {
    if (!doc) return undefined;
    need(doc.fixture === fixture && doc._id === key(doc.value.orderId), "INVALID_ZIBAL_FIXTURE_MAPPING");
    assertZibalFixtureAttempt(doc.value);
    return doc.value;
  }
  return {
    async prepare() {
      scope();
      await collection.createIndex({ fixture: 1, "value.orderId": 1 }, { unique: true });
      await collection.createIndex({ fixture: 1, "value.trackId": 1 }, {
        unique: true, partialFilterExpression: { "value.trackId": { $type: "string" } },
      });
      await collection.createIndex({ fixture: 1, "value.evidence.verificationId": 1 }, {
        unique: true, partialFilterExpression: { "value.evidence.verificationId": { $type: "string" } },
      });
      prepared = true;
    },
    async byOrder(orderId) {
      ready();
      return read(await collection.findOne({ _id: key(orderId), fixture }));
    },
    async byTrack(trackId) {
      ready(); need(fixtureTrackId(trackId), "INVALID_ZIBAL_TRACK");
      return read(await collection.findOne({ fixture, "value.trackId": trackId }));
    },
    async claim(initial) {
      ready(); assertZibalFixtureAttempt(initial);
      need(initial.version === 0 && initial.phase === "requesting", "INVALID_ZIBAL_FIXTURE_ATTEMPT");
      try {
        await collection.insertOne({ _id: key(initial.orderId), fixture, value: initial });
        return true;
      } catch (error) {
        if ((error as { code?: number }).code === 11000) return false;
        throw error;
      }
    },
    async compareAndSet(before, next) {
      ready(); assertZibalFixtureTransition(before, next);
      const result = await collection.replaceOne({
        _id: key(before.orderId), fixture, "value.version": before.version,
        "value.phase": before.phase, "value.quoteId": before.quoteId,
        "value.amountToman": before.amountToman,
      }, { fixture, value: next }, { upsert: false });
      return result.matchedCount === 1;
    },
  };
}
