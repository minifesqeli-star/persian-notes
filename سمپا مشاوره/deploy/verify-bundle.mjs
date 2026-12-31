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
for (const required of ["deploy/FINANCE-2.fa.md","deploy/COACH-PROFILES.fa.md","api/coach-profile-owner-update.mjs","finance-assets/brand.svg","finance-assets/Hasti-Heavy.ttf","finance-assets/Sahel.ttf","api/migrate.mjs","RELEASE-MANIFEST.json","README.md","api/start.mjs","api/start-telegram.mjs","deploy/ADMIN-TELEGRAM-ACTIVITY.fa.md","deploy/support-v03-telegram/README.fa.md","deploy/support-v03-telegram/REPLY-AUTHORIZATION.fa.md","deploy/support-v03-telegram/telegram-support.env.example","deploy/support-v03-telegram/sampa-telegram-activity-support.service","deploy/ADMIN-ACTIVITY.fa.md","deploy/ADMIN-MOBILE-UX.fa.md","deploy/ADMIN-MOBILE-RESEARCH-V2.fa.md","deploy/ADMIN-MOBILE-REFINEMENT.fa.md","deploy/SAMPA-TELEGRAM-OPERATIONS-RESEARCH.fa.md","deploy/sampa-telegram-activity-bundle.service","dist/index.html","dist/offline.html","dist/sitemap.xml","dist/robots.txt","dist/download.html","dist/download-qr.svg","dist/platforms.svg","dist/app/index.html","dist/app/login/index.html","dist/app/signup/index.html","dist/sample-answer-sheet.png","deploy/QA-GATE.fa.md","deploy/qa-environment-preflight.mjs","deploy/ROADMAP-CANDIDATE.fa.md"])
  assert(files.has(prefix+required), "Missing bundle file: "+required);
for (const name of ["intro/wide.js","icons/apple-touch-180.png","manifest.webmanifest"])
  assert(files.has(prefix+"dist/"+name), "Missing app entry asset: "+name);
for (const theme of ["light", "dark"])
  assert(files.has(prefix+"dist/panel-028-"+theme+".webp"), "Missing download screen: "+theme);
for (const guide of researchGuides.filter((g)=>g.indexable===false))
  assert(!files.has(prefix+"dist/"+guide.slug+".html"), "Editorial draft in deployable bundle: "+guide.slug);
for(const file of files) {
  const relative=file.slice(prefix.length);
  assert(!/^(?:preview|native_app|test|build)\//.test(relative), "Preview directory included: "+relative);
  if(/^api\/[^/]+\.mjs$/.test(relative)||/^dist\/(?:assets\/)?[^/]+\.js$/.test(relative))
    assertNoPreviewMarkers(execFileSync("tar",["-xOzf",archive,file],{encoding:"utf8",maxBuffer:10*1024*1024}),relative);
}
const saieExpected=new Set(["curriculum-v1405.json","calendar-v1405.json","coverage-v1405.json","academic-phases-v1.json","evidence-v1.json","exam-book-reference-v1405.json","current-textbook-catalogue-candidates.json","observed-scopes-v1405.json"]);
for(const name of saieExpected)assert(files.has(prefix+"data/saie/"+name),"Missing SAIE metadata: "+name);
for(const file of files)if(file.startsWith(prefix+"data/saie/")&&file!==prefix+"data/saie/")assert(saieExpected.has(file.slice((prefix+"data/saie/").length)),"Unexpected SAIE bundle content: "+file);
assert(files.has(prefix+"deploy/SAIE-ARCHITECTURE.fa.md"));
const metadata = JSON.parse(execFileSync("tar", ["-xOzf", archive, prefix+"RELEASE-MANIFEST.json"], {encoding:"utf8"}));
assert.equal(metadata.status,"candidate-requires-acceptance");
assert.equal(metadata.product,"sampa-consulting");
assert.equal(metadata.saieKnowledgeDrafts?.length,saieExpected.size);
for(const row of metadata.saieKnowledgeDrafts){assert(saieExpected.has(row.file));assert.equal(row.state,["exam-book-reference-v1405.json","current-textbook-catalogue-candidates.json","observed-scopes-v1405.json"].includes(row.file)?"reference-only":"bundled-draft");const raw=execFileSync("tar",["-xOzf",archive,prefix+"data/saie/"+row.file],{maxBuffer:1024*1024});assert.equal(createHash("sha256").update(raw).digest("hex"),row.sha256);assert.equal(JSON.parse(raw.toString("utf8")).version,row.version);}
assert(Array.isArray(metadata.requiredValidation) && metadata.requiredValidation.includes("database-integration"));
if (process.argv.includes("--require-clean")) {
  assert(/^[a-f0-9]{40}$/.test(metadata.sourceCommit || ""), "Missing exact source commit");
  assert.equal(metadata.sourceDirty,false,"Bundle built from modified checkout");
}
console.log("Bundle checksum and contents verified; not a runtime or release approval.", metadata.sourceCommit, "dirty:",metadata.sourceDirty);
