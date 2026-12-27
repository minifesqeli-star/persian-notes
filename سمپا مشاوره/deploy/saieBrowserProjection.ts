// The browser uses a precise selection of fields for its reference picker.
// Source JSON and server-side validation are unchanged.
const pick=(row:Record<string,unknown>,fields:string[])=>Object.fromEntries(fields.filter(k=>Object.hasOwn(row,k)).map(k=>[k,row[k]]));
export function saieBrowserProjection(file:string,data:any):any{
 if(file==="calendar-v1405.json")return {
  ...pick(data,["academicYear","version"]),
  exams:data.exams.map((r:any)=>pick(r,["id","provider","date","jalaliDate","profiles","status","dateCertainty"])),
  scheduleDocuments:data.scheduleDocuments.map((r:any)=>pick(r,["id","provider","contentStatus","profiles","documentRole","url"]))
 };
 if(file==="observed-scopes-v1405.json")return {
  ...pick(data,["calVersion","curriculumVersion","academicYear"]),
  observations:data.observations.map((r:any)=>pick(r,["provider","profileId","jalaliDate","documentId","candidateBookId","schoolGrade","chapterOrdinals","pageRanges","pdfPageNumber"]))
 };
 if(file==="curriculum-v1405.json")return {
  ...pick(data,["version"]),
  books:data.books.map((r:any)=>({...pick(r,["id","title","grade","fields"]),topics:r.topics.map((t:any)=>pick(t,["title"]))}))
 };
 if(file==="current-textbook-catalogue-candidates.json")return {
  books:data.books.map((r:any)=>pick(r,["id","title","bookCode","grade","fields","editionYear"]))
 };
}
