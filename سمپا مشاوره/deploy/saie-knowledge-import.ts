/* Local dry-run for an operator-supplied public educational metadata JSON.
 * Never connects to a database, approves a version, fetches sources or writes files. */
import {readFile,stat} from "node:fs/promises";
import {kindSchema,academicYearSchema,MAX_KNOWLEDGE_BYTES} from "../api/saie/knowledgeSchema";
import {previewKnowledgeImport} from "../api/saie/knowledgeStore";
const [kind,academicYear,path]=process.argv.slice(2);
try{
 if(!path)throw Error("Usage: node --import tsx deploy/saie-knowledge-import.ts <kind> <academic-year|general> <json-file>");
 const file=await stat(path);if(!file.isFile()||file.size>MAX_KNOWLEDGE_BYTES)throw Error("invalid file size");
 const raw=JSON.parse(await readFile(path,"utf8"));
 const preview=previewKnowledgeImport(kindSchema.parse(kind),academicYearSchema.parse(academicYear),raw);
 console.log(JSON.stringify({...preview,authorization:"none",note:"Dry run only. Import in admin panel creates a draft; independent review and activation are separate."},null,2));
}catch(err){
 const issue=(err as {issues?:{path?:unknown[];code?:string}[]}).issues?.[0];
 console.error(JSON.stringify({state:"invalid",issue:issue?{path:issue.path,code:issue.code}:undefined,message:"Metadata validation failed; no data imported."}));
 process.exitCode=1;
}
