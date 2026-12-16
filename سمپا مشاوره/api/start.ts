import mongoose from "mongoose";
import { app, init } from "./app";
import { env } from "../../server/src/config/env.js";
if (
  env.nodeEnv === "production" &&
  (!process.env.CONSULT_MONGO_URI || env.jwtSecret.length < 32)
)
  throw Error("Configure CONSULT_MONGO_URI and JWT_SECRET before deployment");
await mongoose.connect(
  process.env.CONSULT_MONGO_URI || "mongodb://127.0.0.1:27017/sampa-consulting",
);
await init();
app.listen(
  Number(process.env.CONSULT_PORT || 4080),
  process.env.CONSULT_BIND || "127.0.0.1",
  () => console.log("Sampa Consulting ready"),
);
