import { reminders } from "./live";
import mongoose from "mongoose";
import { app, init } from "./app";
import { env } from "../../server/src/config/env.js";
if (
  env.nodeEnv === "production" &&
  (!process.env.CONSULT_MONGO_URI ||
    env.jwtSecret.length < 32 ||
    process.env.MAIL_DEBUG === "true")
)
  throw Error(
    "Configure CONSULT_MONGO_URI and JWT_SECRET, and disable MAIL_DEBUG before deployment",
  );
await mongoose.connect(
  process.env.CONSULT_MONGO_URI || "mongodb://127.0.0.1:27017/sampa-consulting",
);
await init();
setInterval(
  () => reminders().catch(() => console.warn("reminder unavailable")),
  60000,
).unref();
const server = app.listen(
  Number(process.env.CONSULT_PORT || 4080),
  process.env.CONSULT_BIND || "127.0.0.1",
  () => console.log("Sampa Consulting ready"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close(() => void mongoose.disconnect()));
