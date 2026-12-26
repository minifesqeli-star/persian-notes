import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
const roles={"student":"student-home-ux-qa.ts","coach":"coach-case-ux-qa.ts","admin":"admin-ux-qa.ts"};
const role=process.argv[2],fixture=roles[role];if(!fixture)throw Error("unknown synthetic role");
const src=await readFile(resolve("deploy",fixture),"utf8");
const patched=src.replaceAll("await page.screenshot(","await targetedCapture(page,");
if(patched===src)throw Error("fixture capture not instrumented");
await writeFile(resolve("deploy","ux-audit-targeted-fixture-"+role+".ts"),'import {targetedCapture} from "./ux-audit-targeted.mjs";\n'+patched);
