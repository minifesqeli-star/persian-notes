import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import test from "node:test";
import {validateObservedScopes} from "../data/saie/observedScopes";
const read=(n:string)=>JSON.parse(readFileSync(new URL("../data/saie/"+n,import.meta.url),"utf8"));
const c=read("curriculum-v1405.json"),cal=read("calendar-v1405.json"),seed=read("observed-scopes-v1405.json");
test("observed provider ranges remain draft; two reviewed date samples on nine school profiles per provider",()=>{
 const v=validateObservedScopes(seed,c,cal);
 assert.equal(v.ok,true,JSON.stringify(v.issues));
 assert.equal(seed.observations.length,249);
 assert.equal(new Set(seed.observations.map((o:any)=>[o.provider,o.profileId,o.jalaliDate].join("|"))).size,36);
 assert.ok(seed.observations.every((o:any)=>!o.topicIds&&o.mappingStatus==="unverified-edition"));
});
test("reject approved scope claims, bogus source, inconsistent candidate/date, missing or inverted range and duplicate",()=>{
 for(const mutate of [(x:any)=>x.releaseStatus="approved",(x:any)=>x.rightsStatus="approved",(x:any)=>x.observations[0].pdfPageNumber=999,(x:any)=>x.observations[0].candidateBookId="12-math",(x:any)=>x.observations[0].jalaliDate="1405-10-01",(x:any)=>x.observations[0].topicIds=["unknown"],(x:any)=>x.observations[0].pageRanges=[{start:99,end:1}],(x:any)=>x.observations[0].pageRanges=[],(x:any)=>x.observations.push(x.observations[0])]){
  const copy=structuredClone(seed);mutate(copy);assert.equal(validateObservedScopes(copy,c,cal).ok,false);
 }
});
