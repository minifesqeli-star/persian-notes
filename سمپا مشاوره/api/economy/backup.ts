import mongoose from "mongoose";
import { createHash } from "node:crypto";
import { createReadStream, createWriteStream } from "node:fs";
import { mkdtemp, writeFile } from "node:fs/promises";
import { join, isAbsolute } from "node:path";
import { pipeline } from "node:stream/promises";
import { check } from "./store";

// Run with writes quiesced on a protected backup volume. Standard BSON files can be
// inspected or restored into a separate database with MongoDB Database Tools.
export async function backupFinancialData(root: string) {
  check(root && isAbsolute(root), "مسیر مطلق نسخه پشتیبان لازم است.");
  const folder = await mkdtemp(join(root, "sampa-finance-"));
  const mongo = mongoose.connection.db!;
  const session = await mongoose.startSession({ snapshot: true });
  const manifest = [];
  try {
    const names = (
      await mongo
        .listCollections({ type: "collection" }, { nameOnly: true })
        .toArray()
    )
      .map((x) => x.name)
      .filter((k) =>
        /^consult_(econ_[a-z_]+|orders|offers|coupons|upgrade_quotes|purchase_v2_[a-z_]+|costs|coaches)$/.test(
          k,
        ),
      );
    for (const name of names) {
      const target = join(folder, name + ".bson"),
        hash = createHash("sha256");
      const collection = mongo.collection(name);
      const indexes = await collection.listIndexes().toArray();
      let rows = 0;
      const source = async function* () {
        for await (const row of collection.find({}, { session, raw: true })) {
          check(Buffer.isBuffer(row), "نسخه پشتیبان باید BSON باشد.");
          hash.update(row);
          rows++;
          yield row;
        }
      };
      await pipeline(
        source(),
        createWriteStream(target, { flags: "wx", mode: 0o600 }),
      );
      const readback = createHash("sha256");
      for await (const chunk of createReadStream(target))
        readback.update(chunk);
      const digest = hash.digest("hex");
      check(
        readback.digest("hex") === digest,
        "تطبیق نسخه پشتیبان ناموفق بود.",
      );
      manifest.push({ name, rows, digest, indexes });
    }
    await writeFile(
      join(folder, "manifest.json"),
      JSON.stringify(
        { database: mongo.databaseName, created: new Date(), manifest },
        null,
        2,
      ),
      { flag: "wx", mode: 0o600 },
    );
    return { folder, collections: manifest.length };
  } finally {
    await session.endSession();
  }
}
