import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { researchGuides } from "../seo/researchGuides.mjs";
import {assertNoPreviewMarkers} from "./preview-boundary.mjs";

const archive = "build/sampa-consulting.tar.gz";
const expected = (await readFile(archive + ".sha256", "utf8")).trim().split(/\s+/)[0];
assert(/^[a-f0-9]{64}$/.test(expected), "Malformed bundle checksum");
assert.equal(createHash("sha256").update(await readFile(archive)).digest("hex"), expected, "Bundle checksum differs");
const files = new Set(execFileSync("tar", ["-tzf", archive], {encoding:"utf8"}).split("\n").filter(Boolean));
const prefix = "sampa-consulting/";
for (const required of ["RELEASE-MANIFEST.json","README.md","api/start.mjs","dist/index.html","dist/offline.html","dist/sitemap.xml","deploy/QA-GATE.fa.md","deploy/qa-environment-preflight.mjs","deploy/ROADMAP-CANDIDATE.fa.md"])
  assert(files.has(prefix+required), "Missing bundle file: "+required);
for (const guide of researchGuides.filter((g)=>g.indexable===false))
  assert(!files.has(prefix+"dist/"+guide.slug+".html"), "Editorial draft in deployable bundle: "+guide.slug);
for(const file of files) {
  const relative=file.slice(prefix.length);
  assert(!/^(?:preview|native_app|test|build)\//.test(relative), "Preview directory included: "+relative);
  if(/^api\/[^/]+\.mjs$/.test(relative)||/^dist\/(?:assets\/)?[^/]+\.js$/.test(relative))
    assertNoPreviewMarkers(execFileSync("tar",["-xOzf",archive,file],{encoding:"utf8",maxBuffer:10*1024*1024}),relative);
}
const metadata = JSON.parse(execFileSync("tar", ["-xOzf", archive, prefix+"RELEASE-MANIFEST.json"], {encoding:"utf8"}));
assert.equal(metadata.status,"candidate-requires-acceptance");
assert.equal(metadata.product,"sampa-consulting");
assert(Array.isArray(metadata.requiredValidation) && metadata.requiredValidation.includes("database-integration"));
if (process.argv.includes("--require-clean")) {
  assert(/^[a-f0-9]{40}$/.test(metadata.sourceCommit || ""), "Missing exact source commit");
  assert.equal(metadata.sourceDirty,false,"Bundle built from modified checkout");
}
console.log("Bundle checksum and contents verified; not a runtime or release approval.", metadata.sourceCommit, "dirty:",metadata.sourceDirty);
