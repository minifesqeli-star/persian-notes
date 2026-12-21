import { build } from "esbuild";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  cp,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  writeFile,
} from "node:fs/promises";
import { isBuiltin } from "node:module";
import { basename, join } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL("../", import.meta.url)));
if (+process.versions.node.split(".")[0] < 24)
  throw Error("Build with Node.js 24+");
await mkdir("build", { recursive: true });
const staging = await mkdtemp("build/release-");
const name = "sampa-consulting";
const dest = join(staging, name);
const archive = "build/" + name + ".tar.gz";
try {
  // Start with an empty directory. Do not copy the checkout, .env, tests or preview overrides.
  await mkdir(join(dest, "api"), { recursive: true });
  const result = await build({
    entryPoints: {
      start: "api/start.ts",
      admin: "api/admin.ts",
      migrate: "api/economy/migrate.ts",
      "launch-offers": "api/launchOffersCommand.ts",
    },
    outdir: join(dest, "api"),
    outExtension: { ".js": ".mjs" },
    bundle: true,
    packages: "external",
    platform: "node",
    format: "esm",
    target: "node24",
    metafile: true,
    banner: {
      js: 'process.env.NODE_ENV = "production"; process.env.SAMPA_ENV_ONLY = "true";',
    },
  });
  const runtime = JSON.parse(
    await readFile("deploy/runtime/package.json", "utf8"),
  );
  for (const out of Object.values(result.metafile.outputs)) {
    for (const { path } of out.imports) {
      if (
        !isBuiltin(path) &&
        !Object.keys(runtime.dependencies).some(
          (k) => path === k || path.startsWith(k + "/"),
        )
      ) {
        throw Error("Add missing runtime dependency: " + path);
      }
    }
  }
  for (const file of ["package.json", "package-lock.json"])
    await cp("deploy/runtime/" + file, join(dest, file));
  execFileSync(
    "npm",
    [
      "ci",
      "--omit=dev",
      "--ignore-scripts",
      "--no-audit",
      "--no-fund",
      "--prefer-offline",
    ],
    { cwd: dest, stdio: "inherit" },
  );
  await cp("dist", join(dest, "dist"), { recursive: true });
  const html = await readFile(join(dest, "dist/index.html"), "utf8");
  if (!html.includes("/assets/") || /demo\.(js|css)|demoSwitcher/.test(html))
    throw Error("Unexpected web entry");
  for (const file of await readdir(join(dest, "dist"), { recursive: true })) {
    if (/^demo\.|\.env($|\.)|\.map$|^week-example\.pdf$/.test(file))
      throw Error("Unexpected web file: " + file);
    if (
      file.endsWith(".js") &&
      /demoSwitcher|sampa-management-demo|\/demo\.js/.test(
        await readFile(join(dest, "dist", file), "utf8"),
      )
    )
      throw Error("Preview-only code in " + file);
  }
  await mkdir(join(dest, "economy"));
  for (const file of ["ARCHITECTURE.md", "OPERATIONS.md"]) {
    await cp("economy/" + file, join(dest, "economy", file));
  }
  await mkdir(join(dest, "deploy"));
  for (const file of [
    "consulting.env.example",
    "sampastudy.ir.conf",
    "sampa-consulting-bundle.service",
    "backup.sh",
    "restore-check.sh",
    "sampa-consult-backup.service",
    "sampa-consult-backup.timer",
  ]) {
    await cp("deploy/" + file, join(dest, "deploy", file));
  }
  const backup = join(dest, "deploy/sampa-consult-backup.service");
  await writeFile(
    backup,
    (await readFile(backup, "utf8")).replace(
      "/current/سمپا مشاوره/deploy/",
      "/current/deploy/",
    ),
  );
  await cp("deploy/BUNDLE.fa.md", join(dest, "README.md"));
  execFileSync(
    "tar",
    [
      "--owner=0",
      "--group=0",
      "--mode=u+rwX,go+rX,go-w",
      "-czf",
      archive,
      "-C",
      staging,
      name,
    ],
    { stdio: "inherit" },
  );
  const digest = createHash("sha256")
    .update(await readFile(archive))
    .digest("hex");
  await writeFile(
    archive + ".sha256",
    digest + "  " + basename(archive) + "\n",
  );
  console.log(archive, digest);
} finally {
  await rm(staging, { recursive: true, force: true });
}
