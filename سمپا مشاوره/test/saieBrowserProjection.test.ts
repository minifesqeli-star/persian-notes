import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {saieBrowserProjection} from "../deploy/saieBrowserProjection";
const read=(file:string)=>JSON.parse(readFileSync(new URL("../data/saie/"+file,import.meta.url),"utf8"));
test("browser reference projection preserves each field used by the local picker without changing its source",()=>{
 const cases=[
 ["calendar-v1405.json","exams",["id","provider","date","jalaliDate","profiles","status","dateCertainty"]],
 ["calendar-v1405.json","scheduleDocuments",["id","provider","contentStatus","profiles","documentRole","url"]],
 ["observed-scopes-v1405.json","observations",["provider","profileId","jalaliDate","documentId","candidateBookId","schoolGrade","chapterOrdinals","pageRanges","pdfPageNumber"]],
 ["curriculum-v1405.json","books",["id","title","grade","fields"]],
 ["current-textbook-catalogue-candidates.json","books",["id","title","bookCode","grade","fields","editionYear"]]
 ] as const;
 for(const [file,group,keys] of cases){
  const source=read(file),before=JSON.stringify(source),projected=saieBrowserProjection(file,source);
  assert.equal(projected[group].length,source[group].length);
  for(let i=0;i<source[group].length;i++){
   for(const key of keys)assert.deepEqual(projected[group][i][key],source[group][i][key],file+" "+key);
   if(file==="curriculum-v1405.json")assert.deepEqual(projected[group][i].topics.map((x:any)=>x.title),source[group][i].topics.map((x:any)=>x.title));
  }
  assert.equal(JSON.stringify(source),before);
 }
});
