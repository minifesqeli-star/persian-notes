import type { RequestHandler } from "express";
import { handle, db } from "./db";
let count = 0,
  errors = 0,
  slow = 0,
  total = 0;
export const monitor: RequestHandler = (req, res, next) => {
  const start = performance.now();
  res.once("finish", () => {
    if (
      req.route?.path === "/:sid/watch" ||
      req.route?.path === "/market/watch"
    )
      return;
    const ms = performance.now() - start;
    total += ms;
    count++;
    if (res.statusCode >= 500) errors++;
    if (ms > 2000) slow++;
    if (res.statusCode >= 500)
      console.warn(
        JSON.stringify({
          route: req.route?.path,
          method: req.method,
          status: res.statusCode,
          ms: Math.round(ms),
        }),
      );
  });
  next();
};
export const health = handle(async (_, res) => {
  await db("cases").findOne({}, { projection: { _id: 1 }, maxTimeMS: 1500 });
  res.json({ ok: true });
});
export const stats = () => ({
  count,
  errors,
  slow,
  meanMs: Math.round(total / Math.max(count, 1)),
  uptime: Math.round(process.uptime()),
});
