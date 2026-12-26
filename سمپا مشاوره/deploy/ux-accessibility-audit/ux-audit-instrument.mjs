import {readFile,writeFile} from "node:fs/promises";
import {resolve} from "node:path";
const roles={"student":"student-home-ux-qa.ts","coach":"coach-case-ux-qa.ts","admin":"admin-ux-qa.ts"};
const role=process.argv[2],fixture=roles[role];if(!fixture)throw Error("unknown synthetic role");
const source=await readFile(resolve("deploy",fixture),"utf8");
const altered=source.replaceAll("await page.screenshot(","await auditCapture(page,");
if(altered===source)throw Error("did not instrument captures");
await writeFile(resolve("deploy","ux-audit-fixture-"+role+".ts"),'import {auditCapture} from "./ux-audit-measure.mjs";\n'+altered);
