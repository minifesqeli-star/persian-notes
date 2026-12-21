import mongoose from "mongoose";
import { applyLaunchOffers } from "./launchOffers";
if (process.argv[2] !== "--apply")
  throw new Error("Use --apply to update existing offers.");
if (!process.env.CONSULT_MONGO_URI)
  throw new Error("CONSULT_MONGO_URI is required.");
try {
  await mongoose.connect(process.env.CONSULT_MONGO_URI);
  await applyLaunchOffers();
  console.log(
    "Monthly renewal prices updated. Existing commission and enabled status are preserved.",
  );
} finally {
  await mongoose.disconnect();
}
