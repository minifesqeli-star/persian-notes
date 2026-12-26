// Node 24+ local import preview; non-mutating and offline.
import { readFile, stat } from "node:fs/promises";
import { validateCurriculumSeed, validateCalendarSeed } from "./curriculum.ts";
const args=process.argv.slice(2);
if(args.length!==0&&args.length!==2){console.error("Usage: node data/saie/validate.mjs [curriculum.json calendar.json]");process.exit(2);}
const paths=args.length?args:[new URL("./curriculum-v1405.json",import.meta.url),new URL("./calendar-v1405.json",import.meta.url)];
try{
 const load=async p=>{
  const s=await stat(p);
  if(!s.isFile()||s.size>4*1024*1024)throw Error("Expected JSON file under 4 MiB");
  return JSON.parse(await readFile(p,"utf8"));
 };
 const a=validateCurriculumSeed(await load(paths[0]));
 if(!a.ok){console.error(JSON.stringify({curriculum:a.issues},null,2));process.exit(1);}
 const b=validateCalendarSeed(await load(paths[1]),a.data);
 if(!b.ok){console.error(JSON.stringify({calendar:b.issues},null,2));process.exit(1);}
 console.log(JSON.stringify({valid:true,academicYear:a.data.academicYear,curriculumVersion:a.data.version,calendarVersion:b.data.version,releaseStatus:[a.data.releaseStatus,b.data.releaseStatus],profiles:a.data.profiles.length,records:a.data.books.length,verifiedTextbooks:a.data.books.filter(x=>x.status==="verified").length,partialTopics:a.data.books.flatMap(x=>x.topics).filter(t=>t.status==="partial").length,verifiedTopics:a.data.books.flatMap(x=>x.topics).filter(t=>t.status==="verified").length,listedScheduleDocuments:b.data.scheduleDocuments.length,readVerifiedSchedules:b.data.scheduleDocuments.filter(d=>d.contentStatus==="verified").length,verifiedDatedEvents:b.data.exams.filter(e=>e.status==="verified"&&e.date).length,warning:"Schema validity is not approval, factual verification, or deployment."},null,2));
}catch(error){console.error("Import preview failed: "+error.message);process.exit(1);}
