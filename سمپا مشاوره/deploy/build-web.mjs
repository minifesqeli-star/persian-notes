import { spawnSync } from "node:child_process";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

// A QA caller may set NODE_ENV=test for its database suites. Vite respects
// that preset when building, which can include development-mode React in the
// emitted app. Always compile and prerender the shipping web assets in
// production mode; keep test processes separate and their env unchanged.
const require = createRequire(import.meta.url);
const vite = join(dirname(require.resolve("vite/package.json")), "bin", "vite.js");
const env = { ...process.env, NODE_ENV: "production" };
for (const args of [[vite, "build", "--mode", "production"], ["seo/prerender.mjs"]]) {
  const result = spawnSync(process.execPath, args, { env, stdio: "inherit" });
  if (result.error) {
    console.error(result.error.message);
    process.exit(1);
  }
  if (result.status !== 0) process.exit(result.status ?? 1);
}
