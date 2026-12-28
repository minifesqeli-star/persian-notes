import { importCleared } from "./bank";
import { readFile } from "node:fs/promises";
import mongoose from "mongoose";
import { backupFinancialData } from "./backup";
import { migrate, rollback } from "./store";
const uri = process.env.CONSULT_MONGO_URI;
if (!uri) throw Error("CONSULT_MONGO_URI required");
await mongoose.connect(uri);
try {
  if (
    process.argv[2] === "backup" ||
    (process.argv[2] === "up" && process.env.finance_v2_enabled === "true")
  ) {
    console.info(
      await backupFinancialData(process.env.FINANCE_BACKUP_DIR ?? ""),
    );
    if (process.argv[2] === "up") await migrate();
  } else if (process.argv[2] === "up") await migrate();
  else if (process.argv[2] === "down") await rollback();
  else if (process.argv[2] === "bank" && process.argv[3])
    await importCleared(JSON.parse(await readFile(process.argv[3], "utf8")));
  else throw Error("Specify backup, up, down or bank <path>");
} finally {
  await mongoose.disconnect();
}
