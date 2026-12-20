import mongoose from "mongoose";
import { migrate, rollback } from "./store";
const uri = process.env.CONSULT_MONGO_URI;
if (!uri) throw Error("CONSULT_MONGO_URI required");
await mongoose.connect(uri);
try {
  if (process.argv[2] === "up") await migrate();
  else if (process.argv[2] === "down") await rollback();
  else throw Error("Specify up or down");
} finally {
  await mongoose.disconnect();
}
