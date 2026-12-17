// Local operator command. Never mounted on the HTTP application or run at startup.
import { readFileSync } from "node:fs";
import { createInterface } from "node:readline/promises";
import { Writable } from "node:stream";
import bcrypt from "bcryptjs";
import mongoose from "mongoose";
import { z } from "zod";
import { User } from "../../server/src/models/User.js";
import { PasswordReset } from "../../server/src/models/PasswordReset.js";

class SetupError extends Error {}

async function passwordHash() {
  let password: string;
  if (process.stdin.isTTY) {
    // Readline handles raw mode and editing. Discard its echo, including control sequences.
    const muted = new Writable({
      write(_chunk, _encoding, done) {
        done();
      },
    });
    const input = createInterface({
      input: process.stdin,
      output: muted,
      terminal: true,
      historySize: 0,
    });
    const cancel = new AbortController();
    input.on("SIGINT", () => cancel.abort());
    const prompt = async (label: string) => {
      process.stderr.write(label);
      try {
        return await input.question("", { signal: cancel.signal });
      } finally {
        process.stderr.write("\n");
      }
    };
    try {
      password = await prompt("رمز تازهٔ مدیر را بنویسید (مخفی) ");
      if ((await prompt("رمز را دوباره بنویسید ")) !== password)
        throw new SetupError("دو رمز یکسان نیستند.");
    } finally {
      input.close();
    }
  } else {
    password = readFileSync(0, "utf8").replace(/\r?\n$/, "");
  }
  if (
    password.length < 8 ||
    Buffer.byteLength(password) > 72 ||
    /[\r\n\0]/.test(password)
  )
    throw new SetupError(
      "رمز باید دست‌کم ۸ نویسه و حداکثر ۷۲ بایت در یک خط باشد.",
    );
  return bcrypt.hash(password, 12);
}

async function main() {
  const [mode, rawEmail, ...extra] = process.argv.slice(2);
  const parsed = z
    .string()
    .trim()
    .toLowerCase()
    .email()
    .max(200)
    .safeParse(rawEmail);
  if (
    !parsed.success ||
    extra.length ||
    !["password-only", "require-totp"].includes(mode)
  )
    throw new SetupError(
      "node api/admin.mjs <password-only|require-totp> <email>",
    );
  const email = parsed.data;
  const uri = process.env.CONSULT_MONGO_URI?.trim();
  if (!uri) throw new SetupError("CONSULT_MONGO_URI تنظیم نشده است.");
  const hash = mode === "password-only" ? await passwordHash() : undefined;
  await mongoose.connect(uri, {
    autoCreate: false,
    autoIndex: false,
    serverSelectionTimeoutMS: 10000,
  });
  const db = mongoose.connection.db!;
  if (
    !(await db
      .listCollections(
        { name: "consult_cases" },
        { nameOnly: true, authorizedCollections: true },
      )
      .hasNext())
  )
    throw new SetupError(
      "پایگاه مشاوره پیدا نشد. ابتدا سرویس مشاوره را روی پایگاه اختصاصی راه‌اندازی کنید.",
    );
  const user = await User.findOne({ email }).select(
    "role blocked emailVerified tokenVersion",
  );
  if (user?.blocked || user?.emailVerified === false)
    throw new SetupError("حساب مسدود یا تأییدنشده تغییر نکرد.");
  const admins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((value) => value.trim().toLowerCase());
  if (user && user.role !== "admin" && !admins.includes(email))
    throw new SetupError(
      "این ایمیل حساب عادی است. برای ارتقا ابتدا نشانی آن را به ADMIN_EMAILS اضافه کنید.",
    );
  if (!hash && (!user || user.role !== "admin"))
    throw new SetupError("حساب مدیر پیدا نشد.");
  if (hash) await PasswordReset.deleteOne({ email });
  if (user) {
    const change = hash
      ? {
          $set: {
            role: "admin",
            passwordHash: hash,
            consultPasswordOnlyFor: email,
          },
        }
      : { $unset: { consultPasswordOnlyFor: 1 } };
    const result = await User.updateOne(
      {
        _id: user._id,
        email,
        role: user.role,
        tokenVersion: user.tokenVersion,
        blocked: { $ne: true },
      },
      { ...change, $inc: { tokenVersion: 1 } },
    );
    if (!result.matchedCount)
      throw new SetupError("حساب هم‌زمان تغییر کرد. دوباره اجرا کنید.");
  } else {
    // Explicit local provisioning, with the same unique email index as normal sign-up.
    await User.create({
      name: "مدیر مشاوره",
      email,
      role: "admin",
      passwordHash: hash,
      consultPasswordOnlyFor: email,
      emailVerified: true,
    });
  }
  console.log(
    hash
      ? "ورود مدیر مشاوره با ایمیل و رمز فعال شد."
      : "کد دومرحله‌ای برای این مدیر دوباره الزامی شد.",
  );
}

try {
  await main();
} catch (error) {
  console.error(
    error instanceof SetupError
      ? error.message
      : "تنظیم مدیر انجام نشد. دسترسی پایگاه و وضعیت حساب را بررسی کنید.",
  );
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
