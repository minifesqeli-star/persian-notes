import assert from "node:assert/strict";
import {readFile,writeFile,copyFile,rm} from "node:fs/promises";
import {resolve,dirname} from "node:path";
import {fileURLToPath} from "node:url";
import {spawnSync} from "node:child_process";
// App working directory. Reuse the repository's existing synthetic fixture
// with its own interaction/regression assertions. Instrument only screenshot
// calls, not app HTML/CSS or fixture data. Generated test-only files are removed.
const role=process.argv[2],fixtures={coach:"coach-case-ux-qa.ts",admin:"admin-ux-qa.ts"};
assert.ok(fixtures[role],"coach or admin required");
const source=dirname(fileURLToPath(import.meta.url));
const instrumented=resolve("deploy","ux-approved-accessibility-fixture-"+role+".ts");
const capture=resolve("deploy","ux-approved-accessibility-capture-"+role+".mjs");
const out=resolve("build","ux-approved-accessibility",role,"measurements.json");
await rm(out,{force:true});
try {
 const base=await readFile(resolve("deploy",fixtures[role]),"utf8");
 const changed=base.replaceAll("await page.screenshot(","await targetedCapture(page,");
 assert.notEqual(changed,base,"fixture capture hook was not found");
 await copyFile(resolve(source,"capture.mjs"),capture);
 await writeFile(instrumented,'import {targetedCapture} from "./ux-approved-accessibility-capture-'+role+'.mjs";\n'+changed);
 const child=spawnSync(process.execPath,["--import","tsx",instrumented],{stdio:"inherit",env:{...process.env,AUDIT_ROLE:role}});
 if(child.error)throw child.error;
 assert.equal(child.status,0,role+" fixture assertions");
 const rows=JSON.parse(await readFile(out,"utf8"));
 const expected=role==="admin"?["UX-400","UX-401","UX-402","UX-407"]:["UX-403","UX-404","UX-404-dark","UX-405"];
 assert.deepEqual(rows.map(x=>x.id).sort(),expected.sort(),role+" required measurements");
 for(const x of rows){console.log(x.id,JSON.stringify({accepted:x.accepted,error:x.error,checks:x.checks,current:x.current}));assert.equal(x.accepted,true,x.id+" measured acceptance");}
} finally {await rm(instrumented,{force:true});await rm(capture,{force:true});}
