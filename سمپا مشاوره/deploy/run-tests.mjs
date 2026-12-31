import { readdir, readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { resolve } from "node:path";

const mode = process.argv[2] ?? "all";
if (!["all", "unit", "integration"].includes(mode)) {
  console.error("Expected all, unit or integration.");
  process.exit(2);
}
const dir = resolve("test");
const files = (await readdir(dir))
  .filter((name) => name.endsWith(".test.ts") || name.endsWith(".test.mjs"))
  .sort();
if (!files.length) throw new Error("No test files found; run from the consulting workspace.");

// Historical tests without the newer naming suffix still use local databases.
// The full gate ALWAYS runs every test; categories are for diagnosis only.
const integration = new Set(["access.test.ts", "economy.test.ts"]);
for (const name of files) {
  if (name.endsWith(".integration.test.ts")) integration.add(name);
  const source = await readFile(resolve(dir, name), "utf8");
  if (source.includes("mongodb-memory-server")) integration.add(name);
}
const selected = files.filter((name) =>
  mode === "all" ? true : mode === "integration" ? integration.has(name) : !integration.has(name),
);
if (!selected.length) throw new Error("Selected test group is empty.");
console.log(`Consulting QA: ${mode} — ${selected.length}/${files.length} test files`);
const result = spawnSync(
  process.execPath,
  ["--import", "tsx", "--test", ...selected.map((name) => resolve(dir, name))],
  { env: { ...process.env, NODE_ENV: "test" }, stdio: "inherit" },
);
if (result.error) {
  console.error(result.error.message);
  process.exit(1);
}
process.exit(result.status ?? 1);
