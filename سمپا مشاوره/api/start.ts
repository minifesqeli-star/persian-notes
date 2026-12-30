import {drainNativePush} from "./nativePush";
import {publishOwnerApprovedRoster,refreshOwnerApprovedRosterBios} from "./coachRosterPublication";
import {verifyFinanceMode} from "./economy/store";
import {checkUpgradeDues} from "./planUpgrade";
import { checkDuePayments, isTestMerchant } from "./zibal";
import { inspectDaily } from "./economy/reconcile";
import { collect } from "./economy/work";
import { publishDue } from "./study";
import { reminders } from "./live";
import {reconcileExamFiles} from "./examFiles";
import mongoose from "mongoose";
import { app, init } from "./app";
import { collectRenewalDues } from "./billing";
import { zibalConfig } from "./zibal";
import { env } from "../../server/src/config/env.js";
zibalConfig(); // Reject invalid or mixed payment config before database connect.
if (env.nodeEnv === "production") {
  if (
    isTestMerchant() ||
    process.env.SEED_ON_START === "true" ||
    process.env.ALLOW_DB_FALLBACK === "true"
  )
    throw Error(
      "Disable payment sandbox, account seeding and database fallback in production.",
    );
  if (env.mail.verificationEnabled && !env.mail.resendKey && !env.mail.brevoKey)
    throw Error("Email verification needs RESEND_API_KEY or BREVO_API_KEY.");
}
if (
  env.nodeEnv === "production" &&
  (!process.env.CONSULT_MONGO_URI?.trim() ||
    env.jwtSecret.trim().length < 32 ||
    process.env.MAIL_DEBUG === "true")
)
  throw Error(
    "Configure CONSULT_MONGO_URI and JWT_SECRET, and disable MAIL_DEBUG before deployment",
  );
await mongoose.connect(
  process.env.CONSULT_MONGO_URI || "mongodb://127.0.0.1:27017/sampa-consulting",
);
await verifyFinanceMode();
await init();
const reconcileFiles=()=>reconcileExamFiles().catch(()=>console.warn("exam file reconciliation pending"));
void reconcileFiles();
setInterval(reconcileFiles,60_000).unref();
await publishOwnerApprovedRoster().catch(()=>console.warn("Approved coach roster publication delayed"));
await refreshOwnerApprovedRosterBios(true).catch(()=>console.warn("Approved coach introduction refresh delayed"));
const verifyEconomy = () =>
  inspectDaily().catch(() =>
    console.warn("economy reconciliation unavailable"),
  );
await verifyEconomy();
const collectRenewals=()=>collectRenewalDues(app.locals.purchaseFirst).catch(()=>console.warn("Renewal notice sweep delayed"));
void collectRenewals();
setInterval(collectRenewals,15*60_000).unref();
void app.locals.purchaseFirst.checkDuePayments().catch(()=>console.warn("V2 payment checks delayed"));
setInterval(() => {
  void checkDuePayments().catch(() => console.warn("Payment checks delayed"));
  void app.locals.purchaseFirst.checkDuePayments().catch(()=>console.warn("V2 payment checks delayed"));
  void checkUpgradeDues(app.locals.purchaseFirst).catch(()=>console.warn("Upgrade checks delayed"));
}, 30_000).unref();
setInterval(verifyEconomy, 3600000).unref();
setInterval(() => {
  void collect().catch(() => console.warn("economy collection pending"));
}, 300000).unref();
setInterval(
  () => publishDue().catch(() => console.warn("publication delayed")),
  30000,
).unref();
setInterval(
  () => reminders().catch(() => console.warn("reminder unavailable")),
  60000,
).unref();
void drainNativePush().catch(()=>console.warn("native push queue delayed"));
setInterval(()=>void drainNativePush().catch(()=>console.warn("native push queue delayed")),15000).unref();
const server = app.listen(
  Number(process.env.CONSULT_PORT || 4080),
  process.env.CONSULT_BIND || "127.0.0.1",
  () => console.log("Sampa Consulting ready"),
);
for (const signal of ["SIGINT", "SIGTERM"])
  process.once(signal, () => server.close(() => void mongoose.disconnect()));
