import { build } from "esbuild";
import {assertNoPreviewModules,assertNoPreviewMarkers} from "./preview-boundary.mjs";
import { researchGuides } from "../seo/researchGuides.mjs";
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
      "start-telegram": "api/startTelegram.ts",
      migrate: "api/economy/migrate.ts",
      "launch-offers": "api/launchOffersCommand.ts",
      "coach-profile-owner-update": "deploy/coach-profile-owner-update.ts",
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
  assertNoPreviewModules(Object.keys(result.metafile.inputs));
  for(const file of await readdir(join(dest,"api")))if(file.endsWith(".mjs"))assertNoPreviewMarkers(await readFile(join(dest,"api",file),"utf8"),file);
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
  // Runtime maintenance may preview checked-in research metadata, never
  // activate it automatically. Fixed allowlist only; no PDFs or checkout data.
  const saieFiles=["curriculum-v1405.json","calendar-v1405.json","coverage-v1405.json","academic-phases-v1.json","evidence-v1.json","exam-book-reference-v1405.json","current-textbook-catalogue-candidates.json","observed-scopes-v1405.json"];
  const saieKnowledgeDrafts=[];
  await mkdir(join(dest,"data","saie"),{recursive:true});
  for(const file of saieFiles){
    const bytes=await readFile("data/saie/"+file);
    if(bytes.length>600*1024)throw Error("SAIE metadata exceeds import bound: "+file);
    const meta=JSON.parse(bytes.toString("utf8"));
    const research=file==="evidence-v1.json"||file==="academic-phases-v1.json";
    if(typeof meta?.version!=="string"||(research?meta.status!=="research-review-required":meta.schemaVersion!==1))throw Error("Invalid SAIE metadata: "+file);
    await writeFile(join(dest,"data","saie",file),bytes);
    saieKnowledgeDrafts.push({file,version:meta.version,sha256:createHash("sha256").update(bytes).digest("hex"),state:["exam-book-reference-v1405.json","current-textbook-catalogue-candidates.json","observed-scopes-v1405.json"].includes(file)?"reference-only":"bundled-draft"});
  }
  // Editorial preview pages are useful for review builds, but pending articles
  // must not be delivered in the production bundle, even if they are noindex.
  for (const guide of researchGuides.filter((page) => page.indexable === false)) {
    if (!/^[a-z0-9-]+$/.test(guide.slug)) throw Error("Invalid editorial slug");
    await rm(join(dest, "dist", guide.slug + ".html"), { force: true });
  }
  for (const file of await readdir(join(dest, "dist"), { recursive: true })) {
    if (file.endsWith(".d.mts")) await rm(join(dest, "dist", file), { force: true });
  }
  const html = await readFile(join(dest, "dist/index.html"), "utf8");
  if (!html.includes("/assets/") || /demo\.(js|css)|demoSwitcher/.test(html))
    throw Error("Unexpected web entry");
  for (const file of await readdir(join(dest, "dist"), { recursive: true })) {
    if(file.endsWith(".js"))assertNoPreviewMarkers(await readFile(join(dest,"dist",file),"utf8"),file);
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
  await mkdir(join(dest, "finance-assets"));
  for (const asset of ["Hasti-Heavy.ttf","Sahel.ttf","brand.svg","LICENSE-Sahel.txt"])
    await cp(join("native_app/assets",asset),join(dest,"finance-assets",asset));
  await mkdir(join(dest, "economy"));
  for (const file of ["ARCHITECTURE.md", "OPERATIONS.md"]) {
    await cp("economy/" + file, join(dest, "economy", file));
  }
  await mkdir(join(dest, "deploy"));
  for (const file of [
    "consulting.env.example",
    "FINANCE-2.fa.md",
    "COACH-PROFILES.fa.md",
    "ADMIN-TELEGRAM-ACTIVITY.fa.md",
    "ADMIN-ACTIVITY.fa.md",
    "ADMIN-MOBILE-UX.fa.md",
    "ADMIN-MOBILE-RESEARCH-V2.fa.md",
    "ADMIN-MOBILE-REFINEMENT.fa.md",
    "SAMPA-TELEGRAM-OPERATIONS-RESEARCH.fa.md",
    "sampa-telegram-activity-bundle.service",
    "sampastudy.ir.conf",
    "sampa-consulting-bundle.service",
    "backup.sh",
    "restore-check.sh",
    "sampa-consult-backup.service",
    "sampa-consult-backup.timer",
    "QA-GATE.fa.md",
    "qa-environment-preflight.mjs",
    "ROADMAP-CANDIDATE.fa.md",
    "SAIE-ARCHITECTURE.fa.md",
  ]) {
    await cp("deploy/" + file, join(dest, "deploy", file));
  }
  await cp("deploy/support-v03-telegram", join(dest,"deploy/support-v03-telegram"),{recursive:true});
  const backup = join(dest, "deploy/sampa-consult-backup.service");
  await writeFile(
    backup,
    (await readFile(backup, "utf8")).replace(
      "/current/سمپا مشاوره/deploy/",
      "/current/deploy/",
    ),
  );
  await cp("deploy/BUNDLE.fa.md", join(dest, "README.md"));
  let sourceCommit = null, sourceDirty = null;
  try {
    sourceCommit = execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    if (!/^[a-f0-9]{40}$/.test(sourceCommit)) sourceCommit = null;
    sourceDirty = !!execFileSync("git", ["status", "--porcelain", "--untracked-files=normal"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
  } catch { /* An archive without verified source identity is not release evidence. */ }
  await writeFile(join(dest, "RELEASE-MANIFEST.json"), JSON.stringify({
    schemaVersion: 1, product: "sampa-consulting", sourceCommit, sourceDirty,
    assembledAt: new Date().toISOString(), status: "candidate-requires-acceptance",saieKnowledgeDrafts,
    requiredValidation: ["unit", "database-integration", "synthetic-release-smoke", "owner-release-gates"],
  }, null, 2) + "\n");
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
